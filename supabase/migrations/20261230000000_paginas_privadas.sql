-- Páginas privadas del sitio (por ahora /financiero-kuponika): solo las ve el equipo activo y las
-- personas que el equipo invita por correo. El servidor decide el acceso con service_role después de
-- verificar la sesión; el navegador no lee ni escribe estas tablas.

create table public.paginas_invitados (
  pagina text not null check (pagina in ('financiero-kuponika')),
  correo text not null check (correo = lower(correo) and position('@' in correo) > 1),
  nombre text,
  activo boolean not null default true,
  invitado_por uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  ultimo_ingreso timestamptz,
  primary key (pagina, correo)
);

-- Registro de aperturas (quién y cuándo), para el equipo.
create table public.paginas_vistas (
  id bigint generated always as identity primary key,
  pagina text not null,
  user_id uuid references auth.users (id) on delete set null,
  correo text not null,
  created_at timestamptz not null default now()
);
create index paginas_vistas_pagina on public.paginas_vistas (pagina, created_at desc);

alter table public.paginas_invitados enable row level security;
alter table public.paginas_vistas enable row level security;

-- Sin permisos para la clave pública ni para usuarios: todo pasa por el servidor.
revoke all on public.paginas_invitados, public.paginas_vistas from anon, authenticated;
grant all on public.paginas_invitados, public.paginas_vistas to service_role;
