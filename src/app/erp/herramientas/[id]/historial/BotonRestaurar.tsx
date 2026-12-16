"use client";

import { useState, useTransition } from "react";
import { restaurarVersionHerramienta } from "../../acciones";

export function BotonRestaurar({ id, version }: { id: string; version: number }) {
  const [pendiente, iniciar] = useTransition();
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  return (
    <span className="flex items-center gap-2">
      {mensaje && <span className={mensaje.ok ? "text-operable" : "text-alerta"}>{mensaje.texto}</span>}
      <button
        disabled={pendiente}
        onClick={() => {
          if (!window.confirm(`¿Volver a la versión ${version}? Quedará guardada como una versión nueva.`)) return;
          iniciar(async () => {
            const r = await restaurarVersionHerramienta(id, version);
            setMensaje({ ok: r.ok, texto: r.mensaje });
          });
        }}
        className="rounded-md border border-borde px-3 py-1 disabled:opacity-50"
      >
        {pendiente ? "Restaurando…" : "Restaurar"}
      </button>
    </span>
  );
}
