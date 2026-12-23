"use client";

import { useState, type ReactNode } from "react";
import { simularCapital, simularDeuda, valorPorMultiplo, type ResultadoCapital } from "@/lib/capital/simulador";
import { leerMonto } from "@/lib/montos";

const claseCampo = "mt-1 w-full rounded-md border border-borde bg-white px-3 py-2";
const MONEDAS = { clp: { nombre: "Pesos", simbolo: "$", decimales: 0 }, uf: { nombre: "UF", simbolo: "UF ", decimales: 1 }, usd: { nombre: "Dólares", simbolo: "US$", decimales: 0 } };
type Moneda = keyof typeof MONEDAS;
const FRECUENCIAS = { 12: "Mensuales", 4: "Trimestrales", 2: "Semestrales", 1: "Anuales" };

function formatos(m: Moneda) {
  const { simbolo, decimales } = MONEDAS[m];
  return (n: number) => `${n < 0 ? "−" : ""}${simbolo}${Math.abs(n).toLocaleString("es-CL", { maximumFractionDigits: decimales })}`;
}
const dec = (n: number, d = 1) => n.toLocaleString("es-CL", { maximumFractionDigits: d });

/** Qué se recomienda bajo cada resultado. Llega armado desde el servidor. */
type Recomendaciones = Record<"credito" | "pide_mas" | "acorde", ReactNode>;

export function Simulador({ recomendacion }: { recomendacion: Recomendaciones }) {
  const [vista, setVista] = useState<"deuda" | "capital">("deuda");
  const [moneda, setMoneda] = useState<Moneda>("clp");
  const boton = (v: typeof vista, texto: string) => (
    <button
      type="button"
      aria-pressed={vista === v}
      onClick={() => setVista(v)}
      className={`rounded-md border border-tinta px-4 py-2 text-sm font-medium ${vista === v ? "bg-tinta text-white" : "bg-white"}`}
    >
      {texto}
    </button>
  );
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {boton("deuda", "Pedir un crédito")}
          {boton("capital", "Vender participación")}
        </div>
        <label className="text-sm">
          <span className="mr-2">Moneda</span>
          <select value={moneda} onChange={(e) => setMoneda(e.target.value as Moneda)} className="rounded-md border border-borde bg-white px-3 py-2">
            {Object.entries(MONEDAS).map(([id, m]) => (
              <option key={id} value={id}>
                {m.nombre}
              </option>
            ))}
          </select>
        </label>
      </div>
      {/* Las dos quedan montadas: cambiar de vista no borra lo escrito */}
      <div hidden={vista !== "deuda"}>
        <Deuda dinero={formatos(moneda)} recomendacion={recomendacion.credito} />
      </div>
      <div hidden={vista !== "capital"}>
        <Capital dinero={formatos(moneda)} recomendacion={recomendacion} />
      </div>
    </div>
  );
}

function Numero({ etiqueta, ayuda, valor, alCambiar }: { etiqueta: string; ayuda?: string; valor: string; alCambiar: (v: string) => void }) {
  const mal = valor.trim() !== "" && leerMonto(valor) === null;
  return (
    <label className="block text-sm">
      <span className="font-medium">{etiqueta}</span>
      {ayuda && <span className="block text-xs text-tinta-suave">{ayuda}</span>}
      <input value={valor} onChange={(e) => alCambiar(e.target.value)} maxLength={30} autoComplete="off" aria-invalid={mal} className={`${claseCampo} text-right tabular-nums`} />
      {mal && <span className="text-xs text-alerta">Usa coma para los decimales y punto solo para los miles.</span>}
    </label>
  );
}

/** Estado de un grupo de campos de texto y su lectura como números. */
function useCampos<K extends string>(iniciales: Record<K, string>) {
  const [v, setV] = useState(iniciales);
  return {
    campo: (k: K) => ({ valor: v[k], alCambiar: (x: string) => setV((a) => ({ ...a, [k]: x })) }),
    n: (k: K) => leerMonto(v[k]),
    completos: (...ks: K[]) => ks.every((k) => leerMonto(v[k]) !== null),
  };
}

const claseCuadro = "min-w-0 rounded-lg border border-borde bg-white p-5";
const NADA = Number.NaN;

function Deuda({ dinero, recomendacion }: { dinero: (n: number) => string; recomendacion: ReactNode }) {
  const { campo, n, completos } = useCampos({ monto: "", tasa: "", anios: "" });
  const [pagos, setPagos] = useState(12);
  const [tipo, setTipo] = useState<"cuota" | "vencimiento">("cuota");
  const listo = completos("monto", "tasa", "anios");
  const r = simularDeuda({ monto: n("monto") ?? NADA, tasa: n("tasa") ?? NADA, anios: n("anios") ?? NADA, pagosPorAnio: pagos, tipo });
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[20rem_1fr]">
      <div className={`${claseCuadro} space-y-4`}>
        <h2 className="font-serif text-xl">La oferta que tienes</h2>
        <Numero etiqueta="Monto del crédito" {...campo("monto")} />
        <Numero etiqueta="Tasa anual (%)" ayuda="Por ejemplo: 8,5" {...campo("tasa")} />
        <Numero etiqueta="Plazo (años)" {...campo("anios")} />
        <label className="block text-sm">
          <span className="font-medium">Pagos</span>
          <select value={pagos} onChange={(e) => setPagos(Number(e.target.value))} className={claseCampo}>
            {Object.entries(FRECUENCIAS)
              .sort(([a], [b]) => Number(b) - Number(a))
              .map(([k, t]) => (
                <option key={k} value={k}>
                  {t}
                </option>
              ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="font-medium">Cómo se paga</span>
          <select value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)} className={claseCampo}>
            <option value="cuota">En cuotas iguales</option>
            <option value="vencimiento">Solo intereses y el capital al final</option>
          </select>
        </label>
      </div>
      <div className={claseCuadro} aria-live="polite">
        <h2 className="font-serif text-xl">Si te suben la tasa</h2>
        {r ? (
          <>
            <p className="mt-2">
              Un punto más de tasa te cuesta <b>{dinero(r.find((x) => x.puntos === 1)!.diferencia)}</b> en intereses durante todo el crédito.
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="tarjetas tarjetas-al-borde w-full text-sm">
                <thead className="border-b border-borde text-right text-xs text-tinta-suave">
                  <tr>
                    <th className="py-2 pr-3 text-left font-medium">Tasa anual</th>
                    <th className="px-3 py-2 font-medium">{tipo === "cuota" ? "Cada cuota" : "Interés por pago"}</th>
                    <th className="px-3 py-2 font-medium">Intereses totales</th>
                    <th className="py-2 pl-3 font-medium">Costo extra</th>
                  </tr>
                </thead>
                <tbody>
                  {r.map((e) => (
                    <tr key={e.puntos} className="border-b border-borde text-right tabular-nums">
                      <th scope="row" className="whitespace-nowrap py-2 pr-3 text-left font-normal">
                        {dec(e.tasa, 2)}% {e.puntos > 0 && <span className="text-tinta-suave">(+{dec(e.puntos)})</span>}
                      </th>
                      <td data-t={tipo === "cuota" ? "Cada cuota" : "Interés por pago"} className="whitespace-nowrap px-3 py-2">{dinero(e.pago)}</td>
                      <td data-t="Intereses totales" className="whitespace-nowrap px-3 py-2">{dinero(e.intereses)}</td>
                      <td data-t="Costo extra" className="whitespace-nowrap py-2 pl-3 font-medium">{e.puntos ? dinero(e.diferencia) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {tipo === "vencimiento" && <p className="mt-3 text-sm">Al final además se paga el capital completo: {dinero(n("monto")!)}.</p>}
            <p className="mt-3 text-sm text-tinta-suave">No incluye comisiones, seguros, impuestos ni reajustes.</p>
          </>
        ) : (
          <p className="mt-2 text-sm text-tinta-suave">
            {listo ? "Con estos datos no se puede calcular. Revisa que el monto sea mayor que cero, y que el plazo no pase de 600 pagos y alcance justo para un número entero de ellos." : "Completa el monto, la tasa y el plazo."}
          </p>
        )}
      </div>
      {r && <div className="lg:col-span-2">{recomendacion}</div>}
    </div>
  );
}

function Capital({ dinero, recomendacion }: { dinero: (n: number) => string; recomendacion: Recomendaciones }) {
  const { campo, n, completos } = useCampos({ previo: "", ebitda: "", multiplo: "", deuda: "", aporte: "", participacion: "" });
  const [metodo, setMetodo] = useState<"directo" | "multiplo">("directo");
  const porMultiplo = metodo === "multiplo";
  const listoValor = porMultiplo ? completos("ebitda", "multiplo", "deuda") : completos("previo");
  const valorPrevio = !listoValor ? null : porMultiplo ? valorPorMultiplo(n("ebitda")!, n("multiplo")!, n("deuda")!) : n("previo")!;
  const listo = valorPrevio !== null && completos("aporte", "participacion");
  const r = listo ? simularCapital({ valorPrevio, aporte: n("aporte")!, participacion: n("participacion")! }) : null;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[20rem_1fr]">
      <div className={`${claseCuadro} space-y-4`}>
        <h2 className="font-serif text-xl">La propuesta</h2>
        <label className="block text-sm">
          <span className="font-medium">Valor de tu empresa antes del aporte</span>
          <select value={metodo} onChange={(e) => setMetodo(e.target.value as typeof metodo)} className={claseCampo}>
            <option value="directo">Ya lo tengo</option>
            <option value="multiplo">Calcularlo con EBITDA y un múltiplo</option>
          </select>
        </label>
        {porMultiplo ? (
          <>
            <Numero etiqueta="EBITDA anual" {...campo("ebitda")} />
            <Numero etiqueta="Múltiplo" ayuda="Cuántas veces el EBITDA vale una empresa similar" {...campo("multiplo")} />
            <Numero etiqueta="Deuda neta" ayuda="Deuda financiera menos caja. Escribe 0 si no hay" {...campo("deuda")} />
          </>
        ) : (
          <Numero etiqueta="Valor" {...campo("previo")} />
        )}
        <Numero etiqueta="Aporte del inversionista" {...campo("aporte")} />
        <Numero etiqueta="Participación que pide (%)" {...campo("participacion")} />
      </div>
      <div className={claseCuadro} aria-live="polite">
        <h2 className="font-serif text-xl">Lo que estás entregando</h2>
        {r ? (
          <DetalleCapital r={r} valorPrevio={valorPrevio!} dinero={dinero} />
        ) : (
          <p className="mt-2 text-sm text-tinta-suave">
            {!listo
              ? "Completa el valor de la empresa, el aporte y la participación."
              : valorPrevio! <= 0
                ? `El valor antes del aporte da ${dinero(valorPrevio!)}. Con un valor de cero o menos no se puede calcular la participación: conviene revisarlo con tu consultor.`
                : "Con estos datos no se puede calcular. El aporte debe ser mayor que cero y la participación, entre 0% y 100%."}
          </p>
        )}
      </div>
      {r && <div className="lg:col-span-2">{recomendacion[r.situacion === "pide_mas" ? "pide_mas" : "acorde"]}</div>}
    </div>
  );
}

function DetalleCapital({ r, valorPrevio, dinero }: { r: ResultadoCapital; valorPrevio: number; dinero: (n: number) => string }) {
  const puntos = dec(Math.abs(r.diferencia), 2);
  const datos: [string, string][] = [
    ["Valor antes del aporte", dinero(valorPrevio)],
    ["Valor después del aporte", dinero(r.valorPosterior)],
    ["Participación que corresponde al aporte", `${dec(r.justa, 2)}%`],
    ["Valor de cada punto de participación", dinero(r.valorPunto)],
    ["Valor de tu empresa según lo que pide", dinero(r.valorPrevioImplicito)],
  ];
  return (
    <>
      <p className="mt-2">
        {r.situacion === "pide_mas" && (
          <>
            Te piden {puntos} puntos más de lo que corresponde al aporte. Eso equivale a entregar <b>{dinero(r.valorDiferencia)}</b> de más.
          </>
        )}
        {r.situacion === "pide_menos" && (
          <>
            Te piden {puntos} puntos menos de lo que corresponde al aporte: a tu favor, <b>{dinero(r.valorDiferencia)}</b>.
          </>
        )}
        {r.situacion === "alineada" && "Lo que piden corresponde al aporte según el valor de tu empresa."}
      </p>
      <dl className="mt-4 divide-y divide-borde text-sm">
        {datos.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-2">
            <dt className="text-tinta-suave">{k}</dt>
            <dd className="whitespace-nowrap tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-tinta-suave">Depende por completo del valor que uses para tu empresa. No considera derechos de control, preferencias ni opciones.</p>
    </>
  );
}
