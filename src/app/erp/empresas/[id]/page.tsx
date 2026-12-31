import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { NOMBRE_ESTADO, type EstadoComercial } from "@/lib/datos/tipos";
import { almacenEncargos, almacenErp, almacenPropuestas } from "@/lib/erp/datos";
import { estadoVisible, NOMBRE_ESTADO_PROPUESTA, totalesPropuesta } from "@/lib/erp/propuestas";
import { nombreDesafio } from "@/lib/erp/solicitud";
import { servicioPorId } from "@/lib/servicios/catalogo";
import { COLOR_ESTADO } from "../../_componentes/estilos";
import { fechaHoraChile, formatoUf, hoyChile } from "@/lib/erp/pipeline";
import { NOMBRE_INTERACCION, TIPOS_INTERACCION, type Actividad, type TipoInteraccion } from "@/lib/erp/tipos";
import {
  borrarContacto,
  crearCita,
  crearTarea,
  guardarContacto,
  guardarDatosComerciales,
  guardarNotasErp,
  registrarInteraccion,
} from "../../acciones";
import { Campo, CamposCita, CamposTarea, claseInput, FilaCita, ListaTareas, SelectorPersona, SelectorServicio } from "../../_componentes/Campos";
import { ServiciosEmpresa } from "../../servicios/ServiciosEmpresa";
import { FormAccion, SelectorEstadoErp } from "../../_componentes/Formularios";

export default function FichaEmpresa({ params }: PageProps<"/erp/empresas/[id]">) {
  return (
    <div className="space-y-6">
      <Link href="/erp" className="text-sm text-tinta-suave hover:underline">
        ← Pipeline
      </Link>
      <Suspense fallback={<Cargando />}>
        <Contenido params={params} />
      </Suspense>
    </div>
  );
}

function textoActividad(a: Actividad): string {
  const d = (a.detalle ?? {}) as { de?: EstadoComercial; a?: EstadoComercial; texto?: string; origen?: string; numero?: number; nombre?: string; motivo?: string };
  if (a.tipo === "propuesta_aceptada") return `Aceptó en línea la propuesta N° ${d.numero}${d.nombre ? ` (${d.nombre})` : ""}`;
  if (a.tipo === "propuesta_rechazada") return `Rechazó en línea la propuesta N° ${d.numero}${d.motivo ? `: ${d.motivo}` : ""}`;
  if (a.tipo === "estado" && d.a) return `Cambió de etapa: ${NOMBRE_ESTADO[d.de!] ?? d.de} → ${NOMBRE_ESTADO[d.a]}`;
  if (a.tipo === "diagnostico") return "Completó un diagnóstico en línea";
  if (a.tipo === "solicitud_web") {
    const w = (a.detalle ?? {}) as { nombre?: string; desafio?: string; mensaje?: string | null };
    return `Pidió una conversación desde la web (${w.nombre ?? ""}): ${nombreDesafio(w.desafio)}${w.mensaje ? `. «${w.mensaje}»` : ""}`;
  }
  if (a.tipo === "solicitud_servicio") {
    const s = (a.detalle as { servicio?: string } | null)?.servicio ?? "";
    return `Solicitó un servicio desde su portada: ${servicioPorId(s)?.nombre ?? s}`;
  }
  if (a.tipo === "cuenta_gratis") {
    const c = (a.detalle ?? {}) as { nombre?: string; resumen?: string; parecida?: string | null };
    return `Creó una cuenta gratuita (${c.nombre ?? ""}). ${c.resumen ?? ""}${c.parecida ? " Su correo ya figuraba en otra empresa del ERP." : ""}`;
  }
  if (a.tipo === "creada") return `Empresa creada a mano${d.origen ? ` (origen: ${d.origen})` : ""}`;
  if ((TIPOS_INTERACCION as readonly string[]).includes(a.tipo)) return `${NOMBRE_INTERACCION[a.tipo as TipoInteraccion]}: ${d.texto ?? ""}`;
  return a.tipo;
}

const Tarjeta = ({ titulo, children, className = "" }: { titulo: string; children: React.ReactNode; className?: string }) => (
  <section className={`rounded-lg border border-borde bg-white p-5 ${className}`}>
    <h2 className="mb-3 font-serif text-xl">{titulo}</h2>
    {children}
  </section>
);

async function Contenido({ params }: { params: PageProps<"/erp/empresas/[id]">["params"] }) {
  const yo = await exigirEquipo();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const almacen = almacenErp();
  const [f, equipo, propuestas, encargos] = await Promise.all([
    almacen.ficha(id),
    almacen.equipo(),
    almacenPropuestas().listar({ empresaId: id }),
    almacenEncargos().listar({ empresaId: id }),
  ]);
  if (!f) notFound();
  const ahora = new Date().toISOString();
  const proximas = f.citas.filter((c) => c.inicio >= ahora).reverse();
  const pasadas = f.citas.filter((c) => c.inicio < ahora);

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl">{f.nombre}</h1>
          <p className="text-sm text-tinta-suave">
            {[f.rubro, f.rut && `RUT ${f.rut}`, f.origen && `Origen: ${f.origen}`].filter(Boolean).join(" · ") || "Sin datos de la empresa"}
          </p>
          <p className="mt-1 flex flex-wrap gap-3 text-sm">
            {f.tieneDiagnostico && (
              <Link href={`/panel/prospectos/${f.empresaId}`} className="underline">
                Ver diagnóstico{f.puntajeMenor !== null ? ` (menor puntaje ${f.puntajeMenor})` : ""}
              </Link>
            )}
            <Link href={`/erp/empresas/${f.empresaId}/espacio`} className="underline">
              Espacio del cliente
            </Link>
            {f.tieneTablero && (
              <Link href={`/tablero/${f.empresaId}`} className="underline">
                Tablero de Margen y Caja
              </Link>
            )}
            {f.salas.map((s) => (
              <Link key={s.id} href={`/sala/${s.id}`} className="underline">
                Sala: {s.nombre}
              </Link>
            ))}
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <span className="text-tinta-suave">Etapa</span>
          <SelectorEstadoErp key={f.estado} empresaId={f.empresaId} estado={f.estado} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Tarjeta titulo="Próximos pasos">
            <ListaTareas tareas={f.tareas} conEmpresa={false} mostrarHechas />
            <details className="mt-4">
              <summary className="cursor-pointer text-sm underline">Nueva tarea</summary>
              <FormAccion accion={crearTarea} boton="Crear tarea" limpiar className="mt-3">
                <CamposTarea equipo={equipo} yo={yo.id} empresaId={f.empresaId} />
              </FormAccion>
            </details>
          </Tarjeta>

          <Tarjeta titulo="Propuestas">
            {propuestas.length === 0 && <p className="text-sm text-tinta-suave">Sin propuestas.</p>}
            <ul className="divide-y divide-borde text-sm">
              {propuestas.map((p) => {
                const e = estadoVisible(p, hoyChile());
                const t = totalesPropuesta(p.items);
                return (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <Link href={`/erp/propuestas/${p.id}`} className="hover:underline">
                      N° {p.numero} · {p.titulo}
                    </Link>
                    <span className="flex items-center gap-2 text-xs">
                      {formatoUf(t.contratoUf)}
                      {t.exitoPct.length > 0 && ` + ${t.exitoPct.join(" + ")}% éxito`}
                      <span className={`rounded px-2 py-0.5 font-medium ${COLOR_ESTADO[e]}`}>{NOMBRE_ESTADO_PROPUESTA[e]}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <Link href={`/erp/propuestas/nueva?empresa=${f.empresaId}`} className="mt-3 inline-block text-sm underline">
              Nueva propuesta
            </Link>
          </Tarjeta>

          {encargos.length > 0 && (
            <Tarjeta titulo="Encargos">
              <ul className="divide-y divide-borde text-sm">
                {encargos.map((e) => (
                  <li key={e.id} className="flex justify-between gap-2 py-2">
                    <Link href={`/erp/encargos/${e.id}`} className="hover:underline">
                      {e.nombre}
                    </Link>
                    <span className="text-xs text-tinta-suave">
                      {e.horasRegistradas.toLocaleString("es-CL")} h · {e.estado}
                    </span>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          )}

          <Tarjeta titulo="Reuniones">
            {f.citas.length === 0 && <p className="text-sm text-tinta-suave">Sin reuniones agendadas.</p>}
            <ul className="divide-y divide-borde">
              {[...proximas, ...pasadas].map((c) => (
                <FilaCita key={c.id} c={c} conEmpresa={false} pasada={c.inicio < ahora} />
              ))}
            </ul>
            <details className="mt-4">
              <summary className="cursor-pointer text-sm underline">Agendar reunión</summary>
              <FormAccion accion={crearCita} boton="Agendar" limpiar className="mt-3">
                <CamposCita empresaId={f.empresaId} />
              </FormAccion>
            </details>
          </Tarjeta>

          <Tarjeta titulo="Historial">
            <FormAccion accion={registrarInteraccion.bind(null, f.empresaId)} boton="Registrar" limpiar>
              <div className="flex flex-col gap-2 sm:flex-row">
                <select name="tipo" defaultValue="llamada" aria-label="Tipo de interacción" className="rounded-md border border-borde bg-white px-2 py-1.5 text-sm">
                  {TIPOS_INTERACCION.map((t) => (
                    <option key={t} value={t}>
                      {NOMBRE_INTERACCION[t]}
                    </option>
                  ))}
                </select>
                <textarea name="texto" rows={2} maxLength={5000} required aria-label="Qué pasó" className={claseInput} placeholder="Qué se conversó y qué quedó pendiente" />
              </div>
            </FormAccion>
            <ul className="mt-4 space-y-2 text-sm">
              {f.actividad.map((a, i) => (
                <li key={i} className="border-l-2 border-borde pl-3">
                  <p className="whitespace-pre-line">{textoActividad(a)}</p>
                  <p className="text-xs text-tinta-suave">
                    {fechaHoraChile(a.fecha)}
                    {a.autor ? ` · ${a.autor}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          </Tarjeta>
        </div>

        <div className="space-y-4">
          <Tarjeta titulo="Datos comerciales">
            <FormAccion accion={guardarDatosComerciales.bind(null, f.empresaId)} boton="Guardar">
              <div className="space-y-3">
                <Campo etiqueta="Nombre">
                  <input name="nombre" required maxLength={200} defaultValue={f.nombre} className={claseInput} />
                </Campo>
                <Campo etiqueta="Responsable">
                  <SelectorPersona nombre="responsableId" equipo={equipo} valor={f.responsable?.id} />
                </Campo>
                <Campo etiqueta="Servicio de interés">
                  <SelectorServicio valor={f.servicioInteres} />
                </Campo>
                <Campo etiqueta="Valor estimado (UF)">
                  <input name="valorEstimadoUf" inputMode="decimal" defaultValue={f.valorEstimadoUf ?? ""} className={claseInput} />
                </Campo>
                <div className="grid grid-cols-2 gap-3">
                  <Campo etiqueta="RUT">
                    <input name="rut" maxLength={20} defaultValue={f.rut ?? ""} className={claseInput} />
                  </Campo>
                  <Campo etiqueta="Rubro">
                    <input name="rubro" maxLength={100} defaultValue={f.rubro ?? ""} className={claseInput} />
                  </Campo>
                </div>
                <Campo etiqueta="Origen">
                  <input name="origen" maxLength={100} defaultValue={f.origen ?? ""} className={claseInput} />
                </Campo>
                <Campo etiqueta="Motivo de descarte (si se perdió)">
                  <input name="motivoDescarte" maxLength={500} defaultValue={f.motivoDescarte ?? ""} className={claseInput} />
                </Campo>
              </div>
            </FormAccion>
          </Tarjeta>

          <Tarjeta titulo="Servicios">
            <ServiciosEmpresa empresaId={f.empresaId} />
          </Tarjeta>

          <Tarjeta titulo="Contactos">
            <ul className="space-y-3 text-sm">
              {f.contactos.map((c) => (
                <li key={c.id}>
                  <p className="font-medium">{c.nombre}</p>
                  {c.cargo && <p className="text-xs text-tinta-suave">{c.cargo}</p>}
                  <p className="text-xs">
                    <a href={`mailto:${c.correo}`} className="underline">
                      {c.correo}
                    </a>
                    {c.telefono ? ` · ${c.telefono}` : ""}
                  </p>
                  <details className="mt-1">
                    <summary className="cursor-pointer text-xs text-tinta-suave underline">Editar</summary>
                    <FormAccion accion={guardarContacto.bind(null, f.empresaId)} boton="Guardar" className="mt-2">
                      <CamposContacto c={c} />
                    </FormAccion>
                    <form action={borrarContacto.bind(null, c.id)} className="mt-2">
                      <button className="text-xs text-tinta-suave hover:text-alerta">Borrar contacto</button>
                    </form>
                  </details>
                </li>
              ))}
            </ul>
            <details className="mt-4">
              <summary className="cursor-pointer text-sm underline">Agregar contacto</summary>
              <FormAccion accion={guardarContacto.bind(null, f.empresaId)} boton="Agregar" limpiar className="mt-2">
                <CamposContacto />
              </FormAccion>
            </details>
          </Tarjeta>

          <Tarjeta titulo="Notas">
            <form action={guardarNotasErp.bind(null, f.empresaId)} className="space-y-2">
              <textarea name="notas" rows={5} maxLength={5000} defaultValue={f.notas ?? ""} aria-label="Notas" className={claseInput} />
              <button className="rounded-md bg-tinta px-4 py-1.5 text-sm text-white">Guardar notas</button>
            </form>
          </Tarjeta>
        </div>
      </div>
    </>
  );
}

function CamposContacto({ c }: { c?: { id: string; nombre: string; correo: string; telefono: string | null; cargo: string | null } }) {
  return (
    <div className="space-y-2">
      <input type="hidden" name="id" value={c?.id ?? ""} />
      <input name="nombre" required maxLength={200} defaultValue={c?.nombre} placeholder="Nombre" aria-label="Nombre" className={claseInput} />
      <input name="correo" type="email" required defaultValue={c?.correo} placeholder="Correo" aria-label="Correo" className={claseInput} />
      <input name="telefono" maxLength={40} defaultValue={c?.telefono ?? ""} placeholder="Teléfono" aria-label="Teléfono" className={claseInput} />
      <input name="cargo" maxLength={100} defaultValue={c?.cargo ?? ""} placeholder="Cargo" aria-label="Cargo" className={claseInput} />
    </div>
  );
}
