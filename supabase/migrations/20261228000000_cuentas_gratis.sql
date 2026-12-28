-- Cuentas gratuitas: un prospecto prueba las aplicaciones gratuitas en /herramientas, deja sus datos y confirma
-- su correo. Recién ahí entra al ERP, con su resultado y una tarea para llamarlo.
--
-- Todo esto lo llama solo el servidor (service_role). Nada queda en la ficha ni da acceso antes de confirmar.

create table public.srv_registros (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(nombre) between 1 and 120),
  empresa text not null check (length(empresa) between 1 and 160),
  correo text not null check (correo = lower(correo) and length(correo) <= 200),
  telefono text not null check (length(telefono) between 1 and 40),
  herramienta text not null check (herramienta in ('mapa', 'solvencia', 'capital')),
  -- mapa: las respuestas. solvencia: {corte, moneda, cifras}. capital: null (el simulador no guarda nada).
  -- Se borra al activar la cuenta: queda solo en el mapa o el balance de la empresa.
  datos jsonb check (datos is null or (jsonb_typeof(datos) = 'object' and octet_length(datos::text) <= 500000)),
  -- Versión del cuestionario o modelo con que se respondió
  modelo integer,
  -- Lo que lee el equipo en la ficha
  resumen text not null check (length(resumen) <= 600),
  -- La cuenta nunca ha entrado: al confirmar el correo crea su clave
  pide_clave boolean not null,
  consentimiento_version text not null check (length(consentimiento_version) between 1 and 50),
  created_at timestamptz not null default now(),
  usado_at timestamptz,
  empresa_id uuid references public.empresas (id) on delete cascade,
  item_id uuid,
  check ((herramienta = 'capital') = (modelo is null))
);
create index on public.srv_registros (created_at) where usado_at is null;

-- Correos con enlace enviados en el último día, para poner un tope
create table public.srv_envios (
  id bigint generated always as identity primary key,
  correo text not null,
  created_at timestamptz not null default now()
);
create index on public.srv_envios (created_at);

revoke all on public.srv_registros, public.srv_envios from anon, authenticated;
alter table public.srv_registros enable row level security;
alter table public.srv_envios enable row level security;

-- Tope de correos: 4 por hora a una misma dirección y 100 por hora en total. Cuenta el envío si lo permite.
create or replace function public.srv_puede_enviar(p_correo text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('srv_envios'));
  delete from public.srv_envios where created_at < now() - interval '1 day';
  -- Quien no confirma su correo en 30 días no deja datos aquí
  delete from public.srv_registros where usado_at is null and created_at < now() - interval '30 days';
  if (select count(*) >= 100 or count(*) filter (where correo = lower(p_correo)) >= 4
      from public.srv_envios where created_at > now() - interval '1 hour') then
    return false;
  end if;
  insert into public.srv_envios (correo) values (lower(p_correo));
  return true;
end;
$$;

-- Activa la cuenta de quien ya confirmó su correo. Repetirla con el mismo registro devuelve lo mismo.
create or replace function public.srv_activar_registro(p_registro uuid, p_user uuid)
returns table (empresa_id uuid, item_id uuid, nueva boolean) language plpgsql security invoker set search_path = '' as $$
#variable_conflict use_column
declare
  r public.srv_registros%rowtype;
  v_empresa uuid;
  v_rol text;
  v_item uuid;
  v_estado text;
  v_parecida uuid;
  v_nueva boolean := false;
  v_servicio text;
  v_titulo constant text := 'Llamar: creó su cuenta gratuita';
begin
  select * into r from public.srv_registros s where s.id = p_registro for update;
  if not found then raise exception 'registro no encontrado'; end if;
  -- El registro lo escribió cualquiera: solo sirve a quien demostró que el correo es suyo
  if public.sala_usuario_por_correo(r.correo) is distinct from p_user then raise exception 'el registro es de otro correo'; end if;
  if r.usado_at is not null then
    return query select r.empresa_id, r.item_id, false;
    return;
  end if;
  -- Dos registros del mismo correo a la vez no crean dos empresas
  perform pg_advisory_xact_lock(hashtext(r.correo));

  -- 1) Ya es de una empresa y puede editar: es esa
  select m.empresa_id, m.rol into v_empresa, v_rol from public.miembros_empresa m
  where m.user_id = p_user and m.rol in ('dueno', 'editor') order by m.created_at desc limit 1;

  if v_empresa is null then
    v_rol := 'dueno';
    select c.empresa_id into v_parecida from public.contactos c
    where lower(c.correo) = r.correo order by c.created_at desc limit 1;
    -- 2) Es contacto de una empresa donde todavía no entra nadie ni hay datos: también es esa.
    --    Si ya los hay, no se le abren por ser contacto: empresa aparte, con aviso al equipo.
    if v_parecida is not null
      and not exists (select 1 from public.miembros_empresa m where m.empresa_id = v_parecida)
      and not exists (select 1 from public.dep_mapas m where m.empresa_id = v_parecida)
      and not exists (select 1 from public.sol_evaluaciones e where e.empresa_id = v_parecida)
      and not exists (select 1 from public.neg_diagnosticos d where d.empresa_id = v_parecida) then
      v_empresa := v_parecida;
      v_parecida := null;
    else
      insert into public.empresas (nombre, origen) values (r.empresa, 'herramientas') returning id into v_empresa;
      insert into public.contactos (empresa_id, nombre, correo, telefono) values (v_empresa, r.nombre, r.correo, r.telefono);
      v_nueva := true;
    end if;
    insert into public.miembros_empresa (empresa_id, user_id, rol) values (v_empresa, p_user, v_rol);
  end if;

  update public.contactos c set telefono = r.telefono
  where c.empresa_id = v_empresa and lower(c.correo) = r.correo and c.telefono is null;
  select e.estado_comercial into v_estado from public.empresas e where e.id = v_empresa for update;
  if v_estado = 'descartado' then
    update public.empresas e set estado_comercial = 'nuevo', motivo_descarte = null where e.id = v_empresa;
    insert into public.actividad_empresa (empresa_id, user_id, tipo, detalle)
    values (v_empresa, p_user, 'estado', jsonb_build_object('de', 'descartado', 'a', 'nuevo'));
  end if;

  -- Solo las gratuitas. Si la empresa ya tenía una, se respeta su estado y a quién le dio acceso.
  foreach v_servicio in array array['mapa', 'solvencia', 'capital'] loop
    insert into public.srv_servicios_empresa (empresa_id, servicio) values (v_empresa, v_servicio) on conflict do nothing;
    if found then
      insert into public.srv_accesos (empresa_id, user_id, servicio, rol) values (v_empresa, p_user, v_servicio, v_rol);
    end if;
  end loop;

  if exists (
    select 1 from public.srv_accesos a join public.srv_servicios_empresa s on s.empresa_id = a.empresa_id and s.servicio = a.servicio
    where a.empresa_id = v_empresa and a.user_id = p_user and a.servicio = r.herramienta and a.rol in ('dueno', 'editor') and s.estado = 'activo'
  ) then
    if r.herramienta = 'mapa' then
      insert into public.dep_mapas (empresa_id, nombre, cuestionario, respuestas, consentimiento_version, consentimiento_at, created_by)
      values (v_empresa, 'Primer mapa', r.modelo, r.datos, r.consentimiento_version, r.created_at, p_user) returning id into v_item;
    elsif r.herramienta = 'solvencia' then
      -- Si ya hay un balance con esa fecha, manda el que estaba
      insert into public.sol_evaluaciones (empresa_id, corte, modelo, moneda, cifras, consentimiento_version, consentimiento_at, created_by)
      values (v_empresa, (r.datos ->> 'corte')::date, r.modelo, r.datos ->> 'moneda', r.datos -> 'cifras', r.consentimiento_version, r.created_at, p_user)
      on conflict do nothing returning id into v_item;
    end if;
  end if;

  insert into public.actividad_empresa (empresa_id, user_id, tipo, detalle)
  values (v_empresa, p_user, 'cuenta_gratis', jsonb_build_object('nombre', r.nombre, 'resumen', r.resumen, 'parecida', v_parecida));
  if not exists (select 1 from public.erp_tareas t where t.empresa_id = v_empresa and t.titulo = v_titulo and t.hecha_at is null) then
    insert into public.erp_tareas (empresa_id, titulo, detalle, tipo, vence, asignado_id)
    select v_empresa, v_titulo, r.nombre || ' · ' || r.telefono || E'\n' || r.resumen
        || case when v_parecida is null then '' else E'\nSu correo ya figura en otra empresa del ERP: revisa si es la misma.' end,
      'llamada', (now() at time zone 'America/Santiago')::date, e.responsable_id
    from public.empresas e where e.id = v_empresa;
  end if;

  update public.srv_registros s set usado_at = now(), datos = null, empresa_id = v_empresa, item_id = v_item where s.id = p_registro;
  return query select v_empresa, v_item, v_nueva;
end;
$$;

revoke execute on function public.srv_puede_enviar(text), public.srv_activar_registro(uuid, uuid) from public, anon, authenticated;
grant execute on function public.srv_puede_enviar(text), public.srv_activar_registro(uuid, uuid) to service_role;
