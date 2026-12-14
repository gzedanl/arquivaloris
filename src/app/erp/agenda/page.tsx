import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { almacenErp } from "@/lib/erp/datos";
import { crearCita } from "../acciones";
import { CamposCita, FilaCita } from "../_componentes/Campos";
import { FormAccion } from "../_componentes/Formularios";

export default function Agenda() {
  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl">Agenda</h1>
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </div>
  );
}

async function Contenido() {
  await exigirEquipo();
  const almacen = almacenErp();
  const ahora = new Date();
  const hace30 = new Date(ahora.getTime() - 30 * 864e5).toISOString();
  const [citas, empresas] = await Promise.all([almacen.citas({ desde: hace30 }), almacen.pipeline()]);
  const iso = ahora.toISOString();
  const proximas = citas.filter((c) => c.inicio >= iso && c.estado !== "cancelada");
  const sinResultado = citas.filter((c) => c.inicio < iso && c.estado === "agendada");
  const opciones = empresas
    .filter((e) => e.estado !== "descartado")
    .map((e) => ({ id: e.empresaId, nombre: e.nombre }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        {sinResultado.length > 0 && (
          <section className="rounded-lg border border-alerta/40 bg-white p-5">
            <h2 className="font-serif text-xl">Reuniones sin resultado registrado</h2>
            <p className="text-xs text-tinta-suave">De los últimos 30 días. Al registrar el resultado queda en el historial de la empresa.</p>
            <ul className="divide-y divide-borde">
              {sinResultado.map((c) => (
                <FilaCita key={c.id} c={c} pasada />
              ))}
            </ul>
          </section>
        )}
        <section className="rounded-lg border border-borde bg-white p-5">
          <h2 className="font-serif text-xl">Próximas reuniones</h2>
          {proximas.length === 0 ? (
            <p className="mt-2 text-sm text-tinta-suave">No hay reuniones agendadas.</p>
          ) : (
            <ul className="divide-y divide-borde">
              {proximas.map((c) => (
                <FilaCita key={c.id} c={c} pasada={false} />
              ))}
            </ul>
          )}
        </section>
      </div>
      <section className="rounded-lg border border-borde bg-white p-5">
        <h2 className="mb-3 font-serif text-xl">Agendar reunión</h2>
        <FormAccion accion={crearCita} boton="Agendar" limpiar>
          <CamposCita empresas={opciones} />
        </FormAccion>
      </section>
    </div>
  );
}
