-- Módulo Tablero de Margen y Caja (App 2). Todo lo de este módulo lleva el prefijo tmc_.
--
-- Usa la ficha por empresa de la base común (empresas, miembros_empresa, equipo) y las mismas reglas:
--   * RLS activo en todas las tablas; la clave pública (anon) no tiene ningún permiso.
--   * El equipo de la consultora ve y edita todas las empresas.
--   * Un usuario del cliente ve solo su empresa; los roles 'dueno' y 'editor' cargan datos y
--     registran compromisos de pago; 'lector' solo mira.
--   * La línea base y las metas las fija solo el equipo: son la evidencia del programa.

-- ---------------------------------------------------------------------------
-- Permisos por empresa
-- ---------------------------------------------------------------------------
create or replace function privado.tmc_ve(p_empresa uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select privado.es_equipo() or privado.es_miembro(p_empresa);
$$;

create or replace function privado.tmc_edita(p_empresa uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select privado.es_equipo() or exists (
    select 1 from public.miembros_empresa m
    where m.empresa_id = p_empresa and m.user_id = auth.uid() and m.rol in ('dueno', 'editor')
  );
$$;

grant execute on function privado.tmc_ve(uuid), privado.tmc_edita(uuid) to authenticated;
revoke execute on function privado.tmc_ve(uuid), privado.tmc_edita(uuid) from anon, public;

-- ---------------------------------------------------------------------------
-- Tablero por empresa: supuestos, mapeos de columnas y correos para alertas
-- ---------------------------------------------------------------------------
create table public.tmc_tableros (
  empresa_id uuid primary key references public.empresas (id) on delete cascade,
  supuestos jsonb not null default '{}'::jsonb,
  -- Mapeo de columnas de la última carga de cada tipo, para reusarlo
  mapeos jsonb not null default '{}'::jsonb,
  correos_alerta text[] not null default '{}',
  es_ejemplo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger tmc_tableros_updated_at before update on public.tmc_tableros
  for each row execute function privado.tocar_updated_at();

-- Línea base (foto del mes 0) y metas del programa: solo el equipo
create table public.tmc_linea_base (
  empresa_id uuid primary key references public.tmc_tableros (empresa_id) on delete cascade,
  periodo text check (periodo ~ '^\d{4}-\d{2}$'),
  indicadores jsonb,
  metas jsonb not null default '{}'::jsonb,
  fijada_por uuid references auth.users (id),
  fijada_at timestamptz,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Cargas de archivos. Las filas llegan en partes a una carga 'pendiente'; al confirmarla
-- reemplaza los datos anteriores del mismo tipo y período en una sola transacción.
-- ---------------------------------------------------------------------------
create table public.tmc_cargas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.tmc_tableros (empresa_id) on delete cascade,
  tipo text not null check (tipo in ('ventas', 'cobros', 'pagos', 'banco', 'sii_ventas', 'sii_compras')),
  archivo text not null,
  filas integer not null default 0,
  desde date,
  hasta date,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'confirmada')),
  user_id uuid references auth.users (id),
  created_at timestamptz not null default now(),
  confirmada_at timestamptz
);
create index on public.tmc_cargas (empresa_id, created_at desc);

create table public.tmc_ventas (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.tmc_tableros (empresa_id) on delete cascade,
  carga_id uuid not null references public.tmc_cargas (id) on delete cascade,
  fecha date not null,
  documento text not null,
  cliente_codigo text not null,
  cliente_nombre text not null,
  producto text not null,
  ruta text,
  vendedor text,
  cantidad numeric not null default 0,
  venta_neta bigint not null,
  costo bigint not null,
  descuento bigint not null default 0
);
create index on public.tmc_ventas (empresa_id, fecha);
create index on public.tmc_ventas (carga_id);

create table public.tmc_cobros (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.tmc_tableros (empresa_id) on delete cascade,
  carga_id uuid not null references public.tmc_cargas (id) on delete cascade,
  documento text not null,
  cliente_codigo text not null,
  cliente_nombre text not null,
  emision date not null,
  vencimiento date not null,
  monto bigint not null,
  saldo bigint not null,
  fecha_pago date
);
create index on public.tmc_cobros (empresa_id, documento);
create index on public.tmc_cobros (carga_id);

create table public.tmc_pagos (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.tmc_tableros (empresa_id) on delete cascade,
  carga_id uuid not null references public.tmc_cargas (id) on delete cascade,
  documento text not null,
  proveedor text not null,
  emision date,
  vencimiento date not null,
  saldo bigint not null
);
create index on public.tmc_pagos (empresa_id);
create index on public.tmc_pagos (carga_id);

create table public.tmc_banco (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.tmc_tableros (empresa_id) on delete cascade,
  carga_id uuid not null references public.tmc_cargas (id) on delete cascade,
  fecha date not null,
  descripcion text not null default '',
  monto bigint not null,
  saldo bigint,
  cuenta text
);
create index on public.tmc_banco (empresa_id, fecha);
create index on public.tmc_banco (carga_id);

create table public.tmc_sii (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.tmc_tableros (empresa_id) on delete cascade,
  carga_id uuid not null references public.tmc_cargas (id) on delete cascade,
  libro text not null check (libro in ('ventas', 'compras')),
  tipo_doc smallint not null,
  folio text not null,
  rut text not null default '',
  razon_social text not null default '',
  fecha date not null,
  exento bigint not null default 0,
  neto bigint not null,
  iva bigint not null default 0,
  total bigint not null
);
create index on public.tmc_sii (empresa_id, libro, fecha);
create index on public.tmc_sii (carga_id);

-- Compromisos de pago registrados por cobranza
create table public.tmc_compromisos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.tmc_tableros (empresa_id) on delete cascade,
  cliente_codigo text not null,
  cliente_nombre text not null,
  monto bigint not null check (monto > 0),
  fecha date not null,
  nota text check (char_length(nota) <= 500),
  cumplido boolean,
  user_id uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create index on public.tmc_compromisos (empresa_id, fecha);

-- Alertas ya avisadas (para no repetirlas). Las escribe solo el proceso semanal (service role).
create table public.tmc_alertas (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.tmc_tableros (empresa_id) on delete cascade,
  clave text not null,
  tipo text not null,
  titulo text not null,
  detalle text,
  monto bigint,
  enviada_at timestamptz,
  created_at timestamptz not null default now(),
  unique (empresa_id, clave)
);

-- Registro de cambios (control): cargas, supuestos, línea base, compromisos
create table public.tmc_registro (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.tmc_tableros (empresa_id) on delete cascade,
  user_id uuid references auth.users (id),
  accion text not null,
  detalle jsonb,
  created_at timestamptz not null default now()
);
create index on public.tmc_registro (empresa_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Permisos: nada para anon; authenticated pasa por RLS y por permisos de columna
-- ---------------------------------------------------------------------------
revoke all on public.tmc_tableros, public.tmc_linea_base, public.tmc_cargas, public.tmc_ventas, public.tmc_cobros,
  public.tmc_pagos, public.tmc_banco, public.tmc_sii, public.tmc_compromisos, public.tmc_alertas, public.tmc_registro
  from anon, authenticated;

grant select on public.tmc_tableros, public.tmc_linea_base, public.tmc_cargas, public.tmc_ventas, public.tmc_cobros,
  public.tmc_pagos, public.tmc_banco, public.tmc_sii, public.tmc_compromisos, public.tmc_alertas, public.tmc_registro
  to authenticated;
grant insert (empresa_id, supuestos, correos_alerta, es_ejemplo) on public.tmc_tableros to authenticated;
grant update (supuestos, mapeos, correos_alerta) on public.tmc_tableros to authenticated;
grant insert (empresa_id, periodo, indicadores, metas, fijada_por, fijada_at) on public.tmc_linea_base to authenticated;
grant update (periodo, indicadores, metas, fijada_por, fijada_at, updated_at) on public.tmc_linea_base to authenticated;
grant insert (empresa_id, tipo, archivo, user_id) on public.tmc_cargas to authenticated;
grant delete on public.tmc_cargas to authenticated;
grant insert, delete on public.tmc_ventas, public.tmc_cobros, public.tmc_pagos, public.tmc_banco, public.tmc_sii to authenticated;
grant insert (empresa_id, cliente_codigo, cliente_nombre, monto, fecha, nota, user_id) on public.tmc_compromisos to authenticated;
grant update (cumplido) on public.tmc_compromisos to authenticated;
grant delete on public.tmc_compromisos to authenticated;
grant insert (empresa_id, user_id, accion, detalle) on public.tmc_registro to authenticated;

alter table public.tmc_tableros enable row level security;
alter table public.tmc_linea_base enable row level security;
alter table public.tmc_cargas enable row level security;
alter table public.tmc_ventas enable row level security;
alter table public.tmc_cobros enable row level security;
alter table public.tmc_pagos enable row level security;
alter table public.tmc_banco enable row level security;
alter table public.tmc_sii enable row level security;
alter table public.tmc_compromisos enable row level security;
alter table public.tmc_alertas enable row level security;
alter table public.tmc_registro enable row level security;

-- Tablero: lo ven el equipo y los miembros; lo activa solo el equipo; supuestos y mapeos los editan equipo, dueño y editor
create policy tmc_tableros_select on public.tmc_tableros for select to authenticated using (privado.tmc_ve(empresa_id));
create policy tmc_tableros_insert on public.tmc_tableros for insert to authenticated with check ((select privado.es_equipo()));
create policy tmc_tableros_update on public.tmc_tableros for update to authenticated
  using (privado.tmc_edita(empresa_id)) with check (privado.tmc_edita(empresa_id));

-- Línea base y metas: todos los que ven el tablero la leen; solo el equipo la fija
create policy tmc_linea_base_select on public.tmc_linea_base for select to authenticated using (privado.tmc_ve(empresa_id));
create policy tmc_linea_base_insert on public.tmc_linea_base for insert to authenticated with check ((select privado.es_equipo()));
create policy tmc_linea_base_update on public.tmc_linea_base for update to authenticated
  using ((select privado.es_equipo())) with check ((select privado.es_equipo()));

-- Cargas: las crea quien edita, a su propio nombre y siempre como pendiente
create policy tmc_cargas_select on public.tmc_cargas for select to authenticated using (privado.tmc_ve(empresa_id));
create policy tmc_cargas_insert on public.tmc_cargas for insert to authenticated
  with check (privado.tmc_edita(empresa_id) and user_id = (select auth.uid()));
create policy tmc_cargas_delete on public.tmc_cargas for delete to authenticated using (privado.tmc_edita(empresa_id));

-- Filas de datos: se leen si se ve la empresa; se insertan solo en una carga pendiente de la misma empresa
do $$
declare t text;
begin
  foreach t in array array['tmc_ventas', 'tmc_cobros', 'tmc_pagos', 'tmc_banco', 'tmc_sii'] loop
    execute format('create policy %1$s_select on public.%1$s for select to authenticated using (privado.tmc_ve(empresa_id))', t);
    execute format($p$create policy %1$s_insert on public.%1$s for insert to authenticated with check (
      privado.tmc_edita(empresa_id) and exists (
        select 1 from public.tmc_cargas c
        where c.id = carga_id and c.empresa_id = %1$s.empresa_id and c.estado = 'pendiente'
      ))$p$, t);
    execute format('create policy %1$s_delete on public.%1$s for delete to authenticated using (privado.tmc_edita(empresa_id))', t);
  end loop;
end $$;

-- Compromisos de pago
create policy tmc_compromisos_select on public.tmc_compromisos for select to authenticated using (privado.tmc_ve(empresa_id));
create policy tmc_compromisos_insert on public.tmc_compromisos for insert to authenticated
  with check (privado.tmc_edita(empresa_id) and user_id = (select auth.uid()));
create policy tmc_compromisos_update on public.tmc_compromisos for update to authenticated
  using (privado.tmc_edita(empresa_id)) with check (privado.tmc_edita(empresa_id));
create policy tmc_compromisos_delete on public.tmc_compromisos for delete to authenticated using (privado.tmc_edita(empresa_id));

-- Alertas: solo lectura
create policy tmc_alertas_select on public.tmc_alertas for select to authenticated using (privado.tmc_ve(empresa_id));

-- Registro: se lee si se ve la empresa; se escribe a nombre propio
create policy tmc_registro_select on public.tmc_registro for select to authenticated using (privado.tmc_ve(empresa_id));
create policy tmc_registro_insert on public.tmc_registro for insert to authenticated
  with check (privado.tmc_edita(empresa_id) and user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Confirmar una carga: reemplaza los datos anteriores y la deja visible.
-- SECURITY INVOKER: corre con los permisos de quien la llama, así que las políticas aplican.
-- ---------------------------------------------------------------------------
create or replace function public.tmc_confirmar_carga(p_carga uuid)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  c public.tmc_cargas%rowtype;
  n integer;
begin
  select * into c from public.tmc_cargas where id = p_carga for update;
  if not found then raise exception 'carga no encontrada'; end if;
  if c.estado <> 'pendiente' then raise exception 'la carga ya fue confirmada'; end if;
  if not privado.tmc_edita(c.empresa_id) then raise exception 'sin permiso para cargar datos'; end if;

  if c.tipo = 'ventas' then
    select count(*), min(fecha), max(fecha) into n, c.desde, c.hasta from public.tmc_ventas where carga_id = c.id;
    delete from public.tmc_ventas v where v.empresa_id = c.empresa_id and v.carga_id <> c.id
      and v.fecha between c.desde and c.hasta;
  elsif c.tipo = 'banco' then
    select count(*), min(fecha), max(fecha) into n, c.desde, c.hasta from public.tmc_banco where carga_id = c.id;
    delete from public.tmc_banco b where b.empresa_id = c.empresa_id and b.carga_id <> c.id
      and b.fecha between c.desde and c.hasta
      and coalesce(b.cuenta, '') in (select distinct coalesce(x.cuenta, '') from public.tmc_banco x where x.carga_id = c.id);
  elsif c.tipo in ('sii_ventas', 'sii_compras') then
    select count(*), min(fecha), max(fecha) into n, c.desde, c.hasta from public.tmc_sii where carga_id = c.id;
    delete from public.tmc_sii s where s.empresa_id = c.empresa_id and s.carga_id <> c.id
      and s.libro = case c.tipo when 'sii_ventas' then 'ventas' else 'compras' end
      and s.fecha between c.desde and c.hasta;
  elsif c.tipo = 'cobros' then
    -- Cada documento queda con su estado más reciente.
    select count(*), min(emision), max(emision) into n, c.desde, c.hasta from public.tmc_cobros where carga_id = c.id;
    delete from public.tmc_cobros o where o.empresa_id = c.empresa_id and o.carga_id <> c.id
      and o.documento in (select x.documento from public.tmc_cobros x where x.carga_id = c.id);
  elsif c.tipo = 'pagos' then
    -- Las cuentas por pagar son una foto: la nueva reemplaza a la anterior.
    select count(*), min(vencimiento), max(vencimiento) into n, c.desde, c.hasta from public.tmc_pagos where carga_id = c.id;
    delete from public.tmc_pagos p where p.empresa_id = c.empresa_id and p.carga_id <> c.id;
  end if;

  if n = 0 then raise exception 'la carga no tiene filas'; end if;

  update public.tmc_cargas set estado = 'confirmada', confirmada_at = now(), filas = n, desde = c.desde, hasta = c.hasta
  where id = c.id;
  -- Cargas confirmadas que quedaron sin filas, y pendientes abandonadas hace más de un día.
  delete from public.tmc_cargas k where k.empresa_id = c.empresa_id and k.id <> c.id and (
    (k.estado = 'pendiente' and k.created_at < now() - interval '1 day') or
    (k.estado = 'confirmada' and k.tipo = c.tipo
      and not exists (select 1 from public.tmc_ventas x where x.carga_id = k.id)
      and not exists (select 1 from public.tmc_cobros x where x.carga_id = k.id)
      and not exists (select 1 from public.tmc_pagos x where x.carga_id = k.id)
      and not exists (select 1 from public.tmc_banco x where x.carga_id = k.id)
      and not exists (select 1 from public.tmc_sii x where x.carga_id = k.id))
  );
  insert into public.tmc_registro (empresa_id, user_id, accion, detalle)
  values (c.empresa_id, auth.uid(), 'carga', jsonb_build_object('tipo', c.tipo, 'archivo', c.archivo, 'filas', n));
  return n;
end;
$$;
grant update (estado, confirmada_at, filas, desde, hasta) on public.tmc_cargas to authenticated;
create policy tmc_cargas_update on public.tmc_cargas for update to authenticated
  using (privado.tmc_edita(empresa_id)) with check (privado.tmc_edita(empresa_id));
revoke execute on function public.tmc_confirmar_carga(uuid) from public, anon;
grant execute on function public.tmc_confirmar_carga(uuid) to authenticated;

-- Usuarios con acceso a una empresa, con su correo: solo para el equipo
create or replace function public.tmc_miembros(p_empresa uuid)
returns table (user_id uuid, correo text, rol text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.es_equipo() then return; end if;
  return query
    select m.user_id, u.email::text, m.rol, m.created_at
    from public.miembros_empresa m join auth.users u on u.id = m.user_id
    where m.empresa_id = p_empresa
    order by m.created_at;
end;
$$;
revoke execute on function public.tmc_miembros(uuid) from public, anon;
grant execute on function public.tmc_miembros(uuid) to authenticated;

-- Buscar un usuario por correo (para dar acceso a uno que ya existe): solo el servidor
create or replace function public.tmc_usuario_por_correo(p_correo text)
returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  return (select u.id from auth.users u where lower(u.email) = lower(p_correo) limit 1);
end;
$$;
revoke execute on function public.tmc_usuario_por_correo(text) from public, anon, authenticated;
grant execute on function public.tmc_usuario_por_correo(text) to service_role;
