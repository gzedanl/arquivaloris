import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { colorSoporte } from "@/components/tablero/colores";
import { GraficoTendencia } from "@/components/tablero/GraficoTendencia";
import { Kpi, Seccion, SinDatos, Tabla } from "@/components/tablero/Kpi";
import { metricasConDatos, NOMBRE_METRICA, valorAudiencia } from "@/lib/tablero/calculos/audiencia";
import { nombreMes, nombreMesCorto } from "@/lib/tablero/fechas";
import { numero, pesos } from "@/lib/tablero/formato";
import { cifrasMes, mesCerrado, ultimosMeses } from "@/lib/tablero/medio";
import { NOMBRE_SOPORTE, type Metrica } from "@/lib/tablero/tipos";
import { obtenerTablero } from "../comun";

export default function Audiencia({ params }: PageProps<"/tablero/[empresa]/audiencia">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

const valorMetrica = (m: Metrica, v: number | null) => (v === null ? "—" : m === "rating" ? v.toFixed(2).replace(".", ",") : numero(v));

async function Contenido({ params }: { params: Promise<{ empresa: string }> }) {
  const { ficha, datos, analisis: a } = await obtenerTablero(params);
  if (ficha.perfil !== "medio") notFound();
  const base = `/tablero/${ficha.empresaId}`;
  if (!a || datos.audiencia.length === 0) {
    return (
      <SinDatos>
        Aún no hay audiencia cargada. Súbela en <Link href={`${base}/datos`} className="underline">Datos</Link>: una exportación mensual de Google
        Analytics, la medición de radio o el rating de TV, con una columna por métrica.
      </SinDatos>
    );
  }
  const mes = mesCerrado(a.corte);
  const meses = ultimosMeses(mes, 12);
  const serie = meses.map((m) => cifrasMes(a, datos, ficha.supuestos, m));
  const aud = a.medio!.audiencia;
  const series = metricasConDatos(datos.audiencia);
  const c = serie[serie.length - 1];
  const r = (v: number | null) => (v === null ? "—" : pesos(v));
  const indice = (valores: (number | null)[]) => {
    const primero = valores.find((v) => v !== null && v > 0) ?? null;
    return valores.map((v) => (v === null || primero === null ? null : Math.round((v / primero) * 1000) / 10));
  };

  return (
    <div className="space-y-8">
      <Seccion titulo={`Audiencia e ingresos · ${nombreMes(mes)}`}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi titulo="Ingreso por cada mil visitas" valor={r(c.cruces.ingresoPorMilVisitas)} detalle={`Portal web · ${c.visitas === null ? "sin visitas" : `${numero(c.visitas)} visitas`}`} />
          <Kpi titulo="Costo por cada mil visitas" valor={r(c.cruces.costoPorMilVisitas)} detalle="Costos directos y compartidos del portal" />
          <Kpi titulo="Ingreso por oyente" valor={r(c.cruces.ingresoPorOyente)} detalle={`Radio · ${c.oyentes === null ? "sin oyentes" : `${numero(c.oyentes)} oyentes`}`} />
          <Kpi
            titulo="Ingreso por punto de rating"
            valor={r(c.cruces.ingresoPorPuntoRating)}
            detalle={`TV por cable · ${c.rating === null ? "sin rating" : `rating ${c.rating.toFixed(2).replace(".", ",")}`}`}
          />
        </div>
      </Seccion>

      <Seccion titulo="Tendencia de 12 meses">
        <div className="grid gap-4 xl:grid-cols-2">
          <GraficoTendencia
            titulo="Audiencia (índice, primer mes = 100)"
            tipo="lineas"
            unidad="numero"
            etiquetas={meses.map(nombreMesCorto)}
            series={[
              { nombre: "Visitas del portal", color: colorSoporte("portal"), valores: indice(serie.map((x) => x.visitas)) },
              { nombre: "Oyentes de radio", color: colorSoporte("radio"), valores: indice(serie.map((x) => x.oyentes)) },
              { nombre: "Rating de TV", color: colorSoporte("tv_cable"), valores: indice(serie.map((x) => x.rating)) },
            ].filter((s) => s.valores.some((v) => v !== null))}
          />
          <GraficoTendencia
            titulo="Ingreso por cada mil visitas del portal"
            tipo="lineas"
            etiquetas={meses.map(nombreMesCorto)}
            series={[
              { nombre: "Ingreso", color: colorSoporte("portal"), valores: serie.map((x) => x.cruces.ingresoPorMilVisitas) },
              { nombre: "Costo", color: "#9aa5b1", valores: serie.map((x) => x.cruces.costoPorMilVisitas) },
            ]}
          />
        </div>
      </Seccion>

      <Seccion titulo="Mes a mes">
        <Tabla>
          <thead>
            <tr>
              <th>Soporte · métrica</th>
              {meses.map((m) => (
                <th key={m} className="num">
                  {nombreMesCorto(m)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {series.map(({ soporte, metrica }) => (
              <tr key={`${soporte}|${metrica}`}>
                <td className="whitespace-nowrap">
                  {NOMBRE_SOPORTE[soporte]} · {NOMBRE_METRICA[metrica]}
                </td>
                {meses.map((m) => {
                  const v = aud.get(`${m}|${soporte}|${metrica}`);
                  return (
                    <td key={m} className="num">
                      {valorMetrica(metrica, valorAudiencia(aud, m, soporte, metrica))}
                      {v?.aproximado && <span title="Suma de datos diarios: los usuarios únicos se repiten entre días">*</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
            {(["ingresoPorMilVisitas", "ingresoPorOyente", "ingresoPorPuntoRating"] as const).map((k) => (
              <tr key={k} className="text-tinta-suave">
                <td className="whitespace-nowrap">
                  {k === "ingresoPorMilVisitas" ? "Ingreso por mil visitas" : k === "ingresoPorOyente" ? "Ingreso por oyente" : "Ingreso por punto de rating"}
                </td>
                {serie.map((x) => (
                  <td key={x.mes} className="num">
                    {r(x.cruces[k])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </Tabla>
        <p className="text-xs text-tinta-suave">
          Al juntar un mes, visitas y páginas vistas se suman; oyentes y rating se promedian. Los usuarios únicos marcados con * vienen de datos diarios
          sumados y cuentan dos veces a quien volvió otro día: conviene cargar el dato mensual.
        </p>
      </Seccion>
    </div>
  );
}
