-- ERP: supuestos. Escenarios de un proyecto con ingresos, gastos y repartos proyectados.
-- Son solo proyecciones: no crean cobros, pagos ni liquidaciones.

create table public.erp_supuestos (
  id uuid primary key default gen_random_uuid(),
  -- El proyecto es un encargo del ERP o, si todavía no existe, solo un nombre.
  encargo_id uuid references public.erp_encargos (id) on delete cascade,
  proyecto text check (length(proyecto) between 1 and 300),
  nombre text not null check (length(nombre) between 1 and 200),
  -- Forma y límites: datosSupuestoSchema en src/lib/erp/supuestos.ts
  datos jsonb not null check (jsonb_typeof(datos) = 'object' and pg_column_size(datos) < 200000),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((encargo_id is null) = (proyecto is not null))
);
create index on public.erp_supuestos (encargo_id);
create trigger erp_supuestos_updated_at before update on public.erp_supuestos
  for each row execute function privado.tocar_updated_at();

revoke all on public.erp_supuestos from anon, authenticated;
grant select, delete on public.erp_supuestos to authenticated;
grant insert (encargo_id, proyecto, nombre, datos) on public.erp_supuestos to authenticated;
grant update (encargo_id, proyecto, nombre, datos) on public.erp_supuestos to authenticated;

alter table public.erp_supuestos enable row level security;
create policy erp_supuestos_admin on public.erp_supuestos for all to authenticated
  using ((select privado.es_admin())) with check ((select privado.es_admin()));
