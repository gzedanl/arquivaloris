import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { almacenEncargos, almacenErp } from "@/lib/erp/datos";
import { hoyChile } from "@/lib/erp/pipeline";
import { crearEncargo } from "./acciones";
import { Campo, claseInput } from "../_componentes/Campos";
import { FormResultado } from "../_componentes/FormResultado";

const NOMBRE = { activo: "Activo", pausado: "Pausado", terminado: "Terminado" } as const;

export default function Encargos() {
  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl">Encargos</h1>
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </div>
  );
}

async function Contenido() {
  await exigirEquipo();
  const [encargos, empresas] = await Promise.all([almacenEncargos().listar({}), almacenErp().pipeline()]);
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section className="overflow-x-auto rounded-lg border border-borde bg-white lg:col-span-2">
        {encargos.length === 0 ? (
          <p className="p-8 text-center text-sm text-tinta-suave">
            Aún no hay encargos. Se abren desde una propuesta aceptada, o a mano con el formulario.
          </p>
        ) : (
          <table className="tarjetas w-full text-sm">
            <thead className="border-b border-borde text-left text-xs uppercase tracking-wider text-tinta-suave">
              <tr>
                <th className="px-4 py-3">Encargo</th>
                <th className="px-4 py-3">Responsable</th>
                <th className="px-4 py-3 text-right">Horas</th>
                <th className="px-4 py-3">Estado</th>
              </tr>
            </thead>
            <tbody>
              {encargos.map((e) => (
                <tr key={e.id} className="border-b border-borde last:border-0 hover:bg-papel/60">
                  <td className="px-4 py-3">
                    <Link href={`/erp/encargos/${e.id}`} className="font-medium hover:underline">
                      {e.empresa}
                    </Link>
                    <p className="text-xs text-tinta-suave">{e.nombre}</p>
                  </td>
                  <td data-t="Responsable" className="px-4 py-3">{e.responsable?.nombre ?? "—"}</td>
                  <td data-t="Horas" className={`px-4 py-3 text-right ${e.horasPresupuestadas && e.horasRegistradas > e.horasPresupuestadas ? "text-alerta" : ""}`}>
                    {e.horasRegistradas.toLocaleString("es-CL")}
                    {e.horasPresupuestadas ? ` / ${e.horasPresupuestadas.toLocaleString("es-CL")}` : ""}
                  </td>
                  <td data-t="Estado" className="px-4 py-3">{NOMBRE[e.estado]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section className="h-fit rounded-lg border border-borde bg-white p-5">
        <h2 className="mb-3 font-serif text-xl">Encargo sin propuesta</h2>
        <FormResultado accion={crearEncargo} boton="Crear encargo" className="space-y-3">
          <Campo etiqueta="Empresa">
            <select name="empresaId" required defaultValue="" className={claseInput}>
              <option value="" disabled>
                Elige una empresa
              </option>
              {empresas
                .filter((e) => e.estado !== "descartado")
                .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
                .map((e) => (
                  <option key={e.empresaId} value={e.empresaId}>
                    {e.nombre}
                  </option>
                ))}
            </select>
          </Campo>
          <Campo etiqueta="Nombre">
            <input name="nombre" required maxLength={300} className={claseInput} />
          </Campo>
          <Campo etiqueta="Inicio">
            <input name="inicio" type="date" required defaultValue={hoyChile()} className={claseInput} />
          </Campo>
        </FormResultado>
      </section>
    </div>
  );
}
