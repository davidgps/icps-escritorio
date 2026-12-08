create extension if not exists pgcrypto;

drop schema if exists public cascade;
create schema public;

grant usage on schema public to postgres, anon, authenticated, service_role;
grant all on schema public to postgres, service_role;
alter default privileges in schema public grant all on tables to postgres, anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to postgres, anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to postgres, anon, authenticated, service_role;

-- 1. Tabla base: Proyectos y Obras
create table if not exists public.proyectos (
  id uuid primary key default gen_random_uuid(),
  codigo_proyecto text not null unique,
  nombre_proyecto text not null,
  direccion_proyecto text not null,
  proyeccion_gasto numeric(14, 2) not null default 0 check (proyeccion_gasto >= 0),
  estado text not null default 'Activo' check (estado in ('Activo', 'Pausado', 'Cerrado')),
  observaciones text,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index if not exists idx_proyectos_codigo on public.proyectos (codigo_proyecto);
create index if not exists idx_proyectos_estado on public.proyectos (estado);

create or replace function public.set_actualizado_en_proyecto()
returns trigger
language plpgsql
as $$
begin
  new.actualizado_en = now();
  return new;
end;
$$;

drop trigger if exists trg_proyectos_actualizado_en on public.proyectos;
create trigger trg_proyectos_actualizado_en
before update on public.proyectos
for each row
execute function public.set_actualizado_en_proyecto();

-- 2. Tabla base: Usuarios y Trabajadores (con RUTs verificados)
create table if not exists public.usuarios_sistema (
  id uuid primary key default gen_random_uuid(),
  rut text not null unique,
  nombre_completo text not null,
  pin_acceso text not null,
  rol text not null default 'Operador' check (rol in ('Administrador', 'Gerencia', 'Administracion', 'Operador')),
  sueldo_referencial numeric(14, 2) not null default 0 check (sueldo_referencial >= 0),
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

create index if not exists idx_usuarios_rut on public.usuarios_sistema (rut);

insert into public.usuarios_sistema (rut, nombre_completo, pin_acceso, rol, sueldo_referencial, activo)
values
  ('13785742-1', 'David Parraguez Suazo', '2912', 'Administrador', 1200000, true),
  ('16482910-3', 'Cristián Paillama Soto', '1048', 'Gerencia', 0, true),
  ('18351724-4', 'Héctor Fuentes Muñoz', '3417', 'Operador', 950000, true),
  ('15920483-9', 'Marcela Rojas Vera', '7821', 'Administracion', 980000, true),
  ('19641205-0', 'Felipe Contreras Díaz', '6190', 'Operador', 900000, true)
on conflict (rut) do nothing;