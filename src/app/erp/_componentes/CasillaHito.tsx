"use client";

import { useTransition } from "react";
import { marcarHito } from "../encargos/acciones";

export function CasillaHito({ id, hecho, nombre }: { id: string; hecho: boolean; nombre: string }) {
  const [pendiente, iniciar] = useTransition();
  return (
    <input
      type="checkbox"
      aria-label={`Marcar "${nombre}"`}
      defaultChecked={hecho}
      disabled={pendiente}
      onChange={(e) => {
        const v = e.target.checked;
        iniciar(() => marcarHito(id, v));
      }}
      className="mt-0.5 h-4 w-4 accent-[var(--color-acento)]"
    />
  );
}
