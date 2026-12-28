import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { calcular, entradaDeProducto, semaforoMargen, type ConfigCalculadora, type Producto } from "@/lib/erp/calculadora";
import { almacenPropuestas } from "@/lib/erp/datos";
import { ufDeHoy } from "@/lib/erp/uf";
import { Campo, claseInput } from "../_componentes/Campos";
import { FormAccion } from "../_componentes/Formularios";
import { BotonResultado } from "../_componentes/FormResultado";
import { borrarProducto, guardarAjustesCalculadora, guardarProducto } from "./acciones";
import { Calculadora } from "./Calculadora";
import { formatoClp, formatoUf } from "./formato";

export default function PaginaCalculadora() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl">Calculadora de precios</h1>
        <p className="mt-1 max-w-3xl text-sm text-tinta-suave">
          Cuánto cobra AXIS por desarrollar cada producto y a cuánto conviene venderlo para tener buen margen. Elige un producto,
          ajusta las horas si el caso lo pide y mira el precio sugerido. Referencia interna: el cliente no la ve.
        </p>
      </div>
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </div>
  );
}

const texto = (n: number) => String(n).replace(".", ",");
const COLOR = { verde: "text-operable", amarillo: "text-acento", rojo: "text-alerta" } as const;

async function Contenido() {
  const yo = await exigirEquipo();
  const almacen = almacenPropuestas();
  const [cfg, cotizador, ufHoy] = await Promise.all([almacen.calculadora(), almacen.config(), ufDeHoy()]);
  const conUf = { ...cfg, valorUfClp: cfg.valorUfClp ?? ufHoy };
  const admin = yo.rol === "admin";

  return (
    <div className="space-y-8">
      {cfg.productos.length === 0 && (
        <p className="rounded-lg border border-acento/40 bg-acento/10 p-4 text-sm">
          Aún no hay productos.{" "}
          {admin ? "Agrega el primero más abajo con su tarifa por hora y sus horas de desarrollo." : "Pídele a un administrador que los cargue."}{" "}
          Mientras tanto puedes hacer un cálculo libre.
        </p>
      )}

      <Calculadora key={JSON.stringify(conUf)} config={conUf} costoHoraUf={cotizador.costoHoraUf} />

      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Productos y tarifas de AXIS</h2>
        <div className="overflow-x-auto rounded-lg border border-borde bg-white">
          <table className="columna-fija w-full text-sm">
            <thead className="border-b border-borde text-left text-xs text-tinta-suave">
              <tr>
                <th className="px-3 py-2 font-normal">Producto</th>
                <th className="px-3 py-2 text-right font-normal">Tarifa</th>
                <th className="px-3 py-2 text-right font-normal">Horas</th>
                <th className="px-3 py-2 text-right font-normal">AXIS neto</th>
                <th className="px-3 py-2 text-right font-normal">AXIS con IVA</th>
                <th className="px-3 py-2 text-right font-normal">Margen</th>
                <th className="px-3 py-2 text-right font-normal">Vender a (neto)</th>
                <th className="px-3 py-2 text-right font-normal">Mensual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borde">
              {cfg.productos.map((p) => (
                <FilaProducto key={p.id} p={p} cfg={conUf} admin={admin} />
              ))}
              {cfg.productos.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-3 text-tinta-suave">
                    Sin productos.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-tinta-suave">
          Precios con el margen de cada producto y sin horas propias. Valores en UF netas; el IVA ({cfg.ivaPct}%) va aparte.
        </p>
      </section>

      {admin ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-lg border border-borde bg-white p-5">
            <h2 className="mb-3 font-serif text-xl">Agregar producto</h2>
            <FormAccion accion={guardarProducto} boton="Agregar" limpiar>
              <CamposProducto />
            </FormAccion>
          </section>
          <section className="rounded-lg border border-borde bg-white p-5">
            <h2 className="mb-3 font-serif text-xl">Ajustes</h2>
            <FormAccion accion={guardarAjustesCalculadora} boton="Guardar">
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo etiqueta="IVA (%)">
                  <input name="ivaPct" inputMode="decimal" defaultValue={texto(cfg.ivaPct)} className={claseInput} />
                </Campo>
                <Campo etiqueta="Margen mínimo aceptable (%)">
                  <input name="margenMinimoPct" inputMode="decimal" defaultValue={texto(cfg.margenMinimoPct)} className={claseInput} />
                </Campo>
                <Campo etiqueta="El IVA que cobra AXIS">
                  <select name="ivaCredito" defaultValue={cfg.ivaCredito ? "si" : "no"} className={claseInput}>
                    <option value="si">Se recupera (crédito fiscal)</option>
                    <option value="no">No se recupera (es costo)</option>
                  </select>
                </Campo>
                <Campo etiqueta="Valor de la UF en $ (vacío = automático)">
                  <input name="valorUfClp" inputMode="decimal" defaultValue={cfg.valorUfClp ? texto(cfg.valorUfClp) : ""} className={claseInput} />
                </Campo>
              </div>
              <p className="mt-2 text-xs text-tinta-suave">La calculadora usa la UF del día para mostrar también los montos en pesos, salvo que escribas otro valor.</p>
            </FormAccion>
          </section>
        </div>
      ) : (
        <p className="text-sm text-tinta-suave">Solo un administrador agrega productos o cambia las tarifas.</p>
      )}
    </div>
  );
}

function FilaProducto({ p, cfg, admin }: { p: Producto; cfg: ConfigCalculadora; admin: boolean }) {
  const r = calcular(entradaDeProducto(p, 0), cfg);
  return (
    <>
      <tr>
        <td className="px-3 py-2">
          <p className="font-medium">{p.nombre}</p>
          {p.descripcion && <p className="text-xs text-tinta-suave">{p.descripcion}</p>}
        </td>
        <td className="px-3 py-2 text-right whitespace-nowrap">{texto(p.tarifaUfHora)} UF/h</td>
        <td className="px-3 py-2 text-right">{p.horas.toLocaleString("es-CL")}</td>
        <td className="px-3 py-2 text-right whitespace-nowrap">{formatoUf(r.desarrolloNetoUf)}</td>
        <td className="px-3 py-2 text-right whitespace-nowrap">{formatoUf(r.pagoProveedorUf)}</td>
        <td className={`px-3 py-2 text-right ${COLOR[semaforoMargen(r.margenPct, p.margenPct, cfg.margenMinimoPct)]}`}>{texto(p.margenPct)}%</td>
        <td className="px-3 py-2 text-right whitespace-nowrap font-medium">
          {formatoUf(r.precioNetoUf)}
          {cfg.valorUfClp && <span className="block text-xs font-normal text-tinta-suave">{formatoClp(r.precioNetoUf * cfg.valorUfClp)}</span>}
        </td>
        <td className="px-3 py-2 text-right whitespace-nowrap">{r.mensual ? `${formatoUf(r.mensual.precioNetoUf)}/mes` : "—"}</td>
      </tr>
      {admin && (
        <tr>
          <td colSpan={8} className="px-3 pb-2">
            <details>
              <summary className="cursor-pointer text-xs underline">Editar o borrar</summary>
              <div className="mt-2 space-y-3">
                <FormAccion accion={guardarProducto} boton="Guardar cambios">
                  <input type="hidden" name="id" value={p.id} />
                  <CamposProducto p={p} />
                </FormAccion>
                <BotonResultado accion={borrarProducto.bind(null, p.id)} confirmar={`¿Borrar "${p.nombre}"?`} peligro>
                  Borrar producto
                </BotonResultado>
              </div>
            </details>
          </td>
        </tr>
      )}
    </>
  );
}

function CamposProducto({ p }: { p?: Producto }) {
  const v = (n: number | undefined, defecto = "") => (n === undefined ? defecto : texto(n));
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Campo etiqueta="Nombre" className="sm:col-span-2">
        <input name="nombre" required maxLength={120} defaultValue={p?.nombre} className={claseInput} placeholder="Tablero de Margen y Caja" />
      </Campo>
      <Campo etiqueta="Descripción (opcional)" className="sm:col-span-2">
        <input name="descripcion" maxLength={500} defaultValue={p?.descripcion} className={claseInput} />
      </Campo>
      <Campo etiqueta="Tarifa AXIS por hora (UF, neta)">
        <input name="tarifaUfHora" required inputMode="decimal" defaultValue={v(p?.tarifaUfHora)} className={claseInput} />
      </Campo>
      <Campo etiqueta="Horas de desarrollo estimadas">
        <input name="horas" required inputMode="decimal" defaultValue={v(p?.horas)} className={claseInput} />
      </Campo>
      <Campo etiqueta="Otros cobros únicos de AXIS (UF)">
        <input name="otrosUf" inputMode="decimal" defaultValue={v(p?.otrosUf, "0")} className={claseInput} />
      </Campo>
      <Campo etiqueta="Cobro mensual de AXIS (UF)">
        <input name="mensualUf" inputMode="decimal" defaultValue={v(p?.mensualUf, "0")} className={claseInput} />
      </Campo>
      <Campo etiqueta="Margen buscado (%)">
        <input name="margenPct" required inputMode="decimal" defaultValue={v(p?.margenPct, "50")} className={claseInput} />
      </Campo>
    </div>
  );
}
