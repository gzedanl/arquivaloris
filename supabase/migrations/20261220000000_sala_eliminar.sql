-- Sala de inversionistas: eliminar una sala completa desde el panel.
--
-- Solo el equipo de la consultora puede hacerlo, y debe escribir el nombre exacto de la sala como
-- confirmación. Se borran la sala y todo lo que cuelga de ella (carpetas, documentos y versiones,
-- checklist, inversionistas y sus accesos, preguntas, vistas y registro). La empresa no se toca, y los
-- encargos del ERP que apuntaban a la sala quedan sin sala.
--
-- El borrado va en un orden explícito (y no solo por cascada) porque sala_documentos.carpeta_id es
-- "on delete restrict" y los disparadores de auditoría escriben en sala_registro: así no depende del
-- orden en que Postgres resuelva las cascadas.
--
-- Devuelve las rutas de los archivos en el bucket "sala" para que el servidor los borre del
-- almacenamiento (la base de datos no puede borrar objetos del bucket por sí sola).

create or replace function public.sala_eliminar(p_sala uuid, p_confirmacion text)
returns setof text language plpgsql security definer set search_path = '' as $$
declare
  v_nombre text;
  v_rutas text[];
begin
  if auth.uid() is null or not privado.es_equipo() then
    raise exception 'solo la consultora puede eliminar salas';
  end if;

  select nombre into v_nombre from public.salas where id = p_sala for update;
  if not found then
    raise exception 'sala no encontrada';
  end if;
  if btrim(coalesce(p_confirmacion, '')) <> btrim(v_nombre) then
    raise exception 'la confirmación no coincide con el nombre de la sala';
  end if;

  select coalesce(array_agg(ruta), '{}') into v_rutas from public.sala_versiones where sala_id = p_sala;

  update public.erp_encargos set sala_id = null where sala_id = p_sala;
  delete from public.sala_vistas where sala_id = p_sala;
  delete from public.sala_preguntas where sala_id = p_sala;
  delete from public.sala_checklist where sala_id = p_sala;
  delete from public.sala_versiones where sala_id = p_sala;
  delete from public.sala_documentos where sala_id = p_sala;
  delete from public.sala_inversionistas where sala_id = p_sala;
  delete from public.sala_carpetas where sala_id = p_sala;
  -- El registro de la sala se va con ella (cascada)
  delete from public.salas where id = p_sala;

  return query select unnest(v_rutas);
end;
$$;
revoke execute on function public.sala_eliminar(uuid, text) from public, anon;
grant execute on function public.sala_eliminar(uuid, text) to authenticated;
