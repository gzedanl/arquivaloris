import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { contextoInterno, veRonda } from "@/lib/sala/acceso";
import { ETAPAS_RONDA } from "@/lib/sala/calculos";
import { listarCarpetasYDocumentos, listarInversionistas, listarRegistro, listarVistas, nombresEquipo, type EntradaRegistro } from "@/lib/sala/datos";
import { duracion, fechaHora } from "../../_componentes/formato";

export default function Registro({ params }: PageProps<"/sala/[salaId]/registro">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({ params }: { params: PageProps<"/sala/[salaId]/registro">["params"] }) {
  const { salaId } = await params;
  const { sala } = await contextoInterno(salaId, veRonda);
  const [vistas, invs, { documentos }, registro, equipo] = await Promise.all([
    listarVistas(sala.id),
    listarInversionistas(sala.id),
    listarCarpetasYDocumentos(sala.id),
    listarRegistro(sala.id),
    nombresEquipo(),
  ]);
  const inv = new Map(invs.map((i) => [i.id, i]));
  const doc = new Map(documentos.map((d) => [d.id, d.nombre]));
  const versionNum = new Map(documentos.flatMap((d) => d.versiones.map((v) => [v.id, v.numero] as const)));
  const deInversionistas = vistas.filter((v) => v.inversionistaId);

  const porInv = invs
    .map((i) => {
      const vs = deInversionistas.filter((v) => v.inversionistaId === i.id);
      return {
        i,
        documentos: new Set(vs.filter((v) => v.tipo === "vista").map((v) => v.documentoId)).size,
        descargas: vs.filter((v) => v.tipo === "descarga").length,
        segundos: vs.reduce((s, v) => s + v.segundos, 0),
        ultima: vs[0]?.inicio ?? null,
      };
    })
    .filter((x) => x.i.vinculado);

  return (
    <div className="space-y-8">
      <section className="overflow-x-auto rounded-lg border border-borde bg-white">
        <h2 className="border-b border-borde px-4 py-3 font-serif text-xl">Actividad por inversionista</h2>
        {porInv.length === 0 ? (
          <p className="px-4 py-4 text-sm text-tinta-suave">Aún no hay inversionistas invitados.</p>
        ) : (
          <table className="tarjetas w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-tinta-suave">
              <tr>
                <th className="px-4 py-2">Inversionista</th>
                <th className="px-4 py-2 text-right">Documentos vistos</th>
                <th className="px-4 py-2 text-right">Descargas</th>
                <th className="px-4 py-2 text-right">Tiempo total</th>
                <th className="px-4 py-2">Última vista</th>
              </tr>
            </thead>
            <tbody>
              {porInv.map((x) => (
                <tr key={x.i.id} className="border-t border-borde">
                  <td className="px-4 py-2">{x.i.nombre}</td>
                  <td data-t="Documentos vistos" className="px-4 py-2 text-right">{x.documentos}</td>
                  <td data-t="Descargas" className="px-4 py-2 text-right">{x.descargas}</td>
                  <td data-t="Tiempo total" className="px-4 py-2 text-right">{duracion(x.segundos)}</td>
                  <td data-t="Última vista" className="px-4 py-2 text-tinta-suave">{x.ultima ? fechaHora(x.ultima) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="overflow-x-auto rounded-lg border border-borde bg-white">
        <h2 className="border-b border-borde px-4 py-3 font-serif text-xl">Vistas y descargas</h2>
        {vistas.length === 0 ? (
          <p className="px-4 py-4 text-sm text-tinta-suave">Sin registros todavía.</p>
        ) : (
          <table className="tarjetas w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-tinta-suave">
              <tr>
                <th className="px-4 py-2">Fecha</th>
                <th className="px-4 py-2">Quién</th>
                <th className="px-4 py-2">Documento</th>
                <th className="px-4 py-2">Tipo</th>
                <th className="px-4 py-2 text-right">Duración</th>
                <th className="px-4 py-2">IP</th>
              </tr>
            </thead>
            <tbody>
              {vistas.map((v) => (
                <tr key={v.id} className="border-t border-borde">
                  <td data-t="Fecha" className="px-4 py-2 text-tinta-suave">{fechaHora(v.inicio)}</td>
                  <td data-t="Quién" className="px-4 py-2">
                    {v.inversionistaId ? (inv.get(v.inversionistaId)?.nombre ?? "Inversionista") : (equipo.get(v.userId) ?? "Equipo o cliente")}
                  </td>
                  <td className="px-4 py-2">
                    {doc.get(v.documentoId) ?? "—"} <span className="text-tinta-suave">v{versionNum.get(v.versionId) ?? "?"}</span>
                  </td>
                  <td data-t="Tipo" className="px-4 py-2">{v.tipo === "vista" ? "Vista" : "Descarga"}</td>
                  <td data-t="Duración" className="px-4 py-2 text-right">{v.tipo === "vista" ? duracion(v.segundos) : "—"}</td>
                  <td data-t="IP" className="px-4 py-2 text-xs text-tinta-suave">{v.ip ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="rounded-lg border border-borde bg-white">
        <h2 className="border-b border-borde px-4 py-3 font-serif text-xl">Registro de cambios</h2>
        <p className="px-4 pt-3 text-xs text-tinta-suave">
          Solo se agregan entradas: nadie puede editarlas ni borrarlas desde la app. Respalda qué inversionista llegó por quién y cuándo.
        </p>
        <ul className="divide-y divide-borde text-sm">
          {registro.map((r) => (
            <li key={r.id} className="flex flex-wrap gap-x-4 px-4 py-2">
              <span className="whitespace-nowrap text-tinta-suave md:w-40">{fechaHora(r.createdAt)}</span>
              <span className="md:w-40">{r.userId ? (equipo.get(r.userId) ?? (invs.find((i) => r.detalle?.inversionista_id === i.id)?.nombre ?? "Usuario")) : "Sistema"}</span>
              <span className="min-w-0 basis-full wrap-anywhere md:flex-1 md:basis-0">{describir(r, doc, inv)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function describir(r: EntradaRegistro, doc: Map<string, string>, inv: Map<string, { nombre: string }>): string {
  const d = r.detalle ?? {};
  const id = String(d.id ?? "");
  const cambios = (d.cambios ?? {}) as Record<string, { de: unknown; a: unknown }>;
  const lista = Object.entries(cambios)
    .map(([k, v]) => {
      const fmt = (x: unknown) => (k === "etapa" ? (ETAPAS_RONDA[x as keyof typeof ETAPAS_RONDA] ?? String(x)) : x === null ? "—" : String(x));
      return `${k.replace(/_/g, " ")}: ${fmt(v.de)} → ${fmt(v.a)}`;
    })
    .join("; ");
  switch (r.tipo) {
    case "salas.alta":
      return "Sala creada";
    case "salas.cambio":
      return `Sala: ${lista}`;
    case "sala_inversionistas.alta":
      return `Inversionista registrado: ${inv.get(id)?.nombre ?? id}`;
    case "sala_inversionistas.cambio":
      return `${inv.get(id)?.nombre ?? "Inversionista"}: ${lista}`;
    case "sala_documentos.alta":
      return `Documento creado: ${doc.get(id) ?? id}`;
    case "sala_documentos.cambio":
      return `${doc.get(id) ?? "Documento"}: ${lista}`;
    case "sala_versiones.alta":
      return `Nueva versión v${d.numero} de ${doc.get(String(d.documento_id)) ?? "documento"} (${d.archivo})`;
    case "sala_checklist.cambio":
      return `Checklist: ${lista}`;
    case "nda.aceptado":
      return `Acuerdo de confidencialidad aceptado por ${inv.get(String(d.inversionista_id))?.nombre ?? "inversionista"} (${d.nombre}, IP ${d.ip})`;
    default:
      return r.tipo;
  }
}
