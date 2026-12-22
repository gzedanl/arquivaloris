-- Dos servicios más para clientes: el Índice de solvencia y la Negociación de capital.
-- El simulador de Negociación de capital calcula en pantalla y no guarda nada, por eso no tiene tablas.
insert into public.srv_catalogo (id, nombre) values
  ('solvencia', 'Índice de solvencia'),
  ('capital', 'Negociación de capital');

-- Los pesos, tramos y textos del índice viven aquí y no en el repositorio, porque el repositorio es público.
-- Cada cambio es una versión nueva: una evaluación conserva la versión con que se calculó.
create table public.sol_modelos (
  version integer generated always as identity primary key,
  contenido jsonb not null check (jsonb_typeof(contenido) = 'object' and octet_length(contenido::text) <= 200000),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

-- Solo se guardan las cifras: el puntaje se calcula al mostrarlo, con el modelo de la evaluación.
create table public.sol_evaluaciones (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  -- Fecha del balance
  corte date not null,
  modelo integer not null references public.sol_modelos (version),
  moneda text not null check (length(moneda) between 1 and 20),
  cifras jsonb not null check (jsonb_typeof(cifras) = 'object' and octet_length(cifras::text) <= 2000),
  consentimiento_version text not null check (length(consentimiento_version) between 1 and 50),
  consentimiento_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Un balance por fecha: si hay un error, se corrige el mismo
  unique (empresa_id, corte)
);
create trigger sol_evaluaciones_updated_at before update on public.sol_evaluaciones
  for each row execute function privado.tocar_updated_at();

create or replace function privado.sol_ve_modelo()
returns boolean language sql stable security definer set search_path = '' as $$
  select privado.es_equipo() or exists (
    select 1 from public.srv_accesos a
    join public.srv_servicios_empresa s on s.empresa_id = a.empresa_id and s.servicio = a.servicio
    where a.user_id = auth.uid() and a.servicio = 'solvencia' and s.estado = 'activo'
  );
$$;
revoke execute on function privado.sol_ve_modelo() from public, anon;
grant execute on function privado.sol_ve_modelo() to authenticated;

revoke all on public.sol_modelos, public.sol_evaluaciones from anon, authenticated;
grant select on public.sol_modelos, public.sol_evaluaciones to authenticated;
grant insert (contenido) on public.sol_modelos to authenticated;
grant insert (empresa_id, corte, modelo, moneda, cifras, consentimiento_version) on public.sol_evaluaciones to authenticated;
grant update (corte, moneda, cifras) on public.sol_evaluaciones to authenticated;
grant delete on public.sol_evaluaciones to authenticated;

alter table public.sol_modelos enable row level security;
alter table public.sol_evaluaciones enable row level security;

create policy sol_modelos_select on public.sol_modelos for select to authenticated using ((select privado.sol_ve_modelo()));
create policy sol_modelos_insert on public.sol_modelos for insert to authenticated with check ((select privado.es_equipo()));

create policy sol_evaluaciones_select on public.sol_evaluaciones for select to authenticated using (privado.srv_ve(empresa_id, 'solvencia'));
create policy sol_evaluaciones_insert on public.sol_evaluaciones for insert to authenticated with check (privado.srv_edita(empresa_id, 'solvencia'));
create policy sol_evaluaciones_update on public.sol_evaluaciones for update to authenticated
  using (privado.srv_edita(empresa_id, 'solvencia')) with check (privado.srv_edita(empresa_id, 'solvencia'));
-- Borrar (por ejemplo, si la empresa retira su consentimiento): el equipo o el dueño
create policy sol_evaluaciones_delete on public.sol_evaluaciones for delete to authenticated
  using ((select privado.es_equipo()) or privado.srv_rol(empresa_id, 'solvencia') = 'dueno');
