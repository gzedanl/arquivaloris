"use client";

import { useActionState, useState, useTransition } from "react";
import { cambiarAcceso, invitar, nuevoEnlace, type Estado } from "./acciones";

export interface Invitado {
  correo: string;
  nombre: string | null;
  activo: boolean;
  creado: string;
  ultimoIngreso: string | null;
}

const fecha = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("es-CL", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Santiago" }).format(new Date(iso)) : "nunca";

/** Panel del equipo: quién tiene acceso, invitar y enlaces personales de un solo uso. */
export function Invitados({ invitados }: { invitados: Invitado[] }) {
  const [estado, accion, pendiente] = useActionState(invitar, null);
  const [resultado, setResultado] = useState<Estado | null>(null);
  const [ocupado, iniciar] = useTransition();
  const activos = invitados.filter((i) => i.activo).length;
  const mostrar = resultado ?? estado;
  return (
    <details className="relative">
      <summary className="cursor-pointer hover:underline">Invitados ({activos})</summary>
      <div className="absolute right-0 z-20 mt-2 w-[min(92vw,30rem)] rounded-lg border border-borde bg-white p-4 shadow-lg">
        <p className="text-xs text-tinta-suave">
          El equipo entra siempre. Para alguien más, invita su correo: queda con acceso y te damos un enlace personal para pasárselo por un canal privado. Después puede volver a
          entrar en esta misma dirección con su correo.
        </p>
        <form action={(f) => { setResultado(null); return accion(f); }} className="mt-3 grid grid-cols-[1fr_1fr_auto] gap-2">
          <input name="correo" type="email" required placeholder="correo@empresa.cl" aria-label="Correo" className="rounded-md border border-borde px-2 py-1.5 text-sm" />
          <input name="nombre" placeholder="Nombre (opcional)" aria-label="Nombre" className="rounded-md border border-borde px-2 py-1.5 text-sm" />
          <button disabled={pendiente} className="rounded-md bg-tinta px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50">
            {pendiente ? "…" : "Invitar"}
          </button>
        </form>
        {mostrar && (
          <div className={`mt-3 rounded p-2 text-xs ${mostrar.ok ? "bg-operable/10" : "bg-alerta/10 text-alerta"}`}>
            <p>{mostrar.mensaje}</p>
            {mostrar.enlace && (
              <div className="mt-2 flex gap-2">
                <input readOnly value={mostrar.enlace} aria-label="Enlace personal" className="min-w-0 flex-1 rounded border border-borde bg-white px-2 py-1 font-mono text-[11px]" onFocus={(e) => e.currentTarget.select()} />
                <button type="button" className="rounded border border-tinta px-2" onClick={() => navigator.clipboard?.writeText(mostrar.enlace!)}>
                  Copiar
                </button>
              </div>
            )}
          </div>
        )}
        {invitados.length > 0 && (
          <ul className="mt-4 max-h-64 space-y-2 overflow-auto text-sm">
            {invitados.map((i) => (
              <li key={i.correo} className="flex items-start justify-between gap-3 border-t border-borde pt-2">
                <div className={i.activo ? "" : "opacity-50"}>
                  <div>{i.nombre ? `${i.nombre} · ` : ""}{i.correo}</div>
                  <div className="text-xs text-tinta-suave">Último ingreso: {fecha(i.ultimoIngreso)}{i.activo ? "" : " · sin acceso"}</div>
                </div>
                <div className="flex shrink-0 gap-2 text-xs">
                  {i.activo && (
                    <button type="button" disabled={ocupado} className="underline" onClick={() => iniciar(async () => setResultado(await nuevoEnlace(i.correo)))}>
                      Enlace
                    </button>
                  )}
                  <button type="button" disabled={ocupado} className="underline" onClick={() => iniciar(async () => setResultado(await cambiarAcceso(i.correo, !i.activo)))}>
                    {i.activo ? "Quitar" : "Devolver"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
