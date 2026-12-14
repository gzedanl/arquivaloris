import "server-only";
import { randomUUID } from "node:crypto";
import { demoDb } from "@/lib/datos/memoria";
import { clienteServicio } from "@/lib/supabase/clientes";
import { hoyChile } from "../pipeline";
import { DESAFIOS_LANDING, type Solicitud } from "../solicitud";
import { almacenErpMemoria } from "./memoria";

export interface AlmacenSolicitudes {
  /** Crea o reactiva la oportunidad en el pipeline y deja una tarea para responder. Corre con privilegios de servicio. */
  registrar(s: Omit<Solicitud, "sitio_web">): Promise<{ empresaId: string; nueva: boolean }>;
}

export const TITULO_TAREA_SOLICITUD = "Responder solicitud de contacto de la web";

export const almacenSolicitudesSupabase: AlmacenSolicitudes = {
  async registrar(s) {
    const { data, error } = await clienteServicio().rpc("erp_solicitud_web", {
      p_nombre: s.nombre,
      p_correo: s.correo,
      p_cargo: s.cargo,
      p_empresa: s.empresa,
      p_desafio: s.desafio,
      p_servicio: DESAFIOS_LANDING[s.desafio].servicio,
      p_mensaje: s.mensaje,
    });
    const fila = (data as { empresa_id: string; nueva: boolean }[] | null)?.[0];
    if (error || !fila) throw new Error(`registrar solicitud web: ${error?.message ?? "sin respuesta"}`);
    return { empresaId: fila.empresa_id, nueva: fila.nueva };
  },
};

/** Igual que la función SQL, sobre los datos en memoria del modo demostración. */
export const almacenSolicitudesMemoria: AlmacenSolicitudes = {
  async registrar(s) {
    const db = demoDb();
    const ahora = new Date().toISOString();
    const existente = db.contactos.find((c) => c.correo.toLowerCase() === s.correo);
    let empresaId: string;
    let nueva = false;
    if (!existente) {
      empresaId = randomUUID();
      db.empresas.push({
        id: empresaId,
        nombre: s.empresa,
        rut: null,
        rubro: "",
        tramoVentas: "",
        tramoClientes: "",
        sistema: "",
        estado: "nuevo",
        calificado: false,
        notas: null,
        createdAt: ahora,
        origen: "landing",
        servicioInteres: DESAFIOS_LANDING[s.desafio].servicio,
      });
      db.contactos.push({ id: randomUUID(), empresaId, nombre: s.nombre, correo: s.correo, telefono: null, cargo: s.cargo || null });
      nueva = true;
    } else {
      empresaId = existente.empresaId;
      existente.nombre = s.nombre;
      existente.cargo = s.cargo || existente.cargo;
      const e = db.empresas.find((x) => x.id === empresaId)!;
      e.servicioInteres ??= DESAFIOS_LANDING[s.desafio].servicio;
      if (e.estado === "descartado") {
        e.estado = "nuevo";
        e.motivoDescarte = null;
        db.actividad.push({ empresaId, tipo: "estado", detalle: { de: "descartado", a: "nuevo" }, fecha: ahora });
      }
    }
    db.actividad.push({
      empresaId,
      tipo: "solicitud_web",
      detalle: { nombre: s.nombre, cargo: s.cargo || null, desafio: s.desafio, mensaje: s.mensaje || null },
      fecha: ahora,
    });
    const abiertas = await almacenErpMemoria.tareas({ empresaId, pendientes: true });
    if (!abiertas.some((t) => t.titulo === TITULO_TAREA_SOLICITUD)) {
      const e = db.empresas.find((x) => x.id === empresaId)!;
      await almacenErpMemoria.crearTarea({
        empresaId,
        titulo: TITULO_TAREA_SOLICITUD,
        detalle: s.mensaje || null,
        tipo: "correo",
        vence: hoyChile(),
        asignadoId: e.responsableId ?? null,
      });
    }
    return { empresaId, nueva };
  },
};
