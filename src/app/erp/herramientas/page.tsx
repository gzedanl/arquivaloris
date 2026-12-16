import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { almacenHerramientas } from "@/lib/erp/datos";
import { fechaHoraChile } from "@/lib/erp/pipeline";
import { FormAccion } from "../_componentes/Formularios";
import { crearHerramienta } from "./acciones";

export default function Herramientas() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl">Herramientas</h1>
        <p className="mt-1 max-w-3xl text-sm text-tinta-suave">
          Páginas HTML del equipo, como un modelo de negocio con simuladores. Lo que antes quedaba guardado en un solo navegador
          ahora se guarda en el ERP: todo el equipo ve y edita los mismos datos, con historial de versiones.
        </p>
      </div>
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </div>
  );
}

async function Contenido() {
  await exigirEquipo();
  const lista = await almacenHerramientas().lista();
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section className="space-y-3 rounded-lg border border-borde bg-white p-5 lg:col-span-2">
        {lista.length === 0 && <p className="text-sm text-tinta-suave">Aún no hay herramientas. Sube la primera con el formulario.</p>}
        <ul className="divide-y divide-borde">
          {lista.map((h) => (
            <li key={h.id} className="py-3">
              <Link href={`/erp/herramientas/${h.id}`} className="font-medium hover:underline">
                {h.nombre}
              </Link>
              {h.descripcion && <p className="text-sm text-tinta-suave">{h.descripcion}</p>}
              <p className="text-xs text-tinta-suave">
                {h.estadoActualizadoAt
                  ? `Último cambio: ${fechaHoraChile(h.estadoActualizadoAt)}${h.estadoActualizadoPor ? `, ${h.estadoActualizadoPor.nombre}` : ""} · versión ${h.version}`
                  : "Sin cambios todavía: muestra los valores iniciales del archivo."}
              </p>
            </li>
          ))}
        </ul>
      </section>
      <section className="rounded-lg border border-borde bg-white p-5">
        <h2 className="mb-3 font-serif text-xl">Subir una herramienta</h2>
        <FormAccion accion={crearHerramienta} boton="Subir">
          <div className="space-y-3 text-sm">
            <label className="block">
              Nombre
              <input name="nombre" required maxLength={200} className="mt-1 w-full rounded border border-borde px-2 py-1.5" />
            </label>
            <label className="block">
              Descripción (opcional)
              <textarea name="descripcion" maxLength={1000} rows={2} className="mt-1 w-full rounded border border-borde px-2 py-1.5" />
            </label>
            <label className="block">
              Archivo .html (hasta 950 KB)
              <input name="archivo" type="file" accept=".html,.htm,text/html" required className="mt-1 block w-full text-sm" />
            </label>
            <p className="text-xs text-tinta-suave">
              El archivo queda guardado en la base del ERP, no en el repositorio. Si la herramienta tiene &quot;Exportar JSON&quot;,
              puedes traer los datos que tenías en tu navegador con su botón &quot;Importar&quot;.
            </p>
          </div>
        </FormAccion>
      </section>
    </div>
  );
}
