import Link from "next/link";
import { estadoCobroVisible, formatoMoneda, NOMBRE_ESTADO_COBRO } from "@/lib/erp/cobranza";
import { hoyChile } from "@/lib/erp/pipeline";
import type { Cobro } from "@/lib/erp/tipos";
import { anularCobro, borrarCobro, facturarCobro, pagarCobro } from "../encargos/acciones";
import { BotonResultado, FormResultado } from "./FormResultado";

const COLOR: Record<string, string> = {
  pendiente: "bg-borde text-tinta",
  facturado: "bg-financiable/15 text-financiable",
  pagado: "bg-operable/15 text-operable",
  anulado: "bg-borde text-tinta-suave line-through",
  vencido: "bg-alerta/15 text-alerta",
};
const fecha = (s: string | null) => (s ? s.split("-").reverse().join("-") : "");

/** Cobros con sus acciones: facturar (folio del SII), marcar pagado, anular o borrar. */
export function TablaCobros({ cobros, conEmpresa = false }: { cobros: Cobro[]; conEmpresa?: boolean }) {
  const hoy = hoyChile();
  if (!cobros.length) return <p className="text-sm text-tinta-suave">Sin cobros.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="tarjetas tarjetas-al-borde w-full text-sm">
        <thead className="border-b border-borde text-left text-xs uppercase tracking-wider text-tinta-suave">
          <tr>
            <th className="py-2 pr-3">Vence</th>
            <th className="py-2 pr-3">Concepto</th>
            <th className="py-2 pr-3 text-right">Monto neto</th>
            <th className="py-2 pr-3">Estado</th>
            <th className="py-2">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {cobros.map((c) => {
            const e = estadoCobroVisible(c, hoy);
            return (
              <tr key={c.id} className="border-b border-borde align-top last:border-0">
                <td data-t="Vence" className="py-2 pr-3 whitespace-nowrap">{fecha(c.vence)}</td>
                <td className="py-2 pr-3">
                  {c.concepto}
                  {conEmpresa && (
                    <p className="text-xs text-tinta-suave">
                      <Link href={`/erp/encargos/${c.encargoId}`} className="underline">
                        {c.empresa} · {c.encargo}
                      </Link>
                    </p>
                  )}
                  {c.baseExito !== null && (
                    <p className="text-xs text-tinta-suave">
                      {c.pctExito}% sobre {formatoMoneda(c.baseExito, c.moneda)} cerrados
                    </p>
                  )}
                </td>
                <td data-t="Monto neto" className="py-2 pr-3 text-right whitespace-nowrap">{formatoMoneda(c.monto, c.moneda)}</td>
                <td data-t="Estado" className="py-2 pr-3">
                  <span className={`rounded px-2 md:whitespace-nowrap py-0.5 text-xs font-medium ${COLOR[e]}`}>{e === "vencido" ? `Vencido (${NOMBRE_ESTADO_COBRO[c.estado].toLowerCase()})` : NOMBRE_ESTADO_COBRO[e]}</span>
                  {c.folioSii && <p className="mt-1 text-xs text-tinta-suave">Folio {c.folioSii} · {fecha(c.facturadoEl)}</p>}
                  {c.pagadoEl && <p className="mt-1 text-xs text-tinta-suave">Pagado el {fecha(c.pagadoEl)}</p>}
                </td>
                <td data-t="Acciones" className="py-2">
                  {(c.estado === "pendiente" || c.estado === "facturado") && (
                    <details>
                      <summary className="cursor-pointer text-xs underline">Gestionar</summary>
                      <div className="mt-2 space-y-3">
                        {c.estado === "pendiente" && (
                          <FormResultado accion={facturarCobro.bind(null, c.id)} boton="Facturar" className="flex flex-wrap items-end gap-2">
                            <input name="folio" required maxLength={30} placeholder="Folio SII" aria-label="Folio SII" className="w-24 rounded border border-borde px-2 py-1 text-xs" />
                            <input name="fecha" type="date" defaultValue={hoy} aria-label="Fecha de la factura" className="rounded border border-borde px-2 py-1 text-xs" />
                          </FormResultado>
                        )}
                        {c.itemId ? (
                          <p className="text-xs">
                            Este cobro se reparte: <Link href={`/erp/encargos/${c.encargoId}`} className="underline">registra el pago en el encargo</Link>.
                          </p>
                        ) : (
                          <FormResultado accion={pagarCobro.bind(null, c.id)} boton="Marcar pagado" className="flex flex-wrap items-end gap-2">
                            <input name="fecha" type="date" defaultValue={hoy} aria-label="Fecha de pago" className="rounded border border-borde px-2 py-1 text-xs" />
                          </FormResultado>
                        )}
                        <div className="flex gap-2">
                          <BotonResultado accion={anularCobro.bind(null, c.id)} confirmar="¿Anular este cobro?" peligro>
                            Anular
                          </BotonResultado>
                          {c.estado === "pendiente" && (
                            <BotonResultado accion={borrarCobro.bind(null, c.id)} confirmar="¿Borrarlo?">
                              Borrar
                            </BotonResultado>
                          )}
                        </div>
                      </div>
                    </details>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
