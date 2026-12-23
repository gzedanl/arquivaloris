"use client";

import { useState, useTransition } from "react";
import { marcarCondicion } from "./acciones";

/** Casilla de una condición de avance. Si la base la rechaza (etapa cerrada), vuelve atrás y lo dice. */
export function CasillaCondicion({ id, cumplida, texto, bloqueada }: { id: string; cumplida: boolean; texto: string; bloqueada: boolean }) {
  const [pendiente, iniciar] = useTransition();
  const [valor, setValor] = useState(cumplida);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <input
        type="checkbox"
        aria-label={`Marcar "${texto}"`}
        checked={valor}
        disabled={pendiente || bloqueada}
        onChange={(e) => {
          const v = e.target.checked;
          setValor(v);
          setError(null);
          iniciar(async () => {
            const r = await marcarCondicion(id, v);
            if (!r.ok) {
              setValor(!v);
              setError(r.mensaje);
            }
          });
        }}
        className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-acento)]"
      />
      {error && <span className="text-xs text-alerta">{error}</span>}
    </>
  );
}
