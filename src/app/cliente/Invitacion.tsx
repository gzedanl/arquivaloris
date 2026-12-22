import { almacenServicios } from "@/lib/servicios";
import { exigirUsuarioCliente } from "@/lib/servicios/acceso";
import { serviciosInvitados, type ServicioId } from "@/lib/servicios/catalogo";
import { BotonSolicitar } from "./BotonSolicitar";

/** Al pie de una aplicación gratuita: los servicios de Arquivaloris que ayudan con lo que muestra. Omite los que la empresa ya tiene. */
export async function Invitacion({ empresaId, desde }: { empresaId: string; desde: ServicioId }) {
  const [yo, empresas] = await Promise.all([exigirUsuarioCliente(), almacenServicios().portada()]);
  // El equipo no es parte de la empresa: ve la invitación, pero no puede solicitar en su nombre
  const e = empresas.find((x) => x.empresaId === empresaId);
  if (!e && !yo.esEquipo) return null;
  const ofrecidos = serviciosInvitados(desde).filter((c) => !e?.servicios.some((s) => s.servicio === c.id));
  if (ofrecidos.length === 0) return null;
  return (
    <section className="rounded-lg border border-tinta bg-white p-5">
      <h2 className="font-serif text-2xl">¿Quieres trabajarlo con nosotros?</h2>
      <p className="mt-1 max-w-3xl text-sm text-tinta-suave">
        Esta aplicación es gratuita. Si quieres avanzar con lo que muestra, solicita uno de estos servicios y un consultor de Arquivaloris te contactará. Solicitarlo no te compromete a contratar.
      </p>
      <ul className="mt-3 divide-y divide-borde">
        {ofrecidos.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-4 last:pb-0">
            <div className="min-w-0 flex-1 basis-64">
              <h3 className="font-medium">{c.nombre}</h3>
              <p className="text-sm text-tinta-suave">{c.descripcion}</p>
            </div>
            {!e ? (
              <p className="text-sm text-tinta-suave">El cliente ve aquí el botón Solicitar.</p>
            ) : e.solicitados.includes(c.id) ? (
              <p className="text-sm text-acento">Solicitado. Te contactaremos.</p>
            ) : (
              <BotonSolicitar empresaId={empresaId} servicio={c.id} nombre={c.nombre} />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
