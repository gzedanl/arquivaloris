-- Plataforma Arquivaloris: base común (ficha por empresa) + módulo Diagnóstico en línea.
--
-- Principios de seguridad (ver informe de seguridad de Vantra, 2 de diciembre):
--   * RLS activo en TODAS las tablas. El rol anon (clave pública) no tiene ningún permiso:
--     el cuestionario público escribe solo a través del servidor con la service role.
--   * Acceso por empresa desde el día uno: el equipo de la consultora ve todo; un usuario
--     cliente (Tablero, Sala) verá solo las empresas de las que es miembro.
--   * Las funciones auxiliares son SECURITY DEFINER con search_path fijo.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Esquema privado para funciones auxiliares (no expuesto por la API)
-- ---------------------------------------------------------------------------
create schema if not exists privado;
revoke all on schema privado from public;
grant usage on schema privado to authenticated;

-- ---------------------------------------------------------------------------
-- Equipo de la consultora (Guillermo, Fernando, AXIS)
-- ---------------------------------------------------------------------------
create table public.equipo (
  user_id uuid primary key references auth.users (id) on delete cascade,
  nombre text not null,
  correo text not null,
  rol text not null default 'consultor' check (rol in ('admin', 'consultor')),
  recibe_avisos boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function privado.es_equipo()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.equipo e where e.user_id = auth.uid());
$$;

create or replace function privado.es_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.equipo e where e.user_id = auth.uid() and e.rol = 'admin');
$$;

-- ---------------------------------------------------------------------------
-- Ficha por empresa (común a los tres módulos)
-- ---------------------------------------------------------------------------
create table public.empresas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  rut text,
  rubro text,
  tramo_ventas text,
  tramo_clientes text,
  sistema text,
  -- Estado comercial del prospecto
  estado_comercial text not null default 'nuevo'
    check (estado_comercial in ('nuevo', 'contactado', 'reunion', 'propuesta', 'cliente', 'descartado')),
  calificado boolean not null default false,
  notas text,
  origen text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Usuarios del cliente con acceso a su empresa (Tablero de Margen y Caja, Sala de inversionistas)
create table public.miembros_empresa (
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  rol text not null default 'lector' check (rol in ('dueno', 'editor', 'lector')),
  created_at timestamptz not null default now(),
  primary key (empresa_id, user_id)
);
create index on public.miembros_empresa (user_id);

create or replace function privado.es_miembro(p_empresa uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.miembros_empresa m where m.empresa_id = p_empresa and m.user_id = auth.uid()
  );
$$;

create table public.contactos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  nombre text not null,
  correo text not null,
  telefono text,
  cargo text,
  created_at timestamptz not null default now()
);
create index on public.contactos (empresa_id);

-- ---------------------------------------------------------------------------
-- Módulo Diagnóstico en línea
-- ---------------------------------------------------------------------------
create table public.diagnosticos (
  id uuid primary key default gen_random_uuid(),
  -- Se completa cuando el empresario deja sus datos para recibir el informe
  empresa_id uuid references public.empresas (id) on delete set null,
  contacto_id uuid references public.contactos (id) on delete set null,
  -- Hash del token que se entrega al navegador para pedir el informe (no se guarda el token)
  token_hash text not null,
  version_preguntas text not null,
  respuestas jsonb not null,
  indices jsonb not null,
  puntaje_financiable smallint not null check (puntaje_financiable between 0 and 100),
  puntaje_operable smallint not null check (puntaje_operable between 0 and 100),
  brechas jsonb not null,
  recomendaciones jsonb not null,
  calificado boolean not null default false,
  config_usada jsonb not null,
  origen text,
  consentimiento_at timestamptz,
  consentimiento_version text,
  informe_enviado_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.diagnosticos (empresa_id);
create index on public.diagnosticos (created_at desc);

-- Pesos y reglas del puntaje, editables desde el panel (una sola fila)
create table public.config_puntaje (
  id smallint primary key default 1 check (id = 1),
  config jsonb not null,
  updated_by uuid references auth.users (id),
  updated_at timestamptz not null default now()
);

-- Medición del embudo: visitas, inicios, respuestas completas, informes enviados
create table public.eventos (
  id bigint generated always as identity primary key,
  tipo text not null check (tipo in ('visita', 'inicio', 'completado', 'informe_enviado')),
  sesion text,
  diagnostico_id uuid references public.diagnosticos (id) on delete cascade,
  origen text,
  created_at timestamptz not null default now()
);
create index on public.eventos (tipo, created_at);

-- Historial de cambios de estado comercial (rastro para el panel)
create table public.actividad_empresa (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  user_id uuid references auth.users (id),
  tipo text not null,
  detalle jsonb,
  created_at timestamptz not null default now()
);
create index on public.actividad_empresa (empresa_id, created_at desc);

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------
create or replace function privado.tocar_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger empresas_updated_at before update on public.empresas
  for each row execute function privado.tocar_updated_at();

-- ---------------------------------------------------------------------------
-- Permisos: nada para anon; authenticated pasa por RLS
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all functions in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke all on functions from anon;

revoke all on all tables in schema public from authenticated;
grant select on public.equipo, public.empresas, public.miembros_empresa, public.contactos,
  public.diagnosticos, public.config_puntaje, public.eventos, public.actividad_empresa to authenticated;
grant update (estado_comercial, notas, calificado, nombre, rut) on public.empresas to authenticated;
grant update (config, updated_by, updated_at) on public.config_puntaje to authenticated;
grant insert (empresa_id, user_id, tipo, detalle) on public.actividad_empresa to authenticated;
grant usage on all sequences in schema public to authenticated;

alter table public.equipo enable row level security;
alter table public.empresas enable row level security;
alter table public.miembros_empresa enable row level security;
alter table public.contactos enable row level security;
alter table public.diagnosticos enable row level security;
alter table public.config_puntaje enable row level security;
alter table public.eventos enable row level security;
alter table public.actividad_empresa enable row level security;

-- equipo: cada integrante ve al equipo; altas y bajas solo por SQL/service role
create policy equipo_select on public.equipo for select to authenticated
  using ((select privado.es_equipo()));

-- empresas: el equipo ve y edita todas; un miembro ve solo la suya
create policy empresas_select on public.empresas for select to authenticated
  using ((select privado.es_equipo()) or privado.es_miembro(id));
create policy empresas_update on public.empresas for update to authenticated
  using ((select privado.es_equipo())) with check ((select privado.es_equipo()));

-- miembros_empresa: el equipo ve todo; cada usuario ve sus propias membresías
create policy miembros_select on public.miembros_empresa for select to authenticated
  using ((select privado.es_equipo()) or user_id = (select auth.uid()));

-- contactos (datos personales): solo el equipo
create policy contactos_select on public.contactos for select to authenticated
  using ((select privado.es_equipo()));

-- diagnósticos: el equipo; un miembro ve los de su empresa
create policy diagnosticos_select on public.diagnosticos for select to authenticated
  using ((select privado.es_equipo()) or (empresa_id is not null and privado.es_miembro(empresa_id)));

-- configuración: el equipo la ve; solo admin la cambia
create policy config_select on public.config_puntaje for select to authenticated
  using ((select privado.es_equipo()));
create policy config_update on public.config_puntaje for update to authenticated
  using ((select privado.es_admin())) with check ((select privado.es_admin()));

-- eventos: solo lectura para el equipo
create policy eventos_select on public.eventos for select to authenticated
  using ((select privado.es_equipo()));

-- actividad: el equipo la ve y registra a su nombre
create policy actividad_select on public.actividad_empresa for select to authenticated
  using ((select privado.es_equipo()));
create policy actividad_insert on public.actividad_empresa for insert to authenticated
  with check ((select privado.es_equipo()) and user_id = (select auth.uid()));

grant execute on function privado.es_equipo(), privado.es_admin(), privado.es_miembro(uuid) to authenticated;
revoke execute on function privado.es_equipo(), privado.es_admin(), privado.es_miembro(uuid) from anon, public;

-- ---------------------------------------------------------------------------
-- Captura del prospecto en una sola transacción (solo la usa el servidor)
-- Si el correo ya existe, el diagnóstico se suma a la ficha de esa empresa.
-- ---------------------------------------------------------------------------
create or replace function public.capturar_prospecto(
  p_diagnostico uuid,
  p_nombre text,
  p_correo text,
  p_telefono text,
  p_cargo text,
  p_empresa text,
  p_rut text,
  p_consentimiento_version text
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_diag public.diagnosticos%rowtype;
  v_empresa uuid;
  v_contacto uuid;
begin
  select * into v_diag from public.diagnosticos where id = p_diagnostico for update;
  if not found then
    raise exception 'diagnostico no encontrado';
  end if;
  if v_diag.empresa_id is not null then
    return v_diag.empresa_id;
  end if;

  select c.empresa_id, c.id into v_empresa, v_contacto
  from public.contactos c where lower(c.correo) = lower(p_correo)
  order by c.created_at desc limit 1;

  if v_empresa is null then
    insert into public.empresas (nombre, rut, rubro, tramo_ventas, tramo_clientes, sistema, calificado, origen)
    values (
      p_empresa, nullif(p_rut, ''),
      v_diag.respuestas ->> 'rubro', v_diag.respuestas ->> 'ventas', v_diag.respuestas ->> 'clientes',
      nullif(v_diag.respuestas ->> 'sistema', ''), v_diag.calificado, v_diag.origen
    ) returning id into v_empresa;
    insert into public.contactos (empresa_id, nombre, correo, telefono, cargo)
    values (v_empresa, p_nombre, lower(p_correo), p_telefono, nullif(p_cargo, ''))
    returning id into v_contacto;
  else
    update public.empresas set
      rubro = v_diag.respuestas ->> 'rubro',
      tramo_ventas = v_diag.respuestas ->> 'ventas',
      tramo_clientes = v_diag.respuestas ->> 'clientes',
      sistema = coalesce(nullif(v_diag.respuestas ->> 'sistema', ''), sistema),
      calificado = calificado or v_diag.calificado
    where id = v_empresa;
    update public.contactos set nombre = p_nombre, telefono = p_telefono, cargo = coalesce(nullif(p_cargo, ''), cargo)
    where id = v_contacto;
  end if;

  update public.diagnosticos set
    empresa_id = v_empresa, contacto_id = v_contacto,
    consentimiento_at = now(), consentimiento_version = p_consentimiento_version
  where id = p_diagnostico;

  insert into public.actividad_empresa (empresa_id, tipo, detalle)
  values (v_empresa, 'diagnostico', jsonb_build_object('diagnostico_id', p_diagnostico));

  return v_empresa;
end;
$$;
revoke execute on function public.capturar_prospecto(uuid, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.capturar_prospecto(uuid, text, text, text, text, text, text, text) to service_role;

-- Fila inicial de configuración (pesos en 1 = fórmula de la propuesta)
insert into public.config_puntaje (id, config) values (1, '{}'::jsonb) on conflict (id) do nothing;
