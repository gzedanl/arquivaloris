-- Módulo Servicios: qué tiene activado cada cliente, qué personas entran a cada servicio y el Mapa de
-- dependencias.
--
-- Cambio de reglas de acceso: hasta ahora una persona invitada a una empresa veía todos sus módulos.
-- Desde aquí el acceso es por servicio (srv_accesos) y se corta al pausar el servicio, sin borrar datos.
-- Quienes ya tenían acceso lo conservan: más abajo se copian sus permisos a los servicios que su empresa ya usa.

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------
-- Mismos identificadores que src/lib/servicios/catalogo.ts (una prueba verifica que coincidan)
create table public.srv_catalogo (
  id text primary key,
  nombre text not null
);
insert into public.srv_catalogo (id, nombre) values
  ('mapa', 'Mapa de dependencias'),
  ('tablero', 'Tablero de Margen y Caja'),
  ('sala', 'Sala de inversionistas'),
  ('valorizacion', 'Valorización y Hoja de Ruta'),
  ('ley_21719', 'Ley 21.719 con DPOnet 360');

create table public.srv_servicios_empresa (
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  servicio text not null references public.srv_catalogo (id),
  estado text not null default 'activo' check (estado in ('activo', 'pausado', 'terminado')),
  inicio date not null default ((now() at time zone 'America/Santiago')::date),
  -- Solo la ve el equipo
  cuota_uf numeric(10, 2) check (cuota_uf >= 0),
  -- Dónde entra el cliente cuando el servicio vive fuera de la plataforma
  enlace text check (enlace ~ '^https://' and length(enlace) <= 500),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (empresa_id, servicio)
);
create trigger srv_servicios_empresa_updated_at before update on public.srv_servicios_empresa
  for each row execute function privado.tocar_updated_at();

-- Quién entra a cada servicio y con qué rol. El rol es por servicio: alguien puede ser dueño en el Tablero
-- y lector en la Sala. miembros_empresa sigue diciendo quién pertenece a la empresa.
create table public.srv_accesos (
  empresa_id uuid not null,
  user_id uuid not null,
  servicio text not null,
  rol text not null check (rol in ('dueno', 'editor', 'lector')),
  created_at timestamptz not null default now(),
  primary key (empresa_id, user_id, servicio),
  foreign key (empresa_id, user_id) references public.miembros_empresa (empresa_id, user_id) on delete cascade,
  foreign key (empresa_id, servicio) references public.srv_servicios_empresa (empresa_id, servicio) on delete cascade
);
create index on public.srv_accesos (user_id);
create index on public.srv_accesos (empresa_id, servicio);

create table public.srv_solicitudes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  servicio text not null references public.srv_catalogo (id),
  user_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  atendida_at timestamptz
);
-- Una sola solicitud pendiente por empresa y servicio
create unique index srv_solicitudes_pendiente on public.srv_solicitudes (empresa_id, servicio) where atendida_at is null;

-- ---------------------------------------------------------------------------
-- Funciones de acceso
-- ---------------------------------------------------------------------------
-- Rol de quien consulta en un servicio ACTIVO de la empresa (null si no tiene acceso o está pausado)
create or replace function privado.srv_rol(p_empresa uuid, p_servicio text)
returns text language sql stable security definer set search_path = '' as $$
  select a.rol from public.srv_accesos a
  join public.srv_servicios_empresa s on s.empresa_id = a.empresa_id and s.servicio = a.servicio
  where a.empresa_id = p_empresa and a.servicio = p_servicio and a.user_id = auth.uid() and s.estado = 'activo';
$$;

create or replace function privado.srv_ve(p_empresa uuid, p_servicio text)
returns boolean language sql stable security definer set search_path = '' as $$
  select privado.es_equipo() or privado.srv_rol(p_empresa, p_servicio) is not null;
$$;

create or replace function privado.srv_edita(p_empresa uuid, p_servicio text)
returns boolean language sql stable security definer set search_path = '' as $$
  select privado.es_equipo() or coalesce(privado.srv_rol(p_empresa, p_servicio) in ('dueno', 'editor'), false);
$$;

revoke execute on function privado.srv_rol(uuid, text), privado.srv_ve(uuid, text), privado.srv_edita(uuid, text) from public, anon;
grant execute on function privado.srv_rol(uuid, text), privado.srv_ve(uuid, text), privado.srv_edita(uuid, text) to authenticated;

-- El Tablero y la Sala pasan a mirar el acceso por servicio. Sus políticas no cambian: usan estas funciones.
create or replace function privado.tmc_ve(p_empresa uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select privado.srv_ve(p_empresa, 'tablero');
$$;

create or replace function privado.tmc_edita(p_empresa uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select privado.srv_edita(p_empresa, 'tablero');
$$;

create or replace function privado.rol_miembro_sala(p_sala uuid)
returns text language sql stable security definer set search_path = '' as $$
  select privado.srv_rol(s.empresa_id, 'sala') from public.salas s where s.id = p_sala;
$$;

-- ---------------------------------------------------------------------------
-- Lo que ya existe: los tableros y salas quedan como servicios activos, y nadie pierde acceso
-- ---------------------------------------------------------------------------
insert into public.srv_servicios_empresa (empresa_id, servicio, inicio)
  select t.empresa_id, 'tablero', (t.created_at at time zone 'America/Santiago')::date from public.tmc_tableros t
  union all
  select s.empresa_id, 'sala', (min(s.created_at) at time zone 'America/Santiago')::date from public.salas s group by s.empresa_id;

insert into public.srv_accesos (empresa_id, user_id, servicio, rol)
  select m.empresa_id, m.user_id, s.servicio, m.rol
  from public.miembros_empresa m join public.srv_servicios_empresa s on s.empresa_id = m.empresa_id;

-- Crear un tablero o una sala desde sus propias pantallas también deja el servicio activo
create or replace function privado.srv_activar_por_modulo()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.srv_servicios_empresa (empresa_id, servicio) values (new.empresa_id, tg_argv[0])
  on conflict (empresa_id, servicio) do nothing;
  return null;
end;
$$;
create trigger tmc_tableros_servicio after insert on public.tmc_tableros
  for each row execute function privado.srv_activar_por_modulo('tablero');
create trigger salas_servicio after insert on public.salas
  for each row execute function privado.srv_activar_por_modulo('sala');

-- Activar un servicio deja atendida la solicitud del cliente
create or replace function privado.srv_atender_solicitud()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.estado = 'activo' then
    update public.srv_solicitudes set atendida_at = now()
    where empresa_id = new.empresa_id and servicio = new.servicio and atendida_at is null;
  end if;
  return null;
end;
$$;
create trigger srv_servicios_empresa_atender after insert or update of estado on public.srv_servicios_empresa
  for each row execute function privado.srv_atender_solicitud();

revoke execute on function privado.srv_activar_por_modulo(), privado.srv_atender_solicitud() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Operaciones
-- ---------------------------------------------------------------------------
create or replace function public.srv_mi_rol(p_empresa uuid, p_servicio text)
returns text language sql stable security invoker set search_path = '' as $$
  select privado.srv_rol(p_empresa, p_servicio);
$$;

-- Dar o cambiar el acceso de una persona que ya tiene cuenta. Solo el equipo.
create or replace function public.srv_dar_acceso(p_empresa uuid, p_user uuid, p_servicio text, p_rol text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not privado.es_equipo() then raise exception 'solo el equipo da accesos'; end if;
  insert into public.miembros_empresa (empresa_id, user_id, rol) values (p_empresa, p_user, p_rol)
  on conflict (empresa_id, user_id) do nothing;
  insert into public.srv_accesos (empresa_id, user_id, servicio, rol) values (p_empresa, p_user, p_servicio, p_rol)
  on conflict (empresa_id, user_id, servicio) do update set rol = excluded.rol;
end;
$$;

-- Quitar el acceso a un servicio (o a todos, con p_servicio null). Sin ningún servicio, deja de ser de la empresa.
create or replace function public.srv_quitar_acceso(p_empresa uuid, p_user uuid, p_servicio text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not privado.es_equipo() then raise exception 'solo el equipo quita accesos'; end if;
  delete from public.srv_accesos
  where empresa_id = p_empresa and user_id = p_user and (p_servicio is null or servicio = p_servicio);
  if not exists (select 1 from public.srv_accesos where empresa_id = p_empresa and user_id = p_user) then
    delete from public.miembros_empresa where empresa_id = p_empresa and user_id = p_user;
  end if;
end;
$$;

-- Personas del cliente con su correo y sus accesos (servicio null: pertenece a la empresa, sin servicios)
create or replace function public.srv_personas(p_empresa uuid)
returns table (user_id uuid, correo text, servicio text, rol text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.es_equipo() then return; end if;
  return query
    select m.user_id, u.email::text, a.servicio, a.rol
    from public.miembros_empresa m
    join auth.users u on u.id = m.user_id
    left join public.srv_accesos a on a.empresa_id = m.empresa_id and a.user_id = m.user_id
    where m.empresa_id = p_empresa
    order by m.created_at, a.servicio;
end;
$$;

-- La pantalla Administrar del Tablero muestra solo a quienes entran al Tablero
create or replace function public.tmc_miembros(p_empresa uuid)
returns table (user_id uuid, correo text, rol text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.es_equipo() then return; end if;
  return query
    select a.user_id, u.email::text, a.rol, a.created_at
    from public.srv_accesos a join auth.users u on u.id = a.user_id
    where a.empresa_id = p_empresa and a.servicio = 'tablero'
    order by a.created_at;
end;
$$;

-- Portada del cliente: sus empresas, los servicios activos y lo que ya solicitó. Sin cuotas ni datos internos.
create or replace function public.srv_mi_portada()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'empresaId', e.id,
    'nombre', e.nombre,
    'servicios', (
      select coalesce(jsonb_agg(jsonb_build_object('servicio', s.servicio, 'rol', a.rol, 'enlace', s.enlace)), '[]'::jsonb)
      from public.srv_servicios_empresa s
      left join public.srv_accesos a on a.empresa_id = s.empresa_id and a.servicio = s.servicio and a.user_id = m.user_id
      where s.empresa_id = e.id and s.estado = 'activo'
    ),
    'solicitados', (
      select coalesce(jsonb_agg(q.servicio), '[]'::jsonb) from public.srv_solicitudes q
      where q.empresa_id = e.id and q.atendida_at is null
    )
  ) order by e.nombre), '[]'::jsonb)
  from public.miembros_empresa m join public.empresas e on e.id = m.empresa_id
  where m.user_id = auth.uid();
$$;

-- El cliente pide un servicio: queda en la ficha, con una tarea para hoy a nombre del responsable.
-- Devuelve false si ya estaba pedido.
create or replace function public.srv_solicitar(p_empresa uuid, p_servicio text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_nombre text;
begin
  if not privado.es_miembro(p_empresa) then raise exception 'sin acceso a la empresa'; end if;
  select c.nombre into v_nombre from public.srv_catalogo c where c.id = p_servicio;
  if v_nombre is null then raise exception 'servicio desconocido'; end if;
  if exists (select 1 from public.srv_servicios_empresa s where s.empresa_id = p_empresa and s.servicio = p_servicio and s.estado = 'activo') then
    raise exception 'el servicio ya está activo';
  end if;
  insert into public.srv_solicitudes (empresa_id, servicio, user_id) values (p_empresa, p_servicio, auth.uid())
  on conflict do nothing;
  if not found then return false; end if;
  insert into public.actividad_empresa (empresa_id, user_id, tipo, detalle)
  values (p_empresa, auth.uid(), 'solicitud_servicio', jsonb_build_object('servicio', p_servicio));
  insert into public.erp_tareas (empresa_id, titulo, tipo, vence, asignado_id)
  select p_empresa, 'El cliente solicitó: ' || v_nombre, 'llamada', (now() at time zone 'America/Santiago')::date, e.responsable_id
  from public.empresas e where e.id = p_empresa;
  return true;
end;
$$;

revoke execute on function public.srv_mi_rol(uuid, text), public.srv_dar_acceso(uuid, uuid, text, text),
  public.srv_quitar_acceso(uuid, uuid, text), public.srv_personas(uuid), public.srv_mi_portada(),
  public.srv_solicitar(uuid, text) from public, anon;
grant execute on function public.srv_mi_rol(uuid, text), public.srv_dar_acceso(uuid, uuid, text, text),
  public.srv_quitar_acceso(uuid, uuid, text), public.srv_personas(uuid), public.srv_mi_portada(),
  public.srv_solicitar(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Mapa de dependencias
-- ---------------------------------------------------------------------------
-- Las preguntas, reglas y textos viven aquí y no en el repositorio, porque el repositorio es público.
-- Cada cambio es una versión nueva: un mapa conserva la versión con que se respondió.
create table public.dep_cuestionarios (
  version integer generated always as identity primary key,
  contenido jsonb not null check (jsonb_typeof(contenido) = 'object' and octet_length(contenido::text) <= 200000),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.dep_mapas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  nombre text not null check (length(nombre) between 1 and 200),
  cuestionario integer not null references public.dep_cuestionarios (version),
  respuestas jsonb not null default '{}'::jsonb
    check (jsonb_typeof(respuestas) = 'object' and octet_length(respuestas::text) <= 500000),
  -- Sube en 1 con cada cambio de respuestas; sirve para no pisar cambios de otra persona
  version integer not null default 0,
  consentimiento_version text not null check (length(consentimiento_version) between 1 and 50),
  consentimiento_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.dep_mapas (empresa_id, created_at desc);

create or replace function privado.dep_mapas_version()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.version := old.version + (new.respuestas is distinct from old.respuestas)::int;
  new.updated_at := now();
  return new;
end;
$$;
create trigger dep_mapas_version before update on public.dep_mapas
  for each row execute function privado.dep_mapas_version();
revoke execute on function privado.dep_mapas_version() from public, anon, authenticated;

create or replace function privado.dep_ve_cuestionario()
returns boolean language sql stable security definer set search_path = '' as $$
  select privado.es_equipo() or exists (
    select 1 from public.srv_accesos a
    join public.srv_servicios_empresa s on s.empresa_id = a.empresa_id and s.servicio = a.servicio
    where a.user_id = auth.uid() and a.servicio = 'mapa' and s.estado = 'activo'
  );
$$;
revoke execute on function privado.dep_ve_cuestionario() from public, anon;
grant execute on function privado.dep_ve_cuestionario() to authenticated;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------
revoke all on public.srv_catalogo, public.srv_servicios_empresa, public.srv_accesos, public.srv_solicitudes,
  public.dep_cuestionarios, public.dep_mapas from anon, authenticated;
grant select on public.srv_catalogo, public.srv_servicios_empresa, public.srv_accesos, public.srv_solicitudes,
  public.dep_cuestionarios, public.dep_mapas to authenticated;
grant insert (empresa_id, servicio, estado, inicio, cuota_uf, enlace) on public.srv_servicios_empresa to authenticated;
grant update (estado, inicio, cuota_uf, enlace) on public.srv_servicios_empresa to authenticated;
grant update (atendida_at) on public.srv_solicitudes to authenticated;
grant insert (contenido) on public.dep_cuestionarios to authenticated;
grant insert (empresa_id, nombre, cuestionario, consentimiento_version) on public.dep_mapas to authenticated;
grant update (nombre, respuestas) on public.dep_mapas to authenticated;
grant delete on public.dep_mapas to authenticated;

alter table public.srv_catalogo enable row level security;
alter table public.srv_servicios_empresa enable row level security;
alter table public.srv_accesos enable row level security;
alter table public.srv_solicitudes enable row level security;
alter table public.dep_cuestionarios enable row level security;
alter table public.dep_mapas enable row level security;

create policy srv_catalogo_equipo on public.srv_catalogo for select to authenticated using ((select privado.es_equipo()));
create policy srv_servicios_equipo on public.srv_servicios_empresa for all to authenticated
  using ((select privado.es_equipo())) with check ((select privado.es_equipo()));
create policy srv_accesos_equipo on public.srv_accesos for select to authenticated using ((select privado.es_equipo()));
create policy srv_solicitudes_equipo_select on public.srv_solicitudes for select to authenticated using ((select privado.es_equipo()));
create policy srv_solicitudes_equipo_update on public.srv_solicitudes for update to authenticated
  using ((select privado.es_equipo())) with check ((select privado.es_equipo()));

create policy dep_cuestionarios_select on public.dep_cuestionarios for select to authenticated
  using ((select privado.dep_ve_cuestionario()));
create policy dep_cuestionarios_insert on public.dep_cuestionarios for insert to authenticated
  with check ((select privado.es_equipo()));

create policy dep_mapas_select on public.dep_mapas for select to authenticated using (privado.srv_ve(empresa_id, 'mapa'));
create policy dep_mapas_insert on public.dep_mapas for insert to authenticated with check (privado.srv_edita(empresa_id, 'mapa'));
create policy dep_mapas_update on public.dep_mapas for update to authenticated
  using (privado.srv_edita(empresa_id, 'mapa')) with check (privado.srv_edita(empresa_id, 'mapa'));
-- Borrar (por ejemplo, si la empresa retira su consentimiento): el equipo o el dueño
create policy dep_mapas_delete on public.dep_mapas for delete to authenticated
  using ((select privado.es_equipo()) or privado.srv_rol(empresa_id, 'mapa') = 'dueno');
