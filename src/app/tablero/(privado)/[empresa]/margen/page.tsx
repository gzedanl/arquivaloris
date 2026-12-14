import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { BarrasHorizontales } from "@/components/tablero/BarrasHorizontales";
import { Kpi, Seccion, SinDatos, Tabla } from "@/components/tablero/Kpi";
import { DIMENSIONES, margenPor, margenTotal, NOMBRE_DIMENSION, type Dimension, type FilaMargen } from "@/lib/tablero/calculos/margen";
import { millones, numero, pct, pesos } from "@/lib/tablero/formato";
import { obtenerTablero, periodo, PERIODOS } from "../comun";

const ORDENES = {
  venta: { nombre: "Venta neta", f: (a: FilaMargen, b: FilaMargen) => b.ventaNeta - a.ventaNeta },
  margen: { nombre: "Margen $ (menor primero)", f: (a: FilaMargen, b: FilaMargen) => a.margenContribucion - b.margenContribucion },
  pct: { nombre: "Margen % (menor primero)", f: (a: FilaMargen, b: FilaMargen) => (a.pctContribucion ?? 0) - (b.pctContribucion ?? 0) },
  servir: { nombre: "Costo de servir %", f: (a: FilaMargen, b: FilaMargen) => b.costoServir / (b.ventaLista || 1) - a.costoServir / (a.ventaLista || 1) },
} as const;

export default function Margen(props: PageProps<"/tablero/[empresa]/margen">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido {...props} />
    </Suspense>
  );
}

async function Contenido({ params, searchParams }: PageProps<"/tablero/[empresa]/margen">) {
  const [{ ficha, analisis: a }, sp] = await Promise.all([obtenerTablero(params), searchParams]);
  if (!a || a.lineas.length === 0) return <SinDatos>Sube las ventas del ERP en Datos para ver el margen.</SinDatos>;
  const por = (DIMENSIONES as readonly string[]).includes(String(sp.por)) ? (sp.por as Dimension) : "cliente";
  const per = periodo(String(sp.periodo ?? ""), a.corte);
  const orden = (String(sp.orden ?? "") in ORDENES ? sp.orden : "venta") as keyof typeof ORDENES;
  const lineas = a.lineas.filter((l) => l.fecha >= per.desde && l.fecha <= per.hasta);
  const total = margenTotal(lineas);
  const filas = margenPor(lineas, por).sort(ORDENES[orden].f);
  const negativos = filas.filter((f) => f.margenContribucion < 0);
  const url = (cambios: Record<string, string>) => {
    const q = new URLSearchParams({ por, periodo: per.id, orden, ...cambios });
    return `/tablero/${ficha.empresaId}/margen?${q}`;
  };
  const MAX = 150;

  return (
    <div className="space-y-8">
      {/* Filtros en una sola fila */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <Filtro titulo="Ver por" opciones={DIMENSIONES.map((d) => ({ id: d, nombre: NOMBRE_DIMENSION[d], href: url({ por: d }) }))} actual={por} />
        <Filtro titulo="Período" opciones={PERIODOS.map((p) => ({ id: p.id, nombre: p.nombre, href: url({ periodo: p.id }) }))} actual={per.id} />
      </div>

      <Seccion titulo={`Margen de contribución · ${per.nombre}`}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi titulo="Venta neta" valor={millones(total.ventaNeta)} detalle={`${numero(total.entregas)} entregas · ticket ${pesos(total.ticket)}`} />
          <Kpi titulo="Margen bruto" valor={pct(total.ventaNeta ? total.margenBruto / total.ventaNeta : null)} detalle={millones(total.margenBruto)} />
          <Kpi titulo="Costo de servir" valor={pct(total.ventaLista ? total.costoServir / total.ventaLista : null)} detalle="Descuentos, flete y costo financiero, sobre la venta de lista" />
          <Kpi
            titulo="Margen de contribución"
            valor={pct(total.pctContribucion)}
            detalle={`${millones(total.margenContribucion)} · ${negativos.length} ${NOMBRE_DIMENSION[por].toLowerCase()}(s) en negativo`}
            tono={(total.pctContribucion ?? 0) < 0 ? "alerta" : "normal"}
          />
        </div>
        <div className="rounded-lg border border-borde bg-white p-4">
          <p className="mb-3 text-xs text-tinta-suave">De la venta de lista al margen de contribución</p>
          <BarrasHorizontales
            formato={millones}
            filas={[
              { etiqueta: "Venta de lista", valor: total.ventaLista, color: "var(--color-tinta)" },
              { etiqueta: "− Descuentos", valor: total.descuento, color: "var(--color-acento)" },
              { etiqueta: "− Costo mercadería", valor: total.costo, color: "var(--color-acento)" },
              { etiqueta: "− Flete", valor: total.flete, color: "var(--color-acento)" },
              { etiqueta: "− Costo financiero", valor: total.costoFinanciero, color: "var(--color-acento)" },
              { etiqueta: "= Contribución", valor: total.margenContribucion, color: total.margenContribucion < 0 ? "var(--color-alerta)" : "var(--color-operable)" },
            ]}
          />
        </div>
      </Seccion>

      <Seccion
        titulo={`Por ${NOMBRE_DIMENSION[por].toLowerCase()} (${filas.length})`}
        accion={
          <span className="flex flex-wrap gap-3 text-xs">
            Ordenar:
            {Object.entries(ORDENES).map(([k, o]) => (
              <Link key={k} href={url({ orden: k })} className={k === orden ? "font-medium underline" : "text-tinta-suave hover:underline"}>
                {o.nombre}
              </Link>
            ))}
          </span>
        }
      >
        <Tabla>
          <thead>
            <tr>
              <th>{NOMBRE_DIMENSION[por]}</th>
              <th className="num">Venta neta</th>
              <th className="num">Desc. %</th>
              <th className="num">Margen bruto %</th>
              <th className="num">Flete</th>
              <th className="num">Costo financiero</th>
              <th className="num">Contribución</th>
              <th className="num">Contrib. %</th>
              <th className="num">Entregas</th>
              <th className="num">Ticket</th>
            </tr>
          </thead>
          <tbody>
            {filas.slice(0, MAX).map((f) => (
              <tr key={f.clave} className={f.margenContribucion < 0 ? "bg-alerta/5" : ""}>
                <td className="max-w-64 truncate">{f.nombre}</td>
                <td className="num">{pesos(f.ventaNeta)}</td>
                <td className="num">{pct(f.ventaLista ? f.descuento / f.ventaLista : null)}</td>
                <td className="num">{pct(f.ventaNeta ? f.margenBruto / f.ventaNeta : null)}</td>
                <td className="num">{pesos(f.flete)}</td>
                <td className="num">{pesos(f.costoFinanciero)}</td>
                <td className={`num ${f.margenContribucion < 0 ? "text-alerta" : ""}`}>{pesos(f.margenContribucion)}</td>
                <td className={`num font-medium ${f.margenContribucion < 0 ? "text-alerta" : ""}`}>{pct(f.pctContribucion)}</td>
                <td className="num">{numero(f.entregas)}</td>
                <td className="num">{pesos(f.ticket)}</td>
              </tr>
            ))}
            <tr className="font-medium">
              <td>Total</td>
              <td className="num">{pesos(total.ventaNeta)}</td>
              <td className="num">{pct(total.ventaLista ? total.descuento / total.ventaLista : null)}</td>
              <td className="num">{pct(total.ventaNeta ? total.margenBruto / total.ventaNeta : null)}</td>
              <td className="num">{pesos(total.flete)}</td>
              <td className="num">{pesos(total.costoFinanciero)}</td>
              <td className="num">{pesos(total.margenContribucion)}</td>
              <td className="num">{pct(total.pctContribucion)}</td>
              <td className="num">{numero(total.entregas)}</td>
              <td className="num">{pesos(total.ticket)}</td>
            </tr>
          </tbody>
        </Tabla>
        {filas.length > MAX && <p className="text-xs text-tinta-suave">Se muestran {MAX} de {filas.length}; el total incluye todos.</p>}
        <p className="text-xs text-tinta-suave">
          Flete: costo mensual de cada ruta repartido entre sus entregas ({ficha.supuestos.margen.fletes.length ? "según Supuestos" : `${pesos(ficha.supuestos.margen.fletePorEntrega)} por entrega mientras no se definan las rutas`}).
          Costo financiero: venta con IVA × {pct(ficha.supuestos.margen.tasaFinancieraMensual)} mensual × días que tarda en pagar cada cliente.{" "}
          <Link href={`/tablero/${ficha.empresaId}/supuestos`} className="underline">Cambiar supuestos</Link>
        </p>
      </Seccion>
    </div>
  );
}

function Filtro({ titulo, opciones, actual }: { titulo: string; opciones: { id: string; nombre: string; href: string }[]; actual: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-tinta-suave">{titulo}</span>
      {opciones.map((o) => (
        <Link
          key={o.id}
          href={o.href}
          className={`rounded-full border px-3 py-1 ${o.id === actual ? "border-tinta bg-tinta text-white" : "border-borde bg-white hover:border-tinta"}`}
        >
          {o.nombre}
        </Link>
      ))}
    </div>
  );
}
