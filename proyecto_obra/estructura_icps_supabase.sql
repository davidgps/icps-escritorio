-- ============================================================================
-- ESTRUCTURA MAESTRA BASE DE DATOS - SISTEMA_PROYECTO_ICPS (ICPS SpA)
-- Proyecto Supabase: icps-flota-dps (chutydbypxaqillqedbk)
-- ============================================================================

-- 1. TABLA: public.proyectos
create table if not exists public.proyectos (
  id uuid not null default gen_random_uuid(),
  codigo_proyecto text not null,
  nombre_proyecto text not null,
  direccion_proyecto text not null,
  proyeccion_gasto numeric not null default 0,
  estado text not null default 'Activo'::text,
  observaciones text null,
  creado_en timestamp with time zone not null default now(),
  actualizado_en timestamp with time zone not null default now()
);

alter table public.proyectos enable row level security;

drop policy if exists "proyectos_select_anon" on public.proyectos;
drop policy if exists "proyectos_insert_anon" on public.proyectos;
drop policy if exists "proyectos_update_anon" on public.proyectos;
drop policy if exists "proyectos_delete_anon" on public.proyectos;

create policy "proyectos_select_anon" on public.proyectos for select to anon, authenticated using (true);
create policy "proyectos_insert_anon" on public.proyectos for insert to anon, authenticated with check (true);
create policy "proyectos_update_anon" on public.proyectos for update to anon, authenticated using (true) with check (true);
create policy "proyectos_delete_anon" on public.proyectos for delete to anon, authenticated using (true);

-- 2. TABLA: public.usuarios_sistema
create table if not exists public.usuarios_sistema (
  id uuid not null default gen_random_uuid(),
  rut text not null,
  nombre_completo text not null,
  pin_acceso text not null,
  rol text not null default 'Operador'::text,
  sueldo_referencial numeric not null default 0,
  activo boolean not null default true,
  creado_en timestamp with time zone not null default now()
);

alter table public.usuarios_sistema enable row level security;

drop policy if exists "usuarios_sistema_select_anon" on public.usuarios_sistema;
drop policy if exists "usuarios_sistema_insert_anon" on public.usuarios_sistema;
drop policy if exists "usuarios_sistema_update_anon" on public.usuarios_sistema;
drop policy if exists "usuarios_sistema_delete_anon" on public.usuarios_sistema;

create policy "usuarios_sistema_select_anon" on public.usuarios_sistema for select to anon, authenticated using (true);
create policy "usuarios_sistema_insert_anon" on public.usuarios_sistema for insert to anon, authenticated with check (true);
create policy "usuarios_sistema_update_anon" on public.usuarios_sistema for update to anon, authenticated using (true) with check (true);
create policy "usuarios_sistema_delete_anon" on public.usuarios_sistema for delete to anon, authenticated using (true);