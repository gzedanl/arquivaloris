-- Alta del equipo de la consultora. Ejecutar en el SQL Editor de Supabase DESPUÉS de invitar
-- a cada persona en Authentication → Users → "Invite user" (el ingreso no crea cuentas solo).
-- Reemplaza los correos y nombres.

insert into public.equipo (user_id, nombre, correo, rol)
select id, 'Guillermo Zedan', email, 'admin' from auth.users where email = 'CORREO_DE_GUILLERMO'
on conflict (user_id) do update set rol = excluded.rol;

insert into public.equipo (user_id, nombre, correo, rol)
select id, 'Fernando', email, 'admin' from auth.users where email = 'CORREO_DE_FERNANDO'
on conflict (user_id) do update set rol = excluded.rol;
