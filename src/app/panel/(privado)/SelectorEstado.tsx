"use client";

import { useTransition } from "react";
import { cambiarEstado } from "../acciones";
import { ESTADOS_COMERCIALES, NOMBRE_ESTADO, type EstadoComercial } from "@/lib/datos/tipos";

export function SelectorEstado({ empresaId, estado }: { empresaId: string; estado: EstadoComercial }) {
  const [pendiente, iniciar] = useTransition();
  return (
    <select
      aria-label="Estado comercial"
      defaultValue={estado}
      disabled={pendiente}
      onChange={(e) => iniciar(() => cambiarEstado(empresaId, e.target.value))}
      className="rounded border border-borde bg-white px-2 py-1 text-sm disabled:opacity-50"
    >
      {ESTADOS_COMERCIALES.map((s) => (
        <option key={s} value={s}>
          {NOMBRE_ESTADO[s]}
        </option>
      ))}
    </select>
  );
}
