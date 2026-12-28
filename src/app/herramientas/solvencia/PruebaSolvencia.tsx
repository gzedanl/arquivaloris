"use client";

import { useState } from "react";
import { CamposBalance, type Balance } from "@/app/cliente/solvencia/[empresaId]/Controles";
import { COLOR_TONO } from "@/app/cliente/solvencia/[empresaId]/estilos";
import type { ResumenSolvencia } from "@/lib/gratis/resumen";
import { verResumenSolvencia } from "../acciones";
import { Registro } from "../Registro";

export function PruebaSolvencia({ hoy }: { hoy: string }) {
  const [resultado, setResultado] = useState<{ balance: Balance; resumen: ResumenSolvencia } | null>(null);
  return (
    <div className="space-y-6">
      <section hidden={resultado !== null} className="max-w-3xl rounded-lg border border-borde bg-white p-5">
        <CamposBalance
          hoy={hoy}
          boton="Calcular mi índice"
          enviar={async (balance) => {
            const r = await verResumenSolvencia(balance);
            if (!r.ok) return r;
            setResultado({ balance, resumen: r.resumen });
            return null;
          }}
        />
      </section>
      {resultado && (
        <>
          <section aria-live="polite" className="rounded-lg border border-borde bg-white p-5">
            <p className="text-sm text-tinta-suave">Tu nivel de solvencia</p>
            <h2 className={`font-serif text-3xl ${COLOR_TONO[resultado.resumen.nivel.tono]}`}>{resultado.resumen.nivel.nombre}</h2>
            <p className="mt-2 max-w-3xl">{resultado.resumen.nivel.descripcion}</p>
            <p className="mt-4">
              Tu punto más débil: <b>{resultado.resumen.debil.nombre}</b> ({resultado.resumen.debil.valor}).
            </p>
            <button type="button" onClick={() => setResultado(null)} className="mt-4 text-sm underline">
              Cambiar las cifras
            </button>
          </section>
          <Registro
            herramienta="solvencia"
            datos={resultado.balance}
            titulo="Ve el resultado completo"
            bajada="Con tu cuenta gratis ves tu puntaje, los seis indicadores, las alertas y qué servicio te conviene. Puedes agregar otros balances y comparar."
          />
        </>
      )}
    </div>
  );
}
