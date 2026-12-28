import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo, type Integrante } from "@/lib/auth";
import { almacenEncargos, almacenErp, almacenMesa } from "@/lib/erp/datos";
import {
  CATEGORIAS_REQUERIMIENTO,
  categoria,
  ESTADOS_REQUERIMIENTO,
  NOMBRE_CAMPO,
  NOMBRE_ESTADO_ETAPA,
  NOMBRE_ESTADO_REQ,
  NOMBRE_PRIORIDAD,
  PRIORIDADES,
  resumirMesa,
  valorCambio,
  type Cambio,
  type EstadoRequerimiento,
  type Etapa,
  type Requerimiento,
} from "@/lib/erp/mesa";
import { fechaChile, hoyChile } from "@/lib/erp/pipeline";
import type { DetalleEncargo, Persona } from "@/lib/erp/tipos";
import { Campo, claseInput } from "../../../_componentes/Campos";
import { BotonResultado, FormResultado } from "../../../_componentes/FormResultado";
import {
  agregarCondicion,
  archivarRequerimiento,
  borrarCondicion,
  cambiarEtapa,
  crearRequerimiento,
  guardarRequerimiento,
  importarRequerimientos,
  iniciarMesa,
} from "./acciones";
import { CasillaCondicion } from "./Casillas";

const VISTAS = [
  { id: "resumen", texto: "Resumen" },
  { id: "requerimientos", texto: "Requerimientos" },
  { id: "ruta", texto: "Hoja de ruta" },
  { id: "historial", texto: "Historial" },
] as const;
type Vista = (typeof VISTAS)[number]["id"];

export default function MesaEncargo({ params, searchParams }: PageProps<"/erp/encargos/[id]/mesa">) {
  return (
    <div className="space-y-6">
      <Suspense fallback={<Cargando />}>
        <Contenido params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const Tarjeta = ({ titulo, children, className = "" }: { titulo: string; children: React.ReactNode; className?: string }) => (
  <section className={`rounded-lg border border-borde bg-white p-5 ${className}`}>
    <h2 className="mb-3 font-serif text-xl">{titulo}</h2>
    {children}
  </section>
);

const COLOR_REQ: Record<EstadoRequerimiento, string> = {
  pendiente_solicitar: "bg-borde text-tinta",
  solicitado: "bg-financiable/15 text-financiable",
  recibido: "bg-financiable/25 text-financiable",
  en_revision: "bg-financiable/25 text-financiable",
  observado: "bg-alerta/15 text-alerta",
  validado: "bg-operable/15 text-operable",
};
const Insignia = ({ clase, children }: { clase: string; children: React.ReactNode }) => (
  <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${clase}`}>{children}</span>
);

type Busqueda = Record<string, string | string[] | undefined>;
const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Contenido({ params, searchParams }: { params: PageProps<"/erp/encargos/[id]/mesa">["params"]; searchParams: Promise<Busqueda> }) {
  const yo = await exigirEquipo();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const busqueda = await searchParams;
  const vista: Vista = VISTAS.some((v) => v.id === uno(busqueda.vista)) ? (uno(busqueda.vista) as Vista) : "resumen";

  const mesa = almacenMesa();
  const [e, etapas, requerimientos, equipo] = await Promise.all([almacenEncargos().obtener(id), mesa.etapas(id), mesa.requerimientos(id), almacenErp().equipo()]);
  if (!e) notFound();
  const hoy = hoyChile();
  const base = `/erp/encargos/${id}/mesa`;

  return (
    <>
      <div>
        <p className="text-sm">
          <Link href={`/erp/encargos/${id}`} className="text-tinta-suave hover:underline">
            ← {e.nombre}
          </Link>
          {" · "}
          <Link href={`/erp/empresas/${e.empresaId}`} className="underline">
            {e.empresa}
          </Link>
        </p>
        <h1 className="font-serif text-3xl">Mesa de trabajo</h1>
        <p className="mt-1 max-w-3xl text-sm text-tinta-suave">
          Hoja de ruta del mandato y requerimientos de información. Guarda enlaces a los documentos, nunca los archivos. Todo cambio queda en el historial.
        </p>
      </div>

      {etapas.length === 0 ? (
        <Tarjeta titulo="Iniciar la mesa">
          <p className="mb-3 text-sm">
            Crea las 7 etapas de un levantamiento de capital (de Formalización a Cierre), cada una con sus condiciones de avance. Después puedes cambiar las condiciones y
            cargar los requerimientos.
          </p>
          <BotonResultado accion={iniciarMesa.bind(null, id)}>Iniciar con la plantilla de levantamiento de capital</BotonResultado>
        </Tarjeta>
      ) : (
        <>
          <nav aria-label="Mesa" className="flex flex-wrap gap-2 border-b border-borde pb-2 text-sm">
            {VISTAS.map((v) => (
              <Link
                key={v.id}
                href={v.id === "resumen" ? base : `${base}?vista=${v.id}`}
                aria-current={vista === v.id ? "page" : undefined}
                className={`rounded-md px-3 py-1 ${vista === v.id ? "bg-tinta text-white" : "hover:bg-borde/60"}`}
              >
                {v.texto}
              </Link>
            ))}
          </nav>
          {vista === "resumen" && <Resumen e={e} etapas={etapas} requerimientos={requerimientos} hoy={hoy} base={base} />}
          {vista === "requerimientos" && <Requerimientos encargoId={id} etapas={etapas} requerimientos={requerimientos} equipo={equipo} busqueda={busqueda} hoy={hoy} base={base} />}
          {vista === "ruta" && <Ruta encargoId={id} etapas={etapas} yo={yo} />}
          {vista === "historial" && <Historial encargoId={id} etapas={etapas} requerimientos={requerimientos} />}
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Resumen (dashboard)
// ---------------------------------------------------------------------------
function Resumen({ e, etapas, requerimientos, hoy, base }: { e: DetalleEncargo; etapas: Etapa[]; requerimientos: Requerimiento[]; hoy: string; base: string }) {
  const r = resumirMesa(etapas, requerimientos, hoy);
  const hitos = e.hitos.filter((h) => !h.hechoAt).sort((a, b) => (a.fecha ?? "9999").localeCompare(b.fecha ?? "9999")).slice(0, 5);
  const actual = r.etapaActual;
  const pendientesActual = actual ? actual.condiciones.filter((c) => !c.cumplidaAt) : [];
  return (
    <div className="space-y-4">
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { t: "Etapa actual", v: actual ? `${actual.numero} · ${actual.nombre}` : "Todas cerradas", alerta: false },
          { t: "Avance por resultados", v: `${r.avance} %`, alerta: false },
          { t: "Requerimientos validados", v: `${r.validados} de ${r.requerimientos}`, alerta: false },
          { t: "Vencidos del cliente", v: String(r.vencidos.length), alerta: r.vencidos.length > 0 },
        ].map((k) => (
          <div key={k.t} className="rounded-lg border border-borde bg-white p-3 sm:p-4">
            <p className="text-xs text-tinta-suave">{k.t}</p>
            <p className={`font-serif text-lg sm:text-2xl ${k.alerta ? "text-alerta" : ""}`}>{k.v}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta titulo={actual ? `Para cerrar la etapa ${actual.numero}` : "Hoja de ruta"}>
          {!actual && <p className="text-sm text-tinta-suave">Todas las etapas están cerradas.</p>}
          {actual && pendientesActual.length === 0 && <p className="text-sm">Todas las condiciones están cumplidas. Falta que un administrador cierre la etapa.</p>}
          <ul className="space-y-1 text-sm">
            {pendientesActual.map((c) => (
              <li key={c.id}>○ {c.texto}</li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-tinta-suave">
            {r.etapasCerradas} de {r.etapasTotal} etapas cerradas · {r.condicionesCumplidas} de {r.condicionesTotal} condiciones cumplidas ·{" "}
            <Link href={`${base}?vista=ruta`} className="underline">
              Ver hoja de ruta
            </Link>
          </p>
        </Tarjeta>

        <Tarjeta titulo="Requerimientos por estado">
          <ul className="space-y-1.5 text-sm">
            {ESTADOS_REQUERIMIENTO.map((s) => (
              <li key={s} className="flex items-center justify-between gap-3">
                <Link href={`${base}?vista=requerimientos&estado=${s}`} className="hover:underline">
                  <Insignia clase={COLOR_REQ[s]}>{NOMBRE_ESTADO_REQ[s]}</Insignia>
                </Link>
                <span className="font-medium">{r.porEstado[s]}</span>
              </li>
            ))}
          </ul>
        </Tarjeta>

        <Tarjeta titulo="Vencidos del cliente">
          {r.vencidos.length === 0 ? (
            <p className="text-sm text-tinta-suave">Nada vencido.</p>
          ) : (
            <ListaCorta lista={r.vencidos.slice(0, 8)} detalle={(q) => `comprometido ${fechaChile(q.comprometidoEl!)}${q.proveedor ? ` · ${q.proveedor}` : ""}`} base={base} />
          )}
        </Tarjeta>

        <Tarjeta titulo="Por revisar del equipo">
          {r.porRevisar.length === 0 ? (
            <p className="text-sm text-tinta-suave">Nada esperando revisión.</p>
          ) : (
            <ListaCorta lista={r.porRevisar.slice(0, 8)} detalle={(q) => q.analista?.nombre ?? "Sin analista"} base={base} />
          )}
        </Tarjeta>

        <Tarjeta titulo="Responsables">
          {r.porAnalista.length === 0 ? (
            <p className="text-sm text-tinta-suave">Todavía no hay requerimientos.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wider text-tinta-suave">
                <tr>
                  <th className="py-1 pr-3">Analista</th>
                  <th className="py-1 pr-3 text-right">Abiertos</th>
                  <th className="py-1 text-right">Validados</th>
                </tr>
              </thead>
              <tbody>
                {r.porAnalista.map((a) => (
                  <tr key={a.persona?.id ?? "nadie"} className="border-t border-borde">
                    <td className="py-1 pr-3">{a.persona?.nombre ?? "Sin asignar"}</td>
                    <td className="py-1 pr-3 text-right">{a.abiertos}</td>
                    <td className="py-1 text-right">{a.validados}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Tarjeta>

        <Tarjeta titulo="Próximos hitos">
          {hitos.length === 0 ? (
            <p className="text-sm text-tinta-suave">
              Sin hitos pendientes.{" "}
              <Link href={`/erp/encargos/${e.id}`} className="underline">
                Agregar en el encargo
              </Link>
            </p>
          ) : (
            <ul className="space-y-1 text-sm">
              {hitos.map((h) => (
                <li key={h.id} className={h.fecha && h.fecha < hoy ? "text-alerta" : ""}>
                  {h.nombre}
                  {h.fecha && <span className="text-tinta-suave"> · {fechaChile(h.fecha)}</span>}
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
      </div>
    </div>
  );
}

function ListaCorta({ lista, detalle, base }: { lista: Requerimiento[]; detalle: (r: Requerimiento) => string; base: string }) {
  return (
    <ul className="space-y-1.5 text-sm">
      {lista.map((q) => (
        <li key={q.id}>
          <Link href={`${base}?vista=requerimientos&q=${encodeURIComponent(q.codigo)}#${q.codigo}`} className="font-medium underline">
            {q.codigo}
          </Link>{" "}
          {q.descripcion}
          <span className="block text-xs text-tinta-suave">{detalle(q)}</span>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Requerimientos y Data Room
// ---------------------------------------------------------------------------
function Requerimientos({
  encargoId,
  etapas,
  requerimientos,
  equipo,
  busqueda,
  hoy,
  base,
}: {
  encargoId: string;
  etapas: Etapa[];
  requerimientos: Requerimiento[];
  equipo: Persona[];
  busqueda: Busqueda;
  hoy: string;
  base: string;
}) {
  const f = { categoria: uno(busqueda.categoria), estado: uno(busqueda.estado), q: uno(busqueda.q).trim(), vencidos: uno(busqueda.vencidos) === "1", archivados: uno(busqueda.archivados) === "1" };
  const q = f.q.toLowerCase();
  const lista = requerimientos.filter(
    (r) =>
      r.archivado === f.archivados &&
      (!f.categoria || r.categoria === f.categoria) &&
      (!f.estado || r.estado === f.estado) &&
      (!f.vencidos || (r.comprometidoEl !== null && r.comprometidoEl < hoy && r.estado !== "validado")) &&
      (!q || [r.codigo, r.descripcion, r.finalidad, r.proveedor, r.observaciones].some((t) => t?.toLowerCase().includes(q))),
  );

  return (
    <div className="grid items-start gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <form method="get" action={base} className="grid gap-2 rounded-lg border border-borde bg-white p-4 sm:grid-cols-4">
          <input type="hidden" name="vista" value="requerimientos" />
          <input name="q" defaultValue={f.q} placeholder="Buscar código o texto" aria-label="Buscar" className={`${claseInput} sm:col-span-2`} />
          <select name="categoria" defaultValue={f.categoria} aria-label="Categoría" className={claseInput}>
            <option value="">Todas las categorías</option>
            {CATEGORIAS_REQUERIMIENTO.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
          <select name="estado" defaultValue={f.estado} aria-label="Estado" className={claseInput}>
            <option value="">Todos los estados</option>
            {ESTADOS_REQUERIMIENTO.map((s) => (
              <option key={s} value={s}>
                {NOMBRE_ESTADO_REQ[s]}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="vencidos" value="1" defaultChecked={f.vencidos} /> Solo vencidos
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="archivados" value="1" defaultChecked={f.archivados} /> Archivados
          </label>
          <div className="flex gap-3 sm:col-span-2 sm:justify-end">
            <Link href={`${base}?vista=requerimientos`} className="self-center text-sm underline">
              Limpiar
            </Link>
            <button className="rounded-md bg-tinta px-4 py-1.5 text-sm font-medium text-white">Filtrar</button>
          </div>
        </form>

        <p className="text-sm text-tinta-suave">
          {lista.length} de {requerimientos.filter((r) => r.archivado === f.archivados).length} {f.archivados ? "archivados" : "requerimientos"}
        </p>

        {lista.length === 0 && (
          <p className="rounded-lg border border-borde bg-white p-8 text-center text-sm text-tinta-suave">
            {requerimientos.length ? "Nada con estos filtros." : "Todavía no hay requerimientos. Crea el primero o pégalos desde una planilla."}
          </p>
        )}

        <div className="space-y-2">
          {lista.map((r) => (
            <FichaRequerimiento key={r.id} r={r} etapas={etapas} equipo={equipo} hoy={hoy} abierta={f.q.toUpperCase() === r.codigo} encargoId={encargoId} />
          ))}
        </div>
      </div>

      <div className="space-y-4">
        <Tarjeta titulo="Nuevo requerimiento">
          <FormResultado accion={crearRequerimiento.bind(null, encargoId)} boton="Crear" className="space-y-3">
            <CamposRequerimiento etapas={etapas} equipo={equipo} />
          </FormResultado>
        </Tarjeta>
        <Tarjeta titulo="Pegar desde una planilla">
          <p className="mb-2 text-xs text-tinta-suave">
            Copia las filas de Excel o Google Sheets con estas columnas, en este orden: Categoría · Descripción · Finalidad · Prioridad · Quién entrega · Fecha comprometida.
            La categoría puede ir por nombre o por prefijo (FIN, TRI, LEG…). Quedan como pendientes de solicitar.
          </p>
          <FormResultado accion={importarRequerimientos.bind(null, encargoId)} boton="Cargar" className="space-y-2">
            <textarea name="planilla" rows={6} required aria-label="Filas de la planilla" className={`${claseInput} font-mono text-xs`} />
          </FormResultado>
        </Tarjeta>
      </div>
    </div>
  );
}

function CamposRequerimiento({ r, etapas, equipo }: { r?: Requerimiento; etapas: Etapa[]; equipo: Persona[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Campo etiqueta="Categoría" className="sm:col-span-2">
        <select name="categoria" defaultValue={r?.categoria ?? "contable_financiera"} className={claseInput}>
          {CATEGORIAS_REQUERIMIENTO.map((c) => (
            <option key={c.id} value={c.id}>
              {c.prefijo} · {c.nombre}
            </option>
          ))}
        </select>
      </Campo>
      <Campo etiqueta="Información requerida" className="sm:col-span-2">
        <textarea name="descripcion" required maxLength={1000} rows={2} defaultValue={r?.descripcion} className={claseInput} />
      </Campo>
      <Campo etiqueta="Para qué la necesitamos" className="sm:col-span-2">
        <textarea name="finalidad" maxLength={1000} rows={2} defaultValue={r?.finalidad ?? ""} className={claseInput} />
      </Campo>
      <Campo etiqueta="Prioridad">
        <select name="prioridad" defaultValue={r?.prioridad ?? "media"} className={claseInput}>
          {PRIORIDADES.map((p) => (
            <option key={p} value={p}>
              {NOMBRE_PRIORIDAD[p]}
            </option>
          ))}
        </select>
      </Campo>
      <Campo etiqueta="Estado">
        <select name="estado" defaultValue={r?.estado ?? "pendiente_solicitar"} className={claseInput}>
          {ESTADOS_REQUERIMIENTO.map((s) => (
            <option key={s} value={s}>
              {NOMBRE_ESTADO_REQ[s]}
            </option>
          ))}
        </select>
      </Campo>
      <Campo etiqueta="Quién la entrega (cliente)">
        <input name="proveedor" maxLength={200} defaultValue={r?.proveedor ?? ""} className={claseInput} />
      </Campo>
      <Campo etiqueta="Quién la analiza">
        <select name="analistaId" defaultValue={r?.analista?.id ?? ""} className={claseInput}>
          <option value="">Sin asignar</option>
          {equipo.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
        </select>
      </Campo>
      <Campo etiqueta="Solicitada el">
        <input type="date" name="solicitadoEl" defaultValue={r?.solicitadoEl ?? ""} className={claseInput} />
      </Campo>
      <Campo etiqueta="Comprometida para">
        <input type="date" name="comprometidoEl" defaultValue={r?.comprometidoEl ?? ""} className={claseInput} />
      </Campo>
      <Campo etiqueta="Enlace al documento (Drive, OneDrive, SharePoint o Dropbox)" className="sm:col-span-2">
        <input name="enlace" type="url" maxLength={2000} defaultValue={r?.enlace ?? ""} placeholder="https://drive.google.com/…" className={claseInput} />
      </Campo>
      <Campo etiqueta="Etapa">
        <select name="etapaId" defaultValue={r?.etapaId ?? ""} className={claseInput}>
          <option value="">Sin etapa</option>
          {etapas.map((e) => (
            <option key={e.id} value={e.id}>
              {e.numero} · {e.nombre}
            </option>
          ))}
        </select>
      </Campo>
      <Campo etiqueta="Observaciones" className="sm:col-span-2">
        <textarea name="observaciones" maxLength={4000} rows={2} defaultValue={r?.observaciones ?? ""} className={claseInput} />
      </Campo>
    </div>
  );
}

function FichaRequerimiento({ r, etapas, equipo, hoy, abierta, encargoId }: { r: Requerimiento; etapas: Etapa[]; equipo: Persona[]; hoy: string; abierta: boolean; encargoId: string }) {
  const vencido = r.comprometidoEl !== null && r.comprometidoEl < hoy && r.estado !== "validado";
  return (
    <details id={r.codigo} open={abierta} className="rounded-lg border border-borde bg-white">
      <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm">
        <span className="font-mono text-xs font-semibold">{r.codigo}</span>
        <span className="min-w-0 flex-1">{r.descripcion}</span>
        <Insignia clase={COLOR_REQ[r.estado]}>{NOMBRE_ESTADO_REQ[r.estado]}</Insignia>
        {r.prioridad === "alta" && <Insignia clase="bg-alerta/10 text-alerta">Alta</Insignia>}
        {r.comprometidoEl && <span className={`text-xs ${vencido ? "font-medium text-alerta" : "text-tinta-suave"}`}>{fechaChile(r.comprometidoEl)}</span>}
        {r.enlace && (
          <a href={r.enlace} target="_blank" rel="noopener noreferrer" className="text-xs underline">
            Documento
          </a>
        )}
      </summary>
      <div className="space-y-4 border-t border-borde px-4 py-4">
        <p className="text-xs text-tinta-suave">
          {categoria(r.categoria)?.nombre ?? r.categoria}
          {r.analista ? ` · analiza ${r.analista.nombre}` : ""}
          {r.proveedor ? ` · entrega ${r.proveedor}` : ""}
        </p>
        <FormResultado accion={guardarRequerimiento.bind(null, r.id)} boton="Guardar">
          <CamposRequerimiento r={r} etapas={etapas} equipo={equipo} />
        </FormResultado>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Suspense fallback={<p className="text-xs text-tinta-suave">Cargando historial…</p>}>
            <HistorialFila encargoId={encargoId} filaId={r.id} />
          </Suspense>
          <BotonResultado accion={archivarRequerimiento.bind(null, r.id, !r.archivado)} confirmar={r.archivado ? undefined : "¿Archivarlo?"}>
            {r.archivado ? "Restaurar" : "Archivar"}
          </BotonResultado>
        </div>
      </div>
    </details>
  );
}

async function HistorialFila({ encargoId, filaId }: { encargoId: string; filaId: string }) {
  const cambios = await almacenMesa().cambios(encargoId, filaId, 20);
  return (
    <ul className="space-y-0.5 text-xs text-tinta-suave">
      {cambios.map((c) => (
        <li key={c.id}>{fraseCambio(c)}</li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Hoja de ruta
// ---------------------------------------------------------------------------
function Ruta({ encargoId, etapas, yo }: { encargoId: string; etapas: Etapa[]; yo: Integrante }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-tinta-suave">
        Una etapa no avanza por plazo: se cierra cuando todas sus condiciones están cumplidas y un administrador lo aprueba.
      </p>
      {etapas.map((e) => {
        const pendientes = e.condiciones.filter((c) => !c.cumplidaAt).length;
        const cerrada = e.estado === "cerrada";
        return (
          <section key={e.id} className={`rounded-lg border bg-white p-5 ${e.estado === "en_curso" ? "border-tinta" : "border-borde"}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-serif text-xl">
                Etapa {e.numero} · {e.nombre}
              </h2>
              <Insignia clase={cerrada ? "bg-operable/15 text-operable" : e.estado === "en_curso" ? "bg-financiable/15 text-financiable" : "bg-borde text-tinta"}>
                {NOMBRE_ESTADO_ETAPA[e.estado]}
              </Insignia>
            </div>
            {e.objetivo && <p className="mt-1 text-sm text-tinta-suave">{e.objetivo}</p>}
            {cerrada && e.cerradaAt && (
              <p className="mt-1 text-xs text-operable">
                Cerrada {e.cerradaPor ? `por ${e.cerradaPor.nombre} ` : ""}el {fechaChile(e.cerradaAt.slice(0, 10))}
              </p>
            )}

            <ul className="mt-3 space-y-1.5">
              {e.condiciones.map((c) => (
                <li key={c.id} className="flex flex-wrap items-start gap-2 text-sm">
                  <CasillaCondicion id={c.id} cumplida={Boolean(c.cumplidaAt)} texto={c.texto} bloqueada={cerrada} />
                  <span className={`min-w-0 flex-1 ${c.cumplidaAt ? "text-tinta-suave line-through" : ""}`}>
                    {c.texto}
                    {c.cumplidaAt && c.cumplidaPor && <span className="ml-1 text-xs no-underline">({c.cumplidaPor.nombre})</span>}
                  </span>
                  {!cerrada && (
                    <BotonResultado accion={borrarCondicion.bind(null, c.id)} confirmar="¿Borrar la condición?" peligro>
                      Borrar
                    </BotonResultado>
                  )}
                </li>
              ))}
            </ul>

            {!cerrada && (
              <details className="mt-3">
                <summary className="cursor-pointer text-sm underline">Agregar condición</summary>
                <FormResultado accion={agregarCondicion.bind(null, encargoId, e.id)} boton="Agregar" className="mt-2">
                  <input name="texto" required maxLength={500} aria-label="Condición" className={claseInput} placeholder="Por ejemplo: balance 2025 validado" />
                </FormResultado>
              </details>
            )}

            <details className="mt-3">
              <summary className="cursor-pointer text-sm underline">{cerrada ? "Reabrir o cambiar fechas" : "Estado y fechas"}</summary>
              <FormResultado accion={cambiarEtapa.bind(null, e.id)} boton="Guardar" className="mt-2 grid gap-2 sm:grid-cols-3">
                <input type="hidden" name="estadoAnterior" value={e.estado} />
                <Campo etiqueta="Estado">
                  <select name="estado" defaultValue={e.estado} className={claseInput}>
                    <option value="pendiente">Pendiente</option>
                    <option value="en_curso">En curso</option>
                    {(cerrada || (yo.rol === "admin" && pendientes === 0)) && <option value="cerrada">Cerrada</option>}
                  </select>
                </Campo>
                <Campo etiqueta="Inicio">
                  <input type="date" name="inicio" defaultValue={e.inicio ?? ""} className={claseInput} />
                </Campo>
                <Campo etiqueta="Fin">
                  <input type="date" name="fin" defaultValue={e.fin ?? ""} className={claseInput} />
                </Campo>
              </FormResultado>
              {!cerrada && (
                <p className="mt-1 text-xs text-tinta-suave">
                  {pendientes > 0
                    ? `Para cerrarla faltan ${pendientes} ${pendientes === 1 ? "condición" : "condiciones"}.`
                    : yo.rol === "admin"
                      ? "Puedes cerrarla eligiendo Cerrada."
                      : "Lista para que un administrador la cierre."}
                </p>
              )}
            </details>
          </section>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Historial
// ---------------------------------------------------------------------------
async function Historial({ encargoId, etapas, requerimientos }: { encargoId: string; etapas: Etapa[]; requerimientos: Requerimiento[] }) {
  const cambios = await almacenMesa().cambios(encargoId, undefined, 300);
  const nombres = new Map<string, string>();
  for (const r of requerimientos) nombres.set(r.id, r.codigo);
  for (const e of etapas) {
    nombres.set(e.id, `Etapa ${e.numero}`);
    for (const c of e.condiciones) nombres.set(c.id, `Condición "${c.texto.length > 50 ? `${c.texto.slice(0, 50)}…` : c.texto}"`);
  }
  return (
    <Tarjeta titulo="Historial de cambios">
      {cambios.length === 0 ? (
        <p className="text-sm text-tinta-suave">Sin cambios todavía.</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {cambios.map((c) => (
            <li key={c.id}>
              <span className="font-medium">{nombres.get(c.filaId) ?? (c.tabla === "mesa_condiciones" ? "Una condición" : "Un registro")}</span>: {fraseCambio(c)}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-tinta-suave">Lo escribe la base de datos con cada cambio; nadie puede editarlo ni borrarlo.</p>
    </Tarjeta>
  );
}

function fraseCambio(c: Cambio): string {
  const quien = c.persona?.nombre ?? "Alguien";
  const cuando = new Date(c.at).toLocaleString("es-CL", { timeZone: "America/Santiago", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  if (c.campo === "creado") return `${quien} lo creó, ${cuando}`;
  if (c.campo === "borrado") return `${quien} lo borró, ${cuando}`;
  if (c.campo === "cumplida_at") return `${quien} lo marcó ${c.despues ? "cumplido" : "pendiente"}, ${cuando}`;
  if (c.campo === "cerrada_at") return `${c.despues ? "Se cerró" : "Se reabrió"}, ${cuando}`;
  const campo = NOMBRE_CAMPO[c.campo] ?? c.campo;
  if (c.campo === "analista_id" || c.campo === "etapa_id") return `${quien} cambió ${campo}, ${cuando}`;
  return `${quien} cambió ${campo} de ${valorCambio(c.campo, c.antes)} a ${valorCambio(c.campo, c.despues)}, ${cuando}`;
}
