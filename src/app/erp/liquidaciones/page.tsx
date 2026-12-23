import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { formatoMoneda } from "@/lib/erp/cobranza";
import { almacenEncargos, almacenLiquidaciones, almacenPropuestas } from "@/lib/erp/datos";
import { PLANTILLAS_ITEM, resumenLiquidaciones } from "@/lib/erp/liquidaciones";
import { fechaChile } from "@/lib/erp/pipeline";
import { Campo, claseInput } from "../_componentes/Campos";
import { FormResultado } from "../_componentes/FormResultado";
import { EstadoLiquidacion } from "../_componentes/Liquidaciones";
import { guardarValoresItem } from "./acciones";

export default function PaginaLiquidaciones() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl">Liquidaciones</h1>
        <p className="mt-1 max-w-3xl text-sm text-tinta-suave">
          Lo que ya entró, a quién le toca y qué falta pagarle. El equipo, los ítems de cobro y los pagos se cargan en cada{" "}
          <Link href="/erp/encargos" className="underline">
            encargo
          </Link>
          .
        </p>
      </div>
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </div>
  );
}

const clp = (n: number) => formatoMoneda(n, "CLP");

async function Contenido() {
  const yo = await exigirEquipo();
  if (yo.rol !== "admin") return <p className="text-sm text-tinta-suave">Solo un administrador ve las liquidaciones.</p>;
  const almacen = almacenLiquidaciones();
  const [encargos, acuerdos, pagos, cfg] = await Promise.all([almacenEncargos().listar({}), almacen.acuerdos({}), almacen.pagos({}), almacenPropuestas().reparto()]);
  const nombres = new Map(cfg.participantes.map((p) => [p.id, p.nombre]));
  const r = resumenLiquidaciones(pagos, nombres);
  const porEncargo = new Map(encargos.map((e) => [e.id, e]));
  const cobrado = new Map<string, number>();
  for (const p of pagos) cobrado.set(p.encargoId, (cobrado.get(p.encargoId) ?? 0) + p.montoNeto);
  const porPagar = pagos.flatMap((p) => p.liquidaciones.filter((l) => l.rol !== "empresa" && l.estado === "pendiente" && l.monto > 0).map((l) => ({ p, l })));

  return (
    <div className="space-y-8">
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { t: "Cobrado, sin IVA", v: r.cobrado },
          { t: "Por pagar a personas", v: r.porPagar },
          { t: "Pagado a personas", v: r.pagado },
          { t: "Fondo de la empresa", v: r.empresa },
        ].map((k) => (
          <div key={k.t} className="rounded-lg border border-borde bg-white p-3 sm:p-4">
            <p className="text-xs text-tinta-suave">{k.t}</p>
            <p className="font-serif text-lg sm:text-2xl">{clp(k.v)}</p>
          </div>
        ))}
      </section>

      {r.personas.length > 0 && (
        <section className="overflow-x-auto rounded-lg border border-borde bg-white p-5">
          <h2 className="mb-3 font-serif text-xl">Por persona</h2>
          <table className="w-full text-sm">
            <thead className="border-b border-borde text-left text-xs uppercase tracking-wider text-tinta-suave">
              <tr>
                <th className="py-2 pr-3">Persona</th>
                <th className="py-2 pr-3 text-right">Por pagar</th>
                <th className="py-2 text-right">Pagado</th>
              </tr>
            </thead>
            <tbody>
              {r.personas.map((x) => (
                <tr key={x.id} className="border-b border-borde last:border-0">
                  <td className="py-2 pr-3">{x.nombre}</td>
                  <td className="py-2 pr-3 text-right">{clp(x.pendiente)}</td>
                  <td className="py-2 text-right">{clp(x.pagado)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-tinta-suave">Montos brutos: lo que cada uno pone en su boleta de honorarios, antes de la retención. Confírmalo con el contador.</p>
        </section>
      )}

      {porPagar.length > 0 && (
        <section className="overflow-x-auto rounded-lg border border-borde bg-white p-5">
          <h2 className="mb-3 font-serif text-xl">Pendientes de pago</h2>
          <table className="tarjetas tarjetas-al-borde w-full text-sm">
            <tbody>
              {porPagar.map(({ p, l }) => (
                <tr key={l.id} className="border-b border-borde align-top last:border-0">
                  <td className="py-2 pr-3">{nombres.get(l.participanteId!) ?? l.beneficiario}</td>
                  <td data-t="Encargo" className="py-2 pr-3">
                    <Link href={`/erp/encargos/${p.encargoId}`} className="underline">
                      {porEncargo.get(p.encargoId)?.nombre ?? "Encargo"}
                    </Link>
                    <span className="block text-xs text-tinta-suave">Cobrado el {fechaChile(p.fecha)}</span>
                  </td>
                  <td data-t="Monto" className="py-2 pr-4 text-right whitespace-nowrap">{clp(l.monto)}</td>
                  <td data-t="Pago" className="py-2">
                    <EstadoLiquidacion l={l} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="overflow-x-auto rounded-lg border border-borde bg-white p-5">
        <h2 className="mb-3 font-serif text-xl">Encargos</h2>
        {encargos.length === 0 && (
          <p className="text-sm text-tinta-suave">
            Todavía no hay encargos.{" "}
            <Link href="/erp/encargos" className="underline">
              Crea el primero
            </Link>
            .
          </p>
        )}
        <table className="tarjetas tarjetas-al-borde w-full text-sm">
          <tbody>
            {encargos.map((e) => {
              const a = acuerdos.find((x) => x.encargoId === e.id);
              return (
                <tr key={e.id} className="border-b border-borde last:border-0">
                  <td className="py-2 pr-3">
                    <Link href={`/erp/encargos/${e.id}`} className="font-medium underline">
                      {e.nombre}
                    </Link>
                    <span className="block text-xs text-tinta-suave">{e.empresa}</span>
                  </td>
                  <td data-t="Equipo" className="py-2 pr-3">
                    {a ? (
                      [a.consultorA, a.consultorB].filter((x): x is string => Boolean(x)).map((x) => nombres.get(x) ?? "—").join(" y ")
                    ) : (
                      <span className="text-alerta">Falta el equipo</span>
                    )}
                  </td>
                  <td data-t="Cobrado" className="py-2 text-right whitespace-nowrap">{clp(cobrado.get(e.id) ?? 0)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="max-w-2xl rounded-lg border border-borde bg-white p-5">
        <h2 className="mb-1 font-serif text-xl">Valores de los ítems frecuentes</h2>
        <p className="mb-3 text-sm text-tinta-suave">En UF, sin IVA. Se proponen al agregar un ítem y ahí se pueden cambiar.</p>
        <FormResultado accion={guardarValoresItem} boton="Guardar valores">
          <div className="grid gap-3 sm:grid-cols-2">
            {PLANTILLAS_ITEM.filter((p) => p.forma !== "exito").map((p) => (
              <Campo key={p.id} etiqueta={p.nombre}>
                <input name={p.id} inputMode="decimal" defaultValue={cfg.valoresItem[p.id]?.toString().replace(".", ",") ?? ""} className={claseInput} />
              </Campo>
            ))}
          </div>
        </FormResultado>
      </section>
    </div>
  );
}
