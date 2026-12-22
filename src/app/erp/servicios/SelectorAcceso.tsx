"use client";

import { useState, useTransition } from "react";
import { NOMBRE_ROL, ROLES_ACCESO, type RolAcceso } from "@/lib/servicios/catalogo";
import { cambiarAccesoPersona } from "./acciones";

export function SelectorAcceso({ empresaId, userId, correo, servicio, nombre, rol }: { empresaId: string; userId: string; correo: string; servicio: string; nombre: string; rol: RolAcceso | null }) {
  const [pendiente, iniciar] = useTransition();
  const [fallo, setFallo] = useState(false);
  return (
    <label className="flex items-center justify-between gap-2 text-xs">
      <span className="text-tinta-suave">{nombre}</span>
      <span className="flex items-center gap-2">
        {fallo && <span className="text-alerta">No se guardó</span>}
        <select
          key={rol ?? ""}
          aria-label={`Acceso de ${correo} a ${nombre}`}
          defaultValue={rol ?? ""}
          disabled={pendiente}
          onChange={(e) => {
            const select = e.target;
            const valor = select.value;
            iniciar(async () => {
              try {
                await cambiarAccesoPersona(empresaId, userId, servicio, valor);
                setFallo(false);
              } catch {
                select.value = rol ?? "";
                setFallo(true);
              }
            });
          }}
          className="rounded border border-borde bg-white px-1.5 py-1 disabled:opacity-50"
        >
          <option value="">Sin acceso</option>
          {ROLES_ACCESO.map((r) => (
            <option key={r} value={r}>
              {NOMBRE_ROL[r]}
            </option>
          ))}
        </select>
      </span>
    </label>
  );
}
