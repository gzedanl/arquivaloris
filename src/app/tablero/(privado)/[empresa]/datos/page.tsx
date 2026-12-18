import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { Seccion, SinDatos, Tabla } from "@/components/tablero/Kpi";
import { TOLERANCIA } from "@/lib/tablero/calculos/conciliacion";
import { almacenTablero } from "@/lib/tablero/datos";
import { fechaCorta, nombreMes } from "@/lib/tablero/fechas";
import { numero, pct, pesos } from "@/lib/tablero/formato";
import { NOMBRE_CARGA } from "@/lib/tablero/tipos";
import { configPerfil } from "@/lib/tablero/perfiles";
import { obtenerTablero } from "../comun";
import { Cargador } from "./Cargador";

export default function Datos({ params }: PageProps<"/tablero/[empresa]/datos">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

const ACCION: Record<string, string> = {
  carga: "Cargó datos",
  carga_borrada: "Borró una carga",
  supuestos: "Cambió los supuestos",
  linea_base: "Fijó la línea base",
  metas: "Cambió las metas",
  compromiso: "Registró un compromiso de pago",
  ejemplo: "Creó el tablero de ejemplo",
  perfil: "Cambió el perfil del tablero",
};

async function Contenido({ params }: { params: Promise<{ empresa: string }> }) {
  const { ficha, analisis: a, acceso } = await obtenerTablero(params);
  const almacen = almacenTablero();
  const [cargas, registro] = await Promise.all([almacen.cargas(ficha.empresaId), almacen.registro(ficha.empresaId)]);

  return (
    <div className="space-y-8">
      {acceso.puedeEditar && (
        <Seccion titulo="Subir un archivo">
          <Cargador empresaId={ficha.empresaId} mapeos={ficha.mapeos} perfil={ficha.perfil} tipos={configPerfil(ficha.perfil).cargas} />
          <p className="text-xs text-tinta-suave">
            El archivo se lee en tu navegador y solo se envían las columnas mapeadas. Una carga reemplaza los datos del mismo tipo y período; las
            cuentas por cobrar actualizan cada documento con su estado más reciente. Las claves del SII no se piden ni se guardan: el registro de
            compras y ventas se descarga del sitio del SII y se sube aquí.
          </p>
        </Seccion>
      )}

      <Seccion titulo="Cifras conciliadas con el SII">
        {!a || a.conciliacion.length === 0 ? (
          <SinDatos>Sube el Registro de Ventas del SII para comparar las ventas del ERP con lo declarado.</SinDatos>
        ) : (
          <Tabla>
            <thead>
              <tr>
                <th>Mes</th>
                <th className="num">Ventas netas ERP</th>
                <th className="num">Ventas netas SII</th>
                <th className="num">Diferencia</th>
                <th className="num">%</th>
                <th>Estado</th>
                <th>Folios por revisar</th>
              </tr>
            </thead>
            <tbody>
              {a.conciliacion.map((m) => (
                <tr key={m.mes}>
                  <td>{nombreMes(m.mes)}</td>
                  <td className="num">{pesos(m.ventasErp)}</td>
                  <td className="num">{pesos(m.ventasSii)}</td>
                  <td className="num">{pesos(m.diferencia)}</td>
                  <td className="num">{pct(m.pctDiferencia, 2)}</td>
                  <td className={m.cuadra ? "text-operable" : "font-medium text-alerta"}>{m.cuadra ? "Cuadra" : "No cuadra"}</td>
                  <td className="max-w-80 text-xs text-tinta-suave">
                    {m.soloSii.length > 0 && <span className="block">En el SII y no en el ERP: {m.soloSii.join(", ")}</span>}
                    {m.soloErp.length > 0 && <span className="block">En el ERP y no en el SII: {m.soloErp.join(", ")}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        )}
        <p className="text-xs text-tinta-suave">
          Un mes cuadra si la diferencia es de {pct(TOLERANCIA)} o menos. Las notas de crédito (tipo 61) se restan.
        </p>
      </Seccion>

      <div className="grid gap-8 lg:grid-cols-2">
        <Seccion titulo="Cargas">
          {cargas.length === 0 ? (
            <SinDatos>Aún no hay cargas.</SinDatos>
          ) : (
            <Tabla>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Tipo</th>
                  <th>Archivo</th>
                  <th className="num">Filas</th>
                  <th>Período</th>
                </tr>
              </thead>
              <tbody>
                {cargas.map((c) => (
                  <tr key={c.id} className={c.estado === "pendiente" ? "text-tinta-suave" : ""}>
                    <td className="whitespace-nowrap">{fechaCorta(c.createdAt.slice(0, 10))}</td>
                    <td>{NOMBRE_CARGA[c.tipo]}</td>
                    <td className="max-w-40 truncate">{c.archivo}</td>
                    <td className="num">{c.estado === "pendiente" ? "incompleta" : numero(c.filas)}</td>
                    <td className="whitespace-nowrap text-xs">{c.desde && c.hasta ? `${fechaCorta(c.desde)} a ${fechaCorta(c.hasta)}` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </Tabla>
          )}
        </Seccion>
        <Seccion titulo="Registro de cambios">
          {registro.length === 0 ? (
            <SinDatos>Sin cambios registrados.</SinDatos>
          ) : (
            <ul className="divide-y divide-borde rounded-lg border border-borde bg-white text-sm">
              {registro.slice(0, 20).map((r, i) => (
                <li key={i} className="flex justify-between gap-3 px-3 py-2">
                  <span>
                    {ACCION[r.accion] ?? r.accion}
                    {r.detalle && typeof r.detalle.tipo === "string" && (
                      <span className="text-tinta-suave"> · {NOMBRE_CARGA[r.detalle.tipo as keyof typeof NOMBRE_CARGA] ?? r.detalle.tipo}</span>
                    )}
                  </span>
                  <span className="whitespace-nowrap text-xs text-tinta-suave">{fechaCorta(r.fecha.slice(0, 10))}</span>
                </li>
              ))}
            </ul>
          )}
        </Seccion>
      </div>
    </div>
  );
}
