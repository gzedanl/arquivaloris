import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { Seccion, SinDatos, Tabla } from "@/components/tablero/Kpi";
import { fijarLineaBase } from "@/app/tablero/acciones";
import { avance, NOMBRE_INDICADOR, SENTIDO } from "@/lib/tablero/calculos/analisis";
import { fechaCorta, nombreMes, nombreMesCorto } from "@/lib/tablero/fechas";
import { dias, millones, pct } from "@/lib/tablero/formato";
import type { Indicadores } from "@/lib/tablero/tipos";
import { obtenerTablero } from "../comun";
import { FormMetas } from "./FormMetas";

export default function LineaBase({ params }: PageProps<"/tablero/[empresa]/linea-base">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

const CLAVES: (keyof Indicadores)[] = ["diasCalle", "carteraVencida30", "montoRecuperado", "margenContribucion"];
const formato = (k: keyof Indicadores, v: number | null | undefined) =>
  v === null || v === undefined ? "—" : k === "diasCalle" ? dias(v) : k === "montoRecuperado" ? millones(v) : pct(v);

async function Contenido({ params }: { params: Promise<{ empresa: string }> }) {
  const { ficha, analisis: a, lineaBase, metas, acceso } = await obtenerTablero(params);
  if (!a) return <SinDatos>Carga datos para fijar la línea base.</SinDatos>;
  const lb = lineaBase?.indicadores;
  const mesesProgramaDesde = lineaBase?.periodo;

  return (
    <div className="space-y-8">
      <Seccion titulo="Los cuatro indicadores del programa">
        <p className="text-sm text-tinta-suave">
          {lineaBase
            ? `Línea base: ${nombreMes(lineaBase.periodo)} (mes 0), fijada el ${fechaCorta(lineaBase.fijadaAt.slice(0, 10))}${lineaBase.fijadaPor ? ` por ${lineaBase.fijadaPor}` : ""}.`
            : "Aún no hay línea base. La fija el equipo de Arquivaloris en el mes 1 del programa: es la foto contra la que se mide todo el avance."}
        </p>
        <Tabla>
          <thead>
            <tr>
              <th>Indicador</th>
              <th className="num">Línea base</th>
              <th className="num">Hoy ({nombreMesCorto(a.actual.mes)})</th>
              <th className="num">Meta</th>
              <th>Avance hacia la meta</th>
            </tr>
          </thead>
          <tbody>
            {CLAVES.map((k) => {
              const av = avance(k, lb?.[k] ?? null, a.actual[k], metas[k]);
              return (
                <tr key={k}>
                  <td>
                    {NOMBRE_INDICADOR[k]}
                    <span className="block text-xs text-tinta-suave">{SENTIDO[k] === "menos" ? "Menos es mejor" : "Más es mejor"}</span>
                  </td>
                  <td className="num">{formato(k, lb?.[k])}</td>
                  <td className="num font-medium">{formato(k, a.actual[k])}</td>
                  <td className="num">{formato(k, metas[k])}</td>
                  <td>
                    {av === null ? (
                      <span className="text-xs text-tinta-suave">Falta línea base o meta</span>
                    ) : (
                      <span className="flex items-center gap-2">
                        <span className="h-2 w-32 overflow-hidden rounded-full bg-borde">
                          <span
                            className="block h-full rounded-full"
                            style={{ width: `${Math.max(0, Math.min(1, av)) * 100}%`, background: av < 0 ? "var(--color-alerta)" : "var(--color-operable)" }}
                          />
                        </span>
                        <span className={`text-xs tabular-nums ${av < 0 ? "text-alerta" : ""}`}>{Math.round(av * 100)}%</span>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Tabla>
      </Seccion>

      <Seccion titulo="Mes a mes">
        <Tabla>
          <thead>
            <tr>
              <th>Indicador</th>
              {a.indicadores.map((i) => (
                <th key={i.mes} className={`num ${i.mes === mesesProgramaDesde ? "text-acento" : ""}`}>
                  {nombreMesCorto(i.mes)}
                  {i.mes === mesesProgramaDesde && <span className="block font-normal">mes 0</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {CLAVES.map((k) => (
              <tr key={k}>
                <td className="whitespace-nowrap">{NOMBRE_INDICADOR[k]}</td>
                {a.indicadores.map((i) => (
                  <td key={i.mes} className="num">{formato(k, i[k])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </Tabla>
        <p className="text-xs text-tinta-suave">El mes en curso se mide a la fecha de corte; los meses cerrados, a su último día.</p>
      </Seccion>

      {acceso.usuario.esEquipo && (
        <div className="grid gap-4 lg:grid-cols-2">
          <form action={fijarLineaBase.bind(null, ficha.empresaId)} className="space-y-3 rounded-lg border border-borde bg-white p-4 text-sm">
            <p className="font-medium">{lineaBase ? "Volver a fijar la línea base" : "Fijar la línea base"}</p>
            <p className="text-xs text-tinta-suave">
              Guarda la foto de los cuatro indicadores del mes elegido. Queda en el registro de cambios; cambiarla después debe conversarse con el
              cliente.
            </p>
            <select name="mes" defaultValue={lineaBase?.periodo ?? a.indicadores[Math.max(0, a.indicadores.length - 2)].mes} className="w-full rounded-md border border-borde px-2 py-1.5">
              {a.indicadores.map((i) => (
                <option key={i.mes} value={i.mes}>
                  {nombreMes(i.mes)}
                </option>
              ))}
            </select>
            <button className="rounded-md bg-tinta px-4 py-2 font-medium text-white">Fijar línea base</button>
          </form>
          <FormMetas empresaId={ficha.empresaId} metas={metas} />
        </div>
      )}
    </div>
  );
}
