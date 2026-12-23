import Link from "next/link";
import { fechaHoraChile, hoyChile } from "@/lib/erp/pipeline";
import { almacenServicios } from "@/lib/servicios";
import {
  CATALOGO,
  ESTADOS_SERVICIO,
  fechaInicio,
  formatoCuota,
  NOMBRE_ESTADO_SERVICIO,
  NOMBRE_ROL,
  ROLES_ACCESO,
  rutaServicio,
  SERVICIOS_CON_ACCESO,
} from "@/lib/servicios/catalogo";
import type { ServicioEmpresa } from "@/lib/servicios/tipos";
import { Gratis } from "@/components/Gratis";
import { Campo, claseInput } from "../_componentes/Campos";
import { FormAccion } from "../_componentes/Formularios";
import { descartarSolicitud, guardarServicio, invitarPersona } from "./acciones";
import { COLOR_SERVICIO } from "./estilos";
import { SelectorAcceso } from "./SelectorAcceso";

/** Cuadro de la ficha: qué tiene activado la empresa y qué personas entran. Quien lo usa ya exigió ser del equipo. */
export async function ServiciosEmpresa({ empresaId }: { empresaId: string }) {
  const almacen = almacenServicios();
  const [servicios, solicitudes, personas] = await Promise.all([almacen.listar(empresaId), almacen.solicitudes(empresaId), almacen.personas(empresaId)]);
  const conAcceso = SERVICIOS_CON_ACCESO.filter((c) => servicios.some((s) => s.servicio === c.id));
  const activos = conAcceso.filter((c) => servicios.some((s) => s.servicio === c.id && s.estado === "activo"));

  return (
    <div id="servicios" className="space-y-5">
      <ul className="divide-y divide-borde text-sm">
        {CATALOGO.map((c) => {
          const s = servicios.find((x) => x.servicio === c.id);
          const pedido = solicitudes.find((x) => x.servicio === c.id);
          const ruta = s?.estado === "activo" ? (rutaServicio(c.id, empresaId) ?? s.enlace) : null;
          return (
            <li key={c.id} className="py-2.5">
              <div className="flex items-start justify-between gap-2">
                <span className="font-medium">
                  {c.nombre}
                  {c.gratis && <Gratis />}
                </span>
                {s && <span className={`rounded px-2 py-0.5 text-xs font-medium ${COLOR_SERVICIO[s.estado]}`}>{NOMBRE_ESTADO_SERVICIO[s.estado]}</span>}
              </div>
              {s && (
                <p className="text-xs text-tinta-suave">
                  Desde {fechaInicio(s.inicio)}
                  {!c.gratis && s.cuotaUf !== null && ` · ${formatoCuota(s.cuotaUf)} al mes`}
                  {ruta && (
                    <>
                      {" · "}
                      {ruta.startsWith("/") ? (
                        <Link href={ruta} className="underline">
                          Abrir
                        </Link>
                      ) : (
                        <a href={ruta} target="_blank" rel="noreferrer" className="underline">
                          Abrir
                        </a>
                      )}
                    </>
                  )}
                </p>
              )}
              {pedido && (
                <form action={descartarSolicitud.bind(null, pedido.id)} className="mt-1 flex items-center gap-2 text-xs">
                  <span className="text-acento">Solicitado el {fechaHoraChile(pedido.fecha)}</span>
                  <button className="text-tinta-suave underline">Descartar</button>
                </form>
              )}
              <details className="mt-1">
                <summary className="cursor-pointer text-xs underline">{s ? "Cambiar" : "Activar"}</summary>
                <FormServicio empresaId={empresaId} servicio={c.id} conEnlace={!c.conAcceso} gratis={c.gratis} s={s} />
              </details>
            </li>
          );
        })}
      </ul>

      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-tinta-suave">Personas del cliente</h3>
        {personas.length === 0 && <p className="mt-2 text-sm text-tinta-suave">Nadie del cliente tiene acceso todavía.</p>}
        <ul className="mt-2 space-y-3">
          {personas.map((p) => (
            <li key={p.userId} className="space-y-1">
              <p className="break-all text-sm">{p.correo}</p>
              {conAcceso.map((c) => (
                <SelectorAcceso key={c.id} empresaId={empresaId} userId={p.userId} correo={p.correo} servicio={c.id} nombre={c.nombre} rol={p.accesos[c.id] ?? null} />
              ))}
            </li>
          ))}
        </ul>
        {activos.length > 0 && (
          <details className="mt-3">
            <summary className="cursor-pointer text-sm underline">Invitar a una persona</summary>
            <FormAccion accion={invitarPersona.bind(null, empresaId)} boton="Invitar" limpiar className="mt-2">
              <div className="space-y-2">
                <input name="nombre" required maxLength={200} placeholder="Nombre" aria-label="Nombre" className={claseInput} />
                <input name="correo" type="email" required placeholder="Correo" aria-label="Correo" className={claseInput} />
                <select name="rol" defaultValue="editor" aria-label="Rol" className={claseInput}>
                  {ROLES_ACCESO.map((r) => (
                    <option key={r} value={r}>
                      {NOMBRE_ROL[r]}
                    </option>
                  ))}
                </select>
                <fieldset className="space-y-1 text-sm">
                  <legend className="text-xs text-tinta-suave">Entra a</legend>
                  {activos.map((c) => (
                    <label key={c.id} className="flex items-center gap-2">
                      <input type="checkbox" name="servicios" value={c.id} defaultChecked={activos.length === 1} />
                      {c.nombre}
                    </label>
                  ))}
                </fieldset>
              </div>
            </FormAccion>
          </details>
        )}
      </div>
    </div>
  );
}

function FormServicio({ empresaId, servicio, conEnlace, gratis, s }: { empresaId: string; servicio: string; conEnlace: boolean; gratis: boolean; s?: ServicioEmpresa }) {
  return (
    <FormAccion accion={guardarServicio.bind(null, empresaId, servicio)} boton={s ? "Guardar" : "Activar"} className="mt-2">
      <div className="grid grid-cols-2 gap-2">
        {s ? (
          <Campo etiqueta="Estado" className="col-span-2">
            <select key={s.estado} name="estado" defaultValue={s.estado} className={claseInput}>
              {ESTADOS_SERVICIO.map((e) => (
                <option key={e} value={e}>
                  {NOMBRE_ESTADO_SERVICIO[e]}
                </option>
              ))}
            </select>
          </Campo>
        ) : (
          <input type="hidden" name="estado" value="activo" />
        )}
        <Campo etiqueta="Inicio">
          <input type="date" name="inicio" required defaultValue={s?.inicio ?? hoyChile()} className={claseInput} />
        </Campo>
        {!gratis && (
          <Campo etiqueta="Cuota mensual (UF)">
            <input name="cuotaUf" inputMode="decimal" defaultValue={s?.cuotaUf?.toLocaleString("es-CL") ?? ""} className={claseInput} />
          </Campo>
        )}
        {conEnlace && (
          <Campo etiqueta="Enlace para el cliente (opcional)" className="col-span-2">
            <input name="enlace" type="url" maxLength={500} placeholder="https://" defaultValue={s?.enlace ?? ""} className={claseInput} />
          </Campo>
        )}
      </div>
      {s && <p className="mt-2 text-xs text-tinta-suave">Pausar o terminar corta el acceso del cliente. Los datos se conservan.</p>}
    </FormAccion>
  );
}
