"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition, type ReactNode } from "react";
import { formatoMonto, leerMonto } from "@/lib/montos";
import { CONSENTIMIENTO_SOLVENCIA } from "@/lib/solvencia/consentimiento";
import { CIFRAS, MONEDAS, type Cifras, type Moneda } from "@/lib/solvencia/motor";
import type { Estado } from "../../acciones";
import { corregirEvaluacion, crearEvaluacion, eliminarEvaluacion } from "./acciones";

const claseCampo = "mt-1 w-full rounded-md border border-borde bg-white px-3 py-2";

export interface Balance {
  corte: string;
  moneda: Moneda;
  cifras: Cifras;
}

/** Balance nuevo o, con `inicial`, corrección de uno guardado. */
export function FormBalance({ empresaId, hoy, inicial }: { empresaId: string; hoy: string; inicial?: Balance & { id: string } }) {
  const router = useRouter();
  return (
    <CamposBalance
      hoy={hoy}
      inicial={inicial}
      boton={inicial ? "Guardar cambios" : "Calcular el índice"}
      enviar={async (datos, formulario) => {
        if (inicial) return corregirEvaluacion(empresaId, inicial.id, datos);
        const r = await crearEvaluacion(empresaId, new FormData(formulario).get("acepto") === "on", datos);
        if (!r.id) return r;
        // La página anterior sigue viva al navegar: sin esto, al volver mostraría las cifras ya guardadas
        formulario.reset();
        router.push(`/cliente/solvencia/${empresaId}/${r.id}`);
        return null;
      }}
    >
      {!inicial && (
        <label className="flex items-start gap-3">
          <input type="checkbox" name="acepto" required className="mt-1" />
          <span>{CONSENTIMIENTO_SOLVENCIA.texto}</span>
        </label>
      )}
    </CamposBalance>
  );
}

/** Los campos de un balance. `enviar` recibe las cifras ya leídas; lo que devuelve se muestra bajo el botón. */
export function CamposBalance({
  hoy,
  inicial,
  boton,
  enviar,
  children,
}: {
  hoy: string;
  inicial?: Balance;
  boton: string;
  enviar: (datos: Balance, formulario: HTMLFormElement) => Promise<Estado | null>;
  children?: ReactNode;
}) {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [pendiente, iniciar] = useTransition();
  return (
    <form
      onSubmit={(e) => {
        // Sin `action`: así React no vacía el formulario si hay algo que corregir
        e.preventDefault();
        const formulario = e.currentTarget;
        const f = new FormData(formulario);
        const v = (k: string) => String(f.get(k) ?? "").trim();
        const cifras: Record<string, number | null> = {};
        for (const c of CIFRAS) {
          cifras[c.id] = leerMonto(v(c.id));
          const vacioPermitido = c.id === "ebitdaAnterior" && v(c.id) === "";
          if (cifras[c.id] === null && !vacioPermitido) return setEstado({ ok: false, mensaje: `Revisa ${c.nombre}: escribe un número, con punto solo para los miles.` });
        }
        const datos = { corte: v("corte"), moneda: v("moneda"), cifras } as Balance;
        iniciar(async () => {
          try {
            setEstado(await enviar(datos, formulario));
          } catch {
            setEstado({ ok: false, mensaje: "No se pudo enviar. Revisa tu conexión e inténtalo de nuevo." });
          }
        });
      }}
      className="space-y-5 text-sm"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="font-medium">Fecha del balance</span>
          <input type="date" name="corte" required max={hoy} defaultValue={inicial?.corte} className={claseCampo} />
        </label>
        <label className="block">
          <span className="font-medium">Las cifras están en</span>
          <select name="moneda" defaultValue={inicial?.moneda ?? "clp"} className={claseCampo}>
            {Object.entries(MONEDAS).map(([id, nombre]) => (
              <option key={id} value={id}>
                {nombre}
              </option>
            ))}
          </select>
        </label>
        {CIFRAS.map((c) => {
          const valor = inicial?.cifras[c.id];
          return (
            <label key={c.id} className="flex flex-col">
              <span className="font-medium">{c.nombre}</span>
              <span className="mb-auto text-xs text-tinta-suave">{c.ayuda}</span>
              <input
                name={c.id}
                required={c.id !== "ebitdaAnterior"}
                maxLength={30}
                autoComplete="off"
                defaultValue={typeof valor === "number" ? formatoMonto(valor) : undefined}
                className={`${claseCampo} text-right tabular-nums`}
              />
            </label>
          );
        })}
      </div>
      {children}
      <button disabled={pendiente} className="rounded-md bg-tinta px-4 py-2 font-medium text-white disabled:opacity-50">
        {pendiente ? "Un momento…" : boton}
      </button>
      {estado && (
        <p role={estado.ok ? "status" : "alert"} className={estado.ok ? "text-operable" : "text-alerta"}>
          {estado.mensaje}
        </p>
      )}
    </form>
  );
}

export function EliminarBalance({ empresaId, id, fecha }: { empresaId: string; id: string; fecha: string }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, accion, pendiente] = useActionState(eliminarEvaluacion.bind(null, empresaId, id), null);
  if (!abierto)
    return (
      <button type="button" onClick={() => setAbierto(true)} aria-label={`Eliminar el balance al ${fecha}`} className="text-sm text-tinta-suave underline">
        Eliminar
      </button>
    );
  return (
    <form action={accion} className="flex flex-wrap items-center gap-3 text-sm">
      <span>Se borran sus cifras.</span>
      <button disabled={pendiente} className="font-medium text-alerta underline disabled:opacity-50">
        Eliminar el balance
      </button>
      <button type="button" onClick={() => setAbierto(false)} className="underline">
        Cancelar
      </button>
      {estado && !estado.ok && <span className="text-alerta">{estado.mensaje}</span>}
    </form>
  );
}
