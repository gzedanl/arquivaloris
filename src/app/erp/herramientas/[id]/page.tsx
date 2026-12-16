import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { almacenHerramientas } from "@/lib/erp/datos";
import { documentoHerramienta } from "@/lib/erp/herramientas";
import { fechaHoraChile } from "@/lib/erp/pipeline";
import { FormAccion } from "../../_componentes/Formularios";
import { reemplazarHtmlHerramienta } from "../acciones";
import { Visor } from "./Visor";

export default function PaginaHerramienta({ params }: PageProps<"/erp/herramientas/[id]">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({ params }: { params: PageProps<"/erp/herramientas/[id]">["params"] }) {
  await exigirEquipo();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const h = await almacenHerramientas().obtener(id);
  if (!h) notFound();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <Link href="/erp/herramientas" className="text-sm text-tinta-suave hover:underline">
            ← Herramientas
          </Link>
          <h1 className="font-serif text-3xl">{h.nombre}</h1>
          <p className="text-xs text-tinta-suave">
            {h.estadoActualizadoAt
              ? `Versión ${h.version}, guardada ${fechaHoraChile(h.estadoActualizadoAt)}${h.estadoActualizadoPor ? ` por ${h.estadoActualizadoPor.nombre}` : ""}`
              : "Sin cambios todavía: muestra los valores iniciales del archivo."}
          </p>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <Link href={`/erp/herramientas/${h.id}/historial`} className="hover:underline">
            Historial
          </Link>
          <details className="relative">
            <summary className="cursor-pointer hover:underline">Reemplazar archivo</summary>
            <div className="absolute right-0 z-10 mt-2 w-80 rounded-lg border border-borde bg-white p-4 shadow">
              <p className="mb-2 text-xs text-tinta-suave">
                Para subir una versión nueva del HTML (por ejemplo, la v0.3). Los datos guardados se mantienen si la herramienta usa
                la misma clave de guardado. Archivo actual: {fechaHoraChile(h.htmlActualizadoAt)}
                {h.htmlActualizadoPor ? `, ${h.htmlActualizadoPor.nombre}` : ""}.
              </p>
              <FormAccion accion={reemplazarHtmlHerramienta} boton="Reemplazar">
                <input type="hidden" name="id" value={h.id} />
                <input name="archivo" type="file" accept=".html,.htm,text/html" required className="block w-full text-sm" />
              </FormAccion>
            </div>
          </details>
        </div>
      </div>
      <Visor
        key={`${h.id}-${h.htmlActualizadoAt}`}
        id={h.id}
        nombre={h.nombre}
        documento={documentoHerramienta(h.html, h.estado)}
        estadoInicial={h.estado}
        versionInicial={h.version}
      />
    </div>
  );
}
