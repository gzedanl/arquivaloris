import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { BarrasHorizontales } from "@/components/tablero/BarrasHorizontales";
import { Kpi, Seccion, SinDatos, Tabla } from "@/components/tablero/Kpi";
import { Filtro } from "@/components/tablero/Filtro";
import { cobrosMunicipales } from "@/lib/tablero/calculos/analisis";
import { deudores, fotoCartera, historiaCartera, TRAMOS } from "@/lib/tablero/calculos/cartera";
import { fechaCorta, nombreMesCorto } from "@/lib/tablero/fechas";
import { dias, millones, pct, pesos } from "@/lib/tablero/formato";
import { obtenerTablero } from "../comun";
import { FormCompromiso, MarcarCompromiso } from "./Compromisos";

export default function Cartera({ params, searchParams }: PageProps<"/tablero/[empresa]/cartera">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const COLOR_TRAMO: Record<string, string> = {
  por_vencer: "#b9cfe0",
  "1_30": "#7fa6c4",
  "31_60": "#4a7ea6",
  "61_90": "#1f5f8b",
  mas_90: "#14213d",
};

async function Contenido({ params, searchParams }: { params: Promise<{ empresa: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ ficha, datos, analisis: a, acceso }, sp] = await Promise.all([obtenerTablero(params), searchParams]);
  if (!a || datos.cobros.length === 0) return <SinDatos>Sube las cuentas por cobrar del ERP en Datos para ver la cartera.</SinDatos>;
  // Perfil medio: vista de los contratos municipales, que son los que pagan tarde.
  const municipios = ficha.perfil === "medio" && a.medio !== null && sp.ver === "municipios";
  const cobros = municipios ? cobrosMunicipales(datos, a.medio!) : datos.cobros;
  const f = municipios ? fotoCartera(cobros, a.corte, a.corte) : a.cartera;
  const historia = municipios ? historiaCartera(cobros, a.meses, a.corte) : a.historiaCartera;
  const listaDeudores = municipios ? deudores(cobros, a.corte, datos.compromisos) : a.deudores;
  const umbral = ficha.supuestos.alertas.diasAtraso;
  const pendientes = datos.compromisos.filter((k) => k.cumplido === null).sort((x, y) => x.fecha.localeCompare(y.fecha));
  const cerrados = datos.compromisos.filter((k) => k.cumplido !== null).slice(-10).reverse();

  return (
    <div className="space-y-8">
      {ficha.perfil === "medio" && (
        <div className="text-sm">
          <Filtro
            titulo="Ver"
            actual={municipios ? "municipios" : "todos"}
            opciones={[
              { id: "todos", nombre: "Todos los clientes", href: `/tablero/${ficha.empresaId}/cartera` },
              { id: "municipios", nombre: "Solo municipios", href: `/tablero/${ficha.empresaId}/cartera?ver=municipios` },
            ]}
          />
        </div>
      )}
      <Seccion titulo={`Cartera${municipios ? " de municipios" : ""} al ${fechaCorta(a.corte)}`}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Kpi titulo="Saldo por cobrar" valor={millones(f.saldo)} detalle={`${listaDeudores.length} clientes con saldo`} />
          <Kpi titulo="Días de calle" valor={dias(f.diasCalle)} detalle="Saldo ÷ ventas de 90 días × 90" />
          <Kpi titulo="Vencida a más de 30 días" valor={millones(f.vencida30)} detalle={pct(f.saldo ? f.vencida30 / f.saldo : null)} />
          <Kpi titulo="Vencida a más de 60 días" valor={millones(f.vencida60)} detalle={pct(f.saldo ? f.vencida60 / f.saldo : null)} tono={f.vencida60 > 0 ? "alerta" : "normal"} />
          <Kpi titulo="Vencida a más de 90 días" valor={millones(f.vencida90)} detalle={pct(f.saldo ? f.vencida90 / f.saldo : null)} tono={f.vencida90 > 0 ? "alerta" : "normal"} />
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="rounded-lg border border-borde bg-white p-4">
            <p className="mb-3 text-xs text-tinta-suave">Saldo por antigüedad del atraso</p>
            <BarrasHorizontales formato={millones} filas={TRAMOS.map((t) => ({ etiqueta: t.nombre, valor: f.tramos[t.id], color: COLOR_TRAMO[t.id] }))} />
          </div>
          <Tabla>
            <thead>
              <tr>
                <th>Mes</th>
                <th className="num">Saldo</th>
                <th className="num">Días de calle</th>
                <th className="num">Vencida &gt;30</th>
                <th className="num">Recuperado</th>
              </tr>
            </thead>
            <tbody>
              {historia.map((h) => (
                <tr key={h.mes}>
                  <td>{nombreMesCorto(h.mes)}</td>
                  <td className="num">{millones(h.saldo)}</td>
                  <td className="num">{dias(h.diasCalle)}</td>
                  <td className="num">{pct(h.saldo ? h.vencida30 / h.saldo : null)}</td>
                  <td className="num">{millones(h.recuperado)}</td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        </div>
      </Seccion>

      <Seccion titulo="Compromisos de pago">
        {acceso.puedeEditar && (
          <FormCompromiso
            empresaId={ficha.empresaId}
            hoy={a.corte}
            clientes={a.deudores.map((d) => ({ codigo: d.clienteCodigo, nombre: d.clienteNombre, vencido: d.vencido }))}
          />
        )}
        {pendientes.length === 0 ? (
          <p className="text-sm text-tinta-suave">No hay compromisos pendientes.</p>
        ) : (
          <Tabla>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Cliente</th>
                <th className="num">Monto</th>
                <th>Nota</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {pendientes.map((k) => (
                <tr key={k.id} className={k.fecha < a.corte ? "bg-alerta/5" : ""}>
                  <td className={k.fecha < a.corte ? "text-alerta" : ""}>{fechaCorta(k.fecha)}</td>
                  <td>{k.clienteNombre}</td>
                  <td className="num">{pesos(k.monto)}</td>
                  <td className="text-tinta-suave">{k.nota}</td>
                  <td>{acceso.puedeEditar && <MarcarCompromiso empresaId={ficha.empresaId} id={k.id} />}</td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        )}
        {cerrados.length > 0 && (
          <p className="text-xs text-tinta-suave">
            Últimos cerrados: {cerrados.map((k) => `${k.clienteNombre} ${k.cumplido ? "cumplió" : "no cumplió"} (${pesos(k.monto)})`).join(" · ")}
          </p>
        )}
      </Seccion>

      <Seccion titulo="Orden de cobranza">
        <p className="text-sm text-tinta-suave">
          Primero los que más deben y hace más tiempo: cada documento vencido pesa su saldo multiplicado por su antigüedad. En rojo, los que
          pasaron {umbral} días.
        </p>
        <Tabla>
          <thead>
            <tr>
              <th>Cliente</th>
              <th className="num">Saldo</th>
              <th className="num">Vencido</th>
              <th className="num">Atraso máx.</th>
              <th className="num">Paga en (histórico)</th>
              <th className="num">Docs.</th>
              <th>Compromiso</th>
            </tr>
          </thead>
          <tbody>
            {listaDeudores.slice(0, 100).map((d, i) => (
              <tr key={d.clienteCodigo} className={d.atrasoMaximo >= umbral ? "bg-alerta/5" : ""}>
                <td className="max-w-64 truncate">
                  <span className="mr-2 text-tinta-suave">{i + 1}</span>
                  {d.clienteNombre}
                </td>
                <td className="num">{pesos(d.saldo)}</td>
                <td className="num">{d.vencido ? pesos(d.vencido) : "—"}</td>
                <td className={`num ${d.atrasoMaximo >= umbral ? "font-medium text-alerta" : ""}`}>{d.atrasoMaximo > 0 ? `${d.atrasoMaximo} días` : "al día"}</td>
                <td className="num">{d.comportamiento ? `${Math.round(d.comportamiento.diasPago)} días` : "sin historia"}</td>
                <td className="num">{d.documentos}</td>
                <td className="text-xs">{d.compromiso ? `${pesos(d.compromiso.monto)} el ${fechaCorta(d.compromiso.fecha)}` : ""}</td>
              </tr>
            ))}
          </tbody>
        </Tabla>
      </Seccion>
    </div>
  );
}
