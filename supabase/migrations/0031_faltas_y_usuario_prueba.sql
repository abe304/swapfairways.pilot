-- 0031: Faltas (amonestaciones), suspensión y usuario de prueba.
--
-- 1) Faltas (ver /reglas)
--    * Cuentan como falta: no presentarse, cancelar con menos de 24 h,
--      una reseña de 1 o 2 estrellas, y las faltas cívicas: no respetar el
--      reglamento o estatutos del campo, emborracharse, faltar el respeto a
--      cualquier persona (jugador, caddie, staff, marshal…), pelearse o dar
--      indicios de pelea, cobrar por fuera u otra mala práctica.
--    * Los reportes y las reseñas bajas entran 'pendiente' y el admin los
--      confirma o descarta. La cancelación tardía se confirma sola.
--    * Escalera (faltas confirmadas y vigentes):
--        1.ª → aviso; vence a los 6 meses.
--        2.ª → suspensión de 30 días (no puede solicitar ni publicar); vence a los 12 meses.
--        3.ª o más → revisión del admin (posible baja); vence a los 12 meses.
--        Grave (lo marca el admin) → baja.
--    * El socio puede apelar por escrito en los 14 días siguientes.
--
-- 2) Usuario de prueba (profiles.es_prueba)
--    * Solo se marca desde el servidor (no está entre las columnas que el
--      usuario puede editar). No se identifica por nombre ni por GHIN.
--    * Puede solicitar sin haber publicado y sin créditos; sus rondas no
--      mueven créditos de nadie ni ocupan pases. No aparece en las listas
--      del admin. Sus faltas sí se registran, para probar el flujo.
--
-- Correr DESPUÉS de la 0030. Segura de correr más de una vez.

-- ── Columnas en profiles ────────────────────────────────────────────────
alter table public.profiles add column if not exists es_prueba boolean not null default false;
alter table public.profiles add column if not exists suspendido_hasta timestamptz;
alter table public.profiles add column if not exists en_revision boolean not null default false;
alter table public.profiles add column if not exists dado_de_baja_at timestamptz;

create or replace function public.es_prueba(p_user uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select coalesce((select es_prueba from public.profiles where id = p_user), false) $$;

-- ¿Puede solicitar o publicar? (no suspendido ni dado de baja)
create or replace function public.esta_suspendido(p_user uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select coalesce((
    select (suspendido_hasta is not null and suspendido_hasta > now()) or dado_de_baja_at is not null
    from public.profiles where id = p_user
  ), false)
$$;

-- ── Tabla de faltas ─────────────────────────────────────────────────────
create table if not exists public.faltas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  request_id uuid references public.requests (id) on delete set null,
  tipo text not null check (tipo in (
    'no_show', 'cancelacion_tardia', 'resena_baja', 'reglamento_club', 'embriaguez',
    'falta_respeto', 'pelea', 'cobro_por_fuera', 'otra')),
  origen text not null check (origen in ('reporte', 'automatica', 'resena', 'admin')),
  reportado_por uuid references public.profiles (id) on delete set null,
  descripcion text,
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'confirmada', 'descartada', 'apelada', 'anulada')),
  grave boolean not null default false,
  nivel integer,
  consecuencia text check (consecuencia in ('aviso', 'suspension', 'revision', 'baja')),
  nota_admin text,
  resuelta_por uuid references public.profiles (id) on delete set null,
  confirmada_at timestamptz,
  vence_at timestamptz,
  apelacion text,
  apelada_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists faltas_user_idx on public.faltas (user_id);
create index if not exists faltas_estado_idx on public.faltas (estado);
-- Un mismo reporte no se duplica (misma ronda, mismo tipo, misma persona que reporta).
create unique index if not exists faltas_unica_por_ronda
  on public.faltas (request_id, user_id, tipo, coalesce(reportado_por, '00000000-0000-0000-0000-000000000000'::uuid))
  where request_id is not null;

alter table public.faltas enable row level security;
drop policy if exists faltas_select_propias on public.faltas;
create policy faltas_select_propias on public.faltas for select using (auth.uid() = user_id or public.es_admin());
-- Quien reporta puede ver lo que reportó (sin ver el resto de faltas del otro).
drop policy if exists faltas_select_reportadas on public.faltas;
create policy faltas_select_reportadas on public.faltas for select using (auth.uid() = reportado_por);
-- Sin insert/update directos: todo pasa por las funciones de abajo.

-- ── Reportar una falta de la otra persona de una ronda ──────────────────
create or replace function public.reportar_falta(p_request_id uuid, p_tipo text, p_descripcion text)
returns public.faltas
language plpgsql security definer set search_path = public
as $$
declare
  v_request public.requests;
  v_offer public.tee_time_offers;
  v_user uuid := auth.uid();
  v_reportado uuid;
  v_falta public.faltas;
begin
  if v_user is null then raise exception 'No autenticado'; end if;
  if p_tipo not in ('no_show', 'reglamento_club', 'embriaguez', 'falta_respeto', 'pelea', 'cobro_por_fuera', 'otra') then
    raise exception 'Tipo de falta no válido';
  end if;
  if coalesce(trim(p_descripcion), '') = '' then
    raise exception 'Cuéntanos qué pasó.';
  end if;
  select * into v_request from public.requests where id = p_request_id;
  if not found then raise exception 'Ronda no encontrada'; end if;
  select * into v_offer from public.tee_time_offers where id = v_request.offer_id;
  if v_request.estado not in ('aprobado', 'jugado', 'cancelado') then
    raise exception 'Solo se pueden reportar rondas confirmadas, jugadas o canceladas';
  end if;
  if v_user = v_request.guest_id then
    v_reportado := v_offer.host_id;
  elsif v_user = v_offer.host_id then
    v_reportado := v_request.guest_id;
  else
    raise exception 'Solo los participantes de la ronda pueden reportar';
  end if;

  insert into public.faltas (user_id, request_id, tipo, origen, reportado_por, descripcion)
  values (v_reportado, p_request_id, p_tipo, 'reporte', v_user, left(trim(p_descripcion), 2000))
  on conflict do nothing
  returning * into v_falta;
  if v_falta.id is null then
    raise exception 'Ya reportaste esta falta para esta ronda';
  end if;
  return v_falta;
end;
$$;
grant execute on function public.reportar_falta(uuid, text, text) to authenticated;

-- ── Reseña de 1 o 2 estrellas → falta pendiente para revisión ───────────
create or replace function public.falta_por_resena_baja()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.rating <= 2 then
    insert into public.faltas (user_id, request_id, tipo, origen, reportado_por, descripcion)
    values (
      new.receptor_id, new.request_id, 'resena_baja', 'resena', new.autor_id,
      concat_ws(' · ', new.rating || ' estrella' || case when new.rating = 1 then '' else 's' end,
        nullif(array_to_string(new.tags, ', '), ''), nullif(new.comentario, ''))
    )
    on conflict do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists reviews_falta_baja on public.reviews;
create trigger reviews_falta_baja after insert on public.reviews
  for each row execute function public.falta_por_resena_baja();

-- ── Aplicar la escalera al confirmar una falta ──────────────────────────
create or replace function public.aplicar_falta(p_falta_id uuid, p_grave boolean, p_admin uuid, p_nota text)
returns public.faltas
language plpgsql security definer set search_path = public
as $$
declare
  v_falta public.faltas;
  v_vigentes integer;
  v_nivel integer;
  v_consecuencia text;
begin
  select * into v_falta from public.faltas where id = p_falta_id for update;
  select count(*) into v_vigentes from public.faltas
  where user_id = v_falta.user_id and estado in ('confirmada', 'apelada') and vence_at > now() and id <> p_falta_id;
  v_nivel := v_vigentes + 1;
  v_consecuencia := case
    when p_grave then 'baja'
    when v_nivel = 1 then 'aviso'
    when v_nivel = 2 then 'suspension'
    else 'revision' end;

  update public.faltas
  set estado = 'confirmada', grave = p_grave, nivel = v_nivel, consecuencia = v_consecuencia,
      confirmada_at = now(),
      vence_at = now() + case when v_nivel = 1 then interval '6 months' else interval '12 months' end,
      resuelta_por = p_admin, nota_admin = nullif(trim(coalesce(p_nota, '')), '')
  where id = p_falta_id
  returning * into v_falta;

  if v_consecuencia = 'suspension' then
    update public.profiles
    set suspendido_hasta = greatest(coalesce(suspendido_hasta, now()), now() + interval '30 days')
    where id = v_falta.user_id;
  elsif v_consecuencia = 'revision' then
    update public.profiles set en_revision = true where id = v_falta.user_id;
  elsif v_consecuencia = 'baja' then
    update public.profiles set dado_de_baja_at = now() where id = v_falta.user_id;
  end if;
  return v_falta;
end;
$$;
revoke execute on function public.aplicar_falta(uuid, boolean, uuid, text) from public, anon, authenticated;

-- El admin confirma o descarta una falta pendiente.
create or replace function public.admin_resolver_falta(p_falta_id uuid, p_confirmar boolean, p_grave boolean default false, p_nota text default null)
returns public.faltas
language plpgsql security definer set search_path = public
as $$
declare
  v_falta public.faltas;
begin
  if not public.es_admin() then raise exception 'Solo administradores'; end if;
  select * into v_falta from public.faltas where id = p_falta_id for update;
  if not found then raise exception 'Falta no encontrada'; end if;
  if v_falta.estado <> 'pendiente' then raise exception 'Esta falta ya fue resuelta'; end if;
  if p_confirmar then
    return public.aplicar_falta(p_falta_id, coalesce(p_grave, false), auth.uid(), p_nota);
  end if;
  update public.faltas
  set estado = 'descartada', resuelta_por = auth.uid(), nota_admin = nullif(trim(coalesce(p_nota, '')), '')
  where id = p_falta_id returning * into v_falta;
  return v_falta;
end;
$$;
grant execute on function public.admin_resolver_falta(uuid, boolean, boolean, text) to authenticated;

-- El socio apela una falta confirmada en los 14 días siguientes.
create or replace function public.apelar_falta(p_falta_id uuid, p_texto text)
returns public.faltas
language plpgsql security definer set search_path = public
as $$
declare
  v_falta public.faltas;
begin
  select * into v_falta from public.faltas where id = p_falta_id for update;
  if not found or v_falta.user_id <> auth.uid() then raise exception 'Falta no encontrada'; end if;
  if v_falta.estado <> 'confirmada' then raise exception 'Esta falta no se puede apelar'; end if;
  if v_falta.confirmada_at < now() - interval '14 days' then
    raise exception 'El plazo de 14 días para apelar ya terminó';
  end if;
  if coalesce(trim(p_texto), '') = '' then raise exception 'Explica por qué apelas.'; end if;
  update public.faltas set estado = 'apelada', apelacion = left(trim(p_texto), 2000), apelada_at = now()
  where id = p_falta_id returning * into v_falta;
  return v_falta;
end;
$$;
grant execute on function public.apelar_falta(uuid, text) to authenticated;

-- El admin resuelve una apelación: aceptarla anula la falta y su consecuencia.
create or replace function public.admin_resolver_apelacion(p_falta_id uuid, p_aceptar boolean, p_nota text default null)
returns public.faltas
language plpgsql security definer set search_path = public
as $$
declare
  v_falta public.faltas;
begin
  if not public.es_admin() then raise exception 'Solo administradores'; end if;
  select * into v_falta from public.faltas where id = p_falta_id for update;
  if not found or v_falta.estado <> 'apelada' then raise exception 'No hay apelación pendiente'; end if;
  update public.faltas
  set estado = case when p_aceptar then 'anulada' else 'confirmada' end,
      nota_admin = coalesce(nullif(trim(coalesce(p_nota, '')), ''), nota_admin),
      resuelta_por = auth.uid()
  where id = p_falta_id returning * into v_falta;
  if p_aceptar then
    if v_falta.consecuencia = 'suspension' then
      update public.profiles set suspendido_hasta = null where id = v_falta.user_id;
    elsif v_falta.consecuencia = 'revision' then
      update public.profiles set en_revision = false where id = v_falta.user_id;
    elsif v_falta.consecuencia = 'baja' then
      update public.profiles set dado_de_baja_at = null where id = v_falta.user_id;
    end if;
  end if;
  return v_falta;
end;
$$;
grant execute on function public.admin_resolver_apelacion(uuid, boolean, text) to authenticated;

-- ── Publicar: bloqueado si está suspendido ──────────────────────────────
drop policy if exists offers_insert_own on public.tee_time_offers;
create policy offers_insert_own on public.tee_time_offers for insert
  with check (auth.uid() = host_id and not public.esta_suspendido(auth.uid()));

-- ── Solicitar (0028 + suspensión + usuario de prueba) ───────────────────
create or replace function public.create_join_request(
  p_offer_id uuid, p_fecha date default null, p_hora time default null
)
returns public.requests
language plpgsql security definer set search_path = public
as $$
declare
  v_offer public.tee_time_offers;
  v_guest_id uuid := auth.uid();
  v_prueba boolean;
  v_balance numeric;
  v_fecha date;
  v_hora time;
  v_cred record;
  v_request public.requests;
begin
  if v_guest_id is null then raise exception 'No autenticado'; end if;
  if public.esta_suspendido(v_guest_id) then
    raise exception 'Tu cuenta está suspendida y por ahora no puedes solicitar rondas.';
  end if;
  v_prueba := public.es_prueba(v_guest_id);

  select * into v_offer from public.tee_time_offers where id = p_offer_id for update;
  if not found then raise exception 'Oferta no encontrada'; end if;
  if v_offer.host_id = v_guest_id then raise exception 'No puedes solicitar unirte a tu propia oferta'; end if;

  -- Regla 0020 (el usuario de prueba no la necesita).
  if not v_prueba and not exists (
    select 1 from public.tee_time_offers where host_id = v_guest_id and estado in ('activa', 'cerrada')
  ) then
    raise exception 'Para usar tus créditos primero publica una ronda en tu club.';
  end if;

  if v_offer.estado <> 'activa' then raise exception 'Esta oferta ya no está activa'; end if;
  if not v_prueba and v_offer.pases_confirmados >= v_offer.pases_disponibles then
    raise exception 'No quedan pases disponibles en esta oferta';
  end if;

  if exists (
    select 1 from public.requests
    where offer_id = p_offer_id and guest_id = v_guest_id
      and estado in ('pendiente', 'contrapropuesta', 'aprobado', 'jugado')
  ) then
    raise exception 'Ya tienes una solicitud activa para esta oferta';
  end if;

  if v_offer.fecha_flexible or v_offer.fecha is null or v_offer.hora is null then
    if p_fecha is null or p_hora is null then raise exception 'Propón la fecha y la hora en que te gustaría jugar.'; end if;
    if p_fecha < public.hoy_mexico() then raise exception 'La fecha propuesta ya pasó.'; end if;
    v_fecha := p_fecha; v_hora := p_hora;
  else
    v_fecha := v_offer.fecha; v_hora := v_offer.hora;
  end if;

  select * into v_cred from public.creditos_ronda(v_offer.club_id, v_fecha, v_hora);

  if not v_prueba then
    select creditos_balance into v_balance from public.profiles where id = v_guest_id;
    if v_balance < v_cred.invitado then
      raise exception 'No tienes créditos suficientes para solicitar esta ronda (cuesta % créditos)', v_cred.invitado;
    end if;
  end if;

  insert into public.requests (offer_id, guest_id, estado, creditos_cobrados, creditos_anfitrion, fecha, hora)
  values (p_offer_id, v_guest_id, 'pendiente', v_cred.invitado, v_cred.anfitrion, v_fecha, v_hora)
  returning * into v_request;
  return v_request;
end;
$$;
grant execute on function public.create_join_request(uuid, date, time) to authenticated;

-- ── Aprobar: el usuario de prueba no ocupa pases ────────────────────────
create or replace function public.approve_request(p_request_id uuid)
returns public.requests
language plpgsql security definer set search_path = public
as $$
declare
  v_request public.requests;
  v_offer public.tee_time_offers;
  v_prueba boolean;
begin
  select * into v_request from public.requests where id = p_request_id for update;
  if not found then raise exception 'Solicitud no encontrada'; end if;
  select * into v_offer from public.tee_time_offers where id = v_request.offer_id for update;
  if v_offer.host_id <> auth.uid() then raise exception 'Solo el anfitrión puede aprobar esta solicitud'; end if;
  if v_request.estado <> 'pendiente' then raise exception 'Esta solicitud ya fue procesada'; end if;
  v_prueba := public.es_prueba(v_request.guest_id);
  if not v_prueba and v_offer.pases_confirmados >= v_offer.pases_disponibles then
    raise exception 'No quedan pases disponibles en esta oferta';
  end if;

  update public.requests set estado = 'aprobado', aprobado_at = now()
  where id = p_request_id returning * into v_request;

  if not v_prueba then
    update public.tee_time_offers
    set pases_confirmados = pases_confirmados + 1,
        estado = case when pases_confirmados + 1 >= pases_disponibles then 'cerrada' else estado end
    where id = v_offer.id;
  end if;
  return v_request;
end;
$$;

-- ── Elegir fecha (0028 + usuario de prueba) ─────────────────────────────
create or replace function public.elegir_fecha(p_request_id uuid, p_opcion integer)
returns public.requests
language plpgsql security definer set search_path = public
as $$
declare
  v_request public.requests;
  v_offer public.tee_time_offers;
  v_prueba boolean;
  v_fecha date;
  v_hora time;
  v_cred record;
  v_balance numeric;
begin
  select * into v_request from public.requests where id = p_request_id for update;
  if not found then raise exception 'Solicitud no encontrada'; end if;
  if v_request.guest_id <> auth.uid() then raise exception 'Solo el invitado puede elegir la fecha'; end if;
  if v_request.estado <> 'contrapropuesta' then raise exception 'Esta solicitud no tiene fechas por elegir'; end if;
  if p_opcion not in (1, 2) or v_request.opciones is null then raise exception 'Opción no válida'; end if;
  v_prueba := public.es_prueba(v_request.guest_id);

  v_fecha := (v_request.opciones -> (p_opcion - 1) ->> 'fecha')::date;
  v_hora := (v_request.opciones -> (p_opcion - 1) ->> 'hora')::time;
  if v_fecha < public.hoy_mexico() then
    raise exception 'Esa fecha ya pasó. Cancela y vuelve a solicitar con otra fecha.';
  end if;

  select * into v_offer from public.tee_time_offers where id = v_request.offer_id for update;
  if not v_prueba and v_offer.pases_confirmados >= v_offer.pases_disponibles then
    raise exception 'Ya no quedan pases disponibles en esta oferta';
  end if;

  select * into v_cred from public.creditos_ronda(v_offer.club_id, v_fecha, v_hora);
  if not v_prueba then
    select creditos_balance into v_balance from public.profiles where id = v_request.guest_id;
    if v_balance < v_cred.invitado then
      raise exception 'No tienes créditos suficientes para esa fecha (cuesta % créditos)', v_cred.invitado;
    end if;
  end if;

  update public.requests
  set estado = 'aprobado', aprobado_at = now(), fecha = v_fecha, hora = v_hora,
      creditos_cobrados = v_cred.invitado, creditos_anfitrion = v_cred.anfitrion
  where id = p_request_id returning * into v_request;

  if not v_prueba then
    update public.tee_time_offers
    set pases_confirmados = pases_confirmados + 1,
        estado = case when pases_confirmados + 1 >= pases_disponibles then 'cerrada' else estado end
    where id = v_offer.id;
  end if;
  return v_request;
end;
$$;

-- ── Cancelar (0028 + falta automática + usuario de prueba) ──────────────
create or replace function public.cancel_request(p_request_id uuid)
returns public.requests
language plpgsql security definer set search_path = public
as $$
declare
  v_request public.requests;
  v_offer public.tee_time_offers;
  v_user uuid := auth.uid();
  v_es_invitado boolean;
  v_prueba boolean;
  v_fecha date;
  v_hora time;
  v_inicio timestamptz;
  v_tardia boolean := false;
  v_falta public.faltas;
begin
  select * into v_request from public.requests where id = p_request_id for update;
  if not found then raise exception 'Solicitud no encontrada'; end if;
  select * into v_offer from public.tee_time_offers where id = v_request.offer_id for update;

  v_es_invitado := v_request.guest_id = v_user;
  if not v_es_invitado and v_offer.host_id <> v_user then raise exception 'No puedes cancelar esta solicitud'; end if;
  v_prueba := public.es_prueba(v_request.guest_id) or public.es_prueba(v_offer.host_id);

  if v_request.estado in ('pendiente', 'contrapropuesta') then
    if not v_es_invitado then raise exception 'Para no aceptar una solicitud usa Rechazar'; end if;
  elsif v_request.estado = 'aprobado' then
    v_fecha := coalesce(v_request.fecha, case when v_offer.fecha_flexible then null else v_offer.fecha end);
    v_hora := coalesce(v_request.hora, case when v_offer.fecha_flexible then null else v_offer.hora end, time '07:00');
    if v_fecha is not null then v_inicio := (v_fecha + v_hora) at time zone 'America/Mexico_City'; end if;
    if v_es_invitado and v_inicio is not null and v_inicio < now() then
      raise exception 'La ronda ya pasó; ya no se puede cancelar';
    end if;
    v_tardia := v_es_invitado and v_inicio is not null and v_inicio - now() < interval '24 hours';

    if not public.es_prueba(v_request.guest_id) then
      update public.tee_time_offers
      set pases_confirmados = greatest(pases_confirmados - 1, 0),
          estado = case when estado = 'cerrada' then 'activa' else estado end
      where id = v_offer.id;
    end if;

    if v_tardia and not v_prueba then
      insert into public.credit_transactions (user_id, tipo, monto, referencia, nota)
      values
        (v_request.guest_id, 'gastado', -v_request.creditos_cobrados, v_request.id, 'Cancelaste con menos de 24 h'),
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
  where id = p_request_id returning * into v_request;

  -- Regla 0031: cancelar con menos de 24 h cuenta como falta, sin revisión.
  if v_tardia then
    insert into public.faltas (user_id, request_id, tipo, origen, descripcion)
    values (v_request.guest_id, v_request.id, 'cancelacion_tardia', 'automatica', 'Canceló con menos de 24 horas')
    on conflict do nothing
    returning * into v_falta;
    if v_falta.id is not null then
      perform public.aplicar_falta(v_falta.id, false, null, null);
    end if;
  end if;

  return v_request;
end;
$$;

-- ── Marcar jugada (0028 + usuario de prueba no mueve créditos) ──────────
create or replace function public.mark_request_played(p_request_id uuid)
returns public.requests
language plpgsql security definer set search_path = public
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
  if not found then raise exception 'Solicitud no encontrada'; end if;
  select * into v_offer from public.tee_time_offers where id = v_request.offer_id;
  if v_offer.host_id <> auth.uid() then raise exception 'Solo el anfitrión puede marcar la ronda como jugada'; end if;
  if v_request.estado <> 'aprobado' then raise exception 'Solo se puede marcar como jugada una solicitud aprobada'; end if;

  v_fecha := coalesce(v_request.fecha, case when v_offer.fecha_flexible then null else v_offer.fecha end);
  if v_fecha is not null and v_fecha > public.hoy_mexico() then raise exception 'Aún no es la fecha de la ronda'; end if;

  update public.requests set estado = 'jugado', jugado_at = now()
  where id = p_request_id returning * into v_request;

  -- Regla 0031: las rondas con el usuario de prueba no mueven créditos.
  if public.es_prueba(v_request.guest_id) or public.es_prueba(v_offer.host_id) then
    return v_request;
  end if;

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
        values (v_perfil.invitado_por, 'referido', v_recompensa, v_request.id,
          'Recomendaste a ' || v_perfil.nombre || ' y ya jugó su primera ronda');
        update public.profiles set referido_pagado = true where id = v_user;
      end if;
    end loop;
  end if;
  return v_request;
end;
$$;

-- ── Lista de usuarios del admin: sin usuarios de prueba ─────────────────
drop function if exists public.admin_listar_usuarios();
create function public.admin_listar_usuarios()
returns table(id uuid, nombre text, email text, telefono text, club text, creditos numeric,
  is_admin boolean, codigo_usado text, invitado_por text, rondas_publicadas bigint,
  solicitudes bigint, registrado timestamptz, ultimo_acceso timestamptz)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.es_admin() then raise exception 'Solo administradores'; end if;
  return query
    select p.id, p.nombre::text, u.email::text, pc.telefono::text, c.nombre::text, p.creditos_balance, p.is_admin,
      p.codigo_usado::text, inv.nombre::text,
      (select count(*) from public.tee_time_offers o where o.host_id = p.id),
      (select count(*) from public.requests r where r.guest_id = p.id),
      p.created_at, u.last_sign_in_at
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.profile_contacts pc on pc.user_id = p.id
    left join public.clubs c on c.id = p.club_id
    left join public.profiles inv on inv.id = p.invitado_por
    where not p.es_prueba
    order by p.created_at desc;
end;
$$;
grant execute on function public.admin_listar_usuarios() to authenticated;
