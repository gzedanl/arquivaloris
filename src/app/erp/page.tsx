import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { NOMBRE_ESTADO } from "@/lib/datos/tipos";
import { almacenErp } from "@/lib/erp/datos";
import { columnasPipeline, formatoUf, hoyChile, PROBABILIDAD, resumenPipeline } from "@/lib/erp/pipeline";
import { nombreServicio } from "@/lib/erp/tipos";
import { SelectorEstadoErp } from "./_componentes/Formularios";

export default function Pipeline({ searchParams }: PageProps<"/erp">) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-3xl">Pipeline comercial</h1>
        <Link href="/erp/empresas/nueva" className="rounded-md bg-tinta px-4 py-2 text-sm font-medium text-white">
          Nueva empresa
        </Link>
      </div>
      <Suspense fallback={<Cargando />}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/erp">["searchParams"] }) {
  const yo = await exigirEquipo();
  const { ver } = await searchParams;
  const soloMias = ver === "mias";
  const almacen = almacenErp();
  const [todas, pendientes] = await Promise.all([almacen.pipeline(), almacen.tareas({ pendientes: true })]);
  const filas = soloMias ? todas.filter((f) => f.responsable?.id === yo.id) : todas;
  const r = resumenPipeline(filas);
  const columnas = columnasPipeline(filas).filter((c) => c.estado !== "descartado");
  const descartadas = filas.filter((f) => f.estado === "descartado").length;
  const hoy = hoyChile();
  const proxima = new Map<string, { titulo: string; vence: string }>();
  for (const t of pendientes) if (t.empresaId && !proxima.has(t.empresaId)) proxima.set(t.empresaId, t);

  return (
    <>
      <div className="flex gap-2 text-sm">
        <Link href="/erp" className={`rounded-full px-3 py-1 ${soloMias ? "border border-borde bg-white" : "bg-tinta text-white"}`}>
          Todo el equipo
        </Link>
        <Link href="/erp?ver=mias" className={`rounded-full px-3 py-1 ${soloMias ? "bg-tinta text-white" : "border border-borde bg-white"}`}>
          Solo mías
        </Link>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { t: "Oportunidades abiertas", v: String(r.abiertas), s: `${r.sinResponsable} sin responsable` },
          { t: "Valor abierto", v: formatoUf(r.abiertoUf), s: `${r.sinValor} sin valor estimado` },
          { t: "Valor ponderado", v: formatoUf(r.ponderadoUf), s: "según la etapa de cada una" },
          { t: "Clientes", v: String(r.clientes), s: "" },
        ].map((k) => (
          <div key={k.t} className="rounded-lg border border-borde bg-white p-4">
            <p className="text-xs text-tinta-suave">{k.t}</p>
            <p className="font-serif text-2xl">{k.v}</p>
            {k.s && <p className="text-xs text-tinta-suave">{k.s}</p>}
          </div>
        ))}
      </section>

      <section className="grid gap-3 overflow-x-auto pb-2 md:grid-cols-5">
        {columnas.map((c) => (
          <div key={c.estado} className="min-w-52 rounded-lg bg-white/60 p-2">
            <div className="flex items-baseline justify-between px-1 pb-2">
              <h2 className="text-sm font-semibold">
                {NOMBRE_ESTADO[c.estado]} <span className="font-normal text-tinta-suave">({c.filas.length})</span>
              </h2>
              <span className="text-xs text-tinta-suave" title={`Probabilidad de cierre ${Math.round(PROBABILIDAD[c.estado] * 100)}%`}>
                {c.totalUf ? formatoUf(c.totalUf) : ""}
              </span>
            </div>
            <ul className="space-y-2">
              {c.filas.map((f) => {
                const t = proxima.get(f.empresaId);
                return (
                  <li key={f.empresaId} className="rounded-md border border-borde bg-white p-3 text-sm shadow-sm">
                    <Link href={`/erp/empresas/${f.empresaId}`} className="font-medium hover:underline">
                      {f.nombre}
                    </Link>
                    {f.calificado && (
                      <span className="ml-1.5 rounded bg-acento/15 px-1 py-0.5 text-[10px] font-semibold uppercase text-acento">Calificado</span>
                    )}
                    <p className="text-xs text-tinta-suave">
                      {[nombreServicio(f.servicioInteres), f.valorEstimadoUf !== null ? formatoUf(f.valorEstimadoUf) : null].filter(Boolean).join(" · ") ||
                        f.rubro ||
                        "—"}
                    </p>
                    <p className="text-xs text-tinta-suave">{f.responsable?.nombre ?? "Sin responsable"}</p>
                    {t ? (
                      <p className={`mt-1 text-xs ${t.vence < hoy ? "text-alerta" : "text-tinta"}`}>
                        → {t.titulo} ({t.vence < hoy ? "vencida" : t.vence === hoy ? "hoy" : t.vence.slice(5).split("-").reverse().join("/")})
                      </p>
                    ) : (
                      c.estado !== "cliente" && <p className="mt-1 text-xs text-alerta">Sin próximo paso</p>
                    )}
                    <div className="mt-2">
                      <SelectorEstadoErp key={f.estado} empresaId={f.empresaId} estado={f.estado} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </section>
      <p className="text-xs text-tinta-suave">
        {descartadas} descartadas no se muestran. El valor ponderado multiplica el valor estimado por la probabilidad de cada etapa (
        {(["nuevo", "contactado", "reunion", "propuesta"] as const).map((e) => `${NOMBRE_ESTADO[e]} ${Math.round(PROBABILIDAD[e] * 100)}%`).join(", ")}).
      </p>
    </>
  );
}
