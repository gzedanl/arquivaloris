-- ERP de la consultora, fase 2: propuestas comerciales.
-- Adaptado de las cotizaciones de Vantra (cotizador de consultoría, link interactivo con aceptación en línea),
-- con las modalidades de cobro de Arquivaloris: pago único, mensualidad (retainer) y fee de éxito.

-- ---------------------------------------------------------------------------
-- Parámetros del cotizador (una sola fila, la edita un administrador)
-- ---------------------------------------------------------------------------
create table public.erp_config (
  id smallint primary key default 1 check (id = 1),
  config jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users (id),
  updated_at timestamptz not null default now()
);
insert into public.erp_config (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Propuestas
-- ---------------------------------------------------------------------------
create table public.erp_propuestas (
  id uuid primary key default gen_random_uuid(),
  numero integer generated always as identity,
  empresa_id uuid not null references public.empresas (id) on delete restrict,
  contacto_id uuid references public.contactos (id) on delete set null,
  titulo text not null check (length(titulo) between 1 and 300),
  servicio text,
  estado text not null default 'borrador' check (estado in ('borrador', 'enviada', 'aceptada', 'rechazada')),
  alcance text,
  condiciones text,
  valida_hasta date,
  -- Datos del cotizador con que se armó (referencia interna, el cliente no los ve)
  cotizador jsonb,
  -- Enlace público: se guarda solo el hash del token
  token_hash text,
  enviada_at timestamptz,
  vista_at timestamptz,
  respondida_at timestamptz,
  aceptada_nombre text,
  aceptada_rut text,
  aceptada_cargo text,
  aceptada_ip text,
  motivo_rechazo text,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.erp_propuestas (empresa_id);
create index on public.erp_propuestas (estado);
create trigger erp_propuestas_updated_at before update on public.erp_propuestas
  for each row execute function privado.tocar_updated_at();

create table public.erp_propuesta_items (
  id uuid primary key default gen_random_uuid(),
  propuesta_id uuid not null references public.erp_propuestas (id) on delete cascade,
  orden smallint not null default 0,
  descripcion text not null check (length(descripcion) between 1 and 500),
  modalidad text not null check (modalidad in ('unico', 'mensual', 'exito')),
  -- unico: monto total; mensual: monto por mes. En UF, netos de IVA.
  monto_uf numeric(12, 2) check (monto_uf is null or monto_uf >= 0),
  meses smallint check (meses is null or meses between 1 and 60),
  -- exito: % sobre el capital levantado
  pct_exito numeric(5, 2) check (pct_exito is null or pct_exito between 0 and 100),
  check (
    (modalidad = 'unico' and monto_uf is not null)
    or (modalidad = 'mensual' and monto_uf is not null and meses is not null)
    or (modalidad = 'exito' and pct_exito is not null)
  )
);
create index on public.erp_propuesta_items (propuesta_id, orden);

-- Una propuesta enviada o respondida no se cambia: lo que vio el cliente es lo que aceptó.
create or replace function privado.erp_items_solo_borrador()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_estado text;
begin
  select estado into v_estado from public.erp_propuestas
  where id = coalesce(new.propuesta_id, old.propuesta_id);
  -- Sin fila: la propuesta se está borrando (cascada), lo que solo se permite en borrador.
  if found and v_estado <> 'borrador' then
    raise exception 'La propuesta ya fue enviada: crea una nueva versión para cambiarla';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger erp_items_solo_borrador before insert or update or delete on public.erp_propuesta_items
  for each row execute function privado.erp_items_solo_borrador();

create or replace function privado.erp_propuesta_reglas()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.estado <> 'borrador' and (
    new.titulo is distinct from old.titulo or new.alcance is distinct from old.alcance
    or new.condiciones is distinct from old.condiciones or new.empresa_id is distinct from old.empresa_id
    or new.servicio is distinct from old.servicio
  ) then
    raise exception 'La propuesta ya fue enviada: crea una nueva versión para cambiarla';
  end if;
  if old.estado in ('aceptada', 'rechazada') and new.estado <> old.estado then
    raise exception 'La propuesta ya fue respondida';
  end if;
  return new;
end;
$$;
create trigger erp_propuesta_reglas before update on public.erp_propuestas
  for each row execute function privado.erp_propuesta_reglas();

-- ---------------------------------------------------------------------------
-- Permisos: solo el equipo. El cliente ve y acepta su propuesta por el enlace público,
-- que el servidor atiende con la clave de servicio tras verificar el token.
-- ---------------------------------------------------------------------------
revoke all on public.erp_config, public.erp_propuestas, public.erp_propuesta_items from anon, authenticated;
grant select on public.erp_config to authenticated;
grant update (config, updated_by, updated_at) on public.erp_config to authenticated;
grant select, delete on public.erp_propuestas, public.erp_propuesta_items to authenticated;
grant insert (empresa_id, contacto_id, titulo, servicio, alcance, condiciones, valida_hasta, cotizador)
  on public.erp_propuestas to authenticated;
grant update (contacto_id, titulo, servicio, alcance, condiciones, valida_hasta, cotizador, estado, token_hash, enviada_at,
  respondida_at, motivo_rechazo)
  on public.erp_propuestas to authenticated;
grant insert (propuesta_id, orden, descripcion, modalidad, monto_uf, meses, pct_exito),
  update (orden, descripcion, modalidad, monto_uf, meses, pct_exito)
  on public.erp_propuesta_items to authenticated;

alter table public.erp_config enable row level security;
alter table public.erp_propuestas enable row level security;
alter table public.erp_propuesta_items enable row level security;

create policy erp_config_select on public.erp_config for select to authenticated using ((select privado.es_equipo()));
create policy erp_config_update on public.erp_config for update to authenticated
  using ((select privado.es_admin())) with check ((select privado.es_admin()));
create policy erp_propuestas_equipo on public.erp_propuestas for all to authenticated
  using ((select privado.es_equipo())) with check ((select privado.es_equipo()));
-- Solo se borran borradores
create policy erp_propuestas_borrar on public.erp_propuestas as restrictive for delete to authenticated
  using (estado = 'borrador');
create policy erp_items_equipo on public.erp_propuesta_items for all to authenticated
  using ((select privado.es_equipo())) with check ((select privado.es_equipo()));

-- ---------------------------------------------------------------------------
-- Respuesta del cliente desde el enlace público (solo la llama el servidor, con la clave de servicio)
-- ---------------------------------------------------------------------------
create or replace function public.erp_responder_propuesta(
  p_propuesta uuid,
  p_token_hash text,
  p_acepta boolean,
  p_nombre text,
  p_rut text,
  p_cargo text,
  p_motivo text,
  p_ip text
) returns text language plpgsql security invoker set search_path = '' as $$
declare
  v public.erp_propuestas%rowtype;
begin
  select * into v from public.erp_propuestas where id = p_propuesta for update;
  if not found or v.token_hash is null or v.token_hash <> p_token_hash then
    raise exception 'propuesta no encontrada';
  end if;
  if v.estado <> 'enviada' then
    return v.estado;
  end if;
  if v.valida_hasta is not null and v.valida_hasta < (now() at time zone 'America/Santiago')::date then
    raise exception 'propuesta vencida';
  end if;
  if p_acepta and (coalesce(trim(p_nombre), '') = '' or coalesce(trim(p_rut), '') = '') then
    raise exception 'faltan nombre y RUT';
  end if;

  update public.erp_propuestas set
    estado = case when p_acepta then 'aceptada' else 'rechazada' end,
    respondida_at = now(),
    aceptada_nombre = case when p_acepta then p_nombre end,
    aceptada_rut = case when p_acepta then p_rut end,
    aceptada_cargo = case when p_acepta then nullif(p_cargo, '') end,
    aceptada_ip = p_ip,
    motivo_rechazo = case when p_acepta then null else nullif(p_motivo, '') end
  where id = p_propuesta;

  insert into public.actividad_empresa (empresa_id, tipo, detalle)
  values (v.empresa_id, case when p_acepta then 'propuesta_aceptada' else 'propuesta_rechazada' end,
    jsonb_build_object('propuesta_id', v.id, 'numero', v.numero, 'nombre', p_nombre, 'motivo', p_motivo));

  if p_acepta then
    insert into public.actividad_empresa (empresa_id, tipo, detalle)
    select v.empresa_id, 'estado', jsonb_build_object('de', e.estado_comercial, 'a', 'cliente')
    from public.empresas e where e.id = v.empresa_id and e.estado_comercial <> 'cliente';
    update public.empresas set estado_comercial = 'cliente' where id = v.empresa_id;
  end if;
  return case when p_acepta then 'aceptada' else 'rechazada' end;
end;
$$;
revoke execute on function public.erp_responder_propuesta(uuid, text, boolean, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.erp_responder_propuesta(uuid, text, boolean, text, text, text, text, text) to service_role;
