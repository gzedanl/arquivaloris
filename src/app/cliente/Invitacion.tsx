import { almacenServicios } from "@/lib/servicios";
import { exigirUsuarioCliente } from "@/lib/servicios/acceso";
import { servicioPorId } from "@/lib/servicios/catalogo";
import type { Recomendacion } from "@/lib/servicios/recomendaciones";
import { BotonSolicitar } from "./BotonSolicitar";

/** Al pie de un resultado: el servicio de Arquivaloris que le corresponde. Omite los que la empresa ya tiene. */
export async function Invitacion({ empresaId, recomendaciones }: { empresaId: string; recomendaciones: Recomendacion[] }) {
  const [yo, empresas] = await Promise.all([exigirUsuarioCliente(), almacenServicios().portada()]);
  // El equipo no es parte de la empresa: ve la recomendación, pero no puede solicitar en su nombre
  const e = empresas.find((x) => x.empresaId === empresaId);
  if (!e && !yo.esEquipo) return null;
  const [principal, otra] = recomendaciones.filter((r) => !e?.servicios.some((s) => s.servicio === r.servicio));
  if (!principal) return null;

  const accion = (r: Recomendacion) => {
    if (!e) return <p className="text-sm text-tinta-suave">El cliente ve aquí el botón Solicitar.</p>;
    if (e.solicitados.includes(r.servicio)) return <p className="text-sm text-acento">Solicitado. Te contactaremos.</p>;
    return <BotonSolicitar empresaId={empresaId} servicio={r.servicio} nombre={servicioPorId(r.servicio)!.nombre} />;
  };
  return (
    <section className="rounded-lg border border-tinta bg-white p-5">
      <p className="text-sm text-tinta-suave">Lo que te recomendamos ahora</p>
      <div className="mt-1 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 flex-1 basis-80">
          <h2 className="font-serif text-2xl">{servicioPorId(principal.servicio)!.nombre}</h2>
          <p className="mt-2 max-w-3xl">{principal.motivo}</p>
        </div>
        {accion(principal)}
      </div>
      {otra && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-borde pt-4">
          <div className="min-w-0 flex-1 basis-80 text-sm">
            <h3 className="font-medium">También puede servirte: {servicioPorId(otra.servicio)!.nombre}</h3>
            <p className="text-tinta-suave">{otra.motivo}</p>
          </div>
          {accion(otra)}
        </div>
      )}
      <p className="mt-4 text-sm text-tinta-suave">Si lo solicitas, un consultor de Arquivaloris te contactará. No te compromete a contratar.</p>
    </section>
  );
}
