-- Verificación de GHIN y handicap (ver docs/verificacion-ghin.md).
--
--  * profiles.ghin_estado: 'pendiente' (sin revisar o cambió su GHIN),
--    'verificado', 'no_encontrado' (su GHIN no aparece en la fuente) o
--    'no_coincide' (el GHIN aparece pero con un nombre distinto).
--  * profiles.ghin_fuente: de dónde salió la verificación: 'dgt' (listas
--    públicas de Digital Golf Tour, revisión semanal) o 'admin' (a mano).
--  * profiles.handicap_verificado: handicap index tomado de la fuente. Si es
--    null el socio puede estar verificado (su GHIN existe) pero se sigue
--    mostrando el handicap que capturó.
--  * profiles.ghin_verificado_at: última vez que se confirmó o actualizó.
--  * profiles.ghin_revisado_at: última vez que la revisión semanal lo buscó.
--
-- Ninguna de estas columnas se agrega a las que el usuario puede editar
-- (candado de la 0012): solo las cambia el servidor con la service role.
-- Si el socio cambia su ghin_id, un trigger le quita la verificación.
--
--  * ghin_jugadores: caché de los jugadores encontrados en la fuente. Solo
--    guarda los GHIN que coinciden con un socio; no copia las listas.
--  * ghin_corridas: registro de cada revisión (semanal o manual).
--
-- Segura de correr más de una vez.

alter table public.profiles
  add column if not exists ghin_estado text not null default 'pendiente',
  add column if not exists ghin_fuente text,
  add column if not exists handicap_verificado numeric(4,1),
  add column if not exists ghin_verificado_at timestamptz,
  add column if not exists ghin_revisado_at timestamptz;

alter table public.profiles drop constraint if exists profiles_ghin_estado_check;
alter table public.profiles add constraint profiles_ghin_estado_check
  check (ghin_estado in ('pendiente', 'verificado', 'no_encontrado', 'no_coincide'));

alter table public.profiles drop constraint if exists profiles_ghin_fuente_check;
alter table public.profiles add constraint profiles_ghin_fuente_check
  check (ghin_fuente is null or ghin_fuente in ('dgt', 'admin'));

-- Si cambia el GHIN, la verificación anterior ya no vale.
create or replace function public.reiniciar_verificacion_ghin()
returns trigger
language plpgsql
as $$
begin
  if new.ghin_id is distinct from old.ghin_id then
    new.ghin_estado := 'pendiente';
    new.ghin_fuente := null;
    new.handicap_verificado := null;
    new.ghin_verificado_at := null;
    new.ghin_revisado_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_reiniciar_ghin on public.profiles;
create trigger profiles_reiniciar_ghin
  before update of ghin_id on public.profiles
  for each row execute function public.reiniciar_verificacion_ghin();

-- ---------- Caché de jugadores ----------
create table if not exists public.ghin_jugadores (
  ghin text primary key,
  nombre text not null,
  club text,
  handicap_index numeric(4,1),
  categoria text,
  fuente text not null default 'dgt',
  asociacion text,
  visto_at timestamptz not null default now()
);

alter table public.ghin_jugadores enable row level security;

drop policy if exists ghin_jugadores_admin on public.ghin_jugadores;
create policy ghin_jugadores_admin on public.ghin_jugadores
  for select using (public.es_admin());

-- ---------- Corridas ----------
create table if not exists public.ghin_corridas (
  id uuid primary key default gen_random_uuid(),
  origen text not null default 'cron' check (origen in ('cron', 'manual')),
  estado text not null default 'corriendo' check (estado in ('corriendo', 'ok', 'error', 'apagada')),
  resumen jsonb,
  error text,
  inicio timestamptz not null default now(),
  fin timestamptz
);

create index if not exists ghin_corridas_inicio_idx on public.ghin_corridas (inicio desc);

alter table public.ghin_corridas enable row level security;

drop policy if exists ghin_corridas_admin on public.ghin_corridas;
create policy ghin_corridas_admin on public.ghin_corridas
  for select using (public.es_admin());
