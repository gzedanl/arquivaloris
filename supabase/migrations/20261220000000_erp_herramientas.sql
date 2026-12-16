-- ERP: herramientas HTML del equipo (por ejemplo, un modelo de negocio con simuladores).
-- Una herramienta es una página HTML autónoma que antes guardaba sus datos en el navegador (localStorage).
-- Aquí el HTML se sube al ERP y sus datos quedan en la base, compartidos por todo el equipo.
-- El HTML vive en la base y no en el repositorio, porque el repositorio es público.

create table public.erp_herramientas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(nombre) between 1 and 200),
  descripcion text check (length(descripcion) <= 1000),
  html text not null check (octet_length(html) between 1 and 3000000),
  html_actualizado_at timestamptz not null default now(),
  html_actualizado_por uuid references auth.users (id) on delete set null default auth.uid(),
  -- Lo que la herramienta guardaba en localStorage: clave → texto.
  estado jsonb not null default '{}'::jsonb
    check (jsonb_typeof(estado) = 'object' and octet_length(estado::text) <= 2000000),
  -- Sube en 1 con cada cambio de estado; sirve para no pisar cambios de otra persona.
  version integer not null default 0,
  estado_actualizado_at timestamptz,
  estado_actualizado_por uuid references auth.users (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

-- Historial: una fila por cada versión guardada del estado (se conservan las últimas 300).
create table public.erp_herramientas_versiones (
  id bigint generated always as identity primary key,
  herramienta_id uuid not null references public.erp_herramientas (id) on delete cascade,
  version integer not null,
  estado jsonb not null,
  guardado_por uuid references auth.users (id) on delete set null,
  guardado_at timestamptz not null default now(),
  unique (herramienta_id, version)
);

-- ---------------------------------------------------------------------------
-- Versión, autor y fecha los pone la base, no el navegador
-- ---------------------------------------------------------------------------
create or replace function privado.erp_herramientas_antes()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.version := 0;
    new.estado := '{}'::jsonb;
    new.estado_actualizado_at := null;
    new.estado_actualizado_por := null;
    new.html_actualizado_at := now();
    new.html_actualizado_por := auth.uid();
    return new;
  end if;
  new.version := old.version;
  new.estado_actualizado_at := old.estado_actualizado_at;
  new.estado_actualizado_por := old.estado_actualizado_por;
  new.html_actualizado_at := old.html_actualizado_at;
  new.html_actualizado_por := old.html_actualizado_por;
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  if new.estado is distinct from old.estado then
    new.version := old.version + 1;
    new.estado_actualizado_at := now();
    new.estado_actualizado_por := auth.uid();
  end if;
  if new.html is distinct from old.html then
    new.html_actualizado_at := now();
    new.html_actualizado_por := auth.uid();
  end if;
  return new;
end;
$$;

create trigger erp_herramientas_antes before insert or update on public.erp_herramientas
  for each row execute function privado.erp_herramientas_antes();

create or replace function privado.erp_herramientas_historial()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.version <> old.version then
    insert into public.erp_herramientas_versiones (herramienta_id, version, estado, guardado_por, guardado_at)
    values (new.id, new.version, new.estado, new.estado_actualizado_por, coalesce(new.estado_actualizado_at, now()));
    delete from public.erp_herramientas_versiones
    where herramienta_id = new.id and version <= new.version - 300;
  end if;
  return null;
end;
$$;

create trigger erp_herramientas_historial after update on public.erp_herramientas
  for each row execute function privado.erp_herramientas_historial();

revoke execute on function privado.erp_herramientas_antes(), privado.erp_herramientas_historial() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Permisos: solo el equipo, ni clientes ni inversionistas
-- ---------------------------------------------------------------------------
revoke all on public.erp_herramientas, public.erp_herramientas_versiones from anon, authenticated;
grant select, delete on public.erp_herramientas to authenticated;
grant insert (nombre, descripcion, html) on public.erp_herramientas to authenticated;
grant update (nombre, descripcion, html, estado) on public.erp_herramientas to authenticated;
grant select on public.erp_herramientas_versiones to authenticated;

alter table public.erp_herramientas enable row level security;
alter table public.erp_herramientas_versiones enable row level security;

create policy erp_herramientas_equipo on public.erp_herramientas for all to authenticated
  using ((select privado.es_equipo())) with check ((select privado.es_equipo()));
create policy erp_herramientas_versiones_equipo on public.erp_herramientas_versiones for select to authenticated
  using ((select privado.es_equipo()));

create index on public.erp_herramientas_versiones (herramienta_id, version desc);
