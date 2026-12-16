import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { almacenHerramientas } from "@/lib/erp/datos";
import { fechaHoraChile } from "@/lib/erp/pipeline";
import { BotonRestaurar } from "./BotonRestaurar";

export default function Historial({ params }: PageProps<"/erp/herramientas/[id]/historial">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({ params }: { params: PageProps<"/erp/herramientas/[id]/historial">["params"] }) {
  await exigirEquipo();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const almacen = almacenHerramientas();
  const [h, versiones] = await Promise.all([almacen.obtener(id), almacen.versiones(id)]);
  if (!h) notFound();

  return (
    <div className="space-y-4">
      <div>
        <Link href={`/erp/herramientas/${h.id}`} className="text-sm text-tinta-suave hover:underline">
          ← {h.nombre}
        </Link>
        <h1 className="font-serif text-3xl">Historial</h1>
        <p className="mt-1 max-w-3xl text-sm text-tinta-suave">
          Cada guardado queda como una versión (se conservan las últimas 300). Restaurar una versión la copia como versión nueva,
          así que no se pierde nada.
        </p>
      </div>
      <section className="rounded-lg border border-borde bg-white p-5">
        {versiones.length === 0 && <p className="text-sm text-tinta-suave">Todavía no hay cambios guardados.</p>}
        <ul className="divide-y divide-borde text-sm">
          {versiones.map((v) => (
            <li key={v.version} className="flex flex-wrap items-center justify-between gap-3 py-2">
              <span>
                <span className="font-medium">Versión {v.version}</span> · {fechaHoraChile(v.guardadoAt)}
                {v.guardadoPor ? ` · ${v.guardadoPor.nombre}` : ""}
                {v.version === h.version && <span className="ml-2 rounded-full bg-operable/15 px-2 py-0.5 text-xs text-operable">actual</span>}
              </span>
              {v.version !== h.version && <BotonRestaurar id={h.id} version={v.version} />}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
