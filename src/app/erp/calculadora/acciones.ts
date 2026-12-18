"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { exigirEquipo } from "@/lib/auth";
import { configCalculadoraSchema, leerNumero, productoSchema } from "@/lib/erp/calculadora";
import { almacenPropuestas } from "@/lib/erp/datos";

export interface ResultadoAccion {
  ok: boolean;
  mensaje: string;
}

const SOLO_ADMIN: ResultadoAccion = { ok: false, mensaje: "Solo un administrador cambia las tarifas y productos." };
const fallo = (e: unknown, defecto: string): ResultadoAccion => ({ ok: false, mensaje: e instanceof Error ? e.message : defecto });
const numero = (v: FormDataEntryValue | null) => leerNumero(String(v ?? "")) ?? (String(v ?? "").trim() === "" ? 0 : NaN);

/** Crea o actualiza un producto del catálogo (si el formulario trae `id`, lo reemplaza). */
export async function guardarProducto(_prev: ResultadoAccion | null, form: FormData): Promise<ResultadoAccion> {
  const yo = await exigirEquipo();
  if (yo.rol !== "admin") return SOLO_ADMIN;
  const id = String(form.get("id") ?? "").trim() || randomUUID();
  const d = productoSchema.safeParse({
    id,
    nombre: String(form.get("nombre") ?? ""),
    descripcion: String(form.get("descripcion") ?? ""),
    tarifaUfHora: numero(form.get("tarifaUfHora")),
    horas: numero(form.get("horas")),
    otrosUf: numero(form.get("otrosUf")),
    mensualUf: numero(form.get("mensualUf")),
    margenPct: numero(form.get("margenPct")),
  });
  if (!d.success) return { ok: false, mensaje: "Revisa los valores: nombre obligatorio, montos en UF positivos y margen bajo 95%." };
  try {
    const almacen = almacenPropuestas();
    const cfg = await almacen.calculadora();
    const existe = cfg.productos.some((p) => p.id === id);
    const productos = existe ? cfg.productos.map((p) => (p.id === id ? d.data : p)) : [...cfg.productos, d.data];
    await almacen.guardarCalculadora({ ...cfg, productos }, yo.id);
    refresh();
    return { ok: true, mensaje: existe ? "Producto actualizado." : "Producto agregado." };
  } catch (e) {
    return fallo(e, "No se pudo guardar.");
  }
}

export async function borrarProducto(id: string): Promise<ResultadoAccion> {
  const yo = await exigirEquipo();
  if (yo.rol !== "admin") return SOLO_ADMIN;
  try {
    const almacen = almacenPropuestas();
    const cfg = await almacen.calculadora();
    await almacen.guardarCalculadora({ ...cfg, productos: cfg.productos.filter((p) => p.id !== id) }, yo.id);
    refresh();
    return { ok: true, mensaje: "Producto borrado." };
  } catch (e) {
    return fallo(e, "No se pudo borrar.");
  }
}

export async function guardarAjustesCalculadora(_prev: ResultadoAccion | null, form: FormData): Promise<ResultadoAccion> {
  const yo = await exigirEquipo();
  if (yo.rol !== "admin") return SOLO_ADMIN;
  const uf = numero(form.get("valorUfClp"));
  try {
    const almacen = almacenPropuestas();
    const cfg = await almacen.calculadora();
    const d = configCalculadoraSchema.safeParse({
      ...cfg,
      ivaPct: numero(form.get("ivaPct")),
      ivaCredito: form.get("ivaCredito") === "si",
      valorUfClp: uf > 0 ? uf : null,
      margenMinimoPct: numero(form.get("margenMinimoPct")),
    });
    if (!d.success) return { ok: false, mensaje: "Revisa los valores: IVA entre 0 y 50%, margen mínimo bajo 95%." };
    await almacen.guardarCalculadora(d.data, yo.id);
    refresh();
    return { ok: true, mensaje: "Guardado." };
  } catch (e) {
    return fallo(e, "No se pudo guardar.");
  }
}
