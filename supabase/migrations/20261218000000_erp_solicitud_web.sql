-- ERP: el formulario de contacto de la landing crea (o reactiva) la oportunidad en el pipeline.
-- Lo llama solo el servidor (service_role) desde /api/contacto, después de validar el formulario.
-- Si el correo ya existe, la solicitud se suma a esa ficha en vez de duplicar la empresa.

create or replace function public.erp_solicitud_web(
  p_nombre text,
  p_correo text,
  p_cargo text,
  p_empresa text,
  p_desafio text,
  p_servicio text,
  p_mensaje text
) returns table (empresa_id uuid, nueva boolean) language plpgsql security invoker set search_path = '' as $$
declare
  v_empresa uuid;
  v_contacto uuid;
  v_estado text;
  v_nueva boolean := false;
  v_titulo constant text := 'Responder solicitud de contacto de la web';
begin
  select c.empresa_id, c.id into v_empresa, v_contacto
  from public.contactos c where lower(c.correo) = lower(p_correo)
  order by c.created_at desc limit 1;

  if v_empresa is null then
    insert into public.empresas (nombre, origen, servicio_interes)
    values (p_empresa, 'landing', nullif(p_servicio, ''))
    returning id into v_empresa;
    insert into public.contactos (empresa_id, nombre, correo, cargo)
    values (v_empresa, p_nombre, lower(p_correo), nullif(p_cargo, ''));
    v_nueva := true;
  else
    update public.contactos set nombre = p_nombre, cargo = coalesce(nullif(p_cargo, ''), cargo)
    where id = v_contacto;
    select e.estado_comercial into v_estado from public.empresas e where e.id = v_empresa for update;
    update public.empresas e set servicio_interes = coalesce(e.servicio_interes, nullif(p_servicio, ''))
    where e.id = v_empresa;
    -- Un prospecto descartado que vuelve a escribir es una oportunidad nueva
    if v_estado = 'descartado' then
      update public.empresas e set estado_comercial = 'nuevo', motivo_descarte = null where e.id = v_empresa;
      insert into public.actividad_empresa (empresa_id, tipo, detalle)
      values (v_empresa, 'estado', jsonb_build_object('de', 'descartado', 'a', 'nuevo'));
    end if;
  end if;

  insert into public.actividad_empresa (empresa_id, tipo, detalle)
  values (v_empresa, 'solicitud_web', jsonb_build_object(
    'nombre', p_nombre, 'cargo', nullif(p_cargo, ''), 'desafio', p_desafio, 'mensaje', nullif(p_mensaje, '')
  ));

  -- Una sola tarea abierta por empresa aunque escriba varias veces
  if not exists (
    select 1 from public.erp_tareas t
    where t.empresa_id = v_empresa and t.titulo = v_titulo and t.hecha_at is null
  ) then
    insert into public.erp_tareas (empresa_id, titulo, detalle, tipo, vence, asignado_id)
    select v_empresa, v_titulo, nullif(p_mensaje, ''), 'correo',
      (now() at time zone 'America/Santiago')::date, e.responsable_id
    from public.empresas e where e.id = v_empresa;
  end if;

  return query select v_empresa, v_nueva;
end;
$$;
revoke execute on function public.erp_solicitud_web(text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.erp_solicitud_web(text, text, text, text, text, text, text) to service_role;
