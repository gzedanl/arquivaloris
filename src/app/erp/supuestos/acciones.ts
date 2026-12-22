"use server";

import { refresh } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { exigirEquipo } from "@/lib/auth";
import { almacenEncargos, almacenLiquidaciones, almacenPropuestas, almacenSupuestos } from "@/lib/erp/datos";
import { hoyChile } from "@/lib/erp/pipeline";
import { datosSupuestoSchema, supuestoDeEncargo, type DatosSupuesto, type NuevoSupuesto } from "@/lib/erp/supuestos";
import { ufDelDia } from "@/lib/erp/uf";
import type { Resultado } from "../_componentes/FormResultado";

const no = (mensaje: string): Resultado => ({ ok: false, mensaje });

async function comoAdmin(hacer: () => Promise<Resultado>): Promise<Resultado> {
  if ((await exigirEquipo()).rol !== "admin") return no("Solo un administrador ve y cambia los supuestos.");
  try {
    return await hacer();
  } catch (e) {
    unstable_rethrow(e); // deja pasar los redirect
    return no(e instanceof Error ? e.message : "No se pudo guardar.");
  }
}

const cabeceraSchema = z.object({
  encargoId: z.uuid().nullable(),
  proyecto: z.string().trim().max(300).nullable(),
  nombre: z.string().trim().min(1).max(200),
});

/** Encargo o nombre del proyecto, nunca los dos. Devuelve un mensaje si falta algo. */
function leerCabecera(c: z.input<typeof cabeceraSchema>) {
  const r = cabeceraSchema.safeParse(c);
  if (!r.success) return "Falta el nombre del escenario.";
  const proyecto = r.data.encargoId ? null : r.data.proyecto || null;
  if (!r.data.encargoId && !proyecto) return "Elige un encargo o escribe el nombre del proyecto.";
  return { ...r.data, proyecto };
}

export async function crearSupuesto(_prev: Resultado | null, form: FormData): Promise<Resultado> {
  return comoAdmin(async () => {
    const leer = (k: string) => String(form.get(k) ?? "").trim() || null;
    const c = leerCabecera({ encargoId: leer("encargoId"), proyecto: leer("proyecto"), nombre: leer("nombre") ?? "" });
    if (typeof c === "string") return no(c);
    const hoy = hoyChile();
    const uf = (await ufDelDia(hoy)) ?? (await almacenPropuestas().reparto()).sueldos.valorUfClp;
    let datos: DatosSupuesto = supuestoDeEncargo(hoy, null, [], uf);
    if (c.encargoId) {
      const almacen = almacenLiquidaciones();
      const filtro = { encargoId: c.encargoId };
      const [encargo, [acuerdo], items] = await Promise.all([almacenEncargos().obtener(c.encargoId), almacen.acuerdos(filtro), almacen.items(filtro)]);
      if (!encargo) return no("El encargo no existe.");
      datos = supuestoDeEncargo(encargo.inicio, acuerdo ?? null, items, uf);
    }
    redirect(`/erp/supuestos/${await almacenSupuestos().crear({ ...c, datos })}`);
  });
}

export async function guardarSupuesto(id: string, s: NuevoSupuesto): Promise<Resultado> {
  return comoAdmin(async () => {
    const c = leerCabecera(s);
    if (typeof c === "string") return no(c);
    const d = datosSupuestoSchema.safeParse(s.datos);
    if (!d.success) {
      const falla = d.error.issues[0];
      if (falla.code === "custom") return no(falla.message);
      const [lista, i] = falla.path;
      const fila = lista === "ingresos" || lista === "gastos" ? s.datos[lista]?.[Number(i)] : null;
      if (fila) return no(fila.nombre.trim() ? `Revisa los números de "${fila.nombre}".` : `Hay un ${lista === "ingresos" ? "ingreso" : "gasto"} sin nombre.`);
      return no("Revisa el primer mes, la duración y el valor de la UF.");
    }
    await almacenSupuestos().guardar(z.uuid().parse(id), { ...c, datos: d.data });
    refresh();
    return { ok: true, mensaje: "Guardado." };
  });
}

export async function duplicarSupuesto(id: string): Promise<Resultado> {
  return comoAdmin(async () => {
    const almacen = almacenSupuestos();
    const s = await almacen.obtener(z.uuid().parse(id));
    if (!s) return no("El supuesto ya no existe.");
    redirect(`/erp/supuestos/${await almacen.crear({ encargoId: s.encargoId, proyecto: s.proyecto, datos: s.datos, nombre: `${s.nombre.slice(0, 190)} (copia)` })}`);
  });
}

export async function borrarSupuesto(id: string): Promise<Resultado> {
  return comoAdmin(async () => {
    await almacenSupuestos().borrar(z.uuid().parse(id));
    redirect("/erp/supuestos");
  });
}
