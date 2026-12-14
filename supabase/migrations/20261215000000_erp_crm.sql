-- ERP de la consultora, fase 1: CRM (pipeline, tareas, citas y registro de interacciones).
-- Adaptado de los módulos de prospectos, tareas y citas de Vantra, pero sobre la ficha de empresa común
-- (empresas, contactos, actividad_empresa). Todo lo nuevo lleva el prefijo erp_ y solo lo ve el equipo.

-- ---------------------------------------------------------------------------
-- Ficha de empresa: datos comerciales para el pipeline
-- ---------------------------------------------------------------------------
alter table public.empresas
  add column responsable_id uuid references public.equipo (user_id) on delete set null,
  add column valor_estimado_uf numeric(12, 2) check (valor_estimado_uf is null or valor_estimado_uf >= 0),
  add column servicio_interes text,
  add column motivo_descarte text;
create index on public.empresas (estado_comercial);
create index on public.empresas (responsable_id);

-- El equipo puede crear empresas a mano (llegan por referido, evento, LinkedIn…, no solo por el diagnóstico)
grant insert (nombre, rut, rubro, origen, estado_comercial, notas, responsable_id, valor_estimado_uf, servicio_interes)
  on public.empresas to authenticated;
grant update (responsable_id, valor_estimado_uf, servicio_interes, motivo_descarte, rubro, origen)
  on public.empresas to authenticated;
create policy empresas_insert on public.empresas for insert to authenticated
  with check ((select privado.es_equipo()));

-- Contactos: el equipo los agrega, corrige y borra (siguen siendo invisibles para clientes)
grant insert (empresa_id, nombre, correo, telefono, cargo) on public.contactos to authenticated;
grant update (nombre, correo, telefono, cargo) on public.contactos to authenticated;
grant delete on public.contactos to authenticated;
create policy contactos_insert on public.contactos for insert to authenticated
  with check ((select privado.es_equipo()));
create policy contactos_update on public.contactos for update to authenticated
  using ((select privado.es_equipo())) with check ((select privado.es_equipo()));
create policy contactos_delete on public.contactos for delete to authenticated
  using ((select privado.es_equipo()));

-- ---------------------------------------------------------------------------
-- Tareas (seguimientos, llamadas, correos por hacer)
-- ---------------------------------------------------------------------------
create table public.erp_tareas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid references public.empresas (id) on delete cascade,
  titulo text not null check (length(titulo) between 1 and 300),
  detalle text,
  tipo text not null default 'seguimiento' check (tipo in ('seguimiento', 'llamada', 'correo', 'reunion', 'otro')),
  vence date not null,
  asignado_id uuid references public.equipo (user_id) on delete set null,
  hecha_at timestamptz,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.erp_tareas (vence) where hecha_at is null;
create index on public.erp_tareas (empresa_id);

-- ---------------------------------------------------------------------------
-- Citas (reuniones con prospectos y clientes)
-- ---------------------------------------------------------------------------
create table public.erp_citas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid references public.empresas (id) on delete cascade,
  titulo text not null check (length(titulo) between 1 and 300),
  inicio timestamptz not null,
  duracion_min integer not null default 45 check (duracion_min between 5 and 600),
  lugar text,
  notas text,
  estado text not null default 'agendada' check (estado in ('agendada', 'realizada', 'cancelada')),
  resultado text,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.erp_citas (inicio);
create index on public.erp_citas (empresa_id);

-- ---------------------------------------------------------------------------
-- Permisos: solo el equipo, ni clientes ni inversionistas
-- ---------------------------------------------------------------------------
revoke all on public.erp_tareas, public.erp_citas from anon, authenticated;
grant select, delete on public.erp_tareas, public.erp_citas to authenticated;
grant insert (empresa_id, titulo, detalle, tipo, vence, asignado_id) on public.erp_tareas to authenticated;
grant update (titulo, detalle, tipo, vence, asignado_id, hecha_at) on public.erp_tareas to authenticated;
grant insert (empresa_id, titulo, inicio, duracion_min, lugar, notas) on public.erp_citas to authenticated;
grant update (titulo, inicio, duracion_min, lugar, notas, estado, resultado) on public.erp_citas to authenticated;

alter table public.erp_tareas enable row level security;
alter table public.erp_citas enable row level security;

create policy erp_tareas_equipo on public.erp_tareas for all to authenticated
  using ((select privado.es_equipo())) with check ((select privado.es_equipo()));
create policy erp_citas_equipo on public.erp_citas for all to authenticated
  using ((select privado.es_equipo())) with check ((select privado.es_equipo()));
