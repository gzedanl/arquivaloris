"use client";

import { useState, useTransition } from "react";
import { NOMBRE_ROL, ROLES_EQUIPO, type IntegranteEquipo, type RolEquipo } from "@/lib/erp/equipo";
import { cambiarIntegrante } from "./acciones";

/** Rol, avisos y acceso de un integrante. Los cambios se guardan al momento. */
export function ControlesIntegrante({ i, esYo }: { i: IntegranteEquipo; esYo: boolean }) {
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  // Si el cambio falla, se vuelven a montar los controles para mostrar el valor guardado.
  const [version, setVersion] = useState(0);
  const guardar = (c: Parameters<typeof cambiarIntegrante>[1]) =>
    iniciar(async () => {
      const r = await cambiarIntegrante(i.userId, c);
      setError(r.ok ? null : r.mensaje);
      if (!r.ok) setVersion((v) => v + 1);
      setConfirmando(false);
    });

  return (
    <div className="flex flex-wrap items-center justify-end gap-3 text-sm">
      {i.activo && (
        <span key={version} className="contents">
          <select
            aria-label={`Rol de ${i.nombre}`}
            defaultValue={i.rol}
            disabled={pendiente || esYo}
            onChange={(e) => guardar({ rol: e.target.value as RolEquipo })}
            className="rounded border border-borde bg-white px-2 py-1 text-xs disabled:opacity-50"
          >
            {ROLES_EQUIPO.map((r) => (
              <option key={r} value={r}>
                {NOMBRE_ROL[r]}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1.5 text-xs">
            <input type="checkbox" defaultChecked={i.recibeAvisos} disabled={pendiente} onChange={(e) => guardar({ recibeAvisos: e.target.checked })} />
            Recibe avisos
          </label>
        </span>
      )}
      {esYo ? null : i.activo ? (
        confirmando ? (
          <span className="flex items-center gap-2 text-xs">
            ¿Quitar el acceso?
            <button disabled={pendiente} onClick={() => guardar({ activo: false })} className="rounded bg-alerta px-2 py-1 font-medium text-white disabled:opacity-50">
              Sí, quitar
            </button>
            <button onClick={() => setConfirmando(false)} className="underline">
              Cancelar
            </button>
          </span>
        ) : (
          <button onClick={() => setConfirmando(true)} className="text-xs text-alerta underline">
            Quitar acceso
          </button>
        )
      ) : (
        <button disabled={pendiente} onClick={() => guardar({ activo: true })} className="text-xs underline disabled:opacity-50">
          Devolver acceso
        </button>
      )}
      {error && <span className="w-full text-right text-xs text-alerta">{error}</span>}
    </div>
  );
}
