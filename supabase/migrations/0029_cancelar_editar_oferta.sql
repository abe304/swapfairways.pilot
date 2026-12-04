-- 0029: el anfitrión puede cancelar su ronda publicada o cambiarle la fecha
-- y la hora, siempre que todavía nadie la haya pedido.
--
--  * "Nadie la ha pedido" = no tiene solicitudes pendientes, en
--    contrapropuesta, aprobadas ni jugadas. Las rechazadas o canceladas no
--    cuentan.
--  * Cambiar horario solo aplica a rondas con fecha fija (las de fecha
--    flexible no tienen horario que cambiar) y la nueva fecha no puede ser
--    anterior a hoy (hora del centro de México).
--  * Se quita la política offers_update_own: dejaba que el anfitrión
--    cambiara cualquier columna de su oferta (pases confirmados, estado…)
--    directo desde el navegador. La app no la usaba; ahora los únicos
--    caminos para modificar una oferta son estas funciones y las de
--    solicitudes (todas security definer).
--
-- Segura de correr más de una vez.

drop policy if exists offers_update_own on public.tee_time_offers;

-- ¿Alguien ya pidió esta ronda?
create or replace function public.oferta_tiene_solicitudes(p_offer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.requests
    where offer_id = p_offer_id
      and estado in ('pendiente', 'contrapropuesta', 'aprobado', 'jugado')
  );
$$;

create or replace function public.cancelar_oferta(p_offer_id uuid)
returns public.tee_time_offers
language plpgsql
security definer
set search_path = public
as $$
declare
  v_offer public.tee_time_offers;
begin
  select * into v_offer from public.tee_time_offers where id = p_offer_id for update;
  if not found then
    raise exception 'Oferta no encontrada';
  end if;
  if v_offer.host_id is distinct from auth.uid() then
    raise exception 'Solo el anfitrión puede cancelar esta ronda';
  end if;
  if v_offer.estado <> 'activa' then
    raise exception 'Esta ronda ya no está activa';
  end if;
  if public.oferta_tiene_solicitudes(p_offer_id) then
    raise exception 'Esta ronda ya tiene solicitudes: primero respóndelas o cancélalas desde Mis rondas.';
  end if;

  update public.tee_time_offers set estado = 'cancelada' where id = p_offer_id
  returning * into v_offer;
  return v_offer;
end;
$$;

create or replace function public.cambiar_horario_oferta(p_offer_id uuid, p_fecha date, p_hora time)
returns public.tee_time_offers
language plpgsql
security definer
set search_path = public
as $$
declare
  v_offer public.tee_time_offers;
  v_hoy date := (now() at time zone 'America/Mexico_City')::date;
begin
  select * into v_offer from public.tee_time_offers where id = p_offer_id for update;
  if not found then
    raise exception 'Oferta no encontrada';
  end if;
  if v_offer.host_id is distinct from auth.uid() then
    raise exception 'Solo el anfitrión puede cambiar esta ronda';
  end if;
  if v_offer.estado <> 'activa' then
    raise exception 'Esta ronda ya no está activa';
  end if;
  if v_offer.fecha_flexible then
    raise exception 'Esta ronda tiene fecha flexible: la fecha se acuerda con cada invitado.';
  end if;
  if public.oferta_tiene_solicitudes(p_offer_id) then
    raise exception 'Esta ronda ya tiene solicitudes: ya no se puede cambiar el horario.';
  end if;
  if p_fecha is null or p_hora is null then
    raise exception 'Elige fecha y hora.';
  end if;
  if p_fecha < v_hoy then
    raise exception 'La fecha no puede ser anterior a hoy.';
  end if;

  update public.tee_time_offers set fecha = p_fecha, hora = p_hora where id = p_offer_id
  returning * into v_offer;
  return v_offer;
end;
$$;

grant execute on function public.cancelar_oferta(uuid) to authenticated;
grant execute on function public.cambiar_horario_oferta(uuid, date, time) to authenticated;
