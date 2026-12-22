-- ERP: equipo, ítems de cobro, pagos y liquidaciones de cada encargo.
-- Adaptado del módulo Arquivaloris de Vantra: el proyecto es el encargo que ya existe y cada pago queda también en Cobranza.
-- Los participantes (consultores y quien trae clientes) son los de erp_config.config.reparto; aquí se guarda su id.
-- Pagos y liquidaciones solo se escriben con las funciones de este archivo: cobro, reparto y Cobranza cambian juntos o no cambian.

create table public.erp_acuerdos (
  encargo_id uuid primary key references public.erp_encargos (id) on delete cascade,
  consultor_a text not null check (length(consultor_a) between 1 and 60),
  consultor_b text check (length(consultor_b) between 1 and 60),
  -- Quien trajo al cliente. Sin él, su parte queda en la empresa.
  referidor text check (length(referidor) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (consultor_b is distinct from consultor_a)
);
create trigger erp_acuerdos_updated_at before update on public.erp_acuerdos
  for each row execute function privado.tocar_updated_at();

create table public.erp_items (
  id uuid primary key default gen_random_uuid(),
  encargo_id uuid not null references public.erp_encargos (id) on delete cascade,
  nombre text not null check (length(nombre) between 1 and 300),
  forma text not null check (forma in ('unico', 'cuotas', 'mensual', 'exito')),
  moneda text not null default 'UF' check (moneda in ('UF', 'CLP')),
  -- Total del ítem, o valor de cada mes. El éxito no tiene valor fijo: tiene fee_pct.
  valor numeric(14, 2) check (valor > 0),
  cuotas int check (cuotas between 2 and 60),
  -- Solo mensual: desde cuándo se cobra y, si está pactado, por cuántos meses.
  inicio date,
  meses int check (meses between 1 and 120),
  fee_pct numeric(5, 2) check (fee_pct > 0 and fee_pct <= 100),
  activo boolean not null default true,
  -- Lo pagado por este ítem se rebaja de la comisión de éxito.
  descuenta_exito boolean not null default false,
  pct_consultores numeric(5, 2) not null default 70 check (pct_consultores between 0 and 100),
  pct_referidor numeric(5, 2) not null default 10 check (pct_referidor between 0 and 100),
  -- Null = los consultores del encargo.
  consultor_a text check (length(consultor_a) between 1 and 60),
  consultor_b text check (length(consultor_b) between 1 and 60),
  pct_consultor_a int check (pct_consultor_a in (100, 90, 80, 70, 60, 50, 40, 30, 20, 10)),
  created_at timestamptz not null default now(),
  check (pct_consultores + pct_referidor <= 100),
  check (consultor_b is null or (consultor_a is not null and consultor_b <> consultor_a)),
  check ((forma = 'exito') = (fee_pct is not null)),
  check ((forma = 'exito') = (valor is null)),
  check (forma <> 'exito' or (moneda = 'CLP' and not descuenta_exito and pct_referidor = 0)),
  check ((forma = 'cuotas') = (cuotas is not null)),
  check ((forma = 'mensual') = (inicio is not null)),
  check (forma = 'mensual' or meses is null)
);
create index on public.erp_items (encargo_id);

alter table public.erp_cobros
  add column item_id uuid references public.erp_items (id),
  -- true: lo creó un pago que no estaba agendado; se borra con ese pago.
  add column automatico boolean not null default false;
create index on public.erp_cobros (item_id);

create table public.erp_pagos (
  id uuid primary key default gen_random_uuid(),
  encargo_id uuid not null references public.erp_encargos (id),
  item_id uuid not null references public.erp_items (id),
  cobro_id uuid references public.erp_cobros (id),
  fecha date not null,
  -- Éxito: monto levantado o cobrado sobre el que se aplica el %.
  monto_base numeric(16, 2) check (monto_base > 0),
  -- Demás ítems: lo pagado en la moneda del ítem, para saber cuánto falta.
  monto_origen numeric(14, 2) check (monto_origen > 0),
  uf_valor numeric(12, 2) check (uf_valor > 0),
  -- Pesos sin IVA que se reparten.
  monto_neto numeric(14, 0) not null check (monto_neto >= 0),
  descuento numeric(14, 0) not null default 0 check (descuento >= 0),
  nota text check (length(nota) <= 1000),
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  check ((monto_base is null) <> (monto_origen is null))
);
create index on public.erp_pagos (encargo_id);
create index on public.erp_pagos (item_id);
create index on public.erp_pagos (cobro_id);

-- Foto del reparto de cada pago: cambiar el equipo o el ítem después no altera lo ya liquidado.
create table public.erp_liquidaciones (
  id uuid primary key default gen_random_uuid(),
  pago_id uuid not null references public.erp_pagos (id) on delete cascade,
  rol text not null check (rol in ('consultor', 'referidor', 'empresa')),
  participante_id text,
  beneficiario text,
  pct numeric(6, 2) not null,
  monto numeric(14, 0) not null check (monto >= 0),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'pagado')),
  fecha_pago date,
  check ((rol = 'empresa') = (participante_id is null)),
  check ((rol = 'empresa') = (beneficiario is null)),
  check ((estado = 'pagado') = (fecha_pago is not null))
);
create index on public.erp_liquidaciones (pago_id);

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------
revoke all on public.erp_acuerdos, public.erp_items, public.erp_pagos, public.erp_liquidaciones from anon, authenticated;
grant select, insert, update, delete on public.erp_acuerdos to authenticated;
grant select, insert, update, delete on public.erp_items to authenticated;
grant select on public.erp_pagos, public.erp_liquidaciones to authenticated;
grant insert (item_id) on public.erp_cobros to authenticated;

alter table public.erp_acuerdos enable row level security;
alter table public.erp_items enable row level security;
alter table public.erp_pagos enable row level security;
alter table public.erp_liquidaciones enable row level security;

create policy erp_acuerdos_admin on public.erp_acuerdos for all to authenticated
  using ((select privado.es_admin())) with check ((select privado.es_admin()));
-- Cualquiera del equipo abre un encargo desde una propuesta, y eso crea sus ítems. Cambiarlos es del administrador.
create policy erp_items_select on public.erp_items for select to authenticated using ((select privado.es_equipo()));
create policy erp_items_insert on public.erp_items for insert to authenticated with check ((select privado.es_equipo()));
create policy erp_items_update on public.erp_items for update to authenticated
  using ((select privado.es_admin())) with check ((select privado.es_admin()));
create policy erp_items_delete on public.erp_items for delete to authenticated using ((select privado.es_admin()));
create policy erp_pagos_admin on public.erp_pagos for select to authenticated using ((select privado.es_admin()));
create policy erp_liquidaciones_admin on public.erp_liquidaciones for select to authenticated using ((select privado.es_admin()));

-- ---------------------------------------------------------------------------
-- Un cobro ligado a un ítem se paga registrando el pago (para que se reparta), no marcándolo a mano
-- ---------------------------------------------------------------------------
create or replace function privado.erp_cobro_reglas()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_pagos int;
  v_pagado numeric;
begin
  if old.estado in ('facturado', 'pagado') and (
    new.monto is distinct from old.monto or new.moneda is distinct from old.moneda or new.concepto is distinct from old.concepto
  ) then
    raise exception 'El cobro ya fue facturado: anúlalo y crea otro';
  end if;
  if old.estado = 'anulado' and new.estado <> 'anulado' then
    raise exception 'El cobro está anulado';
  end if;
  if old.item_id is not null and new.estado is distinct from old.estado and new.estado in ('pagado', 'anulado') then
    select count(*), coalesce(sum(monto_origen), 0) into v_pagos, v_pagado from public.erp_pagos where cobro_id = old.id;
    if new.estado = 'anulado' and v_pagos > 0 then
      raise exception 'El cobro tiene pagos registrados: elimínalos primero en el encargo';
    end if;
    if new.estado = 'pagado' and (v_pagos = 0 or (old.origen <> 'exito' and v_pagado < old.monto - 0.005)) then
      raise exception 'Este cobro se reparte: registra el pago en el encargo';
    end if;
  end if;
  return new;
end;
$$;

-- Pesos ya pagados por ítems que se descuentan y que aún no se rebajan de una comisión de éxito
create function privado.erp_saldo_exito(p_encargo uuid)
returns numeric language sql stable security definer set search_path = '' as $$
  select greatest(0, coalesce(sum(case when i.descuenta_exito then p.monto_neto else 0 end) - sum(p.descuento), 0))
  from public.erp_pagos p join public.erp_items i on i.id = p.item_id
  where p.encargo_id = p_encargo;
$$;
revoke execute on function privado.erp_saldo_exito(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Registrar un pago: pago, reparto y Cobranza en una sola transacción. El servidor calcula; aquí se comprueba.
-- ---------------------------------------------------------------------------
create function public.erp_registrar_pago(
  p_item uuid, p_cobro uuid, p_fecha date, p_monto numeric, p_uf numeric,
  p_neto numeric, p_descuento numeric, p_nota text, p_reparto jsonb
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_item public.erp_items%rowtype;
  v_cobro public.erp_cobros%rowtype;
  v_pago uuid;
  v_cobro_id uuid := p_cobro;
  v_exito boolean;
  v_bruto numeric;
  v_pagado numeric;
begin
  if not privado.es_admin() then raise exception 'Solo un administrador registra pagos'; end if;
  select * into v_item from public.erp_items where id = p_item;
  if not found then raise exception 'El ítem no existe'; end if;
  -- Un pago a la vez por encargo: evita cobrar o descontar dos veces lo mismo.
  perform 1 from public.erp_encargos where id = v_item.encargo_id for update;
  select * into v_item from public.erp_items where id = p_item;

  v_exito := v_item.forma = 'exito';
  if p_monto is null or p_monto <= 0 then raise exception 'El monto debe ser mayor que cero'; end if;
  if v_exito then
    v_bruto := round(p_monto * v_item.fee_pct / 100);
    if abs(p_descuento - least(v_bruto, privado.erp_saldo_exito(v_item.encargo_id))) > 1 then
      raise exception 'Lo pagado por descontar cambió: recarga la página y vuelve a intentar';
    end if;
  else
    if p_descuento <> 0 then raise exception 'Solo la comisión de éxito lleva descuento'; end if;
    if v_item.moneda = 'UF' and coalesce(p_uf, 0) <= 0 then raise exception 'Falta el valor de la UF'; end if;
    v_bruto := round(p_monto * case when v_item.moneda = 'UF' then p_uf else 1 end);
    if v_bruto <= 0 then raise exception 'El monto a repartir queda en cero'; end if;
    if v_item.forma <> 'mensual' then
      select coalesce(sum(monto_origen), 0) into v_pagado from public.erp_pagos where item_id = p_item;
      if v_pagado + p_monto > v_item.valor + 0.005 then raise exception 'El pago supera lo que falta cobrar de este ítem'; end if;
    end if;
  end if;
  if abs(p_neto - (v_bruto - p_descuento)) > 1 then raise exception 'El monto neto no cuadra'; end if;
  if (select coalesce(sum(r.monto), -1) from jsonb_to_recordset(p_reparto) as r(monto numeric)) <> p_neto then
    raise exception 'El reparto no suma lo cobrado';
  end if;

  if p_cobro is not null then
    select * into v_cobro from public.erp_cobros where id = p_cobro for update;
    if not found or v_cobro.item_id is distinct from p_item or v_cobro.estado not in ('pendiente', 'facturado') then
      raise exception 'El cobro no está abierto o es de otro ítem';
    end if;
  elsif p_neto > 0 then
    insert into public.erp_cobros (encargo_id, item_id, concepto, origen, moneda, monto, vence, estado, pagado_el, base_exito, pct_exito, automatico)
    values (
      v_item.encargo_id, p_item, v_item.nombre, case when v_item.forma = 'cuotas' then 'unico' else v_item.forma end, v_item.moneda,
      case when v_exito then p_neto else p_monto end, p_fecha, 'pagado', p_fecha,
      case when v_exito then p_monto end, v_item.fee_pct, true
    )
    returning id into v_cobro_id;
  end if;

  insert into public.erp_pagos (encargo_id, item_id, cobro_id, fecha, monto_base, monto_origen, uf_valor, monto_neto, descuento, nota)
  values (
    v_item.encargo_id, p_item, v_cobro_id, p_fecha, case when v_exito then p_monto end, case when not v_exito then p_monto end,
    case when not v_exito and v_item.moneda = 'UF' then p_uf end, p_neto, p_descuento, p_nota
  )
  returning id into v_pago;

  insert into public.erp_liquidaciones (pago_id, rol, participante_id, beneficiario, pct, monto)
  select v_pago, r.rol, r.participante_id, r.beneficiario, r.pct, r.monto
  from jsonb_to_recordset(p_reparto) as r(rol text, participante_id text, beneficiario text, pct numeric, monto numeric);

  if p_cobro is not null then
    select coalesce(sum(monto_origen), 0) into v_pagado from public.erp_pagos where cobro_id = p_cobro;
    if v_exito or v_pagado >= v_cobro.monto - 0.005 then
      update public.erp_cobros set estado = 'pagado', pagado_el = p_fecha where id = p_cobro;
    end if;
  end if;
  return v_pago;
end;
$$;

-- Eliminar un pago mal registrado: solo si nadie ha recibido su parte y no se usó como descuento del éxito
create function public.erp_eliminar_pago(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_pago public.erp_pagos%rowtype;
begin
  if not privado.es_admin() then raise exception 'Solo un administrador elimina pagos'; end if;
  select * into v_pago from public.erp_pagos where id = p_id;
  if not found then raise exception 'El pago no existe'; end if;
  perform 1 from public.erp_encargos where id = v_pago.encargo_id for update;
  perform 1 from public.erp_liquidaciones where pago_id = p_id for update;
  if exists (select 1 from public.erp_liquidaciones where pago_id = p_id and estado = 'pagado') then
    raise exception 'Ya se pagó la parte de alguien: deshaz primero ese pago';
  end if;
  if (select descuenta_exito from public.erp_items where id = v_pago.item_id)
     and privado.erp_saldo_exito(v_pago.encargo_id) < v_pago.monto_neto then
    raise exception 'Este pago ya se descontó de una comisión de éxito: elimina primero ese pago de éxito';
  end if;
  delete from public.erp_pagos where id = p_id;
  if v_pago.cobro_id is not null then
    delete from public.erp_cobros where id = v_pago.cobro_id and automatico;
    update public.erp_cobros
      set estado = case when folio_sii is null then 'pendiente' else 'facturado' end, pagado_el = null
      where id = v_pago.cobro_id and estado = 'pagado';
  end if;
end;
$$;

-- Marcar pagada la parte de una persona. La condición sobre el estado evita el doble pago.
create function public.erp_pagar_liquidacion(p_id uuid, p_fecha date)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not privado.es_admin() then raise exception 'Solo un administrador marca pagos'; end if;
  if p_fecha is null then raise exception 'Falta la fecha'; end if;
  update public.erp_liquidaciones set estado = 'pagado', fecha_pago = p_fecha
    where id = p_id and estado = 'pendiente' and rol <> 'empresa' and monto > 0;
  if not found then raise exception 'Esta parte ya estaba pagada o no existe'; end if;
end;
$$;

create function public.erp_deshacer_liquidacion(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not privado.es_admin() then raise exception 'Solo un administrador deshace pagos'; end if;
  update public.erp_liquidaciones set estado = 'pendiente', fecha_pago = null where id = p_id and estado = 'pagado';
  if not found then raise exception 'Esta parte no estaba pagada'; end if;
end;
$$;

revoke execute on function
  public.erp_registrar_pago(uuid, uuid, date, numeric, numeric, numeric, numeric, text, jsonb),
  public.erp_eliminar_pago(uuid), public.erp_pagar_liquidacion(uuid, date), public.erp_deshacer_liquidacion(uuid)
  from public, anon;
grant execute on function
  public.erp_registrar_pago(uuid, uuid, date, numeric, numeric, numeric, numeric, text, jsonb),
  public.erp_eliminar_pago(uuid), public.erp_pagar_liquidacion(uuid, date), public.erp_deshacer_liquidacion(uuid)
  to authenticated;
