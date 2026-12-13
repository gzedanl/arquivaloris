"use client";

import { useActionState } from "react";
import { guardarAjustes } from "../../acciones";
import { DATOS_BASICOS, PILARES, PREGUNTAS } from "@/lib/diagnostico/preguntas";
import type { ConfigPuntaje } from "@/lib/diagnostico/puntaje";

export function FormAjustes({ config, puedeEditar }: { config: ConfigPuntaje; puedeEditar: boolean }) {
  const [estado, accion, pendiente] = useActionState(guardarAjustes, null);
  const num = "w-20 rounded border border-borde px-2 py-1 text-right disabled:bg-papel";

  return (
    <form action={accion} className="space-y-6">
      {!puedeEditar && <p className="rounded bg-acento/10 p-3 text-sm">Puedes ver los pesos; solo un administrador los cambia.</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {PILARES.map((pilar) => (
          <fieldset key={pilar.id} disabled={!puedeEditar} className="rounded-lg border border-borde bg-white p-4">
            <legend className={`px-1 font-medium ${pilar.triada === "financiable" ? "text-financiable" : "text-operable"}`}>{pilar.nombre}</legend>
            <label className="flex items-center justify-between border-b border-borde pb-2 text-sm font-medium">
              Peso del pilar en {pilar.triada === "financiable" ? "Financiable" : "Operable"}
              <input name={`pp_${pilar.id}`} type="number" step="0.5" min="0" max="10" defaultValue={config.pesosPilares[pilar.id]} className={num} />
            </label>
            {PREGUNTAS.filter((q) => q.pilar === pilar.id).map((q) => (
              <label key={q.id} className="mt-2 flex items-center justify-between gap-3 text-sm">
                <span>
                  <span className="text-tinta-suave">{q.id}</span> {q.texto}
                </span>
                <input name={`pq_${q.id}`} type="number" step="0.5" min="0" max="10" defaultValue={config.pesosPreguntas[q.id]} className={num} />
              </label>
            ))}
          </fieldset>
        ))}
      </div>

      <fieldset disabled={!puedeEditar} className="space-y-3 rounded-lg border border-borde bg-white p-4 text-sm">
        <legend className="px-1 font-medium">Reglas</legend>
        <label className="flex items-center justify-between gap-3">
          Un pilar es débil bajo este índice (1 a 5). Dato y Caja débiles → Margen y Caja; Control débil → Ley 21.719.
          <input name="umbralPilarDebil" type="number" step="0.1" min="1" max="5" defaultValue={config.reglas.umbralPilarDebil} className={num} />
        </label>
        <label className="flex items-center justify-between gap-3">
          Prospecto calificado si su menor puntaje (0 a 100) queda bajo:
          <input name="umbralCalificado" type="number" step="1" min="0" max="100" defaultValue={config.reglas.umbralCalificado} className={num} />
        </label>
        <div>
          <p>…y si sus ventas están en estos tramos (aviso por correo al equipo):</p>
          <div className="mt-2 flex flex-wrap gap-4">
            {DATOS_BASICOS.ventas.opciones.map((o) => (
              <label key={o.id} className="flex items-center gap-1.5">
                <input type="checkbox" name="tramosObjetivo" value={o.id} defaultChecked={config.reglas.tramosObjetivo.includes(o.id)} />
                {o.texto.split(" (")[0]}
              </label>
            ))}
          </div>
        </div>
      </fieldset>

      {puedeEditar && (
        <div className="flex items-center gap-4">
          <button disabled={pendiente} className="rounded-md bg-tinta px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50">
            {pendiente ? "Guardando…" : "Guardar"}
          </button>
          {estado && <p className={`text-sm ${estado.ok ? "text-operable" : "text-alerta"}`}>{estado.mensaje}</p>}
        </div>
      )}
    </form>
  );
}
