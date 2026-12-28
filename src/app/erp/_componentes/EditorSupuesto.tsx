"use client";

import { useEffect, useState, useTransition } from "react";
import { formatoMoneda } from "@/lib/erp/cobranza";
import { DIVISIONES, FEE_EXITO, FORMAS, NOMBRE_FORMA, PLANTILLAS_ITEM, type FormaItem } from "@/lib/erp/liquidaciones";
import { calcularSupuesto, INGRESO_BASE, MESES_MAX, SIN_ASIGNAR, type DatosSupuesto, type Gasto, type Ingreso, type Supuesto } from "@/lib/erp/supuestos";
import type { Persona } from "@/lib/erp/tipos";
import { borrarSupuesto, duplicarSupuesto, guardarSupuesto } from "../supuestos/acciones";
import { BotonResultado, type Resultado } from "./FormResultado";

const entrada = "w-full rounded-md border border-borde bg-white px-3 py-1.5 text-sm";
const boton = "rounded-full border border-borde bg-white px-3 py-1 text-xs";
const clp = (n: number) => (n < 0 ? "-" : "") + formatoMoneda(Math.abs(n), "CLP");
const nombreMes = (aaaamm: string) => {
  const [a, m] = aaaamm.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, 1)).toLocaleDateString("es-CL", { month: "short", year: "numeric", timeZone: "UTC" });
};

function Etiqueta({ texto, children, className = "" }: { texto: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block text-sm ${className}`}>
      <span className="mb-1 block text-xs text-tinta-suave">{texto}</span>
      {children}
    </label>
  );
}

/** Conserva lo que se está escribiendo; avisa el número solo cuando es válido, o null si quedó vacío. */
function Numero({ valor, cambiar, min = 0, max, entero = false, vacio }: { valor: number | null; cambiar: (n: number | null) => void; min?: number; max?: number; entero?: boolean; vacio?: string }) {
  const [texto, setTexto] = useState(valor === null ? "" : String(valor));
  return (
    <input
      type="number"
      min={min}
      max={max}
      step={entero ? 1 : "any"}
      required={vacio === undefined}
      placeholder={vacio}
      value={texto}
      onChange={(e) => {
        setTexto(e.target.value);
        if (e.target.value === "") {
          if (vacio !== undefined) cambiar(null);
        } else if (e.target.validity.valid) cambiar(Number(e.target.value));
      }}
      className={`${entrada} invalid:border-alerta`}
    />
  );
}

function SelectPersona({ valor, cambiar, personas, vacio }: { valor: string | null; cambiar: (v: string | null) => void; personas: Persona[]; vacio: string }) {
  return (
    <select value={valor ?? ""} onChange={(e) => cambiar(e.target.value || null)} className={entrada}>
      <option value="">{vacio}</option>
      {personas.map((p) => (
        <option key={p.id} value={p.id}>
          {p.nombre}
        </option>
      ))}
    </select>
  );
}

function Moneda({ valor, cambiar }: { valor: "UF" | "CLP"; cambiar: (m: "UF" | "CLP") => void }) {
  return (
    <select value={valor} onChange={(e) => cambiar(e.target.value as "UF" | "CLP")} aria-label="Moneda" className="rounded-md border border-borde bg-white px-2 py-1.5 text-sm">
      <option value="UF">UF</option>
      <option value="CLP">$</option>
    </select>
  );
}

function SelectMes({ valor, cambiar, meses }: { valor: number; cambiar: (n: number) => void; meses: string[] }) {
  return (
    <select value={valor} onChange={(e) => cambiar(Number(e.target.value))} className={entrada}>
      {meses.map((m, i) => (
        <option key={m} value={i + 1}>
          {nombreMes(m)}
        </option>
      ))}
      {valor > meses.length && <option value={valor}>Fuera del período</option>}
    </select>
  );
}

function FilaIngreso({
  i,
  cambiar,
  quitar,
  meses,
  personas,
  equipo,
  total,
}: {
  i: Ingreso;
  cambiar: (d: Partial<Ingreso>) => void;
  quitar: () => void;
  meses: string[];
  personas: Persona[];
  equipo: DatosSupuesto["equipo"];
  total: number;
}) {
  const exito = i.forma === "exito";
  const dos = i.consultorA ? i.consultorB : equipo.consultorB;
  const nombreDe = (id: string | null) => personas.find((p) => p.id === id)?.nombre ?? "—";
  const uno = i.consultorA ?? equipo.consultorA;
  return (
    <li className="space-y-3 py-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <Etiqueta texto="Ingreso" className="sm:col-span-2">
          <input value={i.nombre} required maxLength={300} onChange={(e) => cambiar({ nombre: e.target.value })} className={entrada} />
        </Etiqueta>
        <Etiqueta texto="Forma de cobro">
          <select
            value={i.forma}
            onChange={(e) => {
              const forma = e.target.value as FormaItem;
              cambiar({ forma, ...(forma === "exito" && !i.feePct ? { feePct: FEE_EXITO } : {}) });
            }}
            className={entrada}
          >
            {FORMAS.map((f) => (
              <option key={f} value={f}>
                {NOMBRE_FORMA[f]}
              </option>
            ))}
          </select>
        </Etiqueta>
        <Etiqueta texto={exito || i.forma === "unico" ? "Se cobra en" : "Se cobra desde"}>
          <SelectMes valor={i.mes} cambiar={(mes) => cambiar({ mes })} meses={meses} />
        </Etiqueta>
        <div className="flex items-end gap-2 sm:col-span-2">
          <Etiqueta texto={exito ? "Monto que se espera levantar ($)" : i.forma === "mensual" ? "Valor mensual, sin IVA" : "Valor total, sin IVA"} className="flex-1">
            <Numero valor={i.valor} cambiar={(n) => cambiar({ valor: n ?? 0 })} />
          </Etiqueta>
          {!exito && <Moneda valor={i.moneda} cambiar={(moneda) => cambiar({ moneda })} />}
        </div>
        {i.forma === "cuotas" && (
          <Etiqueta texto="Cuotas, una por mes">
            <Numero valor={i.cuotas} min={2} max={60} entero cambiar={(n) => cambiar({ cuotas: n ?? 2 })} />
          </Etiqueta>
        )}
        {i.forma === "mensual" && (
          <Etiqueta texto="Meses">
            <Numero valor={i.meses} min={1} max={MESES_MAX} entero vacio="Hasta el final" cambiar={(n) => cambiar({ meses: n })} />
          </Etiqueta>
        )}
        {exito && (
          <Etiqueta texto="Comisión (%)">
            <Numero valor={i.feePct} max={100} cambiar={(n) => cambiar({ feePct: n ?? 0 })} />
          </Etiqueta>
        )}
      </div>
      <details className="text-sm" onInvalidCapture={(e) => (e.currentTarget.open = true)}>
        <summary className="cursor-pointer text-xs text-tinta-suave">
          Reparto: {i.pctConsultores}% consultores
          {dos ? ` (${nombreDe(uno)} ${i.division} / ${nombreDe(dos)} ${100 - i.division})` : ""}
          {!exito && equipo.referidor ? ` · ${i.pctReferidor}% quien trajo al cliente` : ""} ·{" "}
          {100 - i.pctConsultores - (!exito && equipo.referidor ? i.pctReferidor : 0)}% empresa
          {!exito && i.descuentaExito ? " · se descuenta del éxito" : ""}
        </summary>
        <div className="mt-3 grid gap-3 rounded-md bg-papel p-3 sm:grid-cols-3">
          <Etiqueta texto="Consultores (%)">
            <Numero valor={i.pctConsultores} max={100} cambiar={(n) => cambiar({ pctConsultores: n ?? 0 })} />
          </Etiqueta>
          {!exito && (
            <Etiqueta texto="Quien trajo al cliente (%)">
              <Numero valor={i.pctReferidor} max={100} cambiar={(n) => cambiar({ pctReferidor: n ?? 0 })} />
            </Etiqueta>
          )}
          {dos && (
            <Etiqueta texto={`División ${nombreDe(uno)} / ${nombreDe(dos)}`}>
              <select value={i.division} onChange={(e) => cambiar({ division: Number(e.target.value) })} className={entrada}>
                {DIVISIONES.map((d) => (
                  <option key={d} value={d}>
                    {d} / {100 - d}
                  </option>
                ))}
              </select>
            </Etiqueta>
          )}
          <Etiqueta texto="Consultor 1">
            <SelectPersona valor={i.consultorA} personas={personas} vacio="Los del proyecto" cambiar={(consultorA) => cambiar(consultorA ? { consultorA } : { consultorA, consultorB: null })} />
          </Etiqueta>
          {i.consultorA && (
            <Etiqueta texto="Consultor 2">
              <SelectPersona valor={i.consultorB} personas={personas.filter((p) => p.id !== i.consultorA)} vacio="Nadie más" cambiar={(consultorB) => cambiar({ consultorB })} />
            </Etiqueta>
          )}
          {!exito && (
            <label className="flex items-center gap-2 text-sm sm:col-span-3">
              <input type="checkbox" checked={i.descuentaExito} onChange={(e) => cambiar({ descuentaExito: e.target.checked })} className="h-4 w-4" />
              Lo pagado se descuenta de la comisión de éxito
            </label>
          )}
        </div>
      </details>
      <p className="flex justify-between text-xs">
        <span>
          Suma en el período: <strong>{clp(total)}</strong>
        </span>
        <button type="button" onClick={quitar} className="text-alerta underline">
          Quitar
        </button>
      </p>
    </li>
  );
}

function FilaGasto({ g, cambiar, quitar, meses }: { g: Gasto; cambiar: (d: Partial<Gasto>) => void; quitar: () => void; meses: string[] }) {
  return (
    <li className="space-y-3 py-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <Etiqueta texto="Gasto" className="sm:col-span-2">
          <input value={g.nombre} required maxLength={300} placeholder="Diseño, viajes, licencias…" onChange={(e) => cambiar({ nombre: e.target.value })} className={entrada} />
        </Etiqueta>
        <Etiqueta texto="Se paga">
          <select value={g.forma} onChange={(e) => cambiar({ forma: e.target.value as Gasto["forma"] })} className={entrada}>
            <option value="unico">Una vez</option>
            <option value="mensual">Cada mes</option>
          </select>
        </Etiqueta>
        <Etiqueta texto={g.forma === "unico" ? "En" : "Desde"}>
          <SelectMes valor={g.mes} cambiar={(mes) => cambiar({ mes })} meses={meses} />
        </Etiqueta>
        <div className="flex items-end gap-2 sm:col-span-2">
          <Etiqueta texto={g.forma === "mensual" ? "Valor mensual, sin IVA" : "Valor, sin IVA"} className="flex-1">
            <Numero valor={g.valor} cambiar={(n) => cambiar({ valor: n ?? 0 })} />
          </Etiqueta>
          <Moneda valor={g.moneda} cambiar={(moneda) => cambiar({ moneda })} />
        </div>
        {g.forma === "mensual" && (
          <Etiqueta texto="Meses">
            <Numero valor={g.meses} min={1} max={MESES_MAX} entero vacio="Hasta el final" cambiar={(n) => cambiar({ meses: n })} />
          </Etiqueta>
        )}
        <Etiqueta texto="Quién lo paga">
          <select value={g.antesDeRepartir ? "antes" : "empresa"} onChange={(e) => cambiar({ antesDeRepartir: e.target.value === "antes" })} className={entrada}>
            <option value="empresa">La empresa</option>
            <option value="antes">Entre todos</option>
          </select>
        </Etiqueta>
      </div>
      <p className="text-right text-xs">
        <button type="button" onClick={quitar} className="text-alerta underline">
          Quitar
        </button>
      </p>
    </li>
  );
}

const Tarjeta = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => (
  <section className="rounded-lg border border-borde bg-white p-5">
    <h2 className="mb-3 font-serif text-xl">{titulo}</h2>
    {children}
  </section>
);

export function EditorSupuesto({ supuesto, encargos, personas, valores, ufHoy }: { supuesto: Supuesto; encargos: { id: string; nombre: string }[]; personas: Persona[]; valores: Record<string, number>; ufHoy: number | null }) {
  const [s, setS] = useState(supuesto);
  const [guardado, setGuardado] = useState(supuesto);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [pendiente, iniciar] = useTransition();
  /** Cambia para vaciar el campo de la UF al volver a la automática. */
  const [vecesUfAutomatica, setVecesUfAutomatica] = useState(0);
  const d = s.datos;
  const sucio = s !== guardado;

  useEffect(() => {
    if (!sucio) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [sucio]);

  const editar = (x: Partial<Supuesto>) => setS((a) => ({ ...a, ...x }));
  const editarDatos = (x: Partial<DatosSupuesto>) => setS((a) => ({ ...a, datos: { ...a.datos, ...x } }));
  const editarFila = <K extends "ingresos" | "gastos">(k: K, id: string, x: Partial<DatosSupuesto[K][number]>) =>
    setS((a) => ({ ...a, datos: { ...a.datos, [k]: a.datos[k].map((f) => (f.id === id ? { ...f, ...x } : f)) } }));
  const quitarFila = (k: "ingresos" | "gastos", id: string) => setS((a) => ({ ...a, datos: { ...a.datos, [k]: a.datos[k].filter((f) => f.id !== id) } }));
  const agregarIngreso = (x: Partial<Ingreso> & { nombre: string }) => editarDatos({ ingresos: [...d.ingresos, { ...INGRESO_BASE, ...x, id: crypto.randomUUID() }] });

  const r = calcularSupuesto(d, ufHoy);
  const meses = r.filas.map((f) => f.mes);
  const nombreDe = (id: string) => (id === SIN_ASIGNAR ? "Consultores sin asignar" : (personas.find((p) => p.id === id)?.nombre ?? "—"));

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    setResultado(null);
    iniciar(async () => {
      const x = await guardarSupuesto(s.id, { encargoId: s.encargoId, proyecto: s.proyecto, nombre: s.nombre, datos: s.datos });
      setResultado(x);
      if (x.ok) setGuardado(s);
    });
  }

  return (
    <form onSubmit={guardar} className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-tinta-suave">{s.encargoId ? (encargos.find((e) => e.id === s.encargoId)?.nombre ?? "Encargo") : s.proyecto}</p>
          <h1 className="font-serif text-3xl">{s.nombre || "Escenario"}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {resultado && !(resultado.ok && sucio) && <span className={`text-sm ${resultado.ok ? "text-operable" : "text-alerta"}`}>{resultado.mensaje}</span>}
          {sucio && !pendiente && <span className="text-xs text-tinta-suave">Cambios sin guardar</span>}
          <button disabled={pendiente || !sucio} className="rounded-md bg-tinta px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50">
            {pendiente ? "Guardando…" : "Guardar"}
          </button>
          {!sucio && <BotonResultado accion={duplicarSupuesto.bind(null, s.id)}>Duplicar</BotonResultado>}
          <BotonResultado accion={borrarSupuesto.bind(null, s.id)} confirmar="¿Borrar el escenario?" peligro>
            Borrar
          </BotonResultado>
        </div>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { t: "Ingresos, sin IVA", v: r.ingresos },
          { t: "Gastos", v: r.gastos },
          { t: "Para las personas", v: r.personas },
          { t: "Queda en la empresa", v: r.empresa },
        ].map((k) => (
          <div key={k.t} className="rounded-lg border border-borde bg-white p-3 sm:p-4">
            <p className="text-xs text-tinta-suave">{k.t}</p>
            <p className={`font-serif text-lg sm:text-2xl ${k.v < 0 ? "text-alerta" : ""}`}>{clp(k.v)}</p>
          </div>
        ))}
      </section>
      {(r.avisos.length > 0 || r.minimo) && (
        <ul className="space-y-1 text-sm text-alerta">
          {r.avisos.map((a, k) => (
            <li key={k}>{a}</li>
          ))}
          {r.minimo && (
            <li>
              La empresa necesita financiar hasta {clp(-r.minimo.acumulado)} (en {nombreMes(r.minimo.mes)}).
            </li>
          )}
        </ul>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Tarjeta titulo="Ingresos proyectados">
            <ul className="divide-y divide-borde">
              {d.ingresos.map((i) => (
                <FilaIngreso
                  key={i.id}
                  i={i}
                  meses={meses}
                  personas={personas}
                  equipo={d.equipo}
                  total={r.porIngreso.get(i.id) ?? 0}
                  cambiar={(x) => editarFila("ingresos", i.id, x)}
                  quitar={() => quitarFila("ingresos", i.id)}
                />
              ))}
            </ul>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="text-xs text-tinta-suave">Agregar:</span>
              {PLANTILLAS_ITEM.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={boton}
                  onClick={() =>
                    agregarIngreso({
                      nombre: p.nombre,
                      forma: p.forma,
                      valor: valores[p.id] ?? 0,
                      cuotas: p.cuotas ?? INGRESO_BASE.cuotas,
                      feePct: p.forma === "exito" ? FEE_EXITO : 0,
                      descuentaExito: p.descuentaExito,
                    })
                  }
                >
                  {p.nombre}
                </button>
              ))}
              <button type="button" className={boton} onClick={() => agregarIngreso({ nombre: "" })}>
                Otro ingreso
              </button>
            </div>
            {r.descontado > 0 && <p className="mt-3 text-xs text-tinta-suave">A la comisión de éxito se le descontaron {clp(r.descontado)} ya pagados por otros ingresos.</p>}
          </Tarjeta>

          <Tarjeta titulo="Gastos proyectados">
            <ul className="divide-y divide-borde">
              {d.gastos.map((g) => (
                <FilaGasto key={g.id} g={g} meses={meses} cambiar={(x) => editarFila("gastos", g.id, x)} quitar={() => quitarFila("gastos", g.id)} />
              ))}
            </ul>
            <button
              type="button"
              className={`${boton} mt-2`}
              onClick={() => editarDatos({ gastos: [...d.gastos, { id: crypto.randomUUID(), nombre: "", moneda: "CLP", valor: 0, forma: "unico", mes: 1, meses: null, antesDeRepartir: false }] })}
            >
              Agregar gasto
            </button>
            {d.gastos.some((g) => g.antesDeRepartir) && (
              <p className="mt-3 text-xs text-tinta-suave">
                En los pagos reales el ERP reparte todo lo cobrado y los gastos salen de la parte de la empresa. &quot;Entre todos&quot; los descuenta antes de repartir y sirve para comparar.
              </p>
            )}
          </Tarjeta>
        </div>

        <div className="space-y-4">
          <Tarjeta titulo="Reparto por persona">
            {r.porPersona.length === 0 ? (
              <p className="text-sm text-tinta-suave">Agrega ingresos para ver el reparto.</p>
            ) : (
              <table className="w-full text-sm">
                <tbody>
                  {r.porPersona.map((p) => (
                    <tr key={p.id} className="border-b border-borde">
                      <td className="py-2 pr-3">{nombreDe(p.id)}</td>
                      <td className="py-2 text-right">{clp(p.monto)}</td>
                    </tr>
                  ))}
                  <tr className="font-medium">
                    <td className="py-2 pr-3">Empresa, después de gastos</td>
                    <td className={`py-2 text-right ${r.empresa < 0 ? "text-alerta" : ""}`}>{clp(r.empresa)}</td>
                  </tr>
                </tbody>
              </table>
            )}
            <p className="mt-2 text-xs text-tinta-suave">Montos brutos, antes de la retención de la boleta.</p>
          </Tarjeta>

          <Tarjeta titulo="Equipo">
            <div className="space-y-3">
              <Etiqueta texto="Consultor 1">
                <SelectPersona
                  valor={d.equipo.consultorA}
                  personas={personas}
                  vacio="Por definir"
                  cambiar={(consultorA) => editarDatos({ equipo: { ...d.equipo, consultorA, consultorB: consultorA && consultorA !== d.equipo.consultorB ? d.equipo.consultorB : null } })}
                />
              </Etiqueta>
              {d.equipo.consultorA && (
                <Etiqueta texto="Consultor 2">
                  <SelectPersona
                    valor={d.equipo.consultorB}
                    personas={personas.filter((p) => p.id !== d.equipo.consultorA)}
                    vacio="Nadie más"
                    cambiar={(consultorB) => editarDatos({ equipo: { ...d.equipo, consultorB } })}
                  />
                </Etiqueta>
              )}
              <Etiqueta texto="Quién trajo al cliente">
                <SelectPersona valor={d.equipo.referidor} personas={personas} vacio="Nadie: queda en la empresa" cambiar={(referidor) => editarDatos({ equipo: { ...d.equipo, referidor } })} />
              </Etiqueta>
            </div>
          </Tarjeta>

          <Tarjeta titulo="Datos del escenario">
            <div className="space-y-3">
              <Etiqueta texto="Nombre del escenario">
                <input value={s.nombre} required maxLength={200} onChange={(e) => editar({ nombre: e.target.value })} className={entrada} />
              </Etiqueta>
              <Etiqueta texto="Encargo">
                <select value={s.encargoId ?? ""} onChange={(e) => editar({ encargoId: e.target.value || null })} className={entrada}>
                  <option value="">Todavía no es un encargo</option>
                  {encargos.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nombre}
                    </option>
                  ))}
                </select>
              </Etiqueta>
              {!s.encargoId && (
                <Etiqueta texto="Nombre del proyecto">
                  <input value={s.proyecto ?? ""} required maxLength={300} onChange={(e) => editar({ proyecto: e.target.value })} className={entrada} />
                </Etiqueta>
              )}
              <Etiqueta texto="Primer mes">
                <input type="month" required value={d.inicio} onChange={(e) => e.target.value && editarDatos({ inicio: e.target.value })} className={entrada} />
              </Etiqueta>
              <Etiqueta texto="Cuántos meses proyectar">
                <Numero valor={d.meses} min={1} max={MESES_MAX} entero cambiar={(n) => editarDatos({ meses: n ?? 12 })} />
              </Etiqueta>
              <div>
                <Etiqueta texto="Valor de la UF ($)">
                  <Numero key={vecesUfAutomatica} valor={d.uf} min={1} max={1e6} vacio={ufHoy ? `Automática: ${ufHoy.toLocaleString("es-CL")}` : "Falta"} cambiar={(uf) => editarDatos({ uf })} />
                </Etiqueta>
                {ufHoy && (
                  <p className="mt-1 text-xs text-tinta-suave">
                    {d.uf === null ? (
                      <>
                        Es la UF de hoy, según{" "}
                        <a href="https://indicadores.cl/api/" target="_blank" rel="noreferrer" className="underline">
                          indicadores.cl
                        </a>
                        . Escribe un valor para fijarla.
                      </>
                    ) : (
                      <button type="button" onClick={() => {
                          editarDatos({ uf: null });
                          setVecesUfAutomatica((n) => n + 1);
                        }}
                        className="underline">
                        Usar la UF del día ({ufHoy.toLocaleString("es-CL")})
                      </button>
                    )}
                  </p>
                )}
              </div>
            </div>
          </Tarjeta>
        </div>
      </div>

      <section className="overflow-x-auto rounded-lg border border-borde bg-white p-5">
        <h2 className="mb-3 font-serif text-xl">Mes a mes</h2>
        <table className="columna-fija w-full text-sm">
          <thead className="border-b border-borde text-left text-xs uppercase tracking-wider text-tinta-suave">
            <tr>
              <th className="py-2 pr-3">Mes</th>
              {["Ingresos", "Gastos", "Personas", "Empresa", "Empresa acumulado"].map((t) => (
                <th key={t} className="py-2 pr-3 text-right last:pr-0">
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {r.filas.map((f) => (
              <tr key={f.mes} className="border-b border-borde last:border-0">
                <td className="py-2 pr-3 whitespace-nowrap">{nombreMes(f.mes)}</td>
                {[f.ingresos, f.gastos, f.personas, f.empresa, f.acumulado].map((v, k) => (
                  <td key={k} className={`py-2 pr-3 text-right whitespace-nowrap last:pr-0 ${v < 0 ? "text-alerta" : v === 0 ? "text-tinta-suave" : ""}`}>
                    {clp(v)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </form>
  );
}
