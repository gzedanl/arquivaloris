"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { borrarCarga, confirmarCarga, enviarFilas, iniciarCarga } from "@/app/tablero/acciones";
import { FILAS_POR_ENVIO } from "@/lib/tablero/importar/esquemas";
import { aTexto, filaEncabezado, leerCsv, type Tabla } from "@/lib/tablero/importar/leer";
import { camposDe, camposFaltantes, convertir, mapeoPorNombre, proponerMapeo, type Mapeo } from "@/lib/tablero/importar/mapeo";
import type { Perfil } from "@/lib/tablero/perfiles";
import { NOMBRE_CARGA, NOMBRE_SOPORTE, SOPORTES, TIPOS_CARGA, type Soporte, type TipoCarga } from "@/lib/tablero/tipos";

const AYUDA: Record<TipoCarga, string> = {
  ventas: "Detalle de ventas del ERP, una fila por producto facturado: fecha, documento, cliente, producto, venta neta y costo. Ruta y vendedor, si los tiene.",
  cobros: "Documentos por cobrar abiertos y pagados de los últimos 6 a 12 meses, con fecha de pago: así se mide cómo paga cada cliente.",
  pagos: "Facturas de proveedores por pagar hoy, con vencimiento y saldo. Cada carga reemplaza a la anterior.",
  banco: "Cartola de cada cuenta corriente, en Excel o CSV tal como la entrega el banco. El saldo de la última fila es el saldo de hoy.",
  sii_ventas: "Registro de Ventas: en sii.cl, Servicios online → Factura electrónica → Registro de compras y ventas → Ventas → Descargar detalles.",
  sii_compras: "Registro de Compras: en el mismo Registro de compras y ventas del SII, pestaña Compras → Descargar detalles.",
  costos:
    "Costos de cada mes por soporte (portal, radio, TV), del estado de resultados por centro de costo o de una planilla: mes, soporte, concepto y monto neto. Sin soporte = costo compartido. Cada carga reemplaza los meses que trae.",
  audiencia:
    "Audiencia por fecha o mes, con una columna por métrica: la exportación de Google Analytics (sesiones, usuarios, vistas), la medición de radio (oyentes) o el rating de TV.",
};

/** Ayuda de las ventas en el perfil medio. */
const AYUDA_VENTAS_MEDIO =
  "Detalle de facturación, una fila por aviso o contrato facturado: fecha, documento, cliente (con RUT), producto o glosa y venta neta. Soporte y tipo de cliente, si los trae; si no, se asignan con las reglas de Supuestos.";

/** Lee un archivo CSV (UTF-8 o Windows-1252) o Excel en una tabla de celdas. */
async function leerArchivo(archivo: File): Promise<Tabla> {
  if (/\.xlsx$/i.test(archivo.name)) {
    const { readSheet } = await import("read-excel-file/browser");
    return (await readSheet(archivo)) as Tabla;
  }
  if (/\.xls$/i.test(archivo.name)) throw new Error("Los .xls antiguos no se pueden leer: guárdalo como .xlsx o .csv.");
  const bytes = await archivo.arrayBuffer();
  let texto = new TextDecoder("utf-8").decode(bytes);
  if (texto.includes("�")) texto = new TextDecoder("windows-1252").decode(bytes);
  return leerCsv(texto);
}

export function Cargador({
  empresaId,
  mapeos,
  perfil = "distribuidora",
  tipos = TIPOS_CARGA.slice(0, 6) as TipoCarga[],
}: {
  empresaId: string;
  mapeos: Partial<Record<TipoCarga, Record<string, string>>>;
  perfil?: Perfil;
  /** Tipos de carga del perfil. */
  tipos?: TipoCarga[];
}) {
  const router = useRouter();
  const [tipo, setTipo] = useState<TipoCarga>("ventas");
  const [soporteFijo, setSoporteFijo] = useState<Soporte | null>(null);
  const opciones = useMemo(() => ({ perfil, soporteFijo }), [perfil, soporteFijo]);
  const [archivo, setArchivo] = useState<string | null>(null);
  const [tabla, setTabla] = useState<Tabla | null>(null);
  const [mapeo, setMapeo] = useState<Mapeo>({});
  const [estado, setEstado] = useState<{ tipo: "error" | "ok" | "progreso"; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const fila0 = tabla ? filaEncabezado(tabla) : 0;
  const encabezados = useMemo(() => (tabla ? (tabla[fila0] ?? []).map((c, i) => aTexto(c) || `Columna ${i + 1}`) : []), [tabla, fila0]);
  const datos = useMemo(() => (tabla ? tabla.slice(fila0 + 1) : []), [tabla, fila0]);
  const conversion = useMemo(() => (tabla ? convertir(tipo, datos, mapeo, fila0 + 2, opciones) : null), [tabla, tipo, datos, mapeo, fila0, opciones]);
  const faltan = tabla ? camposFaltantes(tipo, mapeo, opciones) : [];

  function reiniciar(t: TipoCarga) {
    setTipo(t);
    setSoporteFijo(null);
    setTabla(null);
    setArchivo(null);
    setEstado(null);
  }

  async function elegir(f: File | undefined) {
    if (!f) return;
    setEstado(null);
    try {
      const t = await leerArchivo(f);
      if (t.length < 2) throw new Error("El archivo no tiene filas de datos.");
      const i = filaEncabezado(t);
      const enc = (t[i] ?? []).map((c, k) => aTexto(c) || `Columna ${k + 1}`);
      setMapeo(proponerMapeo(tipo, enc, mapeos[tipo], perfil));
      setTabla(t);
      setArchivo(f.name);
    } catch (e) {
      setEstado({ tipo: "error", texto: e instanceof Error ? e.message : "No se pudo leer el archivo." });
    }
  }

  async function cargar() {
    if (!conversion || !archivo) return;
    setOcupado(true);
    let cargaId: string | null = null;
    try {
      const filas = conversion.filas;
      cargaId = await iniciarCarga(empresaId, tipo, archivo, mapeoPorNombre(mapeo, encabezados));
      for (let i = 0; i < filas.length; i += FILAS_POR_ENVIO) {
        setEstado({ tipo: "progreso", texto: `Enviando ${Math.min(i + FILAS_POR_ENVIO, filas.length)} de ${filas.length} filas…` });
        await enviarFilas(empresaId, cargaId, tipo, filas.slice(i, i + FILAS_POR_ENVIO));
      }
      setEstado({ tipo: "progreso", texto: "Confirmando…" });
      const n = await confirmarCarga(empresaId, cargaId);
      setEstado({ tipo: "ok", texto: `Listo: ${n} filas cargadas (${NOMBRE_CARGA[tipo]}). El tablero ya se recalculó.` });
      setTabla(null);
      setArchivo(null);
      router.refresh();
    } catch (e) {
      if (cargaId) await borrarCarga(empresaId, cargaId).catch(() => {});
      setEstado({ tipo: "error", texto: `No se cargó nada: ${e instanceof Error ? e.message : "error inesperado"}.` });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="space-y-4 rounded-lg border border-borde bg-white p-4 text-sm">
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tipo de archivo">
        {tipos.map((t) => (
          <button
            key={t}
            role="radio"
            aria-checked={t === tipo}
            onClick={() => reiniciar(t)}
            className={`rounded-full border px-3 py-1 ${t === tipo ? "border-tinta bg-tinta text-white" : "border-borde hover:border-tinta"}`}
          >
            {NOMBRE_CARGA[t]}
          </button>
        ))}
      </div>
      <p className="text-tinta-suave">
        {perfil === "medio" && tipo === "ventas" ? AYUDA_VENTAS_MEDIO : AYUDA[tipo]}{" "}
        <a href={`/api/tablero/plantilla/${tipo}${perfil === "medio" ? "?perfil=medio" : ""}`} className="underline">
          Descargar planilla de ejemplo
        </a>
      </p>
      <label className="block">
        <span className="sr-only">Archivo</span>
        <input
          key={tipo + (archivo ?? "")}
          type="file"
          accept=".csv,.txt,.xlsx"
          onChange={(e) => elegir(e.target.files?.[0])}
          className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-tinta file:px-3 file:py-2 file:text-white"
        />
      </label>

      {tabla && conversion && (
        <div className="space-y-4 border-t border-borde pt-4">
          <p>
            <strong>{archivo}</strong>: {datos.length} filas. Revisa qué columna corresponde a cada dato; la próxima vez se recordará.
          </p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {camposDe(tipo, perfil).map((c) => (
              <label key={c.id} className="block">
                <span className="text-xs text-tinta-suave">
                  {c.nombre}
                  {c.obligatorio && <span className="text-alerta"> *</span>}
                </span>
                <select
                  value={mapeo[c.id] ?? ""}
                  onChange={(e) => setMapeo({ ...mapeo, [c.id]: e.target.value === "" ? null : Number(e.target.value) })}
                  className={`mt-0.5 w-full rounded-md border px-2 py-1.5 ${faltan.some((f) => f.id === c.id) ? "border-alerta" : "border-borde"}`}
                >
                  <option value="">— no viene —</option>
                  {encabezados.map((h, i) => (
                    <option key={i} value={i}>
                      {h}
                    </option>
                  ))}
                </select>
                {c.ayuda && <span className="text-[11px] text-tinta-suave">{c.ayuda}</span>}
              </label>
            ))}
            {tipo === "audiencia" && (mapeo.soporte === null || mapeo.soporte === undefined) && (
              <label className="block">
                <span className="text-xs text-tinta-suave">
                  Soporte de todo el archivo<span className="text-alerta"> *</span>
                </span>
                <select
                  value={soporteFijo ?? ""}
                  onChange={(e) => setSoporteFijo((e.target.value || null) as Soporte | null)}
                  className={`mt-0.5 w-full rounded-md border px-2 py-1.5 ${soporteFijo ? "border-borde" : "border-alerta"}`}
                >
                  <option value="">— elegir —</option>
                  {SOPORTES.map((s) => (
                    <option key={s} value={s}>
                      {NOMBRE_SOPORTE[s]}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {faltan.length > 0 ? (
            <p className="text-alerta">Falta indicar: {faltan.map((f) => f.nombre).join(", ")}.</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <p className="mb-1 text-xs text-tinta-suave">Así se leerán las primeras filas:</p>
                <pre className="max-h-48 overflow-auto rounded bg-papel p-2 text-[11px] leading-snug">
                  {conversion.filas
                    .slice(0, 5)
                    .map((f) => JSON.stringify(f))
                    .join("\n")}
                </pre>
              </div>
              {conversion.errores.length > 0 && (
                <p className="text-acento">
                  {conversion.errores.length} filas no se pueden leer y se omitirán (por ejemplo, fila {conversion.errores[0].fila}: {conversion.errores[0].mensaje}
                  {conversion.errores[1] && `; fila ${conversion.errores[1].fila}: ${conversion.errores[1].mensaje}`}).
                </p>
              )}
              <button
                onClick={cargar}
                disabled={ocupado || conversion.filas.length === 0}
                className="rounded-md bg-tinta px-4 py-2 font-medium text-white disabled:opacity-50"
              >
                Cargar {conversion.filas.length} filas
              </button>
            </>
          )}
        </div>
      )}
      {estado && (
        <p role="status" className={estado.tipo === "error" ? "text-alerta" : estado.tipo === "ok" ? "text-operable" : "text-tinta-suave"}>
          {estado.texto}
        </p>
      )}
    </div>
  );
}
