import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { estadoCobroVisible, formatoMoneda, MONEDAS, resumenCobranza } from "@/lib/erp/cobranza";
import { almacenEncargos } from "@/lib/erp/datos";
import { hoyChile } from "@/lib/erp/pipeline";
import { TablaCobros } from "../_componentes/TablaCobros";

export default function Cobranza({ searchParams }: PageProps<"/erp/cobranza">) {
  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl">Cobranza</h1>
      <Suspense fallback={<Cargando />}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const FILTROS = [
  { id: "abiertos", texto: "Por cobrar" },
  { id: "vencidos", texto: "Vencidos" },
  { id: "todos", texto: "Todos" },
] as const;

async function Contenido({ searchParams }: { searchParams: PageProps<"/erp/cobranza">["searchParams"] }) {
  await exigirEquipo();
  const { ver } = await searchParams;
  const filtro = FILTROS.find((f) => f.id === ver)?.id ?? "abiertos";
  const hoy = hoyChile();
  const todos = await almacenEncargos().cobros({});
  const resumen = resumenCobranza(todos, hoy);
  const visibles = todos.filter((c) =>
    filtro === "todos" ? true : filtro === "vencidos" ? estadoCobroVisible(c, hoy) === "vencido" : c.estado === "pendiente" || c.estado === "facturado",
  );
  const monedas = MONEDAS.filter((m) => resumen[m]);

  return (
    <>
      {monedas.length === 0 ? (
        <p className="text-sm text-tinta-suave">Aún no hay cobros. Se generan al abrir un encargo desde una propuesta aceptada.</p>
      ) : (
        monedas.map((m) => {
          const r = resumen[m]!;
          return (
            <section key={m} className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                { t: `Por facturar (${m})`, v: r.porFacturar, alerta: false },
                { t: "Facturado sin pagar", v: r.porPagar, alerta: false },
                { t: "Vencido", v: r.vencido, alerta: r.vencido > 0 },
                { t: "Vence en 30 días", v: r.proximos30, alerta: false },
                { t: "Cobrado este mes", v: r.cobradoMes, alerta: false },
              ].map((k) => (
                <div key={k.t} className="rounded-lg border border-borde bg-white p-3 sm:p-4">
                  <p className="text-xs text-tinta-suave">{k.t}</p>
                  <p className={`font-serif text-lg sm:text-2xl ${k.alerta ? "text-alerta" : ""}`}>{formatoMoneda(k.v, m)}</p>
                </div>
              ))}
            </section>
          );
        })
      )}
      <div className="flex gap-2 text-sm">
        {FILTROS.map((f) => (
          <Link
            key={f.id}
            href={f.id === "abiertos" ? "/erp/cobranza" : `/erp/cobranza?ver=${f.id}`}
            className={`rounded-full px-3 py-1 ${filtro === f.id ? "bg-tinta text-white" : "border border-borde bg-white"}`}
          >
            {f.texto}
          </Link>
        ))}
      </div>
      <section className="rounded-lg border border-borde bg-white p-5">
        <TablaCobros cobros={visibles} conEmpresa />
      </section>
      <p className="text-xs text-tinta-suave">
        Montos netos. La factura se emite en el SII; aquí se anota su folio. Un cobro facturado no cambia: si hay que corregirlo, se anula y se
        crea otro.
      </p>
    </>
  );
}
