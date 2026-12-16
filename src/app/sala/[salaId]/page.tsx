import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { contextoInterno, veRonda } from "@/lib/sala/acceso";
import { calcularSemaforo, formatoMonto, resumirRonda } from "@/lib/sala/calculos";
import { listarChecklist, listarInversionistas } from "@/lib/sala/datos";
import { VERSION_NDA } from "@/lib/sala/nda";
import { INSTRUMENTOS, PILARES_SALA, TIPOS_SALA } from "@/lib/sala/plantilla";
import { clienteServicio } from "@/lib/supabase/clientes";
import { cambiarEstadoSala, eliminarSala, exigirNdaVigente, guardarSala, invitarMiembro, quitarMiembro } from "../acciones";
import { BotonAccion, FormAccion, claseCampo, claseEtiqueta } from "../_componentes/Formularios";
import { EliminarSala } from "../_componentes/EliminarSala";
import { COLOR_SEMAFORO, Luz } from "../_componentes/Insignias";
import { Terminos } from "../_componentes/Terminos";

export default function Resumen({ params }: PageProps<"/sala/[salaId]">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({ params }: { params: PageProps<"/sala/[salaId]">["params"] }) {
  const { salaId } = await params;
  const ctx = await contextoInterno(salaId);
  const { sala, rol } = ctx;
  const [items, invs] = await Promise.all([listarChecklist(sala.id), veRonda(rol) ? listarInversionistas(sala.id) : Promise.resolve([])]);
  const s = calcularSemaforo(items, sala.umbralApertura);
  const ronda = resumirRonda(invs, sala.metaMonto, sala.feeExitoPct, sala.feeMinimo);
  const pendientesRevision = items.filter((i) => i.estado === "entregado").length;

  return (
    <div className="space-y-8">
      <section className="rounded-lg border border-borde bg-white p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-serif text-xl">Semáforo de preparación</h2>
          <p className="text-sm text-tinta-suave">
            {TIPOS_SALA[sala.tipo]} · {s.porcentajeTotal}% aprobado · umbral para abrir: {sala.umbralApertura}% por pilar
          </p>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {s.pilares.map((p) => (
            <div key={p.pilar} className="rounded-md border border-borde p-4">
              <div className="flex items-center justify-between">
                <span className="font-medium">{PILARES_SALA[p.pilar]}</span>
                <Luz color={p.color} />
              </div>
              <p className="mt-1 font-serif text-3xl">{p.porcentaje}%</p>
              <div className="mt-2 h-2 rounded bg-tinta/10">
                <div className="h-2 rounded" style={{ width: `${p.porcentaje}%`, backgroundColor: COLOR_SEMAFORO[p.color] }} />
              </div>
              <p className="mt-2 text-xs text-tinta-suave">
                {p.aprobados} de {p.total} aprobados{p.entregados ? ` · ${p.entregados} por revisar` : ""}
              </p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm">
          {s.listaParaAbrir ? (
            <span className="text-operable">Todos los pilares alcanzan el umbral: la carpeta está lista para abrirse a inversionistas.</span>
          ) : (
            <span className="text-tinta-suave">
              Aún no está lista para abrir. {pendientesRevision > 0 && `${pendientesRevision} ítems entregados esperan revisión de la consultora. `}
              <Link href={`/sala/${sala.id}/checklist`} className="underline">
                Ver checklist
              </Link>
            </span>
          )}
        </p>
        {rol === "equipo" && (
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-borde pt-4 text-sm">
            <span className="text-tinta-suave">Estado de la sala:</span>
            {sala.estado !== "abierta" && (
              <BotonAccion
                accion={cambiarEstadoSala.bind(null, sala.id, "abierta")}
                variante="primario"
                confirmar={s.listaParaAbrir ? "¿Abrir la sala a los inversionistas invitados?" : "Aún no alcanza el umbral. ¿Abrirla igual?"}
              >
                Abrir a inversionistas
              </BotonAccion>
            )}
            {sala.estado === "abierta" && (
              <BotonAccion accion={cambiarEstadoSala.bind(null, sala.id, "preparacion")} confirmar="Los inversionistas dejarán de ver la sala. ¿Seguir?">
                Volver a preparación
              </BotonAccion>
            )}
            {sala.estado !== "cerrada" && (
              <BotonAccion accion={cambiarEstadoSala.bind(null, sala.id, "cerrada")} variante="peligro" confirmar="Cerrar quita el acceso a todos los inversionistas. ¿Seguir?">
                Cerrar la ronda
              </BotonAccion>
            )}
          </div>
        )}
      </section>

      {veRonda(rol) && (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { t: "Meta", v: formatoMonto(ronda.meta, sala.moneda) },
            { t: "Comprometido (ofertas y cierres)", v: formatoMonto(ronda.comprometido, sala.moneda) },
            { t: "Cerrado", v: formatoMonto(ronda.cerrado, sala.moneda), s: ronda.avanceMeta !== null ? `${ronda.avanceMeta}% de la meta` : "" },
            {
              t: `Fee de éxito (${ronda.feePct}%)`,
              v: formatoMonto(ronda.fee, sala.moneda),
              s: ronda.aplicaMinimo ? "Aplica el fee mínimo" : ronda.feeMinimo !== null ? `Mínimo ${formatoMonto(ronda.feeMinimo, sala.moneda)}` : "",
            },
          ].map((k) => (
            <div key={k.t} className="rounded-lg border border-borde bg-white p-4">
              <p className="text-xs text-tinta-suave">{k.t}</p>
              <p className="font-serif text-2xl">{k.v}</p>
              {k.s && <p className="text-xs text-tinta-suave">{k.s}</p>}
            </div>
          ))}
        </section>
      )}

      {rol !== "equipo" && <Terminos terminos={sala.terminos} moneda={sala.moneda} />}

      {rol === "equipo" && (
        <>
          <section className="rounded-lg border border-borde bg-white p-5">
            <h2 className="font-serif text-xl">Datos de la ronda</h2>
            <FormAccion accion={guardarSala.bind(null, sala.id)} boton="Guardar" className="mt-4 grid gap-3 sm:grid-cols-5">
              <label className={`${claseEtiqueta} sm:col-span-2`}>
                Nombre
                <input name="nombre" defaultValue={sala.nombre} required maxLength={200} className={claseCampo} />
              </label>
              <label className={claseEtiqueta}>
                Moneda
                <select name="moneda" defaultValue={sala.moneda} className={claseCampo}>
                  <option>CLP</option>
                  <option>UF</option>
                  <option>USD</option>
                </select>
              </label>
              <label className={claseEtiqueta}>
                Meta
                <input name="meta" defaultValue={sala.metaMonto ?? ""} inputMode="decimal" className={claseCampo} />
              </label>
              <label className={claseEtiqueta}>
                Fee de éxito (%)
                <input name="fee" defaultValue={sala.feeExitoPct} inputMode="decimal" className={claseCampo} />
              </label>
              <label className={claseEtiqueta}>
                Fee mínimo (opcional)
                <input name="feeMinimo" defaultValue={sala.feeMinimo ?? ""} inputMode="decimal" className={claseCampo} />
              </label>
              <label className={claseEtiqueta}>
                Umbral para abrir (%)
                <input name="umbral" defaultValue={sala.umbralApertura} inputMode="numeric" className={claseCampo} />
              </label>
              <p className="text-xs text-tinta-suave sm:col-span-5">
                El fee mínimo va en la moneda de la sala y solo se cobra si la ronda cierra algo. Los términos de abajo los ven los
                inversionistas después de aceptar el acuerdo de confidencialidad.
              </p>
              <label className={claseEtiqueta}>
                Instrumento
                <select name="instrumento" defaultValue={sala.terminos.instrumento ?? ""} className={claseCampo}>
                  <option value="">Sin definir</option>
                  {Object.entries(INSTRUMENTOS).map(([v, t]) => (
                    <option key={v} value={v}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label className={claseEtiqueta}>
                Valorización pre-money
                <input name="valorizacionPre" defaultValue={sala.terminos.valorizacionPre ?? ""} inputMode="decimal" className={claseCampo} />
              </label>
              <label className={claseEtiqueta}>
                Tope de valorización
                <input name="tope" defaultValue={sala.terminos.tope ?? ""} inputMode="decimal" className={claseCampo} />
              </label>
              <label className={claseEtiqueta}>
                Descuento (%)
                <input name="descuento" defaultValue={sala.terminos.descuentoPct ?? ""} inputMode="decimal" className={claseCampo} />
              </label>
              <label className={claseEtiqueta}>
                Ticket mínimo
                <input name="ticketMinimo" defaultValue={sala.terminos.ticketMinimo ?? ""} inputMode="decimal" className={claseCampo} />
              </label>
            </FormAccion>
            <div className="mt-5 border-t border-borde pt-4 text-sm">
              <p>
                Acuerdo de confidencialidad de esta sala: <code className="text-xs">{sala.ndaVersion}</code>
                {sala.ndaVersion === VERSION_NDA ? " (vigente)" : ` · vigente: ${VERSION_NDA}`}
              </p>
              <p className="mt-1 text-xs text-tinta-suave">El texto es un borrador: debe revisarlo un abogado antes de invitar a inversionistas reales.</p>
              {sala.ndaVersion !== VERSION_NDA && (
                <div className="mt-2">
                  <BotonAccion accion={exigirNdaVigente.bind(null, sala.id)} confirmar="Todos los inversionistas deberán aceptarlo de nuevo antes de ver la sala. ¿Seguir?">
                    Pedir el acuerdo vigente
                  </BotonAccion>
                </div>
              )}
            </div>
          </section>
          <Suspense fallback={<Cargando />}>
            <Personas salaId={sala.id} empresaId={sala.empresaId} />
          </Suspense>
          <EliminarSala
            nombre={sala.nombre}
            accion={eliminarSala.bind(null, sala.id)}
            resumen={`carpetas, documentos y archivos, ${items.length} ítems del checklist, ${invs.length} ${invs.length === 1 ? "inversionista" : "inversionistas"} con sus accesos, preguntas y registro de actividad`}
          />
        </>
      )}
    </div>
  );
}

const NOMBRE_ROL: Record<string, string> = { dueno: "Dueño", editor: "Editor", lector: "Lector" };

/** Solo para el equipo (la página ya lo verificó): personas del cliente con acceso a la empresa. */
async function Personas({ salaId, empresaId }: { salaId: string; empresaId: string }) {
  await contextoInterno(salaId, (r) => r === "equipo");
  const svc = clienteServicio();
  const { data: miembros } = await svc.from("miembros_empresa").select("user_id, rol").eq("empresa_id", empresaId);
  const personas = await Promise.all(
    (miembros ?? []).map(async (m) => {
      const { data } = await svc.auth.admin.getUserById(m.user_id);
      return { userId: m.user_id as string, rol: m.rol as string, correo: data.user?.email ?? "—" };
    }),
  );
  return (
    <section className="rounded-lg border border-borde bg-white p-5">
      <h2 className="font-serif text-xl">Personas del cliente</h2>
      <p className="mt-1 text-sm text-tinta-suave">
        Dueño: sube documentos, avanza el checklist y ve la ronda. Editor: sube y avanza el checklist. Lector: solo mira.
      </p>
      {personas.length > 0 && (
        <ul className="mt-3 divide-y divide-borde text-sm">
          {personas.map((p) => (
            <li key={p.userId} className="flex items-center justify-between py-2">
              <span>
                {p.correo} <span className="text-tinta-suave">· {NOMBRE_ROL[p.rol] ?? p.rol}</span>
              </span>
              <BotonAccion accion={quitarMiembro.bind(null, salaId, p.userId)} variante="peligro" confirmar="¿Quitar el acceso a la empresa?">
                Quitar
              </BotonAccion>
            </li>
          ))}
        </ul>
      )}
      <FormAccion accion={invitarMiembro.bind(null, salaId)} boton="Invitar" className="mt-4 grid gap-3 sm:grid-cols-3">
        <label className={claseEtiqueta}>
          Nombre
          <input name="nombre" required maxLength={200} className={claseCampo} />
        </label>
        <label className={claseEtiqueta}>
          Correo
          <input name="correo" type="email" required className={claseCampo} />
        </label>
        <label className={claseEtiqueta}>
          Rol
          <select name="rol" defaultValue="editor" className={claseCampo}>
            <option value="dueno">Dueño</option>
            <option value="editor">Editor</option>
            <option value="lector">Lector</option>
          </select>
        </label>
      </FormAccion>
    </section>
  );
}
