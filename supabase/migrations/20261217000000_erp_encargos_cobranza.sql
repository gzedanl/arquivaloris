-- ERP de la consultora, fase 3: encargos (proyectos), hitos, horas y cobranza.
-- Adaptado de proyectos con horas, facturas y cuentas por cobrar de Vantra. La factura se emite en el SII
-- (aquí se registra su folio); el fee de éxito se calcula con lo cerrado en la ronda de la Sala.

-- ---------------------------------------------------------------------------
-- Encargos: un trabajo contratado por una empresa (normalmente, una propuesta aceptada)
-- ---------------------------------------------------------------------------
create table public.erp_encargos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete restrict,
  propuesta_id uuid unique references public.erp_propuestas (id) on delete set null,
  sala_id uuid references public.salas (id) on delete set null,
  nombre text not null check (length(nombre) between 1 and 300),
  servicio text,
  estado text not null default 'activo' check (estado in ('activo', 'pausado', 'terminado')),
  inicio date not null default (now() at time zone 'America/Santiago')::date,
  fin date,
  responsable_id uuid references public.equipo (user_id) on delete set null,
  horas_presupuestadas numeric(8, 1) check (horas_presupuestadas is null or horas_presupuestadas >= 0),
  -- Fee de éxito pactado (de la propuesta); se cobra sobre lo cerrado en la sala
  fee_exito_pct numeric(5, 2) check (fee_exito_pct is null or fee_exito_pct between 0 and 100),
  notas text,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.erp_encargos (empresa_id);
create trigger erp_encargos_updated_at before update on public.erp_encargos
  for each row execute function privado.tocar_updated_at();

create table public.erp_hitos (
  id uuid primary key default gen_random_uuid(),
  encargo_id uuid not null references public.erp_encargos (id) on delete cascade,
  nombre text not null check (length(nombre) between 1 and 300),
  fecha date,
  hecho_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.erp_hitos (encargo_id);

-- Horas: cada integrante registra las suyas
create table public.erp_horas (
  id uuid primary key default gen_random_uuid(),
  encargo_id uuid not null references public.erp_encargos (id) on delete cascade,
  user_id uuid not null references public.equipo (user_id) on delete restrict default auth.uid(),
  fecha date not null,
  horas numeric(5, 2) not null check (horas > 0 and horas <= 24),
  descripcion text check (length(descripcion) <= 1000),
  created_at timestamptz not null default now()
);
create index on public.erp_horas (encargo_id, fecha);

-- ---------------------------------------------------------------------------
-- Cobros (cuentas por cobrar). Montos netos; la factura se emite en el SII y aquí se anota el folio.
-- ---------------------------------------------------------------------------
create table public.erp_cobros (
  id uuid primary key default gen_random_uuid(),
  encargo_id uuid not null references public.erp_encargos (id) on delete cascade,
  concepto text not null check (length(concepto) between 1 and 300),
  origen text not null default 'otro' check (origen in ('unico', 'mensual', 'exito', 'otro')),
  moneda text not null default 'UF' check (moneda in ('UF', 'CLP', 'USD')),
  monto numeric(18, 2) not null check (monto >= 0),
  vence date not null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'facturado', 'pagado', 'anulado')),
  folio_sii text check (length(folio_sii) <= 30),
  facturado_el date,
  pagado_el date,
  -- Fee de éxito: base (lo cerrado en la sala) y % con que se calculó
  base_exito numeric(18, 2),
  pct_exito numeric(5, 2),
  notas text check (length(notas) <= 1000),
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (estado <> 'facturado' or folio_sii is not null),
  check (estado <> 'pagado' or pagado_el is not null)
);
create index on public.erp_cobros (encargo_id);
create index on public.erp_cobros (estado, vence);
create trigger erp_cobros_updated_at before update on public.erp_cobros
  for each row execute function privado.tocar_updated_at();

-- Un cobro facturado o pagado no cambia de monto ni de concepto (para eso se anula y se crea otro)
create or replace function privado.erp_cobro_reglas()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.estado in ('facturado', 'pagado') and (
    new.monto is distinct from old.monto or new.moneda is distinct from old.moneda or new.concepto is distinct from old.concepto
  ) then
    raise exception 'El cobro ya fue facturado: anúlalo y crea otro';
  end if;
  if old.estado = 'anulado' and new.estado <> 'anulado' then
    raise exception 'El cobro está anulado';
  end if;
  return new;
end;
$$;
create trigger erp_cobro_reglas before update on public.erp_cobros
  for each row execute function privado.erp_cobro_reglas();

-- ---------------------------------------------------------------------------
-- Permisos: solo el equipo
-- ---------------------------------------------------------------------------
revoke all on public.erp_encargos, public.erp_hitos, public.erp_horas, public.erp_cobros from anon, authenticated;
grant select, delete on public.erp_encargos, public.erp_hitos, public.erp_horas, public.erp_cobros to authenticated;
grant insert (empresa_id, propuesta_id, sala_id, nombre, servicio, estado, inicio, fin, responsable_id, horas_presupuestadas, fee_exito_pct, notas),
  update (sala_id, nombre, servicio, estado, inicio, fin, responsable_id, horas_presupuestadas, fee_exito_pct, notas)
  on public.erp_encargos to authenticated;
grant insert (encargo_id, nombre, fecha), update (nombre, fecha, hecho_at) on public.erp_hitos to authenticated;
grant insert (encargo_id, fecha, horas, descripcion), update (fecha, horas, descripcion) on public.erp_horas to authenticated;
grant insert (encargo_id, concepto, origen, moneda, monto, vence, base_exito, pct_exito, notas),
  update (concepto, moneda, monto, vence, estado, folio_sii, facturado_el, pagado_el, notas)
  on public.erp_cobros to authenticated;

alter table public.erp_encargos enable row level security;
alter table public.erp_hitos enable row level security;
alter table public.erp_horas enable row level security;
alter table public.erp_cobros enable row level security;

create policy erp_encargos_equipo on public.erp_encargos for all to authenticated
  using ((select privado.es_equipo())) with check ((select privado.es_equipo()));
create policy erp_hitos_equipo on public.erp_hitos for all to authenticated
  using ((select privado.es_equipo())) with check ((select privado.es_equipo()));
create policy erp_cobros_equipo on public.erp_cobros for all to authenticated
  using ((select privado.es_equipo())) with check ((select privado.es_equipo()));
-- Horas: todo el equipo las ve; cada uno registra, corrige y borra solo las suyas
create policy erp_horas_select on public.erp_horas for select to authenticated using ((select privado.es_equipo()));
create policy erp_horas_insert on public.erp_horas for insert to authenticated
  with check ((select privado.es_equipo()) and user_id = (select auth.uid()));
create policy erp_horas_update on public.erp_horas for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy erp_horas_delete on public.erp_horas for delete to authenticated using (user_id = (select auth.uid()));
-- Solo se borran cobros pendientes (los demás se anulan)
create policy erp_cobros_borrar on public.erp_cobros as restrictive for delete to authenticated using (estado = 'pendiente');
