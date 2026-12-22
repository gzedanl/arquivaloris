"use client";

import { useState, useTransition } from "react";
import { formatoMoneda } from "@/lib/erp/cobranza";
import { cuentaPago, datosReparto, repartirPago, type Acuerdo, type Item } from "@/lib/erp/liquidaciones";
import type { Cobro, Persona } from "@/lib/erp/tipos";
import { cotizarUf, registrarPago, type ResultadoAccion } from "../liquidaciones/acciones";

const entrada = "w-full rounded-md border border-borde bg-white px-3 py-1.5 text-sm";
const clp = (n: number) => formatoMoneda(n, "CLP");

function Etiqueta({ texto, children }: { texto: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs text-tinta-suave">{texto}</span>
      {children}
    </label>
  );
}

/** Registra un pago recibido y muestra, antes de guardar, cuánto le toca a cada uno. */
export function FormPago({
  encargoId,
  acuerdo,
  items,
  cobros,
  pendientes,
  saldo,
  personas,
  hoy,
}: {
  encargoId: string;
  acuerdo: Acuerdo;
  items: Item[];
  /** Cobros abiertos de los ítems, con lo que falta pagar de cada uno. */
  cobros: (Cobro & { falta: number })[];
  pendientes: Record<string, number | null>;
  saldo: number;
  personas: Persona[];
  hoy: string;
}) {
  const [itemId, setItemId] = useState("");
  const [cobroId, setCobroId] = useState("");
  const [fecha, setFecha] = useState(hoy);
  const [monto, setMonto] = useState("");
  const [uf, setUf] = useState("");
  const [nota, setNota] = useState("");
  const [resultado, setResultado] = useState<ResultadoAccion | null>(null);
  const [pendiente, iniciar] = useTransition();
  const [buscandoUf, buscarUf] = useTransition();

  const item = items.find((i) => i.id === itemId);
  const exito = item?.forma === "exito";
  const enUf = Boolean(item) && !exito && item!.moneda === "UF";
  const propios = cobros.filter((c) => c.itemId === itemId);
  const cobro = propios.find((c) => c.id === cobroId);
  const reparto = item ? datosReparto(acuerdo, item) : null;
  const cuenta = item && Number(monto) > 0 && (!enUf || Number(uf) > 0) ? cuentaPago(item, Number(monto), Number(uf), saldo) : null;
  const nombreDe = (id: string | null) => (id ? (personas.find((p) => p.id === id)?.nombre ?? "—") : "Empresa");

  function sugerido(i: Item, c: (Cobro & { falta: number }) | undefined) {
    if (i.forma === "exito") return c?.baseExito ? String(c.baseExito) : "";
    if (c) return String(c.falta);
    const cuota = i.forma === "cuotas" ? Math.round(((i.valor ?? 0) / (i.cuotas ?? 1)) * 100) / 100 : (i.valor ?? 0);
    return String(i.forma === "mensual" ? cuota : Math.min(cuota, pendientes[i.id] ?? cuota));
  }
  function traerUf(dia: string) {
    if (!dia) return;
    buscarUf(async () => {
      const v = await cotizarUf(dia);
      setUf(v ? String(v) : "");
    });
  }
  function elegirItem(id: string) {
    const i = items.find((x) => x.id === id);
    const c = cobros.find((x) => x.itemId === id);
    setItemId(id);
    setCobroId(c?.id ?? "");
    setMonto(i ? sugerido(i, c) : "");
    setResultado(null);
    if (i && i.forma !== "exito" && i.moneda === "UF" && !uf) traerUf(fecha);
  }
  function elegirCobro(id: string) {
    setCobroId(id);
    if (item) setMonto(sugerido(item, cobros.find((c) => c.id === id)));
  }
  function guardar(e: React.FormEvent) {
    e.preventDefault();
    iniciar(async () => {
      const r = await registrarPago(encargoId, { itemId, cobroId: cobroId || null, fecha, monto: Number(monto), ufValor: enUf ? Number(uf) : null, nota });
      setResultado(r);
      if (r.ok) {
        setItemId("");
        setCobroId("");
        setMonto("");
        setNota("");
      }
    });
  }

  return (
    <form onSubmit={guardar} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Etiqueta texto="Ítem">
          <select value={itemId} onChange={(e) => elegirItem(e.target.value)} required className={entrada}>
            <option value="">Elige</option>
            {items
              .filter((i) => cobros.some((c) => c.itemId === i.id) || (i.activo && (i.forma === "exito" || i.forma === "mensual" || (pendientes[i.id] ?? 0) > 0)))
              .map((i) => (
                <option key={i.id} value={i.id}>
                  {i.nombre}
                </option>
              ))}
          </select>
        </Etiqueta>
        {propios.length > 0 && (
          <Etiqueta texto="Cobro agendado">
            <select value={cobroId} onChange={(e) => elegirCobro(e.target.value)} className={entrada}>
              {propios.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.concepto} · {formatoMoneda(c.falta, c.moneda)}
                </option>
              ))}
              <option value="">Otro pago, no agendado</option>
            </select>
          </Etiqueta>
        )}
        <Etiqueta texto="Fecha del pago">
          <input
            type="date"
            required
            max={hoy}
            value={fecha}
            onChange={(e) => {
              setFecha(e.target.value);
              if (enUf) traerUf(e.target.value);
              else setUf("");
            }}
            className={entrada}
          />
        </Etiqueta>
        <Etiqueta texto={exito ? "Monto levantado o cobrado ($)" : `Monto pagado, sin IVA (${enUf ? "UF" : "$"})`}>
          <input type="number" min={0.01} step="0.01" required value={monto} onChange={(e) => setMonto(e.target.value)} className={entrada} />
        </Etiqueta>
        {enUf && (
          <Etiqueta texto={buscandoUf ? "Valor de la UF (buscando…)" : "Valor de la UF ($)"}>
            <input type="number" min={1} step="0.01" required value={uf} onChange={(e) => setUf(e.target.value)} className={entrada} />
          </Etiqueta>
        )}
        <Etiqueta texto="Nota (opcional)">
          <input value={nota} maxLength={1000} onChange={(e) => setNota(e.target.value)} className={entrada} />
        </Etiqueta>
      </div>

      {item && !reparto && <p className="text-sm text-alerta">Edita este ítem y elige cómo se divide entre los dos consultores.</p>}
      {cuenta && reparto && (
        <div className="rounded-md bg-papel p-3 text-sm">
          {cuenta.fee !== null && (
            <p>
              Comisión {item!.feePct}%: {clp(cuenta.fee)}, menos {clp(cuenta.descuento)} ya pagados.
            </p>
          )}
          <p>
            Se reparten <strong>{clp(cuenta.neto)}</strong> sin IVA:
          </p>
          <ul className="mt-1">
            {repartirPago(cuenta.neto, reparto).map((l, n) => (
              <li key={n}>
                {nombreDe(l.participanteId)}
                {l.rol === "referidor" && ", por traer al cliente"} ({l.pct.toLocaleString("es-CL")}%): {clp(l.monto)}
              </li>
            ))}
          </ul>
          {exito && cobro && Math.abs(cobro.monto - cuenta.neto) > 1 && (
            <p className="mt-1 text-alerta">El cobro agendado es por {formatoMoneda(cobro.monto, cobro.moneda)}. Revisa el monto antes de guardar.</p>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pendiente || !cuenta || !reparto} className="rounded-md bg-tinta px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50">
          {pendiente ? "Guardando…" : "Registrar pago y repartir"}
        </button>
        {resultado && <span className={`text-sm ${resultado.ok ? "text-operable" : "text-alerta"}`}>{resultado.mensaje}</span>}
      </div>
    </form>
  );
}
