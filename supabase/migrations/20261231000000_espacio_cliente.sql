-- Espacio del cliente: un lugar por empresa donde el cliente ve cómo va su encargo con Arquivaloris.
-- Junta lo que ya existe (encargos, hoja de ruta de la Mesa y requerimientos) y agrega los seis ejes del método
-- y los acuerdos de reunión. El equipo decide qué se muestra: nada se le muestra al cliente por defecto.
-- El cliente no lee las tablas del ERP: recibe su espacio armado por ws_mi_espacio, sin cobros, horas ni notas internas.

-- ---------------------------------------------------------------------------
-- Seis ejes: puntaje de 1 a 5 y hallazgo, por empresa
-- ---------------------------------------------------------------------------
create table public.ws_ejes (
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  -- Mismos identificadores que EJES en src/lib/espacio/ejes.ts
  eje text not null check (eje in ('evidencia', 'caja', 'riesgo', 'dato', 'flujo', 'control')),
  puntaje smallint check (puntaje between 1 and 5),
  hallazgo text check (length(hallazgo) <= 1000),
  publicado boolean not null default false,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (empresa_id, eje)
);
create trigger ws_ejes_updated_at before update on public.ws_ejes
  for each row execute function privado.tocar_updated_at();

-- Quién cambió el eje lo pone la base
create or replace function privado.ws_quien()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_by := auth.uid();
  return new;
end;
$$;
create trigger ws_ejes_quien before insert or update on public.ws_ejes
  for each row execute function privado.ws_quien();

-- ---------------------------------------------------------------------------
-- Acuerdos de reunión
-- ---------------------------------------------------------------------------
create table public.ws_acuerdos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  fecha date not null default ((now() at time zone 'America/Santiago')::date),
  texto text not null check (length(texto) between 1 and 1000),
  visible_cliente boolean not null default false,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.ws_acuerdos (empresa_id, fecha desc);

-- ---------------------------------------------------------------------------
-- Permisos: el equipo escribe; el cliente no lee estas tablas directamente
-- ---------------------------------------------------------------------------
revoke all on public.ws_ejes, public.ws_acuerdos from anon, authenticated;
grant select, delete on public.ws_ejes, public.ws_acuerdos to authenticated;
grant insert (empresa_id, eje, puntaje, hallazgo, publicado), update (puntaje, hallazgo, publicado) on public.ws_ejes to authenticated;
grant insert (empresa_id, fecha, texto, visible_cliente), update (fecha, texto, visible_cliente) on public.ws_acuerdos to authenticated;

alter table public.ws_ejes enable row level security;
alter table public.ws_acuerdos enable row level security;
create policy ws_ejes_equipo on public.ws_ejes for all to authenticated
  using ((select privado.es_equipo())) with check ((select privado.es_equipo()));
create policy ws_acuerdos_equipo on public.ws_acuerdos for all to authenticated
  using ((select privado.es_equipo())) with check ((select privado.es_equipo()));

-- El equipo marca qué requerimientos de la Mesa ve el cliente (la columna ya existía, sin permiso para cambiarla)
grant update (visible_cliente) on public.mesa_requerimientos to authenticated;

-- ---------------------------------------------------------------------------
-- Lo que ve el cliente
-- ---------------------------------------------------------------------------
-- Su espacio armado: encargos vigentes con su hoja de ruta, requerimientos marcados como visibles, ejes publicados
-- y acuerdos visibles. Sin cobros, horas, condiciones, observaciones internas ni enlaces. El equipo lo usa como vista previa.
create or replace function public.ws_mi_espacio(p_empresa uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
begin
  if not (privado.es_equipo() or privado.es_miembro(p_empresa)) then
    raise exception 'sin acceso a la empresa';
  end if;
  select jsonb_build_object(
    'empresaId', e.id,
    'nombre', e.nombre,
    'rol', (select m.rol from public.miembros_empresa m where m.empresa_id = e.id and m.user_id = auth.uid()),
    'encargos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', g.id,
        'nombre', g.nombre,
        'estado', g.estado,
        'inicio', g.inicio,
        'responsable', (select q.nombre from public.equipo q where q.user_id = g.responsable_id),
        'etapas', (
          select coalesce(jsonb_agg(jsonb_build_object('numero', t.numero, 'nombre', t.nombre, 'estado', t.estado) order by t.numero), '[]'::jsonb)
          from public.mesa_etapas t where t.encargo_id = g.id
        )
      ) order by g.inicio desc), '[]'::jsonb)
      from public.erp_encargos g where g.empresa_id = e.id and g.estado <> 'terminado'
    ),
    'requerimientos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', r.id,
        'codigo', r.codigo,
        'descripcion', r.descripcion,
        'finalidad', r.finalidad,
        'comprometidoEl', r.comprometido_el,
        'estado', r.estado,
        'entregado', r.enlace is not null,
        'encargo', g.nombre
      ) order by r.comprometido_el nulls last, r.codigo), '[]'::jsonb)
      from public.mesa_requerimientos r join public.erp_encargos g on g.id = r.encargo_id
      where g.empresa_id = e.id and g.estado <> 'terminado' and r.visible_cliente and not r.archivado
    ),
    'ejes', (
      select coalesce(jsonb_agg(jsonb_build_object('eje', x.eje, 'puntaje', x.puntaje, 'hallazgo', x.hallazgo)), '[]'::jsonb)
      from public.ws_ejes x where x.empresa_id = e.id and x.publicado and x.puntaje is not null
    ),
    'acuerdos', (
      select coalesce(jsonb_agg(jsonb_build_object('fecha', a.fecha, 'texto', a.texto) order by a.fecha desc, a.created_at desc), '[]'::jsonb)
      from (select * from public.ws_acuerdos y where y.empresa_id = e.id and y.visible_cliente order by y.fecha desc, y.created_at desc limit 20) a
    )
  ) into v
  from public.empresas e where e.id = p_empresa;
  return v;
end;
$$;

-- El cliente entrega el enlace de un documento pedido. Solo dueño o editor de la empresa, solo requerimientos que
-- el equipo le mostró y que esperan algo del cliente. Pasa a "recibido" y deja una tarea para hoy a quien lo analiza.
create or replace function public.ws_entregar(p_requerimiento uuid, p_enlace text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_empresa uuid;
  v_estado text;
  v_codigo text;
  v_asignado uuid;
begin
  select g.empresa_id, r.estado, r.codigo, coalesce(r.analista_id, g.responsable_id)
    into v_empresa, v_estado, v_codigo, v_asignado
  from public.mesa_requerimientos r join public.erp_encargos g on g.id = r.encargo_id
  where r.id = p_requerimiento and r.visible_cliente and not r.archivado and g.estado = 'activo';
  if v_empresa is null then raise exception 'requerimiento no encontrado'; end if;
  if not exists (
    select 1 from public.miembros_empresa m
    where m.empresa_id = v_empresa and m.user_id = auth.uid() and m.rol in ('dueno', 'editor')
  ) then
    raise exception 'tu cuenta no puede entregar documentos de esta empresa';
  end if;
  if v_estado not in ('pendiente_solicitar', 'solicitado', 'observado') then
    raise exception 'este requerimiento ya fue entregado';
  end if;
  if p_enlace is null or p_enlace !~ '^https://[^\s]{4,}$' or length(p_enlace) > 2000 then
    raise exception 'el enlace no es válido';
  end if;
  update public.mesa_requerimientos set enlace = p_enlace, estado = 'recibido' where id = p_requerimiento;
  insert into public.actividad_empresa (empresa_id, user_id, tipo, detalle)
  values (v_empresa, auth.uid(), 'entrega_requerimiento', jsonb_build_object('codigo', v_codigo));
  insert into public.erp_tareas (empresa_id, titulo, tipo, vence, asignado_id)
  values (v_empresa, 'El cliente entregó ' || v_codigo || ': revisar el documento', 'seguimiento',
          (now() at time zone 'America/Santiago')::date, v_asignado);
end;
$$;

revoke execute on function public.ws_mi_espacio(uuid), public.ws_entregar(uuid, text) from public, anon;
grant execute on function public.ws_mi_espacio(uuid), public.ws_entregar(uuid, text) to authenticated;
revoke execute on function privado.ws_quien() from public, anon, authenticated;
