import Link from "next/link";
import { colorSoporte } from "@/components/tablero/colores";
import { GraficoTendencia } from "@/components/tablero/GraficoTendencia";
import { Kpi, Seccion, SinDatos, Tabla } from "@/components/tablero/Kpi";
import { calcularAlertas } from "@/lib/tablero/calculos/alertas";
import { NOMBRE_INDICADOR, SENTIDO, type Analisis } from "@/lib/tablero/calculos/analisis";
import type { FilaLinea } from "@/lib/tablero/calculos/lineas";
import type { FichaTablero } from "@/lib/tablero/datos/tipos";
import { diaMes, nombreMes, nombreMesCorto } from "@/lib/tablero/fechas";
import { formatoIndicador, millones, numero, pct, pesos } from "@/lib/tablero/formato";
import { cifrasMes, mesCerrado, ultimosMeses } from "@/lib/tablero/medio";
import { configPerfil } from "@/lib/tablero/perfiles";
import { NOMBRE_SOPORTE, SOPORTES, type DatosTablero, type LineaBase } from "@/lib/tablero/tipos";

/** Variación contra el mes anterior, en %. */
function variacion(actual: number | null, previo: number | null) {
  if (actual === null || previo === null || previo === 0) return null;
  const d = actual / previo - 1;
  return <span className={d >= 0 ? "text-operable" : "text-alerta"}>{`${d >= 0 ? "+" : "−"}${pct(Math.abs(d))} vs. mes anterior`}</span>;
}

export function FilasLinea({ filas, total, titulo }: { filas: FilaLinea[]; total: FilaLinea; titulo: string }) {
  return (
    <Tabla>
      <thead>
        <tr>
          <th>{titulo}</th>
          <th className="num">Ingresos</th>
          <th className="num">Costos directos</th>
          <th className="num">Costo financiero</th>
          <th className="num">Contribución</th>
          <th className="num">Contrib. %</th>
          <th className="num">Compartidos</th>
          <th className="num">Margen final</th>
          <th className="num">Final %</th>
        </tr>
      </thead>
      <tbody>
        {[...filas, total].map((f) => (
          <tr key={f.clave} className={f.clave === "total" ? "font-medium" : f.margenFinal < 0 ? "bg-alerta/5" : ""}>
            <td className="max-w-64 truncate">{f.nombre}</td>
            <td className="num">{pesos(f.ingresos)}</td>
            <td className="num">{pesos(f.costosDirectos)}</td>
            <td className="num">{pesos(f.costoFinanciero)}</td>
            <td className={`num ${f.contribucionDirecta < 0 ? "text-alerta" : ""}`}>{pesos(f.contribucionDirecta)}</td>
            <td className="num">{pct(f.pctContribucion)}</td>
            <td className="num">{pesos(f.compartidos)}</td>
            <td className={`num ${f.margenFinal < 0 ? "text-alerta" : ""}`}>{pesos(f.margenFinal)}</td>
            <td className={`num ${f.margenFinal < 0 ? "text-alerta" : ""}`}>{pct(f.pctFinal)}</td>
          </tr>
        ))}
      </tbody>
    </Tabla>
  );
}

export function ResumenMedio({ ficha, datos, a, lineaBase }: { ficha: FichaTablero; datos: DatosTablero; a: Analisis; lineaBase: LineaBase | null }) {
  const base = `/tablero/${ficha.empresaId}`;
  const lb = lineaBase?.indicadores;
  const act = a.actual;
  const mes = mesCerrado(a.corte);
  const c = cifrasMes(a, datos, ficha.supuestos, mes);
  const previo = cifrasMes(a, datos, ficha.supuestos, ultimosMeses(mes, 2)[0]);
  const meses = ultimosMeses(mes, 12);
  const serie = meses.map((m) => cifrasMes(a, datos, ficha.supuestos, m));
  const soportes = SOPORTES.filter((s) => serie.some((x) => (x.ingresos[s] ?? 0) > 0));
  const municipal = c.margen.porTipo.find((f) => f.clave === "municipal");
  const alertas = calcularAlertas(datos, ficha.supuestos, a.corte, a.caja);
  const cb = a.caja.base;
  const ce = a.caja.estresado;
  // Índice de audiencia: el primer mes con dato de cada serie = 100.
  const indice = (valores: (number | null)[]) => {
    const primero = valores.find((v) => v !== null && v > 0) ?? null;
    return valores.map((v) => (v === null || primero === null ? null : Math.round((v / primero) * 1000) / 10));
  };
  const audiencia = [
    { nombre: "Visitas del portal", color: colorSoporte("portal"), valores: indice(serie.map((x) => x.visitas)) },
    { nombre: "Oyentes de radio", color: colorSoporte("radio"), valores: indice(serie.map((x) => x.oyentes)) },
    { nombre: "Rating de TV", color: colorSoporte("tv_cable"), valores: indice(serie.map((x) => x.rating)) },
  ].filter((s) => s.valores.some((v) => v !== null));

  return (
    <div className="space-y-8">
      <Seccion titulo={`Indicadores del programa · ${nombreMes(act.mes)} (al ${diaMes(a.corte)})`}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {configPerfil("medio").indicadores.map((k) => {
            const v = act[k] ?? null;
            const b = lb?.[k] ?? null;
            const d = v !== null && b !== null ? v - b : null;
            const mejor = d !== null && (SENTIDO[k] === "menos" ? d < 0 : d > 0);
            return (
              <Kpi
                key={k}
                titulo={NOMBRE_INDICADOR[k]}
                valor={formatoIndicador(k, v)}
                detalle={
                  d !== null ? (
                    <span className={d === 0 ? "" : mejor ? "text-operable" : "text-alerta"}>
                      {d > 0 ? "+" : d < 0 ? "−" : ""}
                      {formatoIndicador(k, Math.abs(d))} vs. línea base
                    </span>
                  ) : k === "margenContribucion" && v === null ? (
                    "Sin costos cargados para el mes"
                  ) : k === "ingresoPorMilVisitas" && v === null ? (
                    "Sin visitas cargadas para el mes"
                  ) : (
                    SENTIDO[k] === "menos" ? "Menos es mejor" : "Más es mejor"
                  )
                }
              />
            );
          })}
        </div>
        {!lineaBase && (
          <p className="text-xs text-tinta-suave">
            Aún no hay línea base. Fíjala en <Link href={`${base}/linea-base`} className="underline">Línea base y metas</Link> para medir el avance del programa.
          </p>
        )}
      </Seccion>

      <Seccion titulo={`Ingresos y margen de ${nombreMes(mes)}`} accion={<Link href={`${base}/margen`} className="text-sm underline">Ver margen por línea</Link>}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi titulo="Ingresos del mes" valor={millones(c.margen.total.ingresos)} detalle={variacion(c.margen.total.ingresos, previo.margen.total.ingresos)} />
          <Kpi
            titulo="Contribución directa"
            valor={pct(c.margen.total.pctContribucion)}
            detalle={c.margen.mesesSinCostos.length ? "Sin costos cargados para el mes" : `${millones(c.margen.total.contribucionDirecta)} después de costos directos y costo financiero`}
          />
          <Kpi
            titulo="Margen después de compartidos"
            valor={pct(c.margen.total.pctFinal)}
            detalle={`${millones(c.margen.total.margenFinal)} · compartidos ${millones(c.margen.compartidos)}`}
            tono={c.margen.total.margenFinal < 0 ? "alerta" : "normal"}
          />
          <Kpi
            titulo="Contratos municipales"
            valor={pct(municipal && c.margen.total.ingresos ? municipal.ingresos / c.margen.total.ingresos : null)}
            detalle={municipal ? `De los ingresos · costo financiero ${millones(municipal.costoFinanciero)}` : "Sin ventas municipales en el mes"}
          />
        </div>
        <FilasLinea titulo="Soporte" filas={c.margen.porSoporte} total={c.margen.total} />
        <FilasLinea titulo="Tipo de cliente" filas={c.margen.porTipo} total={c.margen.total} />
      </Seccion>

      <Seccion titulo={`Audiencia de ${nombreMes(mes)}`} accion={<Link href={`${base}/audiencia`} className="text-sm underline">Ver audiencia</Link>}>
        {c.visitas === null && c.oyentes === null && c.rating === null ? (
          <SinDatos>
            Sin audiencia cargada para {nombreMes(mes)}. Súbela en <Link href={`${base}/datos`} className="underline">Datos</Link>.
          </SinDatos>
        ) : (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi titulo={`Visitas · ${NOMBRE_SOPORTE.portal}`} valor={c.visitas === null ? "—" : numero(c.visitas)} detalle={variacion(c.visitas, previo.visitas)} />
            <Kpi titulo={`Oyentes · ${NOMBRE_SOPORTE.radio}`} valor={c.oyentes === null ? "—" : numero(c.oyentes)} detalle={variacion(c.oyentes, previo.oyentes)} />
            <Kpi
              titulo={`Rating · ${NOMBRE_SOPORTE.tv_cable}`}
              valor={c.rating === null ? "—" : c.rating.toFixed(2).replace(".", ",")}
              detalle={variacion(c.rating, previo.rating)}
            />
            <Kpi
              titulo="Ingreso por cada mil visitas"
              valor={c.cruces.ingresoPorMilVisitas === null ? "—" : pesos(c.cruces.ingresoPorMilVisitas)}
              detalle={c.cruces.costoPorMilVisitas === null ? "Portal web" : `Costo por cada mil visitas: ${pesos(c.cruces.costoPorMilVisitas)}`}
            />
          </div>
        )}
      </Seccion>

      <Seccion titulo="Tendencia de 12 meses">
        <div className="grid gap-4 xl:grid-cols-2">
          <GraficoTendencia
            titulo="Ingresos por soporte"
            etiquetas={meses.map(nombreMesCorto)}
            series={soportes.map((s) => ({ nombre: NOMBRE_SOPORTE[s], color: colorSoporte(s), valores: serie.map((x) => x.ingresos[s] ?? 0) }))}
          />
          {audiencia.length > 0 ? (
            <GraficoTendencia titulo="Audiencia (índice, primer mes = 100)" tipo="lineas" unidad="numero" etiquetas={meses.map(nombreMesCorto)} series={audiencia} />
          ) : (
            <SinDatos>Sin audiencia cargada en los últimos 12 meses.</SinDatos>
          )}
        </div>
      </Seccion>

      <div className="grid gap-8 lg:grid-cols-2">
        <Seccion titulo="Caja a 13 semanas" accion={<Link href={`${base}/caja`} className="text-sm underline">Ver detalle</Link>}>
          <div className="grid grid-cols-2 gap-3">
            <Kpi titulo="Saldo en bancos hoy" valor={millones(cb.saldoHoy)} detalle={datos.banco.length ? "Según la última cartola" : "Sin cartola cargada"} />
            <Kpi
              titulo="Saldo mínimo · estresado"
              valor={millones(ce.saldoMinimo.saldo)}
              detalle={ce.primeraNegativa ? `Negativo desde la semana ${ce.primeraNegativa}` : `Base: ${millones(cb.saldoMinimo.saldo)}`}
              tono={ce.primeraNegativa ? "alerta" : "normal"}
            />
          </div>
        </Seccion>
        <Seccion titulo={`Alertas de la semana (${alertas.length})`}>
          {alertas.length === 0 ? (
            <SinDatos>Sin alertas esta semana.</SinDatos>
          ) : (
            <ul className="divide-y divide-borde rounded-lg border border-borde bg-white text-sm">
              {alertas.slice(0, 5).map((x) => (
                <li key={x.clave} className="flex items-start justify-between gap-3 p-3">
                  <span>
                    <span className={`font-medium ${x.tipo === "cliente_atraso" ? "" : "text-alerta"}`}>{x.titulo}</span>
                    <span className="block text-xs text-tinta-suave">{x.detalle}</span>
                  </span>
                  <span className="whitespace-nowrap tabular-nums">{pesos(x.monto)}</span>
                </li>
              ))}
              {alertas.length > 5 && <li className="p-3 text-xs text-tinta-suave">y {alertas.length - 5} más en Cartera.</li>}
            </ul>
          )}
        </Seccion>
      </div>
    </div>
  );
}
