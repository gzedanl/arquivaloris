import "server-only";
import { randomUUID } from "node:crypto";
import { almacenEncargosMemoria } from "@/lib/erp/datos/encargos-memoria";
import { almacenMesaMemoria } from "@/lib/erp/datos/mesa";
import { almacenErpMemoria } from "@/lib/erp/datos/memoria";
import { ESPERA_AL_CLIENTE, type Categoria } from "@/lib/erp/mesa";
import { EJES } from "./ejes";
import type { Acuerdo, AlmacenEspacio, EjeEquipo } from "./tipos";

/** Modo demostración: en memoria, con las mismas reglas que la base. Quien mira es del equipo (vista previa). */
const g = globalThis as unknown as {
  __arqEspacio?: { ejes: (EjeEquipo & { empresaId: string })[]; acuerdos: (Acuerdo & { empresaId: string; creado: number })[]; visibles: Set<string> };
};
const db = (g.__arqEspacio ??= { ejes: [], acuerdos: [], visibles: new Set() });

async function requerimientosDe(empresaId: string) {
  const encargos = await almacenEncargosMemoria.listar({ empresaId });
  const listas = await Promise.all(encargos.map(async (e) => (await almacenMesaMemoria.requerimientos(e.id)).map((r) => ({ ...r, encargo: e }))));
  return listas.flat();
}

export const almacenEspacioMemoria: AlmacenEspacio = {
  async espacio(empresaId) {
    const f = await almacenErpMemoria.ficha(empresaId);
    if (!f) return null;
    const encargos = (await almacenEncargosMemoria.listar({ empresaId })).filter((e) => e.estado !== "terminado");
    const reqs = (await requerimientosDe(empresaId)).filter((r) => r.encargo.estado !== "terminado" && db.visibles.has(r.id) && !r.archivado);
    return {
      empresaId,
      nombre: f.nombre,
      rol: null,
      encargos: await Promise.all(
        encargos.map(async (e) => ({
          id: e.id,
          nombre: e.nombre,
          estado: e.estado,
          inicio: e.inicio,
          responsable: e.responsable?.nombre ?? null,
          etapas: (await almacenMesaMemoria.etapas(e.id)).map((t) => ({ numero: t.numero, nombre: t.nombre, estado: t.estado })),
        })),
      ),
      requerimientos: reqs.map((r) => ({
        id: r.id,
        codigo: r.codigo,
        descripcion: r.descripcion,
        finalidad: r.finalidad,
        comprometidoEl: r.comprometidoEl,
        estado: r.estado,
        entregado: r.enlace !== null,
        encargo: r.encargo.nombre,
      })),
      ejes: db.ejes
        .filter((x) => x.empresaId === empresaId && x.publicado && x.puntaje !== null)
        .map((x) => ({ eje: x.eje, puntaje: x.puntaje!, hallazgo: x.hallazgo })),
      acuerdos: db.acuerdos
        .filter((a) => a.empresaId === empresaId && a.visibleCliente)
        .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado)
        .slice(0, 20)
        .map((a) => ({ fecha: a.fecha, texto: a.texto })),
    };
  },

  async entregar(requerimientoId, enlace) {
    for (const e of await almacenEncargosMemoria.listar({})) {
      const r = (await almacenMesaMemoria.requerimientos(e.id)).find((x) => x.id === requerimientoId);
      if (!r) continue;
      if (!db.visibles.has(r.id) || r.archivado || e.estado !== "activo") throw new Error("entregar: requerimiento no encontrado");
      if (!ESPERA_AL_CLIENTE.includes(r.estado)) throw new Error("entregar: este requerimiento ya fue entregado");
      await almacenMesaMemoria.guardarRequerimiento(r.id, {
        categoria: r.categoria as Categoria,
        descripcion: r.descripcion,
        finalidad: r.finalidad,
        prioridad: r.prioridad,
        proveedor: r.proveedor,
        analistaId: r.analista?.id ?? null,
        solicitadoEl: r.solicitadoEl,
        comprometidoEl: r.comprometidoEl,
        estado: "recibido",
        enlace,
        observaciones: r.observaciones,
        etapaId: r.etapaId,
      });
      return;
    }
    throw new Error("entregar: requerimiento no encontrado");
  },

  async ejes(empresaId) {
    return EJES.map((eje) => {
      const f = db.ejes.find((x) => x.empresaId === empresaId && x.eje === eje);
      return { eje, puntaje: f?.puntaje ?? null, hallazgo: f?.hallazgo ?? null, publicado: f?.publicado ?? false };
    });
  },

  async guardarEje(empresaId, d) {
    db.ejes = db.ejes.filter((x) => !(x.empresaId === empresaId && x.eje === d.eje));
    db.ejes.push({ ...d, empresaId });
  },

  async acuerdos(empresaId) {
    return db.acuerdos
      .filter((a) => a.empresaId === empresaId)
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado)
      .map(({ id, fecha, texto, visibleCliente }) => ({ id, fecha, texto, visibleCliente }));
  },

  async agregarAcuerdo(empresaId, d) {
    db.acuerdos.push({ ...d, id: randomUUID(), empresaId, creado: Date.now() });
  },

  async cambiarAcuerdo(id, visibleCliente) {
    const a = db.acuerdos.find((x) => x.id === id);
    if (!a) throw new Error("cambiar el acuerdo: no encontrado o sin permiso");
    a.visibleCliente = visibleCliente;
  },

  async borrarAcuerdo(id) {
    db.acuerdos = db.acuerdos.filter((x) => x.id !== id);
  },

  async requerimientos(empresaId) {
    return (await requerimientosDe(empresaId)).map((r) => ({
      id: r.id,
      codigo: r.codigo,
      descripcion: r.descripcion,
      estado: r.estado,
      encargo: r.encargo.nombre,
      visibleCliente: db.visibles.has(r.id),
      archivado: r.archivado,
    }));
  },

  async mostrarRequerimiento(id, visible) {
    if (visible) db.visibles.add(id);
    else db.visibles.delete(id);
  },
};
