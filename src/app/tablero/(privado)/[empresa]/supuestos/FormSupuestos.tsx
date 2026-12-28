"use client";

import { useActionState, useState } from "react";
import { guardarSupuestos } from "@/app/tablero/acciones";
import type { Perfil } from "@/lib/tablero/perfiles";
import { SUPUESTOS_MEDIO_POR_DEFECTO, type Supuestos, type SupuestosMedio } from "@/lib/tablero/supuestos";
import { FormMedio } from "./FormMedio";

const aNum = (s: string) => Number(s.replace(/\./g, "").replace(",", ".")) || 0;
const miles = (n: number) => new Intl.NumberFormat("es-CL").format(n);
const pctTxt = (n: number) => String(Math.round(n * 10000) / 100).replace(".", ",");

function Campo({ nombre, ayuda, children }: { nombre: string; ayuda?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs text-tinta-suave">{nombre}</span>
      {children}
      {ayuda && <span className="block text-[11px] text-tinta-suave">{ayuda}</span>}
    </label>
  );
}

const input = "mt-1 w-full rounded-md border border-borde px-2 py-1.5 tabular-nums disabled:bg-papel";

export function FormSupuestos({
  empresaId,
  inicial,
  rutas,
  correos,
  puedeEditar,
  perfil = "distribuidora",
  sinSoporte = [],
}: {
  empresaId: string;
  inicial: Supuestos;
  rutas: string[];
  correos: string[];
  puedeEditar: boolean;
  perfil?: Perfil;
  /** Perfil medio: productos que ninguna regla asigna a un soporte. */
  sinSoporte?: string[];
}) {
  const medio = perfil === "medio";
  const [s, setS] = useState<Supuestos>(() => {
    // Las rutas que aparecen en las ventas y aún no tienen costo se muestran vacías para completarlas.
    const conCosto = new Set(inicial.margen.fletes.map((f) => f.ruta));
    // En el perfil medio el bloque de supuestos del medio siempre se guarda completo.
    if (medio) return { ...inicial, medio: inicial.medio ?? SUPUESTOS_MEDIO_POR_DEFECTO };
    return { ...inicial, margen: { ...inicial.margen, fletes: [...inicial.margen.fletes, ...rutas.filter((r) => !conCosto.has(r)).map((ruta) => ({ ruta, costoMensual: 0 }))] } };
  });
  const [estado, accion, pendiente] = useActionState(guardarSupuestos.bind(null, empresaId), null);
  const set = <K extends keyof Supuestos>(k: K, v: Partial<Supuestos[K]>) => setS({ ...s, [k]: { ...s[k], ...v } });
  // Rutas sin costo mensual usan el costo por entrega: no se guardan con 0.
  const aGuardar: Supuestos = {
    ...s,
    margen: { ...s.margen, fletes: s.margen.fletes.filter((f) => f.costoMensual > 0 && f.ruta.trim()) },
    // Reglas sin texto no se guardan.
    ...(s.medio
      ? {
          medio: {
            ...s.medio,
            reglasSoporte: s.medio.reglasSoporte.filter((r) => r.texto.trim()),
            reglasTipoCliente: s.medio.reglasTipoCliente.filter((r) => r.texto.trim()),
            repartos: s.medio.repartos.filter((r) => r.texto.trim()),
          },
        }
      : {}),
  };
  const cambiarMedio = (v: Partial<SupuestosMedio>) => setS({ ...s, medio: { ...(s.medio ?? SUPUESTOS_MEDIO_POR_DEFECTO), ...v } });

  return (
    <form action={accion} className="space-y-6 text-sm">
      <input type="hidden" name="supuestos" value={JSON.stringify(aGuardar)} />
      <fieldset disabled={!puedeEditar} className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3 rounded-lg border border-borde bg-white p-4">
          <p className="font-medium">{medio ? "Costo financiero del plazo" : "Costo de servir"}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo nombre="Costo financiero (% mensual)" ayuda="Tasa de la línea de crédito o costo de capital">
              <input className={input} defaultValue={pctTxt(s.margen.tasaFinancieraMensual)} onChange={(e) => set("margen", { tasaFinancieraMensual: aNum(e.target.value) / 100 })} />
            </Campo>
            {!medio && <Campo nombre="Flete por entrega ($)" ayuda="Para rutas sin costo mensual">
              <input className={input} defaultValue={miles(s.margen.fletePorEntrega)} onChange={(e) => set("margen", { fletePorEntrega: aNum(e.target.value) })} />
            </Campo>}
          </div>
          {medio ? (
            <p className="text-xs text-tinta-suave">
              Venta con IVA × tasa mensual × días que tarda en pagar cada cliente. En un medio no hay flete: los costos de cada soporte vienen de la carga de
              costos.
            </p>
          ) : (
          <>
          <p className="text-xs text-tinta-suave">Costo mensual de cada ruta (camión, chofer, combustible). Se reparte entre las entregas del mes.</p>
          <div className="space-y-2">
            {s.margen.fletes.map((f, i) => (
              <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:grid-cols-[1fr_10rem_auto] items-center gap-2">
                <input
                  className={input}
                  value={f.ruta}
                  aria-label="Ruta"
                  onChange={(e) => set("margen", { fletes: s.margen.fletes.map((x, k) => (k === i ? { ...x, ruta: e.target.value } : x)) })}
                />
                <input
                  className={input}
                  aria-label={`Costo mensual ${f.ruta}`}
                  defaultValue={f.costoMensual ? miles(f.costoMensual) : ""}
                  placeholder="$ al mes"
                  onChange={(e) => set("margen", { fletes: s.margen.fletes.map((x, k) => (k === i ? { ...x, costoMensual: aNum(e.target.value) } : x)) })}
                />
                <button type="button" className="text-xs underline" onClick={() => set("margen", { fletes: s.margen.fletes.filter((_, k) => k !== i) })}>
                  Quitar
                </button>
              </div>
            ))}
            <button type="button" className="text-xs underline" onClick={() => set("margen", { fletes: [...s.margen.fletes, { ruta: "", costoMensual: 0 }] })}>
              + Agregar ruta
            </button>
          </div>
          </>
          )}
        </div>
        {medio && s.medio && <FormMedio m={s.medio} cambiar={cambiarMedio} sinSoporte={sinSoporte} />}

        <div className="space-y-3 rounded-lg border border-borde bg-white p-4">
          <p className="font-medium">Caja</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo nombre="Remuneraciones al mes ($)">
              <input className={input} defaultValue={miles(s.caja.remuneracionesMensuales)} onChange={(e) => set("caja", { remuneracionesMensuales: aNum(e.target.value) })} />
            </Campo>
            <Campo nombre="Día de pago de remuneraciones">
              <input className={input} type="number" min={1} max={31} defaultValue={s.caja.diaRemuneraciones} onChange={(e) => set("caja", { diaRemuneraciones: aNum(e.target.value) || 30 })} />
            </Campo>
            <Campo nombre="Tasa de PPM (%)">
              <input className={input} defaultValue={pctTxt(s.caja.tasaPpm)} onChange={(e) => set("caja", { tasaPpm: aNum(e.target.value) / 100 })} />
            </Campo>
            <Campo nombre="Día de pago del F29">
              <input className={input} type="number" min={1} max={31} defaultValue={s.caja.diaImpuestos} onChange={(e) => set("caja", { diaImpuestos: aNum(e.target.value) || 20 })} />
            </Campo>
            <Campo nombre="Plazo de pago a proveedores (días)">
              <input className={input} type="number" min={0} max={365} defaultValue={s.caja.plazoProveedores} onChange={(e) => set("caja", { plazoProveedores: aNum(e.target.value) })} />
            </Campo>
            <Campo nombre="Saldo mínimo de caja ($)" ayuda="Bajo este saldo la semana se marca en riesgo">
              <input className={input} defaultValue={miles(s.caja.saldoMinimo)} onChange={(e) => set("caja", { saldoMinimo: aNum(e.target.value) })} />
            </Campo>
          </div>
          <p className="text-xs text-tinta-suave">Otros egresos fijos o puntuales (arriendo, cuotas de crédito, leasing).</p>
          <div className="space-y-2">
            {s.caja.egresos.map((e, i) => {
              const cambiar = (v: Partial<typeof e>) => set("caja", { egresos: s.caja.egresos.map((x, k) => (k === i ? { ...x, ...v } : x)) });
              return (
                <div key={i} className="grid grid-cols-2 items-center gap-2 border-b border-borde pb-3 sm:grid-cols-[1fr_8rem_7rem_7rem_auto] sm:border-0 sm:pb-0">
                  <input className={`${input} col-span-2 sm:col-span-1`} aria-label="Concepto" value={e.concepto} onChange={(ev) => cambiar({ concepto: ev.target.value })} />
                  <input className={input} aria-label="Monto" defaultValue={miles(e.monto)} onChange={(ev) => cambiar({ monto: aNum(ev.target.value) })} />
                  <select
                    className={input}
                    aria-label="Frecuencia"
                    value={e.frecuencia}
                    onChange={(ev) => cambiar(ev.target.value === "mensual" ? { frecuencia: "mensual", dia: e.dia ?? 1, fecha: null } : { frecuencia: "unica", dia: null, fecha: e.fecha })}
                  >
                    <option value="mensual">Mensual</option>
                    <option value="unica">Una vez</option>
                  </select>
                  {e.frecuencia === "mensual" ? (
                    <input className={input} aria-label="Día" type="number" min={1} max={31} value={e.dia ?? 1} onChange={(ev) => cambiar({ dia: aNum(ev.target.value) || 1 })} />
                  ) : (
                    <input className={input} aria-label="Fecha" type="date" value={e.fecha ?? ""} onChange={(ev) => cambiar({ fecha: ev.target.value || null })} />
                  )}
                  <button type="button" className="text-xs underline" onClick={() => set("caja", { egresos: s.caja.egresos.filter((_, k) => k !== i) })}>
                    Quitar
                  </button>
                </div>
              );
            })}
            <button
              type="button"
              className="text-xs underline"
              onClick={() => set("caja", { egresos: [...s.caja.egresos, { concepto: "Nuevo egreso", monto: 0, frecuencia: "mensual", dia: 1, fecha: null }] })}
            >
              + Agregar egreso
            </button>
          </div>
        </div>

        <div className="space-y-3 rounded-lg border border-borde bg-white p-4">
          <p className="font-medium">Escenario estresado</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Campo nombre="Caída de ventas (%)">
              <input className={input} defaultValue={pctTxt(s.estresado.caidaVentas)} onChange={(e) => set("estresado", { caidaVentas: aNum(e.target.value) / 100 })} />
            </Campo>
            <Campo nombre="Atraso adicional (días)">
              <input className={input} type="number" min={0} max={180} defaultValue={s.estresado.atrasoDias} onChange={(e) => set("estresado", { atrasoDias: aNum(e.target.value) })} />
            </Campo>
            <Campo nombre="Incobrable sobre (días)">
              <input className={input} type="number" min={30} max={365} defaultValue={s.estresado.incobrableDias} onChange={(e) => set("estresado", { incobrableDias: aNum(e.target.value) || 90 })} />
            </Campo>
          </div>
        </div>

        <div className="space-y-3 rounded-lg border border-borde bg-white p-4">
          <p className="font-medium">Alertas semanales por correo</p>
          <Campo nombre="Avisar cuando un cliente pase estos días de atraso">
            <input className={input} type="number" min={15} max={365} defaultValue={s.alertas.diasAtraso} onChange={(e) => set("alertas", { diasAtraso: aNum(e.target.value) || 60 })} />
          </Campo>
          <Campo nombre="Correos que reciben las alertas" ayuda="Separados por coma. El equipo de Arquivaloris las recibe siempre.">
            <textarea name="correos" defaultValue={correos.join(", ")} rows={2} className={input} />
          </Campo>
        </div>
      </fieldset>
      {puedeEditar && (
        <div className="flex items-center gap-4">
          <button disabled={pendiente} className="rounded-md bg-tinta px-4 py-2 font-medium text-white disabled:opacity-50">
            {pendiente ? "Guardando…" : "Guardar supuestos"}
          </button>
          {estado && <p className={estado.ok ? "text-operable" : "text-alerta"}>{estado.mensaje}</p>}
        </div>
      )}
    </form>
  );
}
