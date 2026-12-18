"use client";

import { useState } from "react";
import {
  calcular,
  escenarios,
  leerNumero,
  margenDePrecio,
  semaforoMargen,
  type ConfigCalculadora,
  type EntradaCalculo,
  type Semaforo,
} from "@/lib/erp/calculadora";
import { NOMBRE_ROL, ROLES, type Rol } from "@/lib/erp/propuestas";
import { formatoClp, formatoUf } from "./formato";

const input = "w-full rounded-md border border-borde bg-white px-3 py-1.5 text-sm";
const COLOR: Record<Semaforo, string> = { verde: "text-operable", amarillo: "text-acento", rojo: "text-alerta" };

type Campos = Record<Exclude<keyof EntradaCalculo, "costoHoraPropiaUf">, string>;
const texto = (n: number) => (n ? String(n).replace(".", ",") : "");

interface Props {
  config: ConfigCalculadora;
  costoHoraUf: Record<Rol, number>;
}

export function Calculadora({ config, costoHoraUf }: Props) {
  const primero = config.productos[0];
  const [productoId, setProductoId] = useState(primero?.id ?? "");
  const [campos, setCampos] = useState<Campos>(() => desdeProducto(primero?.id ?? ""));
  const [rolPropio, setRolPropio] = useState<Rol>("senior");
  const [precioPrueba, setPrecioPrueba] = useState("");

  function desdeProducto(id: string): Campos {
    const p = config.productos.find((x) => x.id === id);
    return {
      tarifaUfHora: texto(p?.tarifaUfHora ?? 0),
      horas: texto(p?.horas ?? 0),
      otrosUf: texto(p?.otrosUf ?? 0),
      mensualUf: texto(p?.mensualUf ?? 0),
      horasPropias: "",
      margenPct: texto(p?.margenPct ?? 50),
    };
  }

  const n = (k: keyof Campos) => leerNumero(campos[k]) ?? 0;
  const entrada: EntradaCalculo = {
    tarifaUfHora: n("tarifaUfHora"),
    horas: n("horas"),
    otrosUf: n("otrosUf"),
    mensualUf: n("mensualUf"),
    horasPropias: n("horasPropias"),
    costoHoraPropiaUf: costoHoraUf[rolPropio],
    margenPct: n("margenPct"),
  };
  const r = calcular(entrada, config);
  const precio = leerNumero(precioPrueba);
  const margenPrueba = precio === null ? null : margenDePrecio(r.costoUf, precio);
  const color = (m: number | null) => COLOR[semaforoMargen(m, r.margenPct, config.margenMinimoPct)];
  const clp = (uf: number) => (config.valorUfClp ? formatoClp(uf * config.valorUfClp) : null);

  const campo = (k: keyof Campos, etiqueta: string, ayuda?: string) => (
    <label className="block text-sm">
      <span className="mb-1 block text-xs text-tinta-suave">{etiqueta}</span>
      <input inputMode="decimal" value={campos[k]} onChange={(e) => setCampos({ ...campos, [k]: e.target.value })} className={input} />
      {ayuda && <span className="mt-0.5 block text-xs text-tinta-suave">{ayuda}</span>}
    </label>
  );

  const fila = (etiqueta: string, uf: number, fuerte = false) => (
    <div className={`flex items-baseline justify-between gap-3 ${fuerte ? "font-medium" : ""}`}>
      <dt className={fuerte ? "" : "text-tinta-suave"}>{etiqueta}</dt>
      <dd className="text-right">
        {formatoUf(uf)}
        {clp(uf) && <span className="block text-xs font-normal text-tinta-suave">{clp(uf)}</span>}
      </dd>
    </div>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="space-y-4 rounded-lg border border-borde bg-white p-5">
        <label className="block text-sm">
          <span className="mb-1 block text-xs text-tinta-suave">Producto</span>
          <select
            value={productoId}
            onChange={(e) => {
              setProductoId(e.target.value);
              setCampos(desdeProducto(e.target.value));
            }}
            className={input}
          >
            {config.productos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
            <option value="">Otro (cálculo libre)</option>
          </select>
        </label>

        <fieldset className="space-y-3">
          <legend className="mb-1 text-xs font-semibold uppercase tracking-wider text-acento">Lo que cobra AXIS (neto, + IVA)</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {campo("tarifaUfHora", "Tarifa por hora (UF)")}
            {campo("horas", "Horas de desarrollo")}
            {campo("otrosUf", "Otros cobros únicos (UF)", "Licencias, puesta en marcha…")}
            {campo("mensualUf", "Cobro mensual (UF)", "Alojamiento o soporte. 0 si no hay.")}
          </div>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="mb-1 text-xs font-semibold uppercase tracking-wider text-acento">Trabajo propio (opcional)</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {campo("horasPropias", "Horas de Arquivaloris", "Venta, levantamiento, acompañamiento.")}
            <label className="block text-sm">
              <span className="mb-1 block text-xs text-tinta-suave">Quién</span>
              <select value={rolPropio} onChange={(e) => setRolPropio(e.target.value as Rol)} className={input}>
                {ROLES.map((x) => (
                  <option key={x} value={x}>
                    {NOMBRE_ROL[x]} ({texto(costoHoraUf[x]) || "0"} UF/h)
                  </option>
                ))}
              </select>
            </label>
          </div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="mb-1 text-xs font-semibold uppercase tracking-wider text-acento">Margen buscado</legend>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={90}
              step={1}
              value={Math.min(90, n("margenPct"))}
              onChange={(e) => setCampos({ ...campos, margenPct: e.target.value })}
              className="flex-1"
              aria-label="Margen buscado"
            />
            <input
              inputMode="decimal"
              value={campos.margenPct}
              onChange={(e) => setCampos({ ...campos, margenPct: e.target.value })}
              className="w-20 rounded-md border border-borde px-2 py-1 text-right text-sm"
              aria-label="Margen buscado (%)"
            />
            <span className="text-sm">%</span>
          </div>
          <p className="text-xs text-tinta-suave">
            Margen sobre el precio de venta: con 50%, la mitad de lo que paga el cliente (neto) queda para Arquivaloris. Bajo{" "}
            {config.margenMinimoPct}% se marca en rojo.
          </p>
        </fieldset>
      </section>

      <section className="space-y-4">
        <div className="rounded-lg border border-borde bg-white p-5">
          <h2 className="mb-3 font-serif text-xl">Costo</h2>
          <dl className="space-y-1.5 text-sm">
            {fila("Desarrollo AXIS, neto", r.desarrolloNetoUf)}
            {fila(`IVA (${config.ivaPct}%)`, r.ivaDesarrolloUf)}
            {fila("Se le paga a AXIS", r.pagoProveedorUf, true)}
            {r.costoPropioUf > 0 && fila("Trabajo propio", r.costoPropioUf)}
            <div className="border-t border-borde pt-1.5">{fila("Costo del producto", r.costoUf, true)}</div>
          </dl>
          <p className="mt-2 text-xs text-tinta-suave">
            {config.ivaCredito
              ? "El IVA de AXIS se recupera como crédito fiscal, así que el costo es el neto."
              : "El IVA de AXIS no se recupera, así que se suma al costo."}
          </p>
        </div>

        <div className="rounded-lg border-2 border-tinta bg-white p-5">
          <h2 className="mb-3 font-serif text-xl">Precio de venta sugerido</h2>
          <p className="font-serif text-4xl">{formatoUf(r.precioNetoUf)}</p>
          <p className="text-sm text-tinta-suave">
            neto{clp(r.precioNetoUf) ? ` · ${clp(r.precioNetoUf)}` : ""} · con IVA {formatoUf(r.precioConIvaUf)}
          </p>
          <dl className="mt-3 space-y-1.5 text-sm">
            {fila("Queda para Arquivaloris", r.gananciaUf, true)}
            <div className="flex justify-between">
              <dt className="text-tinta-suave">Margen</dt>
              <dd className={color(r.margenPct)}>{Math.round(r.margenPct)}%</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-tinta-suave">Veces el costo</dt>
              <dd>{r.recargo === null ? "—" : `${r.recargo.toLocaleString("es-CL", { maximumFractionDigits: 2 })}×`}</dd>
            </div>
          </dl>
          {r.mensual && (
            <div className="mt-4 border-t border-borde pt-3 text-sm">
              <p className="font-medium">Mensualidad sugerida: {formatoUf(r.mensual.precioNetoUf)} al mes, neto</p>
              <p className="text-xs text-tinta-suave">
                AXIS cobra {formatoUf(r.mensual.costoUf)} al mes; quedan {formatoUf(r.mensual.gananciaUf)} al mes. Con IVA,{" "}
                {formatoUf(r.mensual.precioConIvaUf)}.
              </p>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-borde bg-white p-5">
          <h2 className="mb-2 font-serif text-xl">¿Y si lo vendo a…?</h2>
          <div className="flex items-center gap-2">
            <input
              inputMode="decimal"
              value={precioPrueba}
              onChange={(e) => setPrecioPrueba(e.target.value)}
              placeholder="Precio neto"
              className="w-40 rounded-md border border-borde px-3 py-1.5 text-sm"
              aria-label="Precio de venta neto a probar (UF)"
            />
            <span className="text-sm">UF</span>
          </div>
          {precio !== null && precio > 0 && (
            <p className="mt-2 text-sm">
              Quedan {formatoUf(precio - r.costoUf)}, un margen de{" "}
              <span className={`font-medium ${color(margenPrueba)}`}>{margenPrueba === null ? "—" : `${Math.round(margenPrueba)}%`}</span>.
              {precio < r.costoUf && <span className="text-alerta"> Bajo el costo: se pierde plata.</span>}
            </p>
          )}

          <table className="mt-4 w-full text-sm">
            <thead className="text-left text-xs text-tinta-suave">
              <tr>
                <th className="py-1 font-normal">Margen</th>
                <th className="py-1 text-right font-normal">Precio neto</th>
                <th className="py-1 text-right font-normal">Queda</th>
                <th className="py-1 text-right font-normal">Veces el costo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borde">
              {escenarios(r.costoUf).map((e) => (
                <tr key={e.margenPct}>
                  <td className={`py-1 ${e.margenPct < config.margenMinimoPct ? "text-alerta" : ""}`}>{e.margenPct}%</td>
                  <td className="py-1 text-right">{formatoUf(e.precioUf)}</td>
                  <td className="py-1 text-right">{formatoUf(e.gananciaUf)}</td>
                  <td className="py-1 text-right">{e.recargo === null ? "—" : `${e.recargo.toLocaleString("es-CL", { maximumFractionDigits: 2 })}×`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
