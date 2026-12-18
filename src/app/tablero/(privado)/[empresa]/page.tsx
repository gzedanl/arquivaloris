import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { GraficoCaja } from "@/components/tablero/GraficoCaja";
import { Kpi, Seccion, SinDatos } from "@/components/tablero/Kpi";
import { calcularAlertas } from "@/lib/tablero/calculos/alertas";
import { margenPor } from "@/lib/tablero/calculos/margen";
import { diaMes, nombreMes } from "@/lib/tablero/fechas";
import { dias, millones, pct, pesos } from "@/lib/tablero/formato";
import { configPerfil } from "@/lib/tablero/perfiles";
import { obtenerTablero, periodo } from "./comun";
import { ResumenMedio } from "./ResumenMedio";

export default function Resumen({ params }: PageProps<"/tablero/[empresa]">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

/** Variación contra la línea base, con el sentido de "mejor" de cada indicador. */
function contraBase(actual: number | null, base: number | null | undefined, menosEsMejor: boolean, f: (n: number) => string) {
  if (actual === null || base === null || base === undefined) return null;
  const d = actual - base;
  const mejor = menosEsMejor ? d < 0 : d > 0;
  return (
    <span className={d === 0 ? "" : mejor ? "text-operable" : "text-alerta"}>
      {d > 0 ? "+" : d < 0 ? "−" : ""}
      {f(Math.abs(d))} vs. línea base
    </span>
  );
}

async function Contenido({ params }: { params: Promise<{ empresa: string }> }) {
  const { ficha, datos, analisis: a, lineaBase } = await obtenerTablero(params);
  const base = `/tablero/${ficha.empresaId}`;
  if (!a) {
    return (
      <SinDatos>
        Este tablero aún no tiene datos. Empieza en <Link href={`${base}/datos`} className="underline">Datos</Link>: {configPerfil(ficha.perfil).sinDatos}.
      </SinDatos>
    );
  }
  if (ficha.perfil === "medio") return <ResumenMedio ficha={ficha} datos={datos} a={a} lineaBase={lineaBase} />;
  const lb = lineaBase?.indicadores;
  const act = a.actual;
  const alertas = calcularAlertas(datos, ficha.supuestos, a.corte, a.caja);
  const p = periodo("ultimo", a.corte);
  const clientes = margenPor(a.lineas.filter((l) => l.fecha >= p.desde && l.fecha <= p.hasta), "cliente");
  const negativos = clientes.filter((c) => c.margenContribucion < 0).sort((x, y) => x.margenContribucion - y.margenContribucion);
  const cb = a.caja.base;
  const ce = a.caja.estresado;
  const ultimaConciliacion = a.conciliacion[a.conciliacion.length - 1];
  const pendientes = a.conciliacion.filter((m) => !m.cuadra).length;

  return (
    <div className="space-y-8">
      <Seccion titulo={`Indicadores del programa · ${nombreMes(act.mes)} (al ${diaMes(a.corte)})`}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi titulo="Días de calle" valor={dias(act.diasCalle)} detalle={contraBase(act.diasCalle, lb?.diasCalle, true, (n) => `${Math.round(n)} días`)} />
          <Kpi
            titulo="Cartera vencida a más de 30 días"
            valor={pct(act.carteraVencida30)}
            detalle={contraBase(act.carteraVencida30, lb?.carteraVencida30, true, (n) => `${(n * 100).toFixed(1).replace(".", ",")} pts`) ?? pesos(a.cartera.vencida30)}
            tono={(act.carteraVencida30 ?? 0) > 0.15 ? "alerta" : "normal"}
          />
          <Kpi titulo="Monto recuperado en el mes" valor={millones(act.montoRecuperado ?? 0)} detalle="Pagos de documentos con más de 30 días de atraso" />
          <Kpi
            titulo="Margen de contribución"
            valor={pct(act.margenContribucion)}
            detalle={contraBase(act.margenContribucion, lb?.margenContribucion, false, (n) => `${(n * 100).toFixed(1).replace(".", ",")} pts`) ?? "Después del costo de servir"}
          />
        </div>
        {!lineaBase && (
          <p className="text-xs text-tinta-suave">
            Aún no hay línea base. Fíjala en <Link href={`${base}/linea-base`} className="underline">Línea base y metas</Link> para medir el avance del programa.
          </p>
        )}
      </Seccion>

      <Seccion titulo="Caja a 13 semanas" accion={<Link href={`${base}/caja`} className="text-sm underline">Ver detalle</Link>}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi titulo="Saldo en bancos hoy" valor={millones(cb.saldoHoy)} detalle={datos.banco.length ? "Según la última cartola" : "Sin cartola cargada"} />
          <Kpi
            titulo="Saldo mínimo · base"
            valor={millones(cb.saldoMinimo.saldo)}
            detalle={`Semana ${cb.saldoMinimo.semana}`}
            tono={cb.primeraNegativa ? "alerta" : "normal"}
          />
          <Kpi
            titulo="Saldo mínimo · estresado"
            valor={millones(ce.saldoMinimo.saldo)}
            detalle={ce.primeraNegativa ? `Negativo desde la semana ${ce.primeraNegativa}` : `Semana ${ce.saldoMinimo.semana}`}
            tono={ce.primeraNegativa ? "alerta" : "normal"}
          />
          <Kpi titulo="Saldo en 13 semanas · base" valor={millones(cb.semanas[12].saldoFinal)} detalle={`Estresado: ${millones(ce.semanas[12].saldoFinal)}`} />
        </div>
        <GraficoCaja
          minimo={ficha.supuestos.caja.saldoMinimo}
          puntos={[
            { etiqueta: "Hoy", base: cb.saldoHoy, estresado: ce.saldoHoy },
            ...cb.semanas.map((w, i) => ({ etiqueta: `S${w.n} · ${diaMes(w.hasta)}`, base: w.saldoFinal, estresado: ce.semanas[i].saldoFinal })),
          ]}
        />
      </Seccion>

      <div className="grid gap-8 lg:grid-cols-2">
        <Seccion titulo={`Alertas de la semana (${alertas.length})`}>
          {alertas.length === 0 ? (
            <SinDatos>Sin alertas: ningún cliente pasó a {ficha.supuestos.alertas.diasAtraso} días y la caja base no queda negativa.</SinDatos>
          ) : (
            <ul className="divide-y divide-borde rounded-lg border border-borde bg-white text-sm">
              {alertas.slice(0, 8).map((x) => (
                <li key={x.clave} className="flex items-start justify-between gap-3 p-3">
                  <span>
                    <span className={`font-medium ${x.tipo === "cliente_atraso" ? "" : "text-alerta"}`}>{x.titulo}</span>
                    <span className="block text-xs text-tinta-suave">{x.detalle}</span>
                  </span>
                  <span className="whitespace-nowrap tabular-nums">{pesos(x.monto)}</span>
                </li>
              ))}
              {alertas.length > 8 && <li className="p-3 text-xs text-tinta-suave">y {alertas.length - 8} más en Cartera.</li>}
            </ul>
          )}
        </Seccion>

        <Seccion titulo="Dónde se va el margen" accion={<Link href={`${base}/margen`} className="text-sm underline">Ver margen</Link>}>
          <div className="space-y-3 rounded-lg border border-borde bg-white p-4 text-sm">
            <p>
              En {p.nombre}, <strong>{negativos.length}</strong> de {clientes.length} clientes dejaron margen de contribución negativo
              {negativos.length > 0 && <> (en total {pesos(negativos.reduce((s, c) => s + c.margenContribucion, 0))})</>}.
            </p>
            {negativos.slice(0, 5).map((c) => (
              <p key={c.clave} className="flex justify-between gap-3 text-tinta-suave">
                <span className="truncate">{c.nombre}</span>
                <span className="whitespace-nowrap tabular-nums text-alerta">{pesos(c.margenContribucion)}</span>
              </p>
            ))}
            <p className="border-t border-borde pt-3 text-tinta-suave">
              {ultimaConciliacion ? (
                <>
                  Ventas conciliadas con el SII: {a.conciliacion.length - pendientes} de {a.conciliacion.length} meses cuadran.{" "}
                  {pendientes > 0 && (
                    <Link href={`${base}/datos`} className="text-alerta underline">
                      Revisar diferencias
                    </Link>
                  )}
                </>
              ) : (
                <>Sin registro de ventas del SII: las cifras aún no están conciliadas.</>
              )}
            </p>
          </div>
        </Seccion>
      </div>
    </div>
  );
}
