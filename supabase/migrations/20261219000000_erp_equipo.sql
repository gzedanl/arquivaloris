-- ERP: pantalla "Equipo". Los administradores invitan personas, cambian su rol y quitan el acceso
-- sin entrar a Supabase. La invitación (crear la cuenta) la hace el servidor con service_role;
-- los cambios de rol, avisos y acceso los hace el administrador con su propia sesión, bajo estas políticas.

-- Quitar el acceso no borra la fila: así se conservan las horas, tareas e historial a su nombre.
alter table public.equipo add column activo boolean not null default true;

-- Una persona desactivada deja de ser del equipo en todas las políticas (y no ve la tabla equipo).
create or replace function privado.es_equipo()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.equipo e where e.user_id = auth.uid() and e.activo);
$$;

create or replace function privado.es_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.equipo e where e.user_id = auth.uid() and e.rol = 'admin' and e.activo);
$$;

grant update (nombre, rol, recibe_avisos, activo) on public.equipo to authenticated;
create policy equipo_update on public.equipo for update to authenticated
  using ((select privado.es_admin())) with check ((select privado.es_admin()));

-- Resguardos: nadie se quita a sí mismo el rol o el acceso, y siempre queda un administrador activo.
create or replace function privado.equipo_resguardos()
returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and new.user_id = auth.uid()
     and (new.rol is distinct from old.rol or new.activo is distinct from old.activo) then
    raise exception 'No puedes cambiar tu propio rol ni quitarte el acceso';
  end if;
  if old.rol = 'admin' and old.activo and not (new.rol = 'admin' and new.activo)
     and not exists (
       select 1 from public.equipo e where e.rol = 'admin' and e.activo and e.user_id <> old.user_id
     ) then
    raise exception 'Debe quedar al menos un administrador activo';
  end if;
  return new;
end;
$$;
create trigger equipo_resguardos before update on public.equipo
  for each row execute function privado.equipo_resguardos();
