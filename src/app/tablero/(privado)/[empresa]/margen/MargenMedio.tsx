import Link from "next/link";
import { BarrasHorizontales } from "@/components/tablero/BarrasHorizontales";
import { Filtro } from "@/components/tablero/Filtro";
import { Kpi, Seccion, Tabla } from "@/components/tablero/Kpi";
import type { Analisis } from "@/lib/tablero/calculos/analisis";
import { margenPorLinea, nombreSoporte, nombreTipo } from "@/lib/tablero/calculos/lineas";
import { margenPor, margenTotal, NOMBRE_DIMENSION, type Dimension } from "@/lib/tablero/calculos/margen";
import type { FichaTablero } from "@/lib/tablero/datos/tipos";
import { nombreMes } from "@/lib/tablero/fechas";
import { millones, pct, pesos } from "@/lib/tablero/formato";
import { configPerfil } from "@/lib/tablero/perfiles";
import { medioDe } from "@/lib/tablero/supuestos";
import type { DatosTablero } from "@/lib/tablero/tipos";
import { periodo, PERIODOS } from "../comun";
import { FilasLinea } from "../ResumenMedio";

type Sp = Record<string, string | string[] | undefined>;

/** Pestaña Margen del perfil medio: parte por línea de negocio (soporte y tipo de cliente). */
export function MargenMedio({ ficha, datos, a, sp }: { ficha: FichaTablero; datos: DatosTablero; a: Analisis; sp: Sp }) {
  const dimensiones = configPerfil("medio").dimensiones;
  const por = (dimensiones as readonly string[]).includes(String(sp.por)) ? (sp.por as Dimension) : dimensiones[0];
  // Por defecto, el último mes cerrado: los costos se cargan al cierre.
  const per = periodo(String(sp.periodo ?? "ultimo"), a.corte);
  const url = (cambios: Record<string, string>) => `/tablero/${ficha.empresaId}/margen?${new URLSearchParams({ por, periodo: per.id, ...cambios })}`;
  const lineas = a.lineas.filter((l) => l.fecha >= per.desde && l.fecha <= per.hasta);
  const m = margenPorLinea(lineas, datos.costos, per.desde, per.hasta, medioDe(ficha.supuestos).compartidos);
  const t = m.total;
  const soportes = m.porSoporte.map((f) => f.clave);
  const tipos = m.porTipo.map((f) => f.clave);
  const celda = (s: string, tipo: string) => m.celdas.find((c) => c.soporte === s && c.tipo === tipo)?.fila;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <Filtro titulo="Ver por" opciones={dimensiones.map((d) => ({ id: d, nombre: NOMBRE_DIMENSION[d], href: url({ por: d }) }))} actual={por} />
        <Filtro titulo="Período" opciones={PERIODOS.map((p) => ({ id: p.id, nombre: p.nombre, href: url({ periodo: p.id }) }))} actual={per.id} />
      </div>

      <Seccion titulo={`Margen por línea de negocio · ${per.nombre}`}>
        {m.mesesSinCostos.length > 0 && (
          <p className="rounded-md border border-acento/40 bg-acento/5 px-3 py-2 text-sm">
            Sin costos cargados para {m.mesesSinCostos.map(nombreMes).join(", ")}: en esos meses la contribución queda sobrestimada.{" "}
            <Link href={`/tablero/${ficha.empresaId}/datos`} className="underline">Cargar costos</Link>
          </p>
        )}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi titulo="Ingresos netos" valor={millones(t.ingresos)} detalle={`${t.clientes} clientes · descuentos ${millones(t.descuento)}`} />
          <Kpi titulo="Costos directos" valor={millones(t.costosDirectos)} detalle={pct(t.ingresos ? t.costosDirectos / t.ingresos : null) + " de los ingresos"} />
          <Kpi titulo="Contribución directa" valor={pct(t.pctContribucion)} detalle={`${millones(t.contribucionDirecta)} · costo financiero ${millones(t.costoFinanciero)}`} />
          <Kpi
            titulo="Margen después de compartidos"
            valor={pct(t.pctFinal)}
            detalle={`${millones(t.margenFinal)} · compartidos ${millones(m.compartidos)}`}
            tono={t.margenFinal < 0 ? "alerta" : "normal"}
          />
        </div>
        <div className="rounded-lg border border-borde bg-white p-4">
          <p className="mb-3 text-xs text-tinta-suave">De los ingresos al margen</p>
          <BarrasHorizontales
            formato={millones}
            filas={[
              { etiqueta: "Ingresos netos", valor: t.ingresos, color: "var(--color-tinta)" },
              { etiqueta: "− Costos directos", valor: t.costosDirectos, color: "var(--color-acento)" },
              { etiqueta: "− Costo financiero", valor: t.costoFinanciero, color: "var(--color-acento)" },
              { etiqueta: "= Contribución directa", valor: t.contribucionDirecta, color: t.contribucionDirecta < 0 ? "var(--color-alerta)" : "var(--color-operable)" },
              { etiqueta: "− Compartidos", valor: t.compartidos, color: "var(--color-acento)" },
              { etiqueta: "= Margen final", valor: t.margenFinal, color: t.margenFinal < 0 ? "var(--color-alerta)" : "var(--color-operable)" },
            ]}
          />
        </div>
      </Seccion>

      {por === "soporte" || por === "tipoCliente" ? (
        <>
          <Seccion titulo={`Por ${NOMBRE_DIMENSION[por].toLowerCase()}`}>
            <FilasLinea titulo={NOMBRE_DIMENSION[por]} filas={por === "soporte" ? m.porSoporte : m.porTipo} total={t} />
          </Seccion>
          <Seccion titulo="Soporte × tipo de cliente">
            <Tabla>
              <thead>
                <tr>
                  <th>Soporte</th>
                  {tipos.map((x) => (
                    <th key={x} className="num">
                      {nombreTipo(x)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {soportes.map((s) => (
                  <tr key={s}>
                    <td>{nombreSoporte(s)}</td>
                    {tipos.map((x) => {
                      const f = celda(s, x);
                      return (
                        <td key={x} className="num">
                          {f ? (
                            <>
                              {pesos(f.ingresos)}
                              <span className={`block text-xs ${f.margenFinal < 0 ? "text-alerta" : "text-tinta-suave"}`}>
                                contrib. {pct(f.pctContribucion)} · final {pct(f.pctFinal)}
                              </span>
                            </>
                          ) : (
                            "—"
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </Tabla>
          </Seccion>
        </>
      ) : (
        <Seccion titulo={`Por ${NOMBRE_DIMENSION[por].toLowerCase()}`}>
          <PorDimension lineas={lineas} por={por} />
          <p className="text-xs text-tinta-suave">
            Por {NOMBRE_DIMENSION[por].toLowerCase()} se muestra la contribución después del costo financiero del plazo; los costos de cada soporte no se
            reparten por cliente.
          </p>
        </Seccion>
      )}

      <p className="text-xs text-tinta-suave">
        Costos directos: los de cada soporte en la carga de costos. Compartidos:{" "}
        {medioDe(ficha.supuestos).compartidos.regla === "fijo" ? "fracciones fijas por soporte" : "en proporción a los ingresos del mes de cada soporte"}. Por
        tipo de cliente, los costos de cada soporte se reparten según lo que cada tipo le compró. Costo financiero: venta con IVA ×{" "}
        {pct(ficha.supuestos.margen.tasaFinancieraMensual)} mensual × días que tarda en pagar cada cliente.{" "}
        <Link href={`/tablero/${ficha.empresaId}/supuestos`} className="underline">Cambiar supuestos</Link>
      </p>
    </div>
  );
}

function PorDimension({ lineas, por }: { lineas: Analisis["lineas"]; por: Dimension }) {
  const filas = margenPor(lineas, por);
  const total = margenTotal(lineas);
  const MAX = 150;
  return (
    <>
      <Tabla>
        <thead>
          <tr>
            <th>{NOMBRE_DIMENSION[por]}</th>
            <th className="num">Ingresos</th>
            <th className="num">Desc. %</th>
            <th className="num">Costo financiero</th>
            <th className="num">Contribución</th>
            <th className="num">Contrib. %</th>
          </tr>
        </thead>
        <tbody>
          {[...filas.slice(0, MAX), total].map((f) => (
            <tr key={f.clave} className={f.clave === "total" ? "font-medium" : ""}>
              <td className="max-w-64 truncate">{f.nombre}</td>
              <td className="num">{pesos(f.ventaNeta)}</td>
              <td className="num">{pct(f.ventaLista ? f.descuento / f.ventaLista : null)}</td>
              <td className="num">{pesos(f.costoFinanciero)}</td>
              <td className="num">{pesos(f.margenContribucion)}</td>
              <td className="num">{pct(f.pctContribucion)}</td>
            </tr>
          ))}
        </tbody>
      </Tabla>
      {filas.length > MAX && <p className="text-xs text-tinta-suave">Se muestran {MAX} de {filas.length}; el total incluye todos.</p>}
    </>
  );
}
