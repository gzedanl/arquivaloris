"use client";

import { useState, useTransition } from "react";
import { formatoMoneda } from "@/lib/erp/cobranza";
import {
  datosReparto,
  DIVISIONES,
  FEE_EXITO,
  FORMAS,
  NOMBRE_FORMA,
  PCT_CONSULTORES,
  PCT_REFERIDOR,
  PLANTILLAS_ITEM,
  type Acuerdo,
  type DatosItem,
  type FormaItem,
  type Item,
  type PlantillaItem,
} from "@/lib/erp/liquidaciones";
import type { Persona } from "@/lib/erp/tipos";
import { activarItem, borrarItem, guardarItem, type ResultadoAccion } from "../liquidaciones/acciones";
import { BotonResultado } from "./FormResultado";

const entrada = "w-full rounded-md border border-borde bg-white px-3 py-1.5 text-sm";

function Etiqueta({ texto, children, className = "" }: { texto: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block text-sm ${className}`}>
      <span className="mb-1 block text-xs text-tinta-suave">{texto}</span>
      {children}
    </label>
  );
}

function Personas({ valor, cambiar, personas, vacio, requerido }: { valor: string; cambiar: (v: string) => void; personas: Persona[]; vacio: string; requerido?: boolean }) {
  return (
    <select value={valor} onChange={(e) => cambiar(e.target.value)} required={requerido} className={entrada}>
      <option value="">{vacio}</option>
      {personas.map((p) => (
        <option key={p.id} value={p.id}>
          {p.nombre}
        </option>
      ))}
    </select>
  );
}

const texto = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));
const numero = (s: string) => (s.trim() === "" ? null : Number(s));

function FormItem({
  encargoId,
  acuerdo,
  item,
  personas,
  valores,
  hoy,
  cerrar,
}: {
  encargoId: string;
  acuerdo: Acuerdo | null;
  item: Item | null;
  personas: Persona[];
  valores: Record<string, number>;
  hoy: string;
  cerrar: () => void;
}) {
  const [nombre, setNombre] = useState(item?.nombre ?? "");
  const [forma, setForma] = useState<FormaItem>(item?.forma ?? "unico");
  const [moneda, setMoneda] = useState<"UF" | "CLP">(item?.moneda ?? "UF");
  const [valor, setValor] = useState(texto(item?.valor));
  const [cuotas, setCuotas] = useState(texto(item?.cuotas ?? 2));
  const [inicio, setInicio] = useState(item?.inicio ?? hoy);
  const [meses, setMeses] = useState(texto(item?.meses));
  const [fee, setFee] = useState(texto(item?.feePct ?? FEE_EXITO));
  const [descuenta, setDescuenta] = useState(item?.descuentaExito ?? false);
  const [pctConsultores, setPctConsultores] = useState(texto(item?.pctConsultores ?? PCT_CONSULTORES));
  const [pctReferidor, setPctReferidor] = useState(texto(item && item.forma !== "exito" ? item.pctReferidor : PCT_REFERIDOR));
  const [otros, setOtros] = useState(Boolean(item?.consultorA));
  const [a, setA] = useState(item?.consultorA ?? "");
  const [b, setB] = useState(item?.consultorB ?? "");
  const [division, setDivision] = useState(texto(item?.pctConsultorA));
  const [error, setError] = useState("");
  const [pendiente, iniciar] = useTransition();

  const exito = forma === "exito";
  const nombreDe = (id: string | null) => personas.find((p) => p.id === id)?.nombre ?? "—";
  const [uno, dos] = otros ? [a, b] : [acuerdo?.consultorA ?? "", acuerdo?.consultorB ?? ""];

  function usar(p: PlantillaItem) {
    setNombre(p.nombre);
    setForma(p.forma);
    setMoneda("UF");
    setValor(texto(valores[p.id]));
    if (p.cuotas) setCuotas(String(p.cuotas));
    setDescuenta(p.descuentaExito);
  }

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    const datos: DatosItem = {
      nombre,
      forma,
      moneda,
      valor: exito ? null : numero(valor),
      cuotas: forma === "cuotas" ? numero(cuotas) : null,
      inicio: forma === "mensual" ? inicio || null : null,
      meses: forma === "mensual" ? numero(meses) : null,
      feePct: exito ? numero(fee) : null,
      descuentaExito: descuenta,
      pctConsultores: numero(pctConsultores) ?? 0,
      pctReferidor: exito ? 0 : (numero(pctReferidor) ?? 0),
      consultorA: otros ? a || null : null,
      consultorB: otros ? b || null : null,
      pctConsultorA: dos ? numero(division) : null,
    };
    setError("");
    iniciar(async () => {
      const r: ResultadoAccion = await guardarItem(encargoId, item?.id ?? null, datos);
      if (r.ok) cerrar();
      else setError(r.mensaje);
    });
  }

  return (
    <form onSubmit={guardar} className="space-y-3 rounded-md border border-borde bg-papel p-4">
      {!item && (
        <div className="flex flex-wrap gap-2">
          {PLANTILLAS_ITEM.map((p) => (
            <button key={p.id} type="button" onClick={() => usar(p)} className="rounded-full border border-borde bg-white px-3 py-1 text-xs">
              {p.nombre}
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <Etiqueta texto="Nombre">
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} required maxLength={300} className={entrada} />
        </Etiqueta>
        <Etiqueta texto="Forma de cobro">
          <select value={forma} onChange={(e) => setForma(e.target.value as FormaItem)} className={entrada}>
            {FORMAS.map((f) => (
              <option key={f} value={f}>
                {NOMBRE_FORMA[f]}
              </option>
            ))}
          </select>
        </Etiqueta>
        {exito ? (
          <Etiqueta texto="Comisión (%)">
            <input type="number" min={0.01} max={100} step="0.01" required value={fee} onChange={(e) => setFee(e.target.value)} className={entrada} />
          </Etiqueta>
        ) : (
          <div className="grid grid-cols-[1fr_auto] items-end gap-2">
            <Etiqueta texto={forma === "mensual" ? "Valor mensual, sin IVA" : "Valor total, sin IVA"}>
              <input type="number" min={0.01} step="0.01" required value={valor} onChange={(e) => setValor(e.target.value)} className={entrada} />
            </Etiqueta>
            <select value={moneda} onChange={(e) => setMoneda(e.target.value as "UF" | "CLP")} aria-label="Moneda" className={entrada}>
              <option value="UF">UF</option>
              <option value="CLP">$</option>
            </select>
          </div>
        )}
        {forma === "cuotas" && (
          <Etiqueta texto="Número de cuotas">
            <input type="number" min={2} max={60} required value={cuotas} onChange={(e) => setCuotas(e.target.value)} className={entrada} />
          </Etiqueta>
        )}
        {forma === "mensual" && (
          <>
            <Etiqueta texto="Se cobra desde">
              <input type="date" required value={inicio} onChange={(e) => setInicio(e.target.value)} className={entrada} />
            </Etiqueta>
            <Etiqueta texto="Meses (vacío: hasta cerrarlo)">
              <input type="number" min={1} max={120} value={meses} onChange={(e) => setMeses(e.target.value)} className={entrada} />
            </Etiqueta>
          </>
        )}
        <Etiqueta texto="Consultores (%)">
          <input type="number" min={0} max={100} step="0.01" required value={pctConsultores} onChange={(e) => setPctConsultores(e.target.value)} className={entrada} />
        </Etiqueta>
        {!exito && (
          <Etiqueta texto="Quien trajo al cliente (%)">
            <input type="number" min={0} max={100} step="0.01" required value={pctReferidor} onChange={(e) => setPctReferidor(e.target.value)} className={entrada} />
          </Etiqueta>
        )}
      </div>

      {!exito && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={descuenta} onChange={(e) => setDescuenta(e.target.checked)} className="h-4 w-4" />
          Lo pagado se descuenta de la comisión de éxito
        </label>
      )}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={otros} onChange={(e) => setOtros(e.target.checked)} className="h-4 w-4" />
        Este ítem lo hacen otros consultores
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        {otros && (
          <>
            <Etiqueta texto="Consultor 1">
              <Personas valor={a} cambiar={setA} personas={personas} vacio="Elige" requerido />
            </Etiqueta>
            <Etiqueta texto="Consultor 2 (opcional)">
              <Personas valor={b} cambiar={setB} personas={personas} vacio="Nadie más" />
            </Etiqueta>
          </>
        )}
        {dos && (
          <Etiqueta texto={`División ${nombreDe(uno)} / ${nombreDe(dos)}`}>
            <select value={division} onChange={(e) => setDivision(e.target.value)} required className={entrada}>
              <option value="">Elige</option>
              {DIVISIONES.map((d) => (
                <option key={d} value={d}>
                  {d} / {100 - d}
                </option>
              ))}
            </select>
          </Etiqueta>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pendiente} className="rounded-md bg-tinta px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50">
          {pendiente ? "Guardando…" : "Guardar ítem"}
        </button>
        <button type="button" onClick={cerrar} className="text-sm underline">
          Cancelar
        </button>
        {error && <span className="text-sm text-alerta">{error}</span>}
      </div>
    </form>
  );
}

export function Items({
  encargoId,
  acuerdo,
  items,
  pendientes,
  personas,
  valores,
  hoy,
}: {
  encargoId: string;
  acuerdo: Acuerdo | null;
  items: Item[];
  pendientes: Record<string, number | null>;
  personas: Persona[];
  valores: Record<string, number>;
  hoy: string;
}) {
  /** "nuevo", el id del ítem que se edita, o null. */
  const [editando, setEditando] = useState<string | null>(null);
  const nombreDe = (id: string | null) => personas.find((p) => p.id === id)?.nombre ?? "—";
  const comun = { encargoId, acuerdo, personas, valores, hoy, cerrar: () => setEditando(null) };

  function quienes(i: Item) {
    if (!acuerdo && !i.consultorA) return null;
    const [a, b] = i.consultorA ? [i.consultorA, i.consultorB] : [acuerdo!.consultorA, acuerdo!.consultorB];
    if (!b) return nombreDe(a);
    if (acuerdo && !datosReparto(acuerdo, i)) return <span className="text-alerta">Falta la división entre consultores</span>;
    return `${nombreDe(a)} ${i.pctConsultorA} / ${nombreDe(b)} ${100 - (i.pctConsultorA ?? 0)}`;
  }

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-borde text-sm">
        {items.length === 0 && <li className="py-2 text-tinta-suave">Sin ítems de cobro.</li>}
        {items.map((i) =>
          editando === i.id ? (
            <li key={i.id} className="py-3">
              <FormItem {...comun} item={i} />
            </li>
          ) : (
            <li key={i.id} className={`flex flex-wrap items-start justify-between gap-3 py-3 ${i.activo ? "" : "opacity-60"}`}>
              <div>
                <p className="font-medium">
                  {i.nombre}
                  {!i.activo && " (cerrado)"}
                </p>
                <p>
                  {i.forma === "exito" ? `${i.feePct}% de lo levantado o cobrado` : formatoMoneda(i.valor ?? 0, i.moneda)}
                  {i.forma === "cuotas" && ` en ${i.cuotas} cuotas`}
                  {i.forma === "mensual" && ` al mes${i.meses ? ` por ${i.meses} ${i.meses === 1 ? "mes" : "meses"}` : ""}`}
                  {pendientes[i.id] ? ` · falta cobrar ${formatoMoneda(pendientes[i.id]!, i.moneda)}` : ""}
                </p>
                <p className="text-xs text-tinta-suave">
                  {i.pctConsultores}% consultores{i.forma !== "exito" && ` · ${i.pctReferidor}% quien trajo al cliente`} · {100 - i.pctConsultores - i.pctReferidor}% empresa
                  {i.descuentaExito && " · se descuenta del éxito"}
                </p>
                <p className="text-xs text-tinta-suave">{quienes(i)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setEditando(i.id)} className="rounded-md border border-borde bg-white px-3 py-1.5 text-xs font-medium">
                  Editar
                </button>
                <BotonResultado accion={activarItem.bind(null, i.id, !i.activo)}>{i.activo ? "Cerrar" : "Reabrir"}</BotonResultado>
                <BotonResultado accion={borrarItem.bind(null, i.id)} confirmar="¿Borrar el ítem?" peligro>
                  Borrar
                </BotonResultado>
              </div>
            </li>
          ),
        )}
      </ul>
      {editando === "nuevo" ? (
        <FormItem {...comun} item={null} />
      ) : (
        <button type="button" onClick={() => setEditando("nuevo")} className="text-sm underline">
          Agregar ítem
        </button>
      )}
    </div>
  );
}
