import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { entorno } from "@/lib/entorno";
import { contextoInterno, puedeEditar, type RolSala } from "@/lib/sala/acceso";
import { listarCarpetasYDocumentos, type Carpeta, type Documento } from "@/lib/sala/datos";
import { archivarDocumento, crearCarpeta, crearDocumento, publicarDocumento } from "../../acciones";
import { BotonAccion, FormAccion, claseCampo, claseEtiqueta } from "../../_componentes/Formularios";
import { Subida } from "../../_componentes/Subida";
import { esPdf, fechaHora, tamano } from "../../_componentes/formato";

export default function Documentos({ params }: PageProps<"/sala/[salaId]/documentos">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

const FIJO: Record<string, string> = { valorizacion: "Lugar fijo", hoja_ruta: "Lugar fijo", modelo: "Lugar fijo" };

async function Contenido({ params }: { params: PageProps<"/sala/[salaId]/documentos">["params"] }) {
  const { salaId } = await params;
  const { sala, rol } = await contextoInterno(salaId);
  const { carpetas, documentos } = await listarCarpetasYDocumentos(sala.id);
  const editable = puedeEditar(rol);
  const activos = documentos.filter((d) => !d.archivado);
  const archivados = documentos.filter((d) => d.archivado);
  const carpetasParaCrear = carpetas.filter((c) => rol === "equipo" || !c.deConsultora);

  return (
    <div className="space-y-6">
      <p className="text-sm text-tinta-suave">
        Cada documento guarda todas sus versiones. Los inversionistas ven solo la versión vigente de lo que la consultora publica, con
        marca de agua. {rol !== "equipo" && "Publicar documentos para inversionistas lo hace la consultora."}
      </p>

      {carpetas.map((c) => (
        <CarpetaVista
          key={c.id}
          carpeta={c}
          docs={activos.filter((d) => d.carpetaId === c.id)}
          salaId={sala.id}
          rol={rol}
          editable={editable}
        />
      ))}

      {editable && (
        <section className="rounded-lg border border-borde bg-white p-5">
          <h2 className="font-serif text-xl">Nuevo documento</h2>
          <FormAccion accion={crearDocumento.bind(null, sala.id)} boton="Crear" className="mt-3 grid gap-3 sm:grid-cols-3">
            <label className={claseEtiqueta}>
              Carpeta
              <select name="carpetaId" className={claseCampo}>
                {carpetasParaCrear.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className={claseEtiqueta}>
              Nombre
              <input name="nombre" required maxLength={200} placeholder="Estados financieros 2025" className={claseCampo} />
            </label>
            <label className={claseEtiqueta}>
              Descripción
              <input name="descripcion" maxLength={2000} className={claseCampo} />
            </label>
          </FormAccion>
        </section>
      )}

      {rol === "equipo" && (
        <section className="rounded-lg border border-borde bg-white p-5">
          <h2 className="font-serif text-xl">Nueva carpeta</h2>
          <FormAccion accion={crearCarpeta.bind(null, sala.id)} boton="Crear carpeta" className="mt-3 max-w-md">
            <input name="nombre" required maxLength={120} className={claseCampo} />
          </FormAccion>
        </section>
      )}

      {archivados.length > 0 && (
        <details className="rounded-lg border border-borde bg-white p-4 text-sm">
          <summary className="cursor-pointer text-tinta-suave">{archivados.length} documentos archivados</summary>
          <ul className="mt-3 divide-y divide-borde">
            {archivados.map((d) => (
              <li key={d.id} className="flex items-center justify-between py-2">
                <span>{d.nombre}</span>
                {editable && (
                  <BotonAccion accion={archivarDocumento.bind(null, sala.id, d.id, false)}>Restaurar</BotonAccion>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function CarpetaVista({
  carpeta,
  docs,
  salaId,
  rol,
  editable,
}: {
  carpeta: Carpeta;
  docs: Documento[];
  salaId: string;
  rol: RolSala;
  editable: boolean;
}) {
  return (
    <section className="rounded-lg border border-borde bg-white">
      <header className="flex items-center justify-between border-b border-borde px-4 py-3">
        <h2 className="font-medium">{carpeta.nombre}</h2>
        {carpeta.deConsultora && <span className="text-xs text-acento">La sube la consultora</span>}
      </header>
      {docs.length === 0 ? (
        <p className="px-4 py-3 text-sm text-tinta-suave">Sin documentos.</p>
      ) : (
        <ul className="divide-y divide-borde">
          {docs.map((d) => {
            const actual = d.versiones[0];
            const sube = editable && (rol === "equipo" || (!carpeta.deConsultora && (!d.tipoFijo || d.tipoFijo === "modelo")));
            return (
              <li key={d.id} className="space-y-2 px-4 py-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-medium">{d.nombre}</span>
                  {d.tipoFijo && <span className="rounded bg-tinta/5 px-1.5 py-0.5 text-xs">{FIJO[d.tipoFijo]}</span>}
                  {d.visibleInversionistas ? (
                    <span className="rounded bg-operable/15 px-1.5 py-0.5 text-xs text-operable">Visible para inversionistas</span>
                  ) : (
                    <span className="rounded bg-tinta/5 px-1.5 py-0.5 text-xs text-tinta-suave">Solo interno</span>
                  )}
                  <span className="flex-1" />
                  {actual ? (
                    <span className="flex items-center gap-3 text-xs">
                      <span className="text-tinta-suave">
                        v{actual.numero} · {tamano(actual.bytes)} · {fechaHora(actual.createdAt)}
                      </span>
                      {esPdf(actual) && (
                        <Link href={`/sala/${salaId}/ver/${actual.id}`} className="underline">
                          Ver
                        </Link>
                      )}
                      <a href={`/api/sala/archivo/${actual.id}?modo=descargar`} className="underline">
                        Descargar
                      </a>
                    </span>
                  ) : (
                    <span className="text-xs text-tinta-suave">Sin versiones</span>
                  )}
                </div>
                {d.descripcion && <p className="text-xs text-tinta-suave">{d.descripcion}</p>}
                <div className="flex flex-wrap items-center gap-3">
                  {sube && (
                    <Subida
                      salaId={salaId}
                      documentoId={d.id}
                      clavePublica={entorno.supabaseClavePublica}
                      acepta={d.tipoFijo === "modelo" ? ".xlsx,.xlsm,.xls" : undefined}
                    />
                  )}
                  {rol === "equipo" && actual && (
                    <BotonAccion
                      accion={publicarDocumento.bind(null, salaId, d.id, !d.visibleInversionistas)}
                      confirmar={d.visibleInversionistas ? undefined : "Lo verán los inversionistas habilitados. ¿Publicar?"}
                    >
                      {d.visibleInversionistas ? "Quitar de inversionistas" : "Publicar a inversionistas"}
                    </BotonAccion>
                  )}
                  {editable && !d.tipoFijo && (rol === "equipo" || !carpeta.deConsultora) && (
                    <BotonAccion accion={archivarDocumento.bind(null, salaId, d.id, true)} confirmar="¿Archivar este documento?">
                      Archivar
                    </BotonAccion>
                  )}
                </div>
                {d.versiones.length > 1 && (
                  <details className="text-xs">
                    <summary className="cursor-pointer text-tinta-suave">Versiones anteriores ({d.versiones.length - 1})</summary>
                    <ul className="mt-2 space-y-1 pl-3">
                      {d.versiones.slice(1).map((v) => (
                        <li key={v.id} className="flex flex-wrap gap-3">
                          <span>
                            v{v.numero} · {v.nombreArchivo} · {tamano(v.bytes)} · {fechaHora(v.createdAt)}
                          </span>
                          {v.nota && <span className="text-tinta-suave">“{v.nota}”</span>}
                          <a href={`/api/sala/archivo/${v.id}?modo=descargar`} className="underline">
                            Descargar
                          </a>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {actual?.nota && <p className="text-xs text-tinta-suave">Nota v{actual.numero}: {actual.nota}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
