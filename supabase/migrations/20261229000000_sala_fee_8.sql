-- El fee de éxito de la Sala pasa de 7% a 8%: las salas nuevas parten en 8 y las que seguían en el valor anterior
-- se actualizan. Las cerradas y las que tienen un porcentaje pactado distinto no cambian.
alter table public.salas alter column fee_exito_pct set default 8;
update public.salas set fee_exito_pct = 8 where fee_exito_pct = 7 and estado <> 'cerrada';
