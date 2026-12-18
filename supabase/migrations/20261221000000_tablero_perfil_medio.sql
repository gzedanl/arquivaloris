-- Tablero: perfil "medio" (Tablero de margen y audiencia para un medio de comunicación).
--
-- Solo agrega: una columna con valor por defecto en tmc_tableros, dos columnas nulas en tmc_ventas y
-- dos tablas nuevas. Los tableros existentes quedan con perfil 'distribuidora' y sus datos no cambian.
-- Además (aprobado aparte): amplía el check de tmc_cargas.tipo con 'costos' y 'audiencia' y reemplaza
-- tmc_confirmar_carga con las mismas reglas de siempre más las de las dos cargas nuevas.

-- ---------------------------------------------------------------------------
-- Perfil del tablero: lo fija el equipo al activarlo y solo el equipo lo cambia
-- ---------------------------------------------------------------------------
alter table public.tmc_tableros
  add column perfil text not null default 'distribuidora' check (perfil in ('distribuidora', 'medio'));

-- El alta del tablero ya es solo del equipo (política tmc_tableros_insert). No se concede update (perfil):
-- la política de update deja editar al dueño y al editor.
grant insert (perfil) on public.tmc_tableros to authenticated;

create or replace function public.tmc_cambiar_perfil(p_empresa uuid, p_perfil text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not privado.es_equipo() then raise exception 'solo el equipo cambia el perfil del tablero'; end if;
  if p_perfil not in ('distribuidora', 'medio') then raise exception 'perfil no válido'; end if;
  update public.tmc_tableros set perfil = p_perfil where empresa_id = p_empresa;
  if not found then raise exception 'tablero no encontrado'; end if;
  insert into public.tmc_registro (empresa_id, user_id, accion, detalle)
  values (p_empresa, auth.uid(), 'perfil', jsonb_build_object('perfil', p_perfil));
end;
$$;
revoke execute on function public.tmc_cambiar_perfil(uuid, text) from public, anon;
grant execute on function public.tmc_cambiar_perfil(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Ventas: soporte y tipo de cliente tal como vienen en el archivo (opcionales)
-- ---------------------------------------------------------------------------
alter table public.tmc_ventas
  add column soporte text check (char_length(soporte) <= 80),
  add column tipo_cliente text check (char_length(tipo_cliente) <= 80);

-- ---------------------------------------------------------------------------
-- Costos por mes y línea de negocio. soporte nulo = costo compartido.
-- ---------------------------------------------------------------------------
create table public.tmc_costos (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.tmc_tableros (empresa_id) on delete cascade,
  carga_id uuid not null references public.tmc_cargas (id) on delete cascade,
  fecha date not null check (extract(day from fecha) = 1),
  soporte text,
  concepto text not null default '',
  monto bigint not null,
  centro text
);
create index on public.tmc_costos (empresa_id, fecha);
create index on public.tmc_costos (carga_id);

-- ---------------------------------------------------------------------------
-- Audiencia por fecha, soporte y métrica
-- ---------------------------------------------------------------------------
create table public.tmc_audiencia (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.tmc_tableros (empresa_id) on delete cascade,
  carga_id uuid not null references public.tmc_cargas (id) on delete cascade,
  fecha date not null,
  soporte text not null check (soporte in ('portal', 'radio', 'tv_cable', 'otro')),
  metrica text not null check (metrica in ('visitas', 'usuarios', 'paginas_vistas', 'oyentes', 'rating', 'puntos_audiencia')),
  valor numeric not null check (valor >= 0),
  fuente text
);
create index on public.tmc_audiencia (empresa_id, fecha);
create index on public.tmc_audiencia (carga_id);

-- Mismos permisos que las demás tablas de datos: nada para anon; se leen si se ve la empresa; se insertan
-- solo en una carga pendiente de la misma empresa; se borran si se edita.
revoke all on public.tmc_costos, public.tmc_audiencia from anon, authenticated;
grant select, insert, delete on public.tmc_costos, public.tmc_audiencia to authenticated;
alter table public.tmc_costos enable row level security;
alter table public.tmc_audiencia enable row level security;

do $$
declare t text;
begin
  foreach t in array array['tmc_costos', 'tmc_audiencia'] loop
    execute format('create policy %1$s_select on public.%1$s for select to authenticated using (privado.tmc_ve(empresa_id))', t);
    execute format($p$create policy %1$s_insert on public.%1$s for insert to authenticated with check (
      privado.tmc_edita(empresa_id) and exists (
        select 1 from public.tmc_cargas c
        where c.id = carga_id and c.empresa_id = %1$s.empresa_id and c.estado = 'pendiente'
      ))$p$, t);
    execute format('create policy %1$s_delete on public.%1$s for delete to authenticated using (privado.tmc_edita(empresa_id))', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Tipos de carga: se agregan 'costos' y 'audiencia' (no se quita ninguno)
-- ---------------------------------------------------------------------------
alter table public.tmc_cargas drop constraint tmc_cargas_tipo_check;
alter table public.tmc_cargas add constraint tmc_cargas_tipo_check
  check (tipo in ('ventas', 'cobros', 'pagos', 'banco', 'sii_ventas', 'sii_compras', 'costos', 'audiencia'));

-- ---------------------------------------------------------------------------
-- Confirmar una carga: las mismas reglas de 20261214000000_tablero_margen_caja.sql, más
--   * costos: reemplaza todos los costos de los meses que trae el archivo;
--   * audiencia: reemplaza el mismo período para los soportes y métricas que trae el archivo.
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
  elsif c.tipo = 'costos' then
    -- Los costos de un mes llegan completos: la nueva carga reemplaza los meses que trae.
    select count(*), min(fecha), max(fecha) into n, c.desde, c.hasta from public.tmc_costos where carga_id = c.id;
    delete from public.tmc_costos k where k.empresa_id = c.empresa_id and k.carga_id <> c.id
      and k.fecha in (select distinct x.fecha from public.tmc_costos x where x.carga_id = c.id);
  elsif c.tipo = 'audiencia' then
    -- Cada soporte y métrica se reemplaza en el período del archivo; los demás quedan.
    select count(*), min(fecha), max(fecha) into n, c.desde, c.hasta from public.tmc_audiencia where carga_id = c.id;
    delete from public.tmc_audiencia a where a.empresa_id = c.empresa_id and a.carga_id <> c.id
      and a.fecha between c.desde and c.hasta
      and (a.soporte, a.metrica) in (select distinct x.soporte, x.metrica from public.tmc_audiencia x where x.carga_id = c.id);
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
      and not exists (select 1 from public.tmc_sii x where x.carga_id = k.id)
      and not exists (select 1 from public.tmc_costos x where x.carga_id = k.id)
      and not exists (select 1 from public.tmc_audiencia x where x.carga_id = k.id))
  );
  insert into public.tmc_registro (empresa_id, user_id, accion, detalle)
  values (c.empresa_id, auth.uid(), 'carga', jsonb_build_object('tipo', c.tipo, 'archivo', c.archivo, 'filas', n));
  return n;
end;
$$;
revoke execute on function public.tmc_confirmar_carga(uuid) from public, anon;
grant execute on function public.tmc_confirmar_carga(uuid) to authenticated;
