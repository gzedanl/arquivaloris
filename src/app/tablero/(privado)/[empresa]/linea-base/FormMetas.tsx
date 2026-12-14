"use client";

import { useActionState } from "react";
import { guardarMetas } from "@/app/tablero/acciones";
import type { Metas } from "@/lib/tablero/tipos";

const pctTxt = (n: number | null | undefined) => (n === undefined || n === null ? "" : String(Math.round(n * 1000) / 10).replace(".", ","));

export function FormMetas({ empresaId, metas }: { empresaId: string; metas: Metas }) {
  const [estado, accion, pendiente] = useActionState(guardarMetas.bind(null, empresaId), null);
  const campos = [
    { k: "diasCalle", nombre: "Días de calle", sufijo: "días", valor: metas.diasCalle == null ? "" : String(metas.diasCalle) },
    { k: "carteraVencida30", nombre: "Cartera vencida a más de 30 días", sufijo: "%", valor: pctTxt(metas.carteraVencida30) },
    { k: "montoRecuperado", nombre: "Monto recuperado al mes", sufijo: "$", valor: metas.montoRecuperado == null ? "" : String(metas.montoRecuperado) },
    { k: "margenContribucion", nombre: "Margen de contribución", sufijo: "%", valor: pctTxt(metas.margenContribucion) },
  ];
  return (
    <form action={accion} className="space-y-3 rounded-lg border border-borde bg-white p-4 text-sm">
      <p className="font-medium">Metas del programa</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {campos.map((c) => (
          <label key={c.k} className="block">
            <span className="text-xs text-tinta-suave">
              {c.nombre} ({c.sufijo})
            </span>
            <input name={c.k} defaultValue={c.valor} inputMode="decimal" className="mt-1 w-full rounded-md border border-borde px-2 py-1.5" />
          </label>
        ))}
      </div>
      <button disabled={pendiente} className="rounded-md bg-tinta px-4 py-2 font-medium text-white disabled:opacity-50">
        {pendiente ? "Guardando…" : "Guardar metas"}
      </button>
      {estado && <p className={`text-xs ${estado.ok ? "text-operable" : "text-alerta"}`}>{estado.mensaje}</p>}
    </form>
  );
}
