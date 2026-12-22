-- Índice de negociabilidad: el cuestionario del servicio Negociación de capital.
-- Las preguntas, los puntajes y los pesos viven aquí y no en el repositorio, porque el repositorio es público.
-- Cada cambio es una versión nueva: un diagnóstico conserva la versión con que nació.
create table public.neg_modelos (
  version integer generated always as identity primary key,
  contenido jsonb not null check (jsonb_typeof(contenido) = 'object' and octet_length(contenido::text) <= 200000),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

-- Solo se guardan las respuestas: el índice se calcula al mostrarlo, con el modelo del diagnóstico.
create table public.neg_diagnosticos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  nombre text not null check (length(nombre) between 1 and 200),
  -- Qué se va a negociar
  ruta text not null check (ruta in ('credito', 'inversion')),
  modelo integer not null references public.neg_modelos (version),
  respuestas jsonb not null default '{}'::jsonb
    check (jsonb_typeof(respuestas) = 'object' and octet_length(respuestas::text) <= 20000),
  -- Sube en 1 con cada cambio de respuestas; sirve para no pisar cambios de otra persona
  version integer not null default 0,
  consentimiento_version text not null check (length(consentimiento_version) between 1 and 50),
  consentimiento_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.neg_diagnosticos (empresa_id, created_at desc);

create or replace function privado.neg_diagnosticos_version()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.version := old.version + (new.respuestas is distinct from old.respuestas)::int;
  new.updated_at := now();
  return new;
end;
$$;
create trigger neg_diagnosticos_version before update on public.neg_diagnosticos
  for each row execute function privado.neg_diagnosticos_version();
revoke execute on function privado.neg_diagnosticos_version() from public, anon, authenticated;

create or replace function privado.neg_ve_modelo()
returns boolean language sql stable security definer set search_path = '' as $$
  select privado.es_equipo() or exists (
    select 1 from public.srv_accesos a
    join public.srv_servicios_empresa s on s.empresa_id = a.empresa_id and s.servicio = a.servicio
    where a.user_id = auth.uid() and a.servicio = 'capital' and s.estado = 'activo'
  );
$$;
revoke execute on function privado.neg_ve_modelo() from public, anon;
grant execute on function privado.neg_ve_modelo() to authenticated;

revoke all on public.neg_modelos, public.neg_diagnosticos from anon, authenticated;
grant select on public.neg_modelos, public.neg_diagnosticos to authenticated;
grant insert (contenido) on public.neg_modelos to authenticated;
grant insert (empresa_id, nombre, ruta, modelo, consentimiento_version) on public.neg_diagnosticos to authenticated;
grant update (respuestas) on public.neg_diagnosticos to authenticated;
grant delete on public.neg_diagnosticos to authenticated;

alter table public.neg_modelos enable row level security;
alter table public.neg_diagnosticos enable row level security;

create policy neg_modelos_select on public.neg_modelos for select to authenticated using ((select privado.neg_ve_modelo()));
create policy neg_modelos_insert on public.neg_modelos for insert to authenticated with check ((select privado.es_equipo()));

create policy neg_diagnosticos_select on public.neg_diagnosticos for select to authenticated using (privado.srv_ve(empresa_id, 'capital'));
create policy neg_diagnosticos_insert on public.neg_diagnosticos for insert to authenticated with check (privado.srv_edita(empresa_id, 'capital'));
create policy neg_diagnosticos_update on public.neg_diagnosticos for update to authenticated
  using (privado.srv_edita(empresa_id, 'capital')) with check (privado.srv_edita(empresa_id, 'capital'));
-- Borrar (por ejemplo, si la empresa retira su consentimiento): el equipo o el dueño
create policy neg_diagnosticos_delete on public.neg_diagnosticos for delete to authenticated
  using ((select privado.es_equipo()) or privado.srv_rol(empresa_id, 'capital') = 'dueno');
