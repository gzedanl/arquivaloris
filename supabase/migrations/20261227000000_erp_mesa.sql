-- ERP: Mesa de trabajo de un encargo (fase 1). Hoja de ruta por etapas con condiciones de avance,
-- requerimientos de información con su enlace al documento y un historial de cambios que escribe la base.
-- Solo el equipo la ve. Los documentos del cliente no se guardan aquí: solo el enlace a donde viven.

-- ---------------------------------------------------------------------------
-- Etapas y condiciones de avance
-- ---------------------------------------------------------------------------
create table public.mesa_etapas (
  id uuid primary key default gen_random_uuid(),
  encargo_id uuid not null references public.erp_encargos (id) on delete cascade,
  numero smallint not null check (numero between 0 and 20),
  nombre text not null check (length(nombre) between 1 and 200),
  objetivo text check (length(objetivo) <= 2000),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'en_curso', 'cerrada')),
  inicio date,
  fin date,
  cerrada_por uuid references auth.users (id) on delete set null,
  cerrada_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (encargo_id, numero),
  unique (id, encargo_id),
  check ((estado = 'cerrada') = (cerrada_at is not null))
);
create trigger mesa_etapas_updated_at before update on public.mesa_etapas
  for each row execute function privado.tocar_updated_at();

create table public.mesa_condiciones (
  id uuid primary key default gen_random_uuid(),
  etapa_id uuid not null,
  encargo_id uuid not null,
  texto text not null check (length(texto) between 1 and 500),
  orden smallint not null default 0,
  cumplida_at timestamptz,
  cumplida_por uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (etapa_id, encargo_id) references public.mesa_etapas (id, encargo_id) on delete cascade
);
create index on public.mesa_condiciones (etapa_id);
create trigger mesa_condiciones_updated_at before update on public.mesa_condiciones
  for each row execute function privado.tocar_updated_at();

-- Una etapa no se cierra por plazo: solo un administrador la cierra, y solo con todas sus condiciones cumplidas.
create or replace function privado.mesa_etapa_reglas()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.estado = 'cerrada' and old.estado <> 'cerrada' then
    if not privado.es_admin() then
      raise exception 'Solo un administrador cierra una etapa';
    end if;
    if exists (select 1 from public.mesa_condiciones c where c.etapa_id = new.id and c.cumplida_at is null) then
      raise exception 'La etapa tiene condiciones pendientes';
    end if;
    new.cerrada_at := now();
    new.cerrada_por := auth.uid();
  elsif old.estado = 'cerrada' and new.estado <> 'cerrada' then
    if not privado.es_admin() then
      raise exception 'Solo un administrador reabre una etapa';
    end if;
    new.cerrada_at := null;
    new.cerrada_por := null;
  else
    new.cerrada_at := old.cerrada_at;
    new.cerrada_por := old.cerrada_por;
  end if;
  return new;
end;
$$;
create trigger mesa_etapa_reglas before update on public.mesa_etapas
  for each row execute function privado.mesa_etapa_reglas();

-- Quién marcó la condición lo pone la base, no la pantalla. Una etapa cerrada no cambia sus condiciones.
create or replace function privado.mesa_condicion_reglas()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.mesa_etapas e where e.id = coalesce(new.etapa_id, old.etapa_id) and e.estado = 'cerrada') then
    raise exception 'La etapa está cerrada: reábrela para cambiar sus condiciones';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  if new.cumplida_at is not null and (tg_op = 'INSERT' or old.cumplida_at is null) then
    new.cumplida_at := now();
    new.cumplida_por := auth.uid();
  elsif new.cumplida_at is null then
    new.cumplida_por := null;
  elsif tg_op = 'UPDATE' then
    new.cumplida_at := old.cumplida_at;
    new.cumplida_por := old.cumplida_por;
  end if;
  return new;
end;
$$;
create trigger mesa_condicion_reglas before insert or update or delete on public.mesa_condiciones
  for each row execute function privado.mesa_condicion_reglas();

-- ---------------------------------------------------------------------------
-- Requerimientos de información (Data Room del diagnóstico)
-- ---------------------------------------------------------------------------
create table public.mesa_requerimientos (
  id uuid primary key default gen_random_uuid(),
  encargo_id uuid not null references public.erp_encargos (id) on delete cascade,
  -- Prefijo de la categoría y correlativo, por ejemplo FIN-003. Lo calcula la aplicación; no se repite en el encargo.
  codigo text not null check (codigo ~ '^[A-Z]{2,5}-[0-9]{3,4}$'),
  -- Clave de categoría: CATEGORIAS_REQUERIMIENTO en src/lib/erp/mesa.ts
  categoria text not null check (categoria ~ '^[a-z_]{2,40}$'),
  descripcion text not null check (length(descripcion) between 1 and 1000),
  finalidad text check (length(finalidad) <= 1000),
  prioridad text not null default 'media' check (prioridad in ('alta', 'media', 'baja')),
  -- Quién lo entrega en el cliente (nombre o cargo) y quién del equipo lo analiza
  proveedor text check (length(proveedor) <= 200),
  analista_id uuid references public.equipo (user_id) on delete set null,
  solicitado_el date,
  comprometido_el date,
  estado text not null default 'pendiente_solicitar'
    check (estado in ('pendiente_solicitar', 'solicitado', 'recibido', 'en_revision', 'observado', 'validado')),
  -- Solo el enlace al documento (Drive u otro), nunca el archivo
  enlace text check (enlace ~ '^https://[^\s]{4,}$' and length(enlace) <= 2000),
  observaciones text check (length(observaciones) <= 4000),
  etapa_id uuid references public.mesa_etapas (id) on delete set null,
  -- Para el futuro informe al cliente; por defecto nada se le muestra
  visible_cliente boolean not null default false,
  archivado boolean not null default false,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (encargo_id, codigo),
  check (estado <> 'validado' or (enlace is not null and analista_id is not null))
);
create index on public.mesa_requerimientos (encargo_id, estado);
create trigger mesa_requerimientos_updated_at before update on public.mesa_requerimientos
  for each row execute function privado.tocar_updated_at();

-- ---------------------------------------------------------------------------
-- Historial: cada alta, cambio de campo y baja queda aquí. Lo escribe un disparador; nadie lo edita.
-- ---------------------------------------------------------------------------
create table public.mesa_cambios (
  id bigint generated always as identity primary key,
  encargo_id uuid not null references public.erp_encargos (id) on delete cascade,
  tabla text not null,
  fila_id uuid not null,
  campo text not null,
  antes text,
  despues text,
  user_id uuid references auth.users (id) on delete set null,
  at timestamptz not null default now()
);
create index on public.mesa_cambios (encargo_id, at desc);
create index on public.mesa_cambios (fila_id, at desc);

create or replace function privado.mesa_registrar()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  viejo jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
  nuevo jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
  fila jsonb := case when tg_op = 'DELETE' then viejo else nuevo end;
  k text;
begin
  -- Si se borra el encargo completo, su historial se va con él
  if not exists (select 1 from public.erp_encargos e where e.id = (fila ->> 'encargo_id')::uuid) then
    return null;
  end if;
  if tg_op = 'INSERT' then
    insert into public.mesa_cambios (encargo_id, tabla, fila_id, campo, despues, user_id)
    values ((fila ->> 'encargo_id')::uuid, tg_table_name, (fila ->> 'id')::uuid, 'creado', null, auth.uid());
  elsif tg_op = 'DELETE' then
    insert into public.mesa_cambios (encargo_id, tabla, fila_id, campo, antes, user_id)
    values ((fila ->> 'encargo_id')::uuid, tg_table_name, (fila ->> 'id')::uuid, 'borrado', null, auth.uid());
  else
    for k in select jsonb_object_keys(nuevo) loop
      continue when k in ('updated_at', 'created_at', 'cerrada_por', 'cumplida_por');
      if (viejo -> k) is distinct from (nuevo -> k) then
        insert into public.mesa_cambios (encargo_id, tabla, fila_id, campo, antes, despues, user_id)
        values ((fila ->> 'encargo_id')::uuid, tg_table_name, (fila ->> 'id')::uuid, k, viejo ->> k, nuevo ->> k, auth.uid());
      end if;
    end loop;
  end if;
  return null;
end;
$$;
revoke execute on function privado.mesa_registrar() from public, anon, authenticated;

create trigger mesa_etapas_registro after insert or update or delete on public.mesa_etapas
  for each row execute function privado.mesa_registrar();
create trigger mesa_condiciones_registro after insert or update or delete on public.mesa_condiciones
  for each row execute function privado.mesa_registrar();
create trigger mesa_requerimientos_registro after insert or update or delete on public.mesa_requerimientos
  for each row execute function privado.mesa_registrar();

-- ---------------------------------------------------------------------------
-- Permisos: solo el equipo, ni clientes ni inversionistas
-- ---------------------------------------------------------------------------
revoke all on public.mesa_etapas, public.mesa_condiciones, public.mesa_requerimientos, public.mesa_cambios from anon, authenticated;
grant select, delete on public.mesa_etapas, public.mesa_condiciones, public.mesa_requerimientos to authenticated;
grant select on public.mesa_cambios to authenticated;
grant insert (encargo_id, numero, nombre, objetivo, estado, inicio, fin),
  update (nombre, objetivo, estado, inicio, fin)
  on public.mesa_etapas to authenticated;
grant insert (etapa_id, encargo_id, texto, orden, cumplida_at),
  update (texto, orden, cumplida_at)
  on public.mesa_condiciones to authenticated;
grant insert (encargo_id, codigo, categoria, descripcion, finalidad, prioridad, proveedor, analista_id, solicitado_el, comprometido_el, estado, enlace, observaciones, etapa_id),
  update (categoria, descripcion, finalidad, prioridad, proveedor, analista_id, solicitado_el, comprometido_el, estado, enlace, observaciones, etapa_id, archivado)
  on public.mesa_requerimientos to authenticated;

alter table public.mesa_etapas enable row level security;
alter table public.mesa_condiciones enable row level security;
alter table public.mesa_requerimientos enable row level security;
alter table public.mesa_cambios enable row level security;

create policy mesa_etapas_equipo on public.mesa_etapas for all to authenticated
  using ((select privado.es_equipo())) with check ((select privado.es_equipo()));
create policy mesa_condiciones_equipo on public.mesa_condiciones for all to authenticated
  using ((select privado.es_equipo())) with check ((select privado.es_equipo()));
create policy mesa_requerimientos_equipo on public.mesa_requerimientos for all to authenticated
  using ((select privado.es_equipo())) with check ((select privado.es_equipo()));
-- Los requerimientos no se borran: se archivan (el historial guarda igual un borrado si un administrador lo hace)
create policy mesa_requerimientos_borrar on public.mesa_requerimientos as restrictive for delete to authenticated
  using ((select privado.es_admin()));
create policy mesa_cambios_equipo on public.mesa_cambios for select to authenticated
  using ((select privado.es_equipo()));
