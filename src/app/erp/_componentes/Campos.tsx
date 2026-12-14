import Link from "next/link";
import { agruparTareas, fechaChile, fechaHoraChile, hoyChile, NOMBRE_PLAZO, type Plazo } from "@/lib/erp/pipeline";
import { NOMBRE_TIPO_TAREA, SERVICIOS, TIPOS_TAREA, type Cita, type Persona, type Tarea } from "@/lib/erp/tipos";
import { borrarCita, borrarTarea, cerrarCita } from "../acciones";
import { CasillaTarea } from "./Formularios";

export const claseInput = "w-full rounded-md border border-borde bg-white px-3 py-1.5 text-sm";

export function Campo({ etiqueta, children, className = "" }: { etiqueta: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block text-sm ${className}`}>
      <span className="mb-1 block text-xs text-tinta-suave">{etiqueta}</span>
      {children}
    </label>
  );
}

export function SelectorPersona({ nombre, equipo, valor }: { nombre: string; equipo: Persona[]; valor?: string | null }) {
  return (
    <select name={nombre} defaultValue={valor ?? ""} className={claseInput}>
      <option value="">Sin asignar</option>
      {equipo.map((p) => (
        <option key={p.id} value={p.id}>
          {p.nombre}
        </option>
      ))}
    </select>
  );
}

export function SelectorServicio({ valor }: { valor?: string | null }) {
  return (
    <select name="servicioInteres" defaultValue={valor ?? ""} className={claseInput}>
      <option value="">Por definir</option>
      {SERVICIOS.map((s) => (
        <option key={s.id} value={s.id}>
          {s.nombre}
        </option>
      ))}
    </select>
  );
}

export function SelectorEmpresa({ empresas }: { empresas: { id: string; nombre: string }[] }) {
  return (
    <select name="empresaId" defaultValue="" className={claseInput}>
      <option value="">Sin empresa</option>
      {empresas.map((e) => (
        <option key={e.id} value={e.id}>
          {e.nombre}
        </option>
      ))}
    </select>
  );
}

/** Campos de una tarea nueva. Si se da `empresaId`, va fija; si no, se elige de la lista. */
export function CamposTarea({
  equipo,
  yo,
  empresaId,
  empresas,
}: {
  equipo: Persona[];
  yo: string;
  empresaId?: string;
  empresas?: { id: string; nombre: string }[];
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Campo etiqueta="Qué hay que hacer" className="sm:col-span-2">
        <input name="titulo" required maxLength={300} className={claseInput} placeholder="Llamar para agendar la reunión de cierre" />
      </Campo>
      {empresaId ? <input type="hidden" name="empresaId" value={empresaId} /> : <Campo etiqueta="Empresa">{<SelectorEmpresa empresas={empresas ?? []} />}</Campo>}
      <Campo etiqueta="Tipo">
        <select name="tipo" defaultValue="seguimiento" className={claseInput}>
          {TIPOS_TAREA.map((t) => (
            <option key={t} value={t}>
              {NOMBRE_TIPO_TAREA[t]}
            </option>
          ))}
        </select>
      </Campo>
      <Campo etiqueta="Vence">
        <input type="date" name="vence" required defaultValue={hoyChile()} className={claseInput} />
      </Campo>
      <Campo etiqueta="Responsable">
        <SelectorPersona nombre="asignadoId" equipo={equipo} valor={yo} />
      </Campo>
      <Campo etiqueta="Detalle (opcional)" className="sm:col-span-2">
        <textarea name="detalle" rows={2} maxLength={2000} className={claseInput} />
      </Campo>
    </div>
  );
}

export function CamposCita({ empresaId, empresas }: { empresaId?: string; empresas?: { id: string; nombre: string }[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Campo etiqueta="Título" className="sm:col-span-2">
        <input name="titulo" required maxLength={300} className={claseInput} placeholder="Reunión de presentación del diagnóstico" />
      </Campo>
      {empresaId ? <input type="hidden" name="empresaId" value={empresaId} /> : <Campo etiqueta="Empresa">{<SelectorEmpresa empresas={empresas ?? []} />}</Campo>}
      <Campo etiqueta="Fecha y hora (Chile)">
        <input type="datetime-local" name="inicio" required className={claseInput} />
      </Campo>
      <Campo etiqueta="Duración (minutos)">
        <input type="number" name="duracionMin" defaultValue={45} min={5} max={600} className={claseInput} />
      </Campo>
      <Campo etiqueta="Lugar o enlace">
        <input name="lugar" maxLength={300} className={claseInput} placeholder="Google Meet, oficina del cliente…" />
      </Campo>
      <Campo etiqueta="Notas (opcional)" className="sm:col-span-2">
        <textarea name="notas" rows={2} maxLength={2000} className={claseInput} />
      </Campo>
    </div>
  );
}

function FilaTarea({ t, conEmpresa }: { t: Tarea; conEmpresa: boolean }) {
  return (
    <li className="flex items-start gap-3 py-2">
      <CasillaTarea tareaId={t.id} hecha={Boolean(t.hechaAt)} titulo={t.titulo} />
      <div className="min-w-0 flex-1 text-sm">
        <p className={t.hechaAt ? "text-tinta-suave line-through" : ""}>{t.titulo}</p>
        <p className="text-xs text-tinta-suave">
          {NOMBRE_TIPO_TAREA[t.tipo]} · {fechaChile(t.vence)}
          {t.asignado ? ` · ${t.asignado.nombre}` : " · Sin asignar"}
          {conEmpresa && t.empresaId && (
            <>
              {" · "}
              <Link href={`/erp/empresas/${t.empresaId}`} className="underline">
                {t.empresa}
              </Link>
            </>
          )}
        </p>
        {t.detalle && <p className="mt-0.5 text-xs text-tinta-suave">{t.detalle}</p>}
      </div>
      <form action={borrarTarea.bind(null, t.id)}>
        <button className="text-xs text-tinta-suave hover:text-alerta" aria-label={`Borrar "${t.titulo}"`}>
          Borrar
        </button>
      </form>
    </li>
  );
}

const ESTILO_PLAZO: Record<Plazo, string> = {
  vencida: "text-alerta",
  hoy: "text-acento",
  semana: "text-tinta",
  despues: "text-tinta-suave",
  hecha: "text-tinta-suave",
};

/** Tareas agrupadas por plazo: vencidas, hoy, próximos 7 días, más adelante y (opcional) hechas. */
export function ListaTareas({ tareas, conEmpresa = true, mostrarHechas = false }: { tareas: Tarea[]; conEmpresa?: boolean; mostrarHechas?: boolean }) {
  const grupos = agruparTareas(tareas, hoyChile());
  const plazos: Plazo[] = mostrarHechas ? ["vencida", "hoy", "semana", "despues", "hecha"] : ["vencida", "hoy", "semana", "despues"];
  const visibles = plazos.filter((p) => grupos[p].length);
  if (!visibles.length) return <p className="text-sm text-tinta-suave">No hay tareas pendientes.</p>;
  return (
    <div className="space-y-4">
      {visibles.map((p) => (
        <section key={p}>
          <h3 className={`text-xs font-semibold uppercase tracking-wider ${ESTILO_PLAZO[p]}`}>
            {NOMBRE_PLAZO[p]} ({grupos[p].length})
          </h3>
          <ul className="divide-y divide-borde">
            {grupos[p].map((t) => (
              <FilaTarea key={t.id} t={t} conEmpresa={conEmpresa} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const NOMBRE_ESTADO_CITA = { agendada: "Agendada", realizada: "Realizada", cancelada: "Cancelada" } as const;

export function FilaCita({ c, conEmpresa = true, pasada }: { c: Cita; conEmpresa?: boolean; pasada: boolean }) {
  return (
    <li className="py-3 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p>
          <span className="font-medium">{fechaHoraChile(c.inicio)}</span> · {c.titulo}
          {conEmpresa && c.empresaId && (
            <>
              {" · "}
              <Link href={`/erp/empresas/${c.empresaId}`} className="underline">
                {c.empresa}
              </Link>
            </>
          )}
        </p>
        <span className={`text-xs ${c.estado === "agendada" ? (pasada ? "text-alerta" : "text-acento") : "text-tinta-suave"}`}>
          {c.estado === "agendada" && pasada ? "Falta registrar el resultado" : NOMBRE_ESTADO_CITA[c.estado]}
        </span>
      </div>
      <p className="text-xs text-tinta-suave">
        {c.duracionMin} min{c.lugar ? ` · ${c.lugar}` : ""}
      </p>
      {c.notas && <p className="mt-1 text-xs text-tinta-suave">{c.notas}</p>}
      {c.resultado && <p className="mt-1 text-xs">Resultado: {c.resultado}</p>}
      {c.estado === "agendada" && (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs underline">Registrar resultado o cancelar</summary>
          <form action={cerrarCita.bind(null, c.id)} className="mt-2 space-y-2">
            <input type="hidden" name="empresaId" value={c.empresaId ?? ""} />
            <textarea name="resultado" rows={2} maxLength={2000} className={claseInput} placeholder="Qué se acordó y cuál es el próximo paso" />
            <div className="flex items-center gap-2">
              <select name="estado" defaultValue="realizada" className="rounded border border-borde bg-white px-2 py-1 text-xs">
                <option value="realizada">Realizada</option>
                <option value="cancelada">Cancelada</option>
              </select>
              <button className="rounded-md bg-tinta px-3 py-1 text-xs text-white">Guardar</button>
            </div>
          </form>
          <form action={borrarCita.bind(null, c.id)} className="mt-2">
            <button className="text-xs text-tinta-suave hover:text-alerta">Borrar la cita</button>
          </form>
        </details>
      )}
    </li>
  );
}
