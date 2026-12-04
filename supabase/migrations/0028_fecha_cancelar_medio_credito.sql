-- 0028: Fecha concreta en cada solicitud, cancelación y medio crédito extra.
--
-- 1) Fecha de la ronda en la solicitud
--    * requests.fecha / requests.hora: la fecha y hora en que se va a jugar.
--      En ofertas con fecha fija se copian de la oferta. En ofertas "fecha a
--      coordinar" el invitado las propone al solicitar.
--    * El anfitrión acepta la propuesta (approve_request) o propone 2 fechas
--      distintas (proponer_fechas → estado 'contrapropuesta', en
--      requests.opciones). El invitado elige una (elegir_fecha) y la ronda
--      queda confirmada con esa fecha.
--    * Las solicitudes anteriores a esta migración quedan sin fecha y se
--      muestran como "fecha a coordinar".
--
-- 2) Cancelación (cancel_request)
--    * Invitado: con más de 24 h de anticipación cancela sin costo. Con menos
--      de 24 h puede cancelar, pero se le cobra la ronda y el anfitrión
--      recibe sus créditos, como si se hubiera jugado.
--    * Anfitrión: cancela sin costo para nadie.
--    * Al cancelar una ronda confirmada se libera el pase.
--
-- 3) Medio crédito extra
--    * Sábado y domingo de 7:00 a 11:00 en clubes Gold y Premium, la ronda
--      vale ½ crédito más: el invitado paga ½ más y el anfitrión recibe ½ más.
--    * Para eso los créditos pasan de integer a numeric(8,1).
--
-- Correr DESPUÉS de la 0025. Segura de correr más de una vez.

-- ── Créditos con decimales ──────────────────────────────────────────────
alter table public.profiles alter column creditos_balance type numeric(8,1) using creditos_balance::numeric;
alter table public.credit_transactions alter column monto type numeric(8,1) using monto::numeric;
alter table public.requests alter column creditos_cobrados type numeric(8,1) using creditos_cobrados::numeric;
alter table public.requests alter column creditos_anfitrion type numeric(8,1) using creditos_anfitrion::numeric;

-- admin_listar_usuarios devolvía creditos integer: se recrea con numeric.
drop function if exists public.admin_listar_usuarios();
create function public.admin_listar_usuarios()
returns table(id uuid, nombre text, email text, telefono text, club text, creditos numeric,
  is_admin boolean, codigo_usado text, invitado_por text, rondas_publicadas bigint,
  solicitudes bigint, registrado timestamptz, ultimo_acceso timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo administradores';
  end if;

  return query
    select
      p.id,
      p.nombre::text,
      u.email::text,
      pc.telefono::text,
      c.nombre::text,
      p.creditos_balance,
      p.is_admin,
      p.codigo_usado::text,
      inv.nombre::text,
      (select count(*) from public.tee_time_offers o where o.host_id = p.id),
      (select count(*) from public.requests r where r.guest_id = p.id),
      p.created_at,
      u.last_sign_in_at
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.profile_contacts pc on pc.user_id = p.id
    left join public.clubs c on c.id = p.club_id
    left join public.profiles inv on inv.id = p.invitado_por
    order by p.created_at desc;
end;
$$;
grant execute on function public.admin_listar_usuarios() to authenticated;

-- ── Columnas nuevas en requests ─────────────────────────────────────────
alter table public.requests add column if not exists fecha date;
alter table public.requests add column if not exists hora time;
alter table public.requests add column if not exists opciones jsonb;
alter table public.requests add column if not exists cancelado_at timestamptz;
alter table public.requests add column if not exists cancelado_por text;
alter table public.requests add column if not exists cancelacion_tardia boolean not null default false;

alter table public.requests drop constraint if exists requests_estado_check;
alter table public.requests add constraint requests_estado_check
  check (estado in ('pendiente', 'contrapropuesta', 'aprobado', 'rechazado', 'jugado', 'cancelado'));

alter table public.requests drop constraint if exists requests_cancelado_por_check;
alter table public.requests add constraint requests_cancelado_por_check
  check (cancelado_por is null or cancelado_por in ('invitado', 'anfitrion'));

-- ── Créditos de una ronda según club, fecha y hora ──────────────────────
-- Misma regla que lib/niveles.ts (creditosRonda).
create or replace function public.creditos_ronda(
  p_club_id uuid, p_fecha date, p_hora time,
  out invitado numeric, out anfitrion numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_costo integer;
  v_acceso text;
  v_nivel text;
  v_extra numeric := 0;
begin
  select costo_creditos, acceso, nivel into v_costo, v_acceso, v_nivel
  from public.clubs where id = p_club_id;
  invitado := coalesce(v_costo, 1);
  anfitrion := invitado;
  -- Regla 0025: con green fee o público el invitado paga 1; el anfitrión
  -- recibe 1, salvo Premium con green fee, que recibe 2 (0024).
  if coalesce(v_acceso, 'pase') <> 'pase' then
    invitado := 1;
    anfitrion := case when v_nivel = 'premium' and v_acceso = 'green_fee' then 2 else 1 end;
  end if;
  -- Regla 0028: sábado y domingo de 7:00 a 11:00 en Gold y Premium, +½.
  if v_nivel in ('premium', 'gold') and p_fecha is not null and p_hora is not null
     and extract(isodow from p_fecha) in (6, 7)
     and p_hora >= time '07:00' and p_hora <= time '11:00' then
    v_extra := 0.5;
  end if;
  invitado := invitado + v_extra;
  anfitrion := anfitrion + v_extra;
end;
$$;
grant execute on function public.creditos_ronda(uuid, date, time) to authenticated;

-- "Hoy" en el centro de México.
create or replace function public.hoy_mexico()
returns date
language sql
stable
as $$ select (now() at time zone 'America/Mexico_City')::date $$;

-- ── Solicitar (con fecha propuesta en ofertas sin fecha) ────────────────
drop function if exists public.create_join_request(uuid);
create or replace function public.create_join_request(
  p_offer_id uuid, p_fecha date default null, p_hora time default null
)
returns public.requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_offer public.tee_time_offers;
  v_guest_id uuid := auth.uid();
  v_balance numeric;
  v_fecha date;
  v_hora time;
  v_cred record;
  v_request public.requests;
begin
  if v_guest_id is null then
    raise exception 'No autenticado';
  end if;

  select * into v_offer from public.tee_time_offers where id = p_offer_id for update;
  if not found then
    raise exception 'Oferta no encontrada';
  end if;

  if v_offer.host_id = v_guest_id then
    raise exception 'No puedes solicitar unirte a tu propia oferta';
  end if;

  -- Regla 0020: para usar créditos primero hay que publicar una ronda propia.
  if not exists (
    select 1 from public.tee_time_offers
    where host_id = v_guest_id and estado in ('activa', 'cerrada')
  ) then
    raise exception 'Para usar tus créditos primero publica una ronda en tu club.';
  end if;

  if v_offer.estado <> 'activa' then
    raise exception 'Esta oferta ya no está activa';
  end if;

  if v_offer.pases_confirmados >= v_offer.pases_disponibles then
    raise exception 'No quedan pases disponibles en esta oferta';
  end if;

  if exists (
    select 1 from public.requests
    where offer_id = p_offer_id and guest_id = v_guest_id
      and estado in ('pendiente', 'contrapropuesta', 'aprobado', 'jugado')
  ) then
    raise exception 'Ya tienes una solicitud activa para esta oferta';
  end if;

  -- Regla 0028: en ofertas sin fecha y hora fijas, el invitado propone.
  if v_offer.fecha_flexible or v_offer.fecha is null or v_offer.hora is null then
    if p_fecha is null or p_hora is null then
      raise exception 'Propón la fecha y la hora en que te gustaría jugar.';
    end if;
    if p_fecha < public.hoy_mexico() then
      raise exception 'La fecha propuesta ya pasó.';
    end if;
    v_fecha := p_fecha;
    v_hora := p_hora;
  else
    v_fecha := v_offer.fecha;
    v_hora := v_offer.hora;
  end if;

  select * into v_cred from public.creditos_ronda(v_offer.club_id, v_fecha, v_hora);

  select creditos_balance into v_balance from public.profiles where id = v_guest_id;
  if v_balance < v_cred.invitado then
    raise exception 'No tienes créditos suficientes para solicitar esta ronda (cuesta % créditos)', v_cred.invitado;
  end if;

  insert into public.requests (offer_id, guest_id, estado, creditos_cobrados, creditos_anfitrion, fecha, hora)
  values (p_offer_id, v_guest_id, 'pendiente', v_cred.invitado, v_cred.anfitrion, v_fecha, v_hora)
  returning * into v_request;

  return v_request;
end;
$$;
grant execute on function public.create_join_request(uuid, date, time) to authenticated;

-- ── El anfitrión propone 2 fechas distintas ─────────────────────────────
create or replace function public.proponer_fechas(
  p_request_id uuid, p_fecha1 date, p_hora1 time, p_fecha2 date, p_hora2 time
)
returns public.requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.requests;
  v_offer public.tee_time_offers;
begin
  select * into v_request from public.requests where id = p_request_id for update;
  if not found then
    raise exception 'Solicitud no encontrada';
  end if;
  select * into v_offer from public.tee_time_offers where id = v_request.offer_id;
  if v_offer.host_id <> auth.uid() then
    raise exception 'Solo el anfitrión puede proponer otras fechas';
  end if;
  if v_request.estado <> 'pendiente' then
    raise exception 'Esta solicitud ya fue procesada';
  end if;
  if p_fecha1 is null or p_hora1 is null or p_fecha2 is null or p_hora2 is null then
    raise exception 'Propón dos fechas con su hora.';
  end if;
  if p_fecha1 < public.hoy_mexico() or p_fecha2 < public.hoy_mexico() then
    raise exception 'Las fechas propuestas no pueden haber pasado.';
  end if;
  if p_fecha1 = p_fecha2 and p_hora1 = p_hora2 then
    raise exception 'Las dos opciones son iguales.';
  end if;

  update public.requests
  set estado = 'contrapropuesta',
      opciones = jsonb_build_array(
        jsonb_build_object('fecha', p_fecha1, 'hora', to_char(p_hora1, 'HH24:MI')),
        jsonb_build_object('fecha', p_fecha2, 'hora', to_char(p_hora2, 'HH24:MI'))
      )
  where id = p_request_id
  returning * into v_request;

  return v_request;
end;
$$;
grant execute on function public.proponer_fechas(uuid, date, time, date, time) to authenticated;

-- ── El invitado elige una de las 2 fechas: queda confirmada ─────────────
create or replace function public.elegir_fecha(p_request_id uuid, p_opcion integer)
returns public.requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.requests;
  v_offer public.tee_time_offers;
  v_fecha date;
  v_hora time;
  v_cred record;
  v_balance numeric;
begin
  select * into v_request from public.requests where id = p_request_id for update;
  if not found then
    raise exception 'Solicitud no encontrada';
  end if;
  if v_request.guest_id <> auth.uid() then
    raise exception 'Solo el invitado puede elegir la fecha';
  end if;
  if v_request.estado <> 'contrapropuesta' then
    raise exception 'Esta solicitud no tiene fechas por elegir';
  end if;
  if p_opcion not in (1, 2) or v_request.opciones is null then
    raise exception 'Opción no válida';
  end if;

  v_fecha := (v_request.opciones -> (p_opcion - 1) ->> 'fecha')::date;
  v_hora := (v_request.opciones -> (p_opcion - 1) ->> 'hora')::time;
  if v_fecha < public.hoy_mexico() then
    raise exception 'Esa fecha ya pasó. Cancela y vuelve a solicitar con otra fecha.';
  end if;

  select * into v_offer from public.tee_time_offers where id = v_request.offer_id for update;
  if v_offer.pases_confirmados >= v_offer.pases_disponibles then
    raise exception 'Ya no quedan pases disponibles en esta oferta';
  end if;

  select * into v_cred from public.creditos_ronda(v_offer.club_id, v_fecha, v_hora);
  select creditos_balance into v_balance from public.profiles where id = v_request.guest_id;
  if v_balance < v_cred.invitado then
    raise exception 'No tienes créditos suficientes para esa fecha (cuesta % créditos)', v_cred.invitado;
  end if;

  update public.requests
  set estado = 'aprobado', aprobado_at = now(), fecha = v_fecha, hora = v_hora,
      creditos_cobrados = v_cred.invitado, creditos_anfitrion = v_cred.anfitrion
  where id = p_request_id
  returning * into v_request;

  update public.tee_time_offers
  set pases_confirmados = pases_confirmados + 1,
      estado = case when pases_confirmados + 1 >= pases_disponibles then 'cerrada' else estado end
  where id = v_offer.id;

  return v_request;
end;
$$;
grant execute on function public.elegir_fecha(uuid, integer) to authenticated;

-- ── Cancelar ────────────────────────────────────────────────────────────
create or replace function public.cancel_request(p_request_id uuid)
returns public.requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.requests;
  v_offer public.tee_time_offers;
  v_user uuid := auth.uid();
  v_es_invitado boolean;
  v_fecha date;
  v_hora time;
  v_inicio timestamptz;
  v_tardia boolean := false;
begin
  select * into v_request from public.requests where id = p_request_id for update;
  if not found then
    raise exception 'Solicitud no encontrada';
  end if;
  select * into v_offer from public.tee_time_offers where id = v_request.offer_id for update;

  v_es_invitado := v_request.guest_id = v_user;
  if not v_es_invitado and v_offer.host_id <> v_user then
    raise exception 'No puedes cancelar esta solicitud';
  end if;

  if v_request.estado in ('pendiente', 'contrapropuesta') then
    if not v_es_invitado then
      raise exception 'Para no aceptar una solicitud usa Rechazar';
    end if;
  elsif v_request.estado = 'aprobado' then
    v_fecha := coalesce(v_request.fecha, case when v_offer.fecha_flexible then null else v_offer.fecha end);
    v_hora := coalesce(v_request.hora, case when v_offer.fecha_flexible then null else v_offer.hora end, time '07:00');
    if v_fecha is not null then
      v_inicio := (v_fecha + v_hora) at time zone 'America/Mexico_City';
    end if;
    if v_es_invitado and v_inicio is not null and v_inicio < now() then
      raise exception 'La ronda ya pasó; ya no se puede cancelar';
    end if;
    -- Regla 0028: el invitado que cancela con menos de 24 h paga la ronda.
    v_tardia := v_es_invitado and v_inicio is not null and v_inicio - now() < interval '24 hours';

    update public.tee_time_offers
    set pases_confirmados = greatest(pases_confirmados - 1, 0),
        estado = case when estado = 'cerrada' then 'activa' else estado end
    where id = v_offer.id;

    if v_tardia then
      insert into public.credit_transactions (user_id, tipo, monto, referencia, nota)
      values
        (v_request.guest_id, 'gastado', -v_request.creditos_cobrados, v_request.id,
         'Cancelaste con menos de 24 h'),
        (v_offer.host_id, 'ganado', coalesce(v_request.creditos_anfitrion, v_request.creditos_cobrados),
         v_request.id, 'Tu invitado canceló con menos de 24 h');
    end if;
  else
    raise exception 'Esta solicitud ya no se puede cancelar';
  end if;

  update public.requests
  set estado = 'cancelado', cancelado_at = now(),
      cancelado_por = case when v_es_invitado then 'invitado' else 'anfitrion' end,
      cancelacion_tardia = v_tardia
  where id = p_request_id
  returning * into v_request;

  return v_request;
end;
$$;
grant execute on function public.cancel_request(uuid) to authenticated;

-- ── Marcar jugada: usa la fecha de la solicitud ─────────────────────────
-- Igual que la 0024, pero con v_recompensa numeric y la fecha acordada.
create or replace function public.mark_request_played(p_request_id uuid)
returns public.requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.requests;
  v_offer public.tee_time_offers;
  v_user uuid;
  v_perfil public.profiles;
  v_recompensa numeric;
  v_fecha date;
begin
  select * into v_request from public.requests where id = p_request_id for update;
  if not found then
    raise exception 'Solicitud no encontrada';
  end if;

  select * into v_offer from public.tee_time_offers where id = v_request.offer_id;
  if v_offer.host_id <> auth.uid() then
    raise exception 'Solo el anfitrión puede marcar la ronda como jugada';
  end if;

  if v_request.estado <> 'aprobado' then
    raise exception 'Solo se puede marcar como jugada una solicitud aprobada';
  end if;

  v_fecha := coalesce(v_request.fecha, case when v_offer.fecha_flexible then null else v_offer.fecha end);
  if v_fecha is not null and v_fecha > public.hoy_mexico() then
    raise exception 'Aún no es la fecha de la ronda';
  end if;

  update public.requests
  set estado = 'jugado', jugado_at = now()
  where id = p_request_id
  returning * into v_request;

  insert into public.credit_transactions (user_id, tipo, monto, referencia, nota)
  values
    (v_request.guest_id, 'gastado', -v_request.creditos_cobrados, v_request.id, 'Ronda jugada'),
    (v_offer.host_id, 'ganado', coalesce(v_request.creditos_anfitrion, v_request.creditos_cobrados),
     v_request.id, 'Ronda jugada como anfitrión');

  select coalesce((select value::numeric from public.app_settings where key = 'recompensa_referido'), 1)
    into v_recompensa;
  if v_recompensa > 0 then
    foreach v_user in array array[v_request.guest_id, v_offer.host_id] loop
      select * into v_perfil from public.profiles where id = v_user for update;
      if v_perfil.invitado_por is not null and not v_perfil.referido_pagado then
        insert into public.credit_transactions (user_id, tipo, monto, referencia, nota)
        values (
          v_perfil.invitado_por, 'referido', v_recompensa, v_request.id,
          'Recomendaste a ' || v_perfil.nombre || ' y ya jugó su primera ronda'
        );
        update public.profiles set referido_pagado = true where id = v_user;
      end if;
    end loop;
  end if;

  return v_request;
end;
$$;
