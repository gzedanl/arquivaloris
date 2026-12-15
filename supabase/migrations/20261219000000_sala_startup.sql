-- Sala de inversionistas: salas para startups en etapa temprana (pre-semilla o semilla), términos del
-- instrumento de la ronda y fee mínimo. Las salas existentes quedan como "en_marcha" y no cambian.

alter table public.salas
  add column tipo text not null default 'en_marcha' check (tipo in ('en_marcha', 'startup')),
  -- Términos de la ronda (los ve el inversionista después de aceptar el acuerdo de confidencialidad)
  add column instrumento text check (instrumento in ('acciones', 'nota_convertible', 'safe')),
  add column valorizacion_pre numeric(18, 2) check (valorizacion_pre is null or valorizacion_pre >= 0),
  add column tope_valorizacion numeric(18, 2) check (tope_valorizacion is null or tope_valorizacion >= 0),
  add column descuento_pct numeric(5, 2) check (descuento_pct is null or descuento_pct between 0 and 100),
  add column ticket_minimo numeric(18, 2) check (ticket_minimo is null or ticket_minimo >= 0),
  -- Fee mínimo de éxito, en la moneda de la sala. Solo se cobra si la ronda cierra algo.
  add column fee_minimo numeric(18, 2) check (fee_minimo is null or fee_minimo >= 0);

-- El tipo se elige al crear la sala (define la plantilla) y no se cambia después.
grant insert (tipo, instrumento, valorizacion_pre, tope_valorizacion, descuento_pct, ticket_minimo, fee_minimo)
  on public.salas to authenticated;
grant update (instrumento, valorizacion_pre, tope_valorizacion, descuento_pct, ticket_minimo, fee_minimo)
  on public.salas to authenticated;

-- Términos de la ronda para el inversionista habilitado (acceso activo, sala abierta y acuerdo vigente
-- aceptado). No incluye meta, fee ni datos internos.
create or replace function public.sala_terminos(p_sala uuid)
returns table (
  tipo text, moneda text, instrumento text, valorizacion_pre numeric, tope_valorizacion numeric,
  descuento_pct numeric, ticket_minimo numeric
) language sql stable security definer set search_path = '' as $$
  select s.tipo, s.moneda, s.instrumento, s.valorizacion_pre, s.tope_valorizacion, s.descuento_pct, s.ticket_minimo
  from public.salas s
  where s.id = p_sala and privado.inversionista_habilitado(p_sala) is not null;
$$;
revoke execute on function public.sala_terminos(uuid) from public, anon;
grant execute on function public.sala_terminos(uuid) to authenticated;
