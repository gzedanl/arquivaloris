-- Módulo Sala de inversionistas (App 3).
--
-- Es el módulo más sensible de la plataforma: estados financieros, contratos y datos de socios
-- de terceros, vistos por inversionistas externos. Principios:
--   * RLS activo en todas las tablas; anon (clave pública) sin ningún permiso.
--   * Tres tipos de personas por sala:
--       - equipo de la consultora (tabla equipo): ve y administra todo;
--       - miembros de la empresa (miembros_empresa): dueno y editor suben documentos y avanzan el
--         checklist; lector solo mira; solo dueno ve la ronda y el registro de accesos;
--       - inversionistas (sala_inversionistas.user_id): ven solo los documentos publicados para
--         inversionistas, de las carpetas que se les permiten, y solo si su acceso está activo,
--         aceptaron la versión vigente del acuerdo de confidencialidad y la sala está abierta.
--   * Los inversionistas nunca leen las tablas de la ronda: su información llega por funciones
--     que devuelven solo lo suyo.
--   * Los archivos viven en un bucket privado SIN políticas: solo el servidor (service role) los
--     lee, después de comprobar el permiso con la sesión del usuario. Así cada vista queda
--     registrada y cada PDF sale con marca de agua.
--   * El registro (sala_registro) es solo de inserción, lo llenan disparadores y el servidor.

-- ---------------------------------------------------------------------------
-- Salas (una por ronda de capital)
-- ---------------------------------------------------------------------------
create table public.salas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete restrict,
  nombre text not null check (length(nombre) between 1 and 200),
  estado text not null default 'preparacion' check (estado in ('preparacion', 'abierta', 'cerrada')),
  moneda text not null default 'CLP' check (moneda in ('CLP', 'UF', 'USD')),
  meta_monto numeric(18, 2) check (meta_monto is null or meta_monto >= 0),
  fee_exito_pct numeric(5, 2) not null default 7 check (fee_exito_pct between 0 and 100),
  umbral_apertura smallint not null default 80 check (umbral_apertura between 0 and 100),
  -- Versión del acuerdo de confidencialidad que deben aceptar los inversionistas
  nda_version text not null,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.salas (empresa_id);
create trigger salas_updated_at before update on public.salas
  for each row execute function privado.tocar_updated_at();

create table public.sala_carpetas (
  id uuid primary key default gen_random_uuid(),
  sala_id uuid not null references public.salas (id) on delete cascade,
  nombre text not null check (length(nombre) between 1 and 120),
  orden smallint not null default 0,
  -- Carpeta de la consultora (Informe de Valorización, Hoja de Ruta): solo el equipo sube ahí
  de_consultora boolean not null default false,
  created_at timestamptz not null default now(),
  unique (sala_id, nombre)
);
create index on public.sala_carpetas (sala_id);

create table public.sala_documentos (
  id uuid primary key default gen_random_uuid(),
  sala_id uuid not null references public.salas (id) on delete cascade,
  carpeta_id uuid not null references public.sala_carpetas (id) on delete restrict,
  nombre text not null check (length(nombre) between 1 and 200),
  descripcion text check (length(descripcion) <= 2000),
  -- Documentos en un lugar fijo
  tipo_fijo text check (tipo_fijo in ('valorizacion', 'hoja_ruta', 'modelo')),
  visible_inversionistas boolean not null default false,
  archivado boolean not null default false,
  version_actual integer not null default 0,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (sala_id, tipo_fijo)
);
create index on public.sala_documentos (sala_id);
create index on public.sala_documentos (carpeta_id);
create trigger sala_documentos_updated_at before update on public.sala_documentos
  for each row execute function privado.tocar_updated_at();

create table public.sala_versiones (
  id uuid primary key default gen_random_uuid(),
  documento_id uuid not null references public.sala_documentos (id) on delete cascade,
  sala_id uuid not null references public.salas (id) on delete cascade,
  numero integer not null,
  ruta text not null unique,
  nombre_archivo text not null check (length(nombre_archivo) between 1 and 255),
  tipo_mime text not null,
  bytes bigint not null check (bytes > 0),
  nota text check (length(nota) <= 1000),
  -- Resumen de indicadores, solo para el modelo financiero
  resumen jsonb,
  subido_por uuid references auth.users (id),
  created_at timestamptz not null default now(),
  unique (documento_id, numero)
);
create index on public.sala_versiones (sala_id);

create table public.sala_checklist (
  id uuid primary key default gen_random_uuid(),
  sala_id uuid not null references public.salas (id) on delete cascade,
  pilar text not null check (pilar in ('caja', 'riesgo', 'evidencia')),
  tema text not null check (tema in ('legal', 'tributario', 'financiero', 'comercial', 'operacional', 'datos_personales')),
  titulo text not null check (length(titulo) between 1 and 300),
  detalle text check (length(detalle) <= 2000),
  responsable text check (length(responsable) <= 120),
  -- entregado: el cliente lo da por listo; aprobado: la consultora lo revisó
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'en_proceso', 'entregado', 'aprobado', 'no_aplica')),
  fecha_compromiso date,
  documento_id uuid references public.sala_documentos (id) on delete set null,
  comentario_revision text check (length(comentario_revision) <= 2000),
  orden integer not null default 0,
  updated_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.sala_checklist (sala_id);
create trigger sala_checklist_updated_at before update on public.sala_checklist
  for each row execute function privado.tocar_updated_at();

create table public.sala_inversionistas (
  id uuid primary key default gen_random_uuid(),
  sala_id uuid not null references public.salas (id) on delete cascade,
  nombre text not null check (length(nombre) between 1 and 200),
  correo text not null check (correo = lower(correo) and correo like '%_@_%'),
  organizacion text check (length(organizacion) <= 200),
  -- Se enlaza al enviar la invitación (lo hace el servidor)
  user_id uuid references auth.users (id) on delete set null,
  etapa text not null default 'contactado'
    check (etapa in ('contactado', 'reunion', 'sala_abierta', 'oferta', 'cierre', 'descartado')),
  -- De dónde llegó: respalda el fee de éxito si se discute
  origen text not null default 'consultora' check (origen in ('consultora', 'cliente', 'otro')),
  monto_comprometido numeric(18, 2) check (monto_comprometido is null or monto_comprometido >= 0),
  monto_cerrado numeric(18, 2) check (monto_cerrado is null or monto_cerrado >= 0),
  acceso_activo boolean not null default false,
  puede_descargar boolean not null default false,
  -- null = todas las carpetas con documentos publicados
  carpetas_permitidas uuid[],
  notas text check (length(notas) <= 5000),
  invitado_at timestamptz,
  nda_version text,
  nda_aceptado_at timestamptz,
  nda_nombre text,
  nda_ip text,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (sala_id, correo)
);
create index on public.sala_inversionistas (user_id);
create trigger sala_inversionistas_updated_at before update on public.sala_inversionistas
  for each row execute function privado.tocar_updated_at();

create table public.sala_preguntas (
  id uuid primary key default gen_random_uuid(),
  sala_id uuid not null references public.salas (id) on delete cascade,
  inversionista_id uuid not null references public.sala_inversionistas (id) on delete cascade,
  texto text not null check (length(texto) between 3 and 4000),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  respuesta text check (length(respuesta) <= 8000),
  respondida_por uuid references auth.users (id),
  respondida_at timestamptz,
  -- Compartida: la ven todos los inversionistas habilitados de la sala, sin decir quién preguntó
  compartida boolean not null default false,
  -- Si es la misma pregunta que otra ya contestada
  igual_a uuid references public.sala_preguntas (id) on delete set null
);
create index on public.sala_preguntas (sala_id, created_at desc);
create index on public.sala_preguntas (inversionista_id);

-- Registro de vistas y descargas (lo escribe solo el servidor)
create table public.sala_vistas (
  id uuid primary key default gen_random_uuid(),
  sala_id uuid not null references public.salas (id) on delete cascade,
  documento_id uuid not null references public.sala_documentos (id) on delete cascade,
  version_id uuid not null references public.sala_versiones (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  inversionista_id uuid references public.sala_inversionistas (id) on delete set null,
  tipo text not null check (tipo in ('vista', 'descarga')),
  ip text,
  user_agent text,
  inicio timestamptz not null default now(),
  ultimo_latido timestamptz not null default now()
);
create index on public.sala_vistas (sala_id, inicio desc);
create index on public.sala_vistas (inversionista_id);

-- Registro de actividad: solo inserción (disparadores y servidor)
create table public.sala_registro (
  id bigint generated always as identity primary key,
  sala_id uuid not null references public.salas (id) on delete cascade,
  user_id uuid,
  tipo text not null,
  detalle jsonb,
  created_at timestamptz not null default now()
);
create index on public.sala_registro (sala_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Funciones de acceso (SECURITY DEFINER, search_path fijo, en el esquema privado)
-- ---------------------------------------------------------------------------

-- Rol del usuario en la empresa dueña de la sala ('dueno' | 'editor' | 'lector' | null)
create or replace function privado.rol_miembro_sala(p_sala uuid)
returns text language sql stable security definer set search_path = '' as $$
  select m.rol from public.salas s
  join public.miembros_empresa m on m.empresa_id = s.empresa_id and m.user_id = auth.uid()
  where s.id = p_sala;
$$;

-- Equipo o cualquier miembro de la empresa: ve el trabajo interno de la sala
create or replace function privado.ve_sala_interna(p_sala uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select privado.es_equipo() or privado.rol_miembro_sala(p_sala) is not null;
$$;

-- Equipo, dueño o editor: sube documentos y avanza el checklist
create or replace function privado.edita_sala(p_sala uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select privado.es_equipo() or coalesce(privado.rol_miembro_sala(p_sala) in ('dueno', 'editor'), false);
$$;

-- Equipo o dueño: ve la ronda (inversionistas, montos, fee) y el registro de accesos
create or replace function privado.ve_ronda(p_sala uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select privado.es_equipo() or coalesce(privado.rol_miembro_sala(p_sala) = 'dueno', false);
$$;

-- Ficha del inversionista con acceso activo (aún sin acuerdo aceptado)
create or replace function privado.inversionista_activo(p_sala uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select i.id from public.sala_inversionistas i
  join public.salas s on s.id = i.sala_id
  where i.sala_id = p_sala and i.user_id = auth.uid() and i.acceso_activo
    and s.estado = 'abierta' and i.user_id is not null;
$$;

-- Inversionista habilitado: acceso activo, sala abierta y acuerdo vigente aceptado
create or replace function privado.inversionista_habilitado(p_sala uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select i.id from public.sala_inversionistas i
  join public.salas s on s.id = i.sala_id
  where i.sala_id = p_sala and i.user_id = auth.uid() and i.user_id is not null
    and i.acceso_activo and s.estado = 'abierta'
    and i.nda_aceptado_at is not null and i.nda_version = s.nda_version;
$$;

create or replace function privado.inversionista_ve_documento(p_documento uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.sala_documentos d
    join public.sala_inversionistas i on i.sala_id = d.sala_id
    join public.salas s on s.id = d.sala_id
    where d.id = p_documento and d.visible_inversionistas and not d.archivado
      and i.user_id = auth.uid() and i.user_id is not null and i.acceso_activo
      and s.estado = 'abierta' and i.nda_aceptado_at is not null and i.nda_version = s.nda_version
      and (i.carpetas_permitidas is null or d.carpeta_id = any (i.carpetas_permitidas))
  );
$$;

create or replace function privado.inversionista_ve_carpeta(p_sala uuid, p_carpeta uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.sala_inversionistas i
    where i.id = privado.inversionista_habilitado(p_sala)
      and (i.carpetas_permitidas is null or p_carpeta = any (i.carpetas_permitidas))
  );
$$;

grant execute on function privado.inversionista_ve_carpeta(uuid, uuid) to authenticated;
revoke execute on function privado.inversionista_ve_carpeta(uuid, uuid) from public, anon;
grant execute on function privado.rol_miembro_sala(uuid), privado.ve_sala_interna(uuid), privado.edita_sala(uuid),
  privado.ve_ronda(uuid), privado.inversionista_activo(uuid), privado.inversionista_habilitado(uuid),
  privado.inversionista_ve_documento(uuid) to authenticated;
revoke execute on function privado.rol_miembro_sala(uuid), privado.ve_sala_interna(uuid), privado.edita_sala(uuid),
  privado.ve_ronda(uuid), privado.inversionista_activo(uuid), privado.inversionista_habilitado(uuid),
  privado.inversionista_ve_documento(uuid) from public, anon;

-- ---------------------------------------------------------------------------
-- Registro automático y reglas que no se pueden expresar con políticas
-- ---------------------------------------------------------------------------
create or replace function privado.registrar_sala(p_sala uuid, p_tipo text, p_detalle jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.sala_registro (sala_id, user_id, tipo, detalle) values (p_sala, auth.uid(), p_tipo, p_detalle);
$$;
revoke execute on function privado.registrar_sala(uuid, text, jsonb) from public, anon, authenticated;

create or replace function privado.sala_auditar()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_sala uuid;
  v_cambios jsonb := '{}'::jsonb;
  v_campo text;
  v_campos text[];
begin
  if tg_table_name = 'salas' then
    v_sala := coalesce(new.id, old.id);
    v_campos := array['estado', 'meta_monto', 'moneda', 'fee_exito_pct', 'nda_version', 'umbral_apertura', 'nombre'];
  elsif tg_table_name = 'sala_inversionistas' then
    v_sala := coalesce(new.sala_id, old.sala_id);
    v_campos := array['etapa', 'origen', 'monto_comprometido', 'monto_cerrado', 'acceso_activo', 'puede_descargar',
                      'carpetas_permitidas', 'correo', 'nda_aceptado_at', 'invitado_at'];
  elsif tg_table_name = 'sala_documentos' then
    v_sala := coalesce(new.sala_id, old.sala_id);
    v_campos := array['visible_inversionistas', 'archivado', 'carpeta_id', 'nombre'];
  elsif tg_table_name = 'sala_checklist' then
    v_sala := coalesce(new.sala_id, old.sala_id);
    v_campos := array['estado'];
  end if;

  if tg_op = 'INSERT' then
    perform privado.registrar_sala(v_sala, tg_table_name || '.alta', jsonb_build_object('id', new.id));
    return new;
  elsif tg_op = 'DELETE' then
    -- Al borrar la sala completa (solo por SQL) el registro se va con ella
    if tg_table_name = 'salas' or not exists (select 1 from public.salas where id = v_sala) then
      return old;
    end if;
    perform privado.registrar_sala(v_sala, tg_table_name || '.baja', to_jsonb(old));
    return old;
  end if;

  foreach v_campo in array v_campos loop
    if (to_jsonb(old) -> v_campo) is distinct from (to_jsonb(new) -> v_campo) then
      v_cambios := v_cambios || jsonb_build_object(v_campo, jsonb_build_object('de', to_jsonb(old) -> v_campo, 'a', to_jsonb(new) -> v_campo));
    end if;
  end loop;
  if v_cambios <> '{}'::jsonb then
    perform privado.registrar_sala(v_sala, tg_table_name || '.cambio', jsonb_build_object('id', new.id, 'cambios', v_cambios));
  end if;
  return new;
end;
$$;

create trigger salas_auditar after insert or update or delete on public.salas
  for each row execute function privado.sala_auditar();
create trigger sala_inversionistas_auditar after insert or update or delete on public.sala_inversionistas
  for each row execute function privado.sala_auditar();
create trigger sala_documentos_auditar after insert or update or delete on public.sala_documentos
  for each row execute function privado.sala_auditar();
create trigger sala_checklist_auditar after update on public.sala_checklist
  for each row execute function privado.sala_auditar();

-- Solo el equipo aprueba ítems, los marca como "no aplica" o reabre uno aprobado
create or replace function privado.sala_checklist_reglas()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not privado.es_equipo() and auth.uid() is not null then
    if new.estado in ('aprobado', 'no_aplica') and new.estado is distinct from old.estado then
      raise exception 'solo la consultora puede aprobar o marcar como no aplica';
    end if;
    if old.estado in ('aprobado', 'no_aplica') and new.estado is distinct from old.estado then
      raise exception 'solo la consultora puede reabrir un ítem revisado';
    end if;
    if new.comentario_revision is distinct from old.comentario_revision then
      raise exception 'solo la consultora comenta la revisión';
    end if;
  end if;
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;
create trigger sala_checklist_reglas before update on public.sala_checklist
  for each row execute function privado.sala_checklist_reglas();

-- Solo el equipo decide qué ven los inversionistas; la carpeta debe ser de la misma sala;
-- en la carpeta de la consultora y en los documentos fijos solo escribe el equipo
create or replace function privado.sala_documentos_reglas()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_carpeta public.sala_carpetas%rowtype;
begin
  select * into v_carpeta from public.sala_carpetas where id = new.carpeta_id;
  if v_carpeta.sala_id is distinct from new.sala_id then
    raise exception 'la carpeta no pertenece a la sala';
  end if;
  if auth.uid() is not null and not privado.es_equipo() then
    if tg_op = 'INSERT' and (new.visible_inversionistas or new.tipo_fijo is not null or v_carpeta.de_consultora) then
      raise exception 'solo la consultora publica documentos o escribe en su carpeta';
    end if;
    if tg_op = 'UPDATE' and (
      new.visible_inversionistas is distinct from old.visible_inversionistas
      or new.tipo_fijo is distinct from old.tipo_fijo
      or new.sala_id is distinct from old.sala_id
      or v_carpeta.de_consultora
      or (old.tipo_fijo is not null and old.tipo_fijo <> 'modelo')
    ) then
      raise exception 'solo la consultora publica documentos o escribe en su carpeta';
    end if;
  end if;
  return new;
end;
$$;
create trigger sala_documentos_reglas before insert or update on public.sala_documentos
  for each row execute function privado.sala_documentos_reglas();

-- Numeración de versiones y coherencia de la ruta en el almacenamiento
create or replace function privado.sala_versiones_reglas()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_doc public.sala_documentos%rowtype;
begin
  select * into v_doc from public.sala_documentos where id = new.documento_id for update;
  if not found then
    raise exception 'documento no encontrado';
  end if;
  if auth.uid() is not null and not privado.es_equipo() then
    if (v_doc.tipo_fijo is not null and v_doc.tipo_fijo <> 'modelo')
       or exists (select 1 from public.sala_carpetas c where c.id = v_doc.carpeta_id and c.de_consultora) then
      raise exception 'solo la consultora sube versiones de este documento';
    end if;
  end if;
  new.sala_id := v_doc.sala_id;
  new.numero := v_doc.version_actual + 1;
  new.subido_por := coalesce(auth.uid(), new.subido_por);
  if new.ruta not like (v_doc.sala_id::text || '/' || v_doc.id::text || '/%') or new.ruta like '%..%' then
    raise exception 'ruta de archivo inválida';
  end if;
  update public.sala_documentos set version_actual = new.numero where id = v_doc.id;
  perform privado.registrar_sala(v_doc.sala_id, 'sala_versiones.alta',
    jsonb_build_object('documento_id', v_doc.id, 'numero', new.numero, 'archivo', new.nombre_archivo));
  return new;
end;
$$;
create trigger sala_versiones_reglas before insert on public.sala_versiones
  for each row execute function privado.sala_versiones_reglas();

-- Preguntas: el inversionista solo pregunta a su nombre; respuestas con autor y fecha
create or replace function privado.sala_preguntas_reglas()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.sala_inversionistas i where i.id = new.inversionista_id and i.sala_id = new.sala_id) then
      raise exception 'el inversionista no pertenece a la sala';
    end if;
    new.created_by := coalesce(auth.uid(), new.created_by);
    if auth.uid() is not null and not privado.edita_sala(new.sala_id) then
      new.respuesta := null; new.respondida_por := null; new.respondida_at := null;
      new.compartida := false; new.igual_a := null;
    end if;
  elsif new.respuesta is distinct from old.respuesta then
    new.respondida_por := coalesce(auth.uid(), new.respondida_por);
    new.respondida_at := now();
  end if;
  if new.igual_a is not null and not exists (
    select 1 from public.sala_preguntas p where p.id = new.igual_a and p.sala_id = new.sala_id) then
    raise exception 'la pregunta de referencia no es de esta sala';
  end if;
  return new;
end;
$$;
create trigger sala_preguntas_reglas before insert or update on public.sala_preguntas
  for each row execute function privado.sala_preguntas_reglas();

-- El checklist solo enlaza documentos de la misma sala
create or replace function privado.sala_checklist_documento()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.documento_id is not null and not exists (
    select 1 from public.sala_documentos d where d.id = new.documento_id and d.sala_id = new.sala_id) then
    raise exception 'el documento no es de esta sala';
  end if;
  return new;
end;
$$;
create trigger sala_checklist_documento before insert or update on public.sala_checklist
  for each row execute function privado.sala_checklist_documento();

-- Las carpetas permitidas a un inversionista deben ser de su sala
create or replace function privado.sala_inversionistas_reglas()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.carpetas_permitidas is not null and exists (
    select 1 from unnest(new.carpetas_permitidas) c
    where not exists (select 1 from public.sala_carpetas k where k.id = c and k.sala_id = new.sala_id)) then
    raise exception 'carpeta ajena a la sala';
  end if;
  if tg_op = 'UPDATE' and new.sala_id is distinct from old.sala_id then
    raise exception 'no se puede mover un inversionista de sala';
  end if;
  return new;
end;
$$;
create trigger sala_inversionistas_reglas before insert or update on public.sala_inversionistas
  for each row execute function privado.sala_inversionistas_reglas();

-- ---------------------------------------------------------------------------
-- Permisos por columna y políticas
-- ---------------------------------------------------------------------------
revoke all on public.salas, public.sala_carpetas, public.sala_documentos, public.sala_versiones, public.sala_checklist,
  public.sala_inversionistas, public.sala_preguntas, public.sala_vistas, public.sala_registro from anon, authenticated;

grant select on public.salas, public.sala_carpetas, public.sala_documentos, public.sala_versiones, public.sala_checklist,
  public.sala_inversionistas, public.sala_preguntas, public.sala_vistas, public.sala_registro to authenticated;

grant insert (empresa_id, nombre, moneda, meta_monto, fee_exito_pct, umbral_apertura, nda_version, created_by)
  on public.salas to authenticated;
grant update (nombre, estado, moneda, meta_monto, fee_exito_pct, umbral_apertura, nda_version) on public.salas to authenticated;

grant insert (sala_id, nombre, orden, de_consultora) on public.sala_carpetas to authenticated;
grant update (nombre, orden) on public.sala_carpetas to authenticated;

grant insert (sala_id, carpeta_id, nombre, descripcion, tipo_fijo, visible_inversionistas, created_by)
  on public.sala_documentos to authenticated;
grant update (carpeta_id, nombre, descripcion, visible_inversionistas, archivado) on public.sala_documentos to authenticated;

grant insert (documento_id, sala_id, ruta, nombre_archivo, tipo_mime, bytes, nota, resumen) on public.sala_versiones to authenticated;

grant insert (sala_id, pilar, tema, titulo, detalle, responsable, fecha_compromiso, orden) on public.sala_checklist to authenticated;
grant update (titulo, detalle, responsable, estado, fecha_compromiso, documento_id, comentario_revision, orden)
  on public.sala_checklist to authenticated;

grant insert (sala_id, nombre, correo, organizacion, etapa, origen, monto_comprometido, monto_cerrado,
  puede_descargar, carpetas_permitidas, notas, created_by) on public.sala_inversionistas to authenticated;
grant update (nombre, organizacion, etapa, origen, monto_comprometido, monto_cerrado, acceso_activo, puede_descargar,
  carpetas_permitidas, notas) on public.sala_inversionistas to authenticated;

grant insert (sala_id, inversionista_id, texto, respuesta, compartida, igual_a) on public.sala_preguntas to authenticated;
grant update (respuesta, compartida, igual_a) on public.sala_preguntas to authenticated;

alter table public.salas enable row level security;
alter table public.sala_carpetas enable row level security;
alter table public.sala_documentos enable row level security;
alter table public.sala_versiones enable row level security;
alter table public.sala_checklist enable row level security;
alter table public.sala_inversionistas enable row level security;
alter table public.sala_preguntas enable row level security;
alter table public.sala_vistas enable row level security;
alter table public.sala_registro enable row level security;

-- salas: equipo y miembros. El inversionista NO lee esta tabla (tiene meta y fee): usa sala_mi_acceso
create policy salas_select on public.salas for select to authenticated
  using (privado.ve_sala_interna(id));
create policy salas_insert on public.salas for insert to authenticated
  with check ((select privado.es_equipo()));
create policy salas_update on public.salas for update to authenticated
  using ((select privado.es_equipo())) with check ((select privado.es_equipo()));

-- carpetas: internas para equipo y miembros; el inversionista habilitado ve las que se le permiten
create policy carpetas_select on public.sala_carpetas for select to authenticated
  using (
    privado.ve_sala_interna(sala_id)
    or privado.inversionista_ve_carpeta(sala_id, id)
  );
create policy carpetas_insert on public.sala_carpetas for insert to authenticated
  with check ((select privado.es_equipo()));
create policy carpetas_update on public.sala_carpetas for update to authenticated
  using ((select privado.es_equipo())) with check ((select privado.es_equipo()));

-- documentos
create policy documentos_select on public.sala_documentos for select to authenticated
  using (privado.ve_sala_interna(sala_id) or privado.inversionista_ve_documento(id));
create policy documentos_insert on public.sala_documentos for insert to authenticated
  with check (privado.edita_sala(sala_id));
create policy documentos_update on public.sala_documentos for update to authenticated
  using (privado.edita_sala(sala_id)) with check (privado.edita_sala(sala_id));

-- versiones: el inversionista ve solo la versión vigente de lo que tiene permitido
create policy versiones_select on public.sala_versiones for select to authenticated
  using (
    privado.ve_sala_interna(sala_id)
    or (
      privado.inversionista_ve_documento(documento_id)
      and numero = (select d.version_actual from public.sala_documentos d where d.id = sala_versiones.documento_id)
    )
  );
create policy versiones_insert on public.sala_versiones for insert to authenticated
  with check (
    exists (select 1 from public.sala_documentos d where d.id = documento_id and privado.edita_sala(d.sala_id))
  );

-- checklist: solo interno
create policy checklist_select on public.sala_checklist for select to authenticated
  using (privado.ve_sala_interna(sala_id));
create policy checklist_insert on public.sala_checklist for insert to authenticated
  with check ((select privado.es_equipo()));
create policy checklist_update on public.sala_checklist for update to authenticated
  using (privado.edita_sala(sala_id)) with check (privado.edita_sala(sala_id));

-- inversionistas (la ronda): equipo y dueño leen; solo el equipo escribe
create policy inversionistas_select on public.sala_inversionistas for select to authenticated
  using (privado.ve_ronda(sala_id));
create policy inversionistas_insert on public.sala_inversionistas for insert to authenticated
  with check ((select privado.es_equipo()));
create policy inversionistas_update on public.sala_inversionistas for update to authenticated
  using ((select privado.es_equipo())) with check ((select privado.es_equipo()));

-- preguntas: el equipo y los miembros ven todas; el inversionista habilitado ve las suyas y las compartidas
create policy preguntas_select on public.sala_preguntas for select to authenticated
  using (
    privado.ve_sala_interna(sala_id)
    or inversionista_id = privado.inversionista_habilitado(sala_id)
    or (compartida and respuesta is not null and privado.inversionista_habilitado(sala_id) is not null)
  );
create policy preguntas_insert on public.sala_preguntas for insert to authenticated
  with check (
    privado.edita_sala(sala_id)
    or inversionista_id = privado.inversionista_habilitado(sala_id)
  );
create policy preguntas_update on public.sala_preguntas for update to authenticated
  using (privado.edita_sala(sala_id)) with check (privado.edita_sala(sala_id));

-- vistas y registro: solo lectura para equipo y dueño; escribe el servidor y los disparadores
create policy vistas_select on public.sala_vistas for select to authenticated
  using (privado.ve_ronda(sala_id));
create policy registro_select on public.sala_registro for select to authenticated
  using (privado.ve_ronda(sala_id));

-- ---------------------------------------------------------------------------
-- Lo que el inversionista puede saber de sí mismo
-- ---------------------------------------------------------------------------
create or replace function public.sala_mi_acceso(p_sala uuid)
returns table (
  inversionista_id uuid, nombre text, puede_descargar boolean, nda_aceptado boolean,
  nda_version_vigente text, sala_nombre text, empresa_nombre text
) language sql stable security definer set search_path = '' as $$
  select i.id, i.nombre, i.puede_descargar,
    (i.nda_aceptado_at is not null and i.nda_version = s.nda_version),
    s.nda_version, s.nombre, e.nombre
  from public.sala_inversionistas i
  join public.salas s on s.id = i.sala_id
  join public.empresas e on e.id = s.empresa_id
  where i.id = privado.inversionista_activo(p_sala);
$$;
revoke execute on function public.sala_mi_acceso(uuid) from public, anon;
grant execute on function public.sala_mi_acceso(uuid) to authenticated;

-- Aceptación del acuerdo de confidencialidad. Solo la llama el servidor, que agrega la IP.
create or replace function public.sala_aceptar_nda(p_sala uuid, p_user uuid, p_version text, p_nombre text, p_ip text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.sala_inversionistas%rowtype;
begin
  select i.* into v_inv from public.sala_inversionistas i
  join public.salas s on s.id = i.sala_id
  where i.sala_id = p_sala and i.user_id = p_user and i.acceso_activo and s.estado = 'abierta'
    and s.nda_version = p_version
  for update of i;
  if not found then
    return false;
  end if;
  update public.sala_inversionistas set
    nda_version = p_version, nda_aceptado_at = now(), nda_nombre = left(p_nombre, 200), nda_ip = left(p_ip, 100)
  where id = v_inv.id;
  insert into public.sala_registro (sala_id, user_id, tipo, detalle)
  values (p_sala, p_user, 'nda.aceptado', jsonb_build_object('inversionista_id', v_inv.id, 'version', p_version,
    'nombre', left(p_nombre, 200), 'ip', left(p_ip, 100)));
  return true;
end;
$$;
revoke execute on function public.sala_aceptar_nda(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.sala_aceptar_nda(uuid, uuid, text, text, text) to service_role;

-- Busca la cuenta de un correo (para enlazar invitaciones). Solo el servidor.
create or replace function public.sala_usuario_por_correo(p_correo text)
returns uuid language sql stable security definer set search_path = '' as $$
  select u.id from auth.users u where lower(u.email) = lower(p_correo) limit 1;
$$;
revoke execute on function public.sala_usuario_por_correo(text) from public, anon, authenticated;
grant execute on function public.sala_usuario_por_correo(text) to service_role;

-- ---------------------------------------------------------------------------
-- Almacenamiento: bucket privado sin políticas (solo el servidor lee y firma subidas)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('sala', 'sala', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

-- Salas a las que el usuario está invitado como inversionista (sin datos de la ronda)
create or replace function public.sala_mis_invitaciones()
returns table (sala_id uuid, sala_nombre text, empresa_nombre text, nda_aceptado boolean)
language sql stable security definer set search_path = '' as $$
  select s.id, s.nombre, e.nombre, (i.nda_aceptado_at is not null and i.nda_version = s.nda_version)
  from public.sala_inversionistas i
  join public.salas s on s.id = i.sala_id
  join public.empresas e on e.id = s.empresa_id
  where i.user_id = auth.uid() and i.user_id is not null and i.acceso_activo and s.estado = 'abierta'
  order by s.created_at desc;
$$;
revoke execute on function public.sala_mis_invitaciones() from public, anon;
grant execute on function public.sala_mis_invitaciones() to authenticated;
