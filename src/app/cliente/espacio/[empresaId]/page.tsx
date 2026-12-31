import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Cargando } from "@/components/Cargando";
import { ParesEjes } from "@/components/ParesEjes";
import { ESPERA_AL_CLIENTE, NOMBRE_ESTADO_REQ } from "@/lib/erp/mesa";
import { ejeMasDebil, INFO_EJE, promedios } from "@/lib/espacio/ejes";
import { almacenEspacio } from "@/lib/espacio";
import { exigirUsuarioCliente } from "@/lib/servicios/acceso";
import { Entregar } from "./Entregar";

export default function Espacio({ params }: PageProps<"/cliente/espacio/[empresaId]">) {
  return (
    <div className="space-y-6">
      <Link href="/cliente" className="text-sm text-tinta-suave hover:underline">
        ← Mis servicios
      </Link>
      <Suspense fallback={<Cargando />}>
        <Contenido params={params} />
      </Suspense>
    </div>
  );
}

const fecha = (s: string | null) => {
  if (!s) return "";
  const [, m, d] = s.split("-").map(Number);
  return `${d} ${["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"][m - 1]}`;
};

const Tarjeta = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => (
  <section className="rounded-lg border border-borde bg-white p-5">
    <h2 className="mb-3 font-serif text-xl">{titulo}</h2>
    {children}
  </section>
);

async function Contenido({ params }: { params: PageProps<"/cliente/espacio/[empresaId]">["params"] }) {
  const yo = await exigirUsuarioCliente();
  const { empresaId } = await params;
  if (!z.uuid().safeParse(empresaId).success) notFound();
  const e = await almacenEspacio().espacio(empresaId);
  if (!e) notFound();
  const puedeEntregar = e.rol === "dueno" || e.rol === "editor";
  const pendientes = e.requerimientos.filter((r) => ESPERA_AL_CLIENTE.includes(r.estado));
  const entregados = e.requerimientos.filter((r) => !ESPERA_AL_CLIENTE.includes(r.estado));
  const prom = promedios(e.ejes);
  const debil = ejeMasDebil(e.ejes);

  return (
    <>
      <div>
        <h1 className="font-serif text-3xl">{e.nombre}</h1>
        <p className="text-tinta-suave">Tu espacio de trabajo con Arquivaloris</p>
      </div>
      {yo.esEquipo && (
        <p className="rounded-md border-l-4 border-acento bg-acento/10 px-4 py-2 text-sm">
          Vista previa: así ve este espacio el cliente. Lo que se muestra se decide en el{" "}
          <Link href={`/erp/empresas/${e.empresaId}/espacio`} className="underline">
            espacio del cliente en el ERP
          </Link>
          .
        </p>
      )}

      {e.encargos.length === 0 ? (
        <p className="rounded-lg border border-borde bg-white p-5 text-sm text-tinta-suave">Todavía no hay un encargo en curso. Tu consultor lo abrirá aquí cuando empiece.</p>
      ) : (
        e.encargos.map((g) => (
          <Tarjeta key={g.id} titulo={g.nombre}>
            <p className="text-sm text-tinta-suave">
              {[g.estado === "pausado" && "En pausa", `Desde el ${fecha(g.inicio)}`, g.responsable && `Consultor: ${g.responsable}`].filter(Boolean).join(" · ")}
            </p>
            {g.etapas.length > 0 && (
              <ol className="mt-3 flex flex-wrap gap-2">
                {g.etapas.map((t) => (
                  <li
                    key={t.numero}
                    className={`min-w-0 flex-1 basis-36 rounded-md px-3 py-2 text-sm ${t.estado === "en_curso" ? "bg-acento text-white" : t.estado === "cerrada" ? "bg-papel text-tinta-suave" : "bg-papel"}`}
                  >
                    <span className="block font-medium">
                      {t.estado === "cerrada" && "✓ "}
                      {t.nombre}
                    </span>
                    {t.estado === "en_curso" ? "En curso" : t.estado === "cerrada" ? "Cerrada" : "Próxima"}
                  </li>
                ))}
              </ol>
            )}
          </Tarjeta>
        ))
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta titulo="Lo que necesitamos de ti">
          {pendientes.length === 0 ? (
            <p className="text-sm text-tinta-suave">Por ahora no hay documentos pendientes.</p>
          ) : (
            <ul className="divide-y divide-borde">
              {pendientes.map((r) => (
                <li key={r.id} className="py-3">
                  <p className="font-medium">
                    {r.codigo} · {r.descripcion}
                  </p>
                  <p className="text-sm text-tinta-suave">
                    {[r.estado === "observado" ? "Tu consultor pidió corregirlo o completarlo" : r.comprometidoEl && `Para el ${fecha(r.comprometidoEl)}`, r.finalidad]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {puedeEntregar && <Entregar id={r.id} codigo={r.codigo} />}
                </li>
              ))}
            </ul>
          )}
          {pendientes.length > 0 && !puedeEntregar && (
            <p className="mt-3 text-xs text-tinta-suave">
              {yo.esEquipo ? "El cliente con rol de dueño o editor ve aquí un campo para pegar el enlace." : "Tu cuenta es de lectura: quien sea dueño o editor de la empresa puede entregarlos."}
            </p>
          )}
          {entregados.length > 0 && (
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-tinta-suave">Ya entregados ({entregados.length})</summary>
              <ul className="mt-2 space-y-1">
                {entregados.map((r) => (
                  <li key={r.id}>
                    {r.codigo} · {r.descripcion} <span className="text-tinta-suave">({NOMBRE_ESTADO_REQ[r.estado].toLowerCase()})</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <p className="mt-3 text-xs text-tinta-suave">Pega el enlace al documento en Drive, OneDrive, SharePoint o Dropbox. El archivo se queda donde está.</p>
        </Tarjeta>

        <Tarjeta titulo="Salud de los seis ejes">
          {e.ejes.length === 0 ? (
            <p className="text-sm text-tinta-suave">Tu consultor publicará aquí el diagnóstico de los seis ejes cuando esté listo.</p>
          ) : (
            <>
              <p className="mb-2 text-sm">
                Financiable {prom.financiable ?? "–"} de 5 · Operable {prom.operable ?? "–"} de 5
                {debil && ` · El punto más débil hoy es ${INFO_EJE[debil.eje].nombre}.`}
              </p>
              <ParesEjes ejes={e.ejes} />
              <ul className="mt-3 divide-y divide-borde text-sm">
                {e.ejes
                  .filter((x) => x.hallazgo)
                  .map((x) => (
                    <li key={x.eje} className="py-2">
                      <span className="font-medium">{INFO_EJE[x.eje].nombre}:</span> {x.hallazgo}
                    </li>
                  ))}
              </ul>
            </>
          )}
        </Tarjeta>
      </div>

      <Tarjeta titulo="Acuerdos">
        {e.acuerdos.length === 0 ? (
          <p className="text-sm text-tinta-suave">Aquí quedarán los acuerdos de cada reunión.</p>
        ) : (
          <ul className="divide-y divide-borde text-sm">
            {e.acuerdos.map((a, i) => (
              <li key={i} className="flex gap-3 py-2">
                <span className="w-14 shrink-0 text-tinta-suave">{fecha(a.fecha)}</span>
                <span>{a.texto}</span>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>
    </>
  );
}
