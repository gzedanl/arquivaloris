import { formatoMoneda } from "@/lib/erp/cobranza";
import type { Item, Liquidacion, Pago } from "@/lib/erp/liquidaciones";
import { fechaChile, hoyChile } from "@/lib/erp/pipeline";
import { deshacerLiquidacion, eliminarPago, pagarLiquidacion } from "../liquidaciones/acciones";
import { BotonResultado, FormResultado } from "./FormResultado";

const ORDEN = { consultor: 0, referidor: 1, empresa: 2 } as const;
const clp = (n: number) => formatoMoneda(n, "CLP");

/** Estado de la parte de una persona: marcarla pagada o deshacerlo. */
export function EstadoLiquidacion({ l }: { l: Liquidacion }) {
  if (l.rol === "empresa") return <span className="text-xs text-tinta-suave">Queda en la empresa</span>;
  if (l.estado === "pagado") {
    return (
      <span className="inline-flex flex-wrap items-center gap-2 text-xs text-operable">
        Pagado el {fechaChile(l.fechaPago!)}
        <BotonResultado accion={deshacerLiquidacion.bind(null, l.id)} confirmar="¿Volver a pendiente?">
          Deshacer
        </BotonResultado>
      </span>
    );
  }
  if (l.monto === 0) return <span className="text-xs text-tinta-suave">Nada que pagar</span>;
  return (
    <details>
      <summary className="cursor-pointer text-xs underline">Marcar pagado</summary>
      <FormResultado accion={pagarLiquidacion.bind(null, l.id)} boton="Confirmar" className="mt-2">
        <input name="fecha" type="date" required defaultValue={hoyChile()} aria-label="Fecha en que se pagó" className="rounded border border-borde px-2 py-1 text-xs" />
      </FormResultado>
    </details>
  );
}

export function ListaPagos({ pagos, items }: { pagos: Pago[]; items: Item[] }) {
  if (!pagos.length) return <p className="text-sm text-tinta-suave">Aún no hay pagos registrados.</p>;
  return (
    <ul className="space-y-4">
      {pagos.map((p) => {
        const item = items.find((i) => i.id === p.itemId);
        return (
          <li key={p.id} className="overflow-x-auto rounded-md border border-borde p-4 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-medium">
                  {fechaChile(p.fecha)} · {item?.nombre} · {clp(p.montoNeto)} sin IVA
                </p>
                <p className="text-xs text-tinta-suave">
                  {[
                    p.montoBase !== null && `Sobre ${clp(p.montoBase)}`,
                    p.descuento > 0 && `${clp(p.descuento)} descontados por lo ya pagado`,
                    p.ufValor !== null && `${formatoMoneda(p.montoOrigen ?? 0, "UF")} a $${p.ufValor.toLocaleString("es-CL")}`,
                    p.nota,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <BotonResultado accion={eliminarPago.bind(null, p.id)} confirmar="¿Eliminar el pago y su reparto?" peligro>
                Eliminar
              </BotonResultado>
            </div>
            <table className="tarjetas tarjetas-al-borde mt-3 w-full">
              <tbody>
                {[...p.liquidaciones]
                  .sort((a, b) => ORDEN[a.rol] - ORDEN[b.rol] || b.monto - a.monto)
                  .map((l) => (
                    <tr key={l.id} className="border-t border-borde align-top">
                      <td className="py-2 pr-3">
                        {l.beneficiario ?? "Empresa"}
                        {l.rol === "referidor" && <span className="block text-xs text-tinta-suave">Trajo al cliente</span>}
                      </td>
                      <td data-t="Parte" className="py-2 pr-3 text-right text-tinta-suave">{l.pct.toLocaleString("es-CL")}%</td>
                      <td data-t="Monto" className="py-2 pr-4 text-right whitespace-nowrap">{clp(l.monto)}</td>
                      <td data-t="Pago" className="py-2">
                        <EstadoLiquidacion l={l} />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </li>
        );
      })}
    </ul>
  );
}
