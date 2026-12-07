-- 0033: El usuario de prueba no recibe créditos ni sus rondas llegan a socios reales.
--
--  * bienvenida_primera_oferta (0021) ya no da los 3 créditos a un usuario
--    de prueba cuando publica su primera ronda.
--  * Un socio real no puede solicitar una ronda publicada por un usuario de
--    prueba (sí otro usuario de prueba o un admin, para probar). La app
--    además oculta esas rondas en Explorar y en la página del club.
--
-- Correr DESPUÉS de la 0031. Segura de correr más de una vez.

create or replace function public.bienvenida_primera_oferta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Regla 0033: el usuario de prueba no recibe créditos.
  if public.es_prueba(new.host_id) then
    return new;
  end if;

  -- Bloquea el perfil para que dos ofertas publicadas a la vez (varias
  -- fechas en un solo envío) no den el bono dos veces.
  perform 1 from public.profiles where id = new.host_id for update;

  if not exists (
    select 1 from public.credit_transactions
    where user_id = new.host_id and tipo = 'bienvenida'
  ) then
    -- referencia apunta a requests, así que aquí va vacía.
    insert into public.credit_transactions (user_id, tipo, monto, nota)
    values (new.host_id, 'bienvenida', 3,
            'Créditos de bienvenida por publicar tu primera oferta');
  end if;

  return new;
end;
$$;

create or replace function public.solicitud_a_ronda_de_prueba()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host uuid;
begin
  select host_id into v_host from public.tee_time_offers where id = new.offer_id;
  if public.es_prueba(v_host) and not public.es_prueba(new.guest_id)
     and not coalesce((select is_admin from public.profiles where id = new.guest_id), false) then
    raise exception 'Oferta no encontrada';
  end if;
  return new;
end;
$$;

drop trigger if exists requests_no_a_prueba on public.requests;
create trigger requests_no_a_prueba before insert on public.requests
  for each row execute function public.solicitud_a_ronda_de_prueba();
