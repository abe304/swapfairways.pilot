-- Verificación de GHIN con la tarjeta de handicap (USGA GHIN). Ver
-- docs/verificacion-ghin.md.
--
-- El socio sube una captura de su tarjeta GHIN. El servidor la lee (con IA si
-- hay créditos en AI Gateway; si no, la lee un admin) y la aprueba si:
--   * el nombre coincide con el del perfil,
--   * el número GHIN coincide con el del perfil (o se toma de la tarjeta si
--     el socio no lo había capturado),
--   * trae un handicap index válido,
--   * la fecha de la tarjeta es de los últimos 30 días, y
--   * tiene al menos 4 jugadas registradas en los últimos 12 meses.
--
--  * profiles.ghin_fuente admite 'tarjeta'.
--  * ghin_tarjetas: cada tarjeta subida, con lo que se leyó y su resultado.
--    El socio ve las suyas; solo el servidor (service role) las escribe.
--  * Bucket privado `tarjetas-ghin` (archivos en <user_id>/...). Sube el
--    servidor; el socio puede ver sus archivos y los admins, todos.
--
-- Segura de correr más de una vez.

alter table public.profiles drop constraint if exists profiles_ghin_fuente_check;
alter table public.profiles add constraint profiles_ghin_fuente_check
  check (ghin_fuente is null or ghin_fuente in ('dgt', 'admin', 'tarjeta'));

create table if not exists public.ghin_tarjetas (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  archivo text not null,
  -- leyendo: recién subida · aprobada · rechazada · revision: la revisa un admin
  estado text not null default 'leyendo'
    check (estado in ('leyendo', 'aprobada', 'rechazada', 'revision')),
  -- Lo que se leyó de la tarjeta: nombre, ghin, handicap_index, club,
  -- asociacion, fecha_tarjeta, jugadas_12_meses, jugadas_anio.
  datos jsonb,
  leida_por text check (leida_por is null or leida_por in ('ia', 'admin')),
  motivos text[] not null default '{}',
  revisada_por uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  revisada_at timestamptz
);

create index if not exists ghin_tarjetas_profile_idx on public.ghin_tarjetas (profile_id, created_at desc);
create index if not exists ghin_tarjetas_estado_idx on public.ghin_tarjetas (estado, created_at desc);

alter table public.ghin_tarjetas enable row level security;

drop policy if exists ghin_tarjetas_select on public.ghin_tarjetas;
create policy ghin_tarjetas_select on public.ghin_tarjetas
  for select using (profile_id = auth.uid() or public.es_admin());

do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('tarjetas-ghin', 'tarjetas-ghin', false, 10485760,
            array['image/png', 'image/jpeg', 'image/webp'])
    on conflict (id) do nothing;

    drop policy if exists tarjetas_ghin_select on storage.objects;
    create policy tarjetas_ghin_select on storage.objects
      for select using (
        bucket_id = 'tarjetas-ghin'
        and ((storage.foldername(name))[1] = auth.uid()::text or public.es_admin())
      );
    -- Sin política de insert: el archivo lo sube el servidor con la service role.
  end if;
end $$;
