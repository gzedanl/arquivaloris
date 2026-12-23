import { NOMBRE_MODALIDAD, precioItem, totalesPropuesta } from "@/lib/erp/propuestas";
import type { Propuesta } from "@/lib/erp/tipos";

const uf = (n: number) => `${n.toLocaleString("es-CL", { maximumFractionDigits: 2 })} UF`;
const fecha = (aaaammdd: string) => aaaammdd.split("-").reverse().join("-");

/** La propuesta tal como la ve el cliente (enlace público y vista del equipo). */
export function VistaPropuesta({ p }: { p: Propuesta }) {
  const t = totalesPropuesta(p.items);
  return (
    <article className="space-y-6 rounded-lg border border-borde bg-white p-6 sm:p-8">
      <header>
        <p className="text-xs uppercase tracking-wider text-tinta-suave">Propuesta N° {p.numero}</p>
        <h1 className="mt-1 font-serif text-3xl">{p.titulo}</h1>
        <p className="mt-1 text-sm text-tinta-suave">
          Para {p.empresa}
          {p.contacto ? `, a la atención de ${p.contacto.nombre}` : ""}
          {p.validaHasta ? ` · Válida hasta el ${fecha(p.validaHasta)}` : ""}
        </p>
      </header>
      {p.alcance && (
        <section>
          <h2 className="font-serif text-xl">Alcance</h2>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{p.alcance}</p>
        </section>
      )}
      <section>
        <h2 className="font-serif text-xl">Honorarios</h2>
        <table className="tarjetas tarjetas-al-borde mt-2 w-full text-sm">
          <thead className="border-b border-borde text-left text-xs uppercase tracking-wider text-tinta-suave">
            <tr>
              <th className="py-2 pr-3">Concepto</th>
              <th className="py-2 pr-3">Modalidad</th>
              <th className="py-2 text-right">Valor</th>
            </tr>
          </thead>
          <tbody>
            {p.items.map((it, i) => (
              <tr key={i} className="border-b border-borde align-top">
                <td className="py-2 pr-3">{it.descripcion}</td>
                <td data-t="Modalidad" className="py-2 pr-3 text-tinta-suave">{NOMBRE_MODALIDAD[it.modalidad]}</td>
                <td data-t="Valor" className="py-2 text-right">{precioItem(it)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl className="mt-3 space-y-1 text-sm">
          {t.unicoUf > 0 && (
            <div className="flex justify-between gap-4">
              <dt>Pagos únicos</dt>
              <dd className="text-right">{uf(t.unicoUf)}</dd>
            </div>
          )}
          {t.mensualUf > 0 && (
            <div className="flex justify-between gap-4">
              <dt>Mensualidad</dt>
              <dd className="text-right">
                {uf(t.mensualUf)} al mes durante {t.meses} meses
              </dd>
            </div>
          )}
          <div className="flex justify-between gap-4 border-t border-borde pt-1 font-medium">
            <dt>Total comprometido</dt>
            <dd className="text-right">{uf(t.contratoUf)}</dd>
          </div>
          {t.exitoPct.length > 0 && (
            <div className="flex justify-between gap-4">
              <dt>Además, fee de éxito</dt>
              <dd className="text-right">{t.exitoPct.map((x) => `${x.toLocaleString("es-CL")}%`).join(" + ")} del capital levantado</dd>
            </div>
          )}
        </dl>
        <p className="mt-2 text-xs text-tinta-suave">Valores netos, más IVA.</p>
      </section>
      {p.condiciones && (
        <section>
          <h2 className="font-serif text-xl">Condiciones</h2>
          <p className="mt-2 whitespace-pre-line text-sm text-tinta-suave">{p.condiciones}</p>
        </section>
      )}
    </article>
  );
}
