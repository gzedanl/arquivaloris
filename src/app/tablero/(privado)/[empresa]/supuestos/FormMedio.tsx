"use client";

import type { SupuestosMedio } from "@/lib/tablero/supuestos";
import { NOMBRE_SOPORTE, NOMBRE_TIPO_CLIENTE, SOPORTES, TIPOS_CLIENTE, type Soporte, type TipoCliente } from "@/lib/tablero/tipos";

const input = "mt-1 w-full rounded-md border border-borde px-2 py-1.5 tabular-nums disabled:bg-papel";
const aPct = (n: number) => String(Math.round(n * 1000) / 10).replace(".", ",");
const dePct = (s: string) => (Number(s.replace(",", ".")) || 0) / 100;

/** Supuestos del perfil medio: reglas de soporte y tipo de cliente, contratos mixtos y costos compartidos. */
export function FormMedio({ m, cambiar, sinSoporte }: { m: SupuestosMedio; cambiar: (v: Partial<SupuestosMedio>) => void; sinSoporte: string[] }) {
  return (
    <>
      <div className="space-y-3 rounded-lg border border-borde bg-white p-4">
        <p className="font-medium">Soporte de cada venta</p>
        <p className="text-xs text-tinta-suave">
          Si el archivo de ventas no trae la columna Soporte, la venta es del soporte cuyo texto aparece en el producto o la glosa (por ejemplo
          &quot;web&quot; → Portal web). Se revisan en orden.
        </p>
        {sinSoporte.length > 0 && (
          <p className="rounded-md bg-acento/5 px-2 py-1.5 text-xs">
            Productos sin soporte: {sinSoporte.slice(0, 8).join(" · ")}
            {sinSoporte.length > 8 && ` y ${sinSoporte.length - 8} más`}.
          </p>
        )}
        <div className="space-y-2">
          {m.reglasSoporte.map((r, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:grid-cols-[1fr_10rem_auto] items-center gap-2">
              <input
                className={input}
                aria-label="Texto del producto"
                value={r.texto}
                onChange={(e) => cambiar({ reglasSoporte: m.reglasSoporte.map((x, k) => (k === i ? { ...x, texto: e.target.value } : x)) })}
              />
              <select
                className={input}
                aria-label="Soporte"
                value={r.soporte}
                onChange={(e) => cambiar({ reglasSoporte: m.reglasSoporte.map((x, k) => (k === i ? { ...x, soporte: e.target.value as Soporte } : x)) })}
              >
                {SOPORTES.map((s) => (
                  <option key={s} value={s}>
                    {NOMBRE_SOPORTE[s]}
                  </option>
                ))}
              </select>
              <button type="button" className="text-xs underline" onClick={() => cambiar({ reglasSoporte: m.reglasSoporte.filter((_, k) => k !== i) })}>
                Quitar
              </button>
            </div>
          ))}
          <button type="button" className="text-xs underline" onClick={() => cambiar({ reglasSoporte: [...m.reglasSoporte, { texto: "", soporte: "portal" }] })}>
            + Agregar regla
          </button>
        </div>
      </div>

      <div className="space-y-3 rounded-lg border border-borde bg-white p-4">
        <p className="font-medium">Tipo de cliente</p>
        <p className="text-xs text-tinta-suave">
          Si el archivo no trae la columna Tipo de cliente: primero estas reglas (texto en el código, RUT o nombre del cliente); después el RUT; si nada
          calza, anunciante privado.
        </p>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={m.rut69Municipal} onChange={(e) => cambiar({ rut69Municipal: e.target.checked })} />
          <span>Los RUT que empiezan con 69 son municipales</span>
        </label>
        <div className="space-y-2">
          {m.reglasTipoCliente.map((r, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:grid-cols-[1fr_12rem_auto] items-center gap-2">
              <input
                className={input}
                aria-label="Texto del cliente"
                value={r.texto}
                onChange={(e) => cambiar({ reglasTipoCliente: m.reglasTipoCliente.map((x, k) => (k === i ? { ...x, texto: e.target.value } : x)) })}
              />
              <select
                className={input}
                aria-label="Tipo de cliente"
                value={r.tipo}
                onChange={(e) => cambiar({ reglasTipoCliente: m.reglasTipoCliente.map((x, k) => (k === i ? { ...x, tipo: e.target.value as TipoCliente } : x)) })}
              >
                {TIPOS_CLIENTE.map((t) => (
                  <option key={t} value={t}>
                    {NOMBRE_TIPO_CLIENTE[t]}
                  </option>
                ))}
              </select>
              <button type="button" className="text-xs underline" onClick={() => cambiar({ reglasTipoCliente: m.reglasTipoCliente.filter((_, k) => k !== i) })}>
                Quitar
              </button>
            </div>
          ))}
          <button type="button" className="text-xs underline" onClick={() => cambiar({ reglasTipoCliente: [...m.reglasTipoCliente, { texto: "", tipo: "municipal" }] })}>
            + Agregar regla
          </button>
        </div>
      </div>

      <div className="space-y-3 rounded-lg border border-borde bg-white p-4">
        <p className="font-medium">Contratos que cubren varios soportes</p>
        <p className="text-xs text-tinta-suave">
          Si el producto contiene el texto, la venta se reparte entre soportes según estos porcentajes (por ejemplo, un plan municipal con radio y
          portal). Solo cuando el archivo no dice el soporte.
        </p>
        <div className="space-y-2">
          {m.repartos.map((r, i) => {
            const fr = (s: Soporte) => r.partes.find((p) => p.soporte === s)?.fraccion ?? 0;
            const poner = (s: Soporte, f: number) => {
              const partes = SOPORTES.map((x) => ({ soporte: x, fraccion: x === s ? f : fr(x) })).filter((p) => p.fraccion > 0);
              cambiar({ repartos: m.repartos.map((x, k) => (k === i ? { ...x, partes: partes.length ? partes : [{ soporte: s, fraccion: 1 }] } : x)) });
            };
            return (
              <div key={i} className="grid grid-cols-3 items-end gap-2 border-b border-borde pb-3 sm:grid-cols-[1fr_repeat(3,5.5rem)_auto] sm:border-0 sm:pb-0">
                <label className="col-span-3 block sm:col-span-1">
                  <span className="text-xs text-tinta-suave">Producto contiene</span>
                  <input
                    className={input}
                    value={r.texto}
                    onChange={(e) => cambiar({ repartos: m.repartos.map((x, k) => (k === i ? { ...x, texto: e.target.value } : x)) })}
                  />
                </label>
                {(["portal", "radio", "tv_cable"] as const).map((s) => (
                  <label key={s} className="block">
                    <span className="text-xs text-tinta-suave">{NOMBRE_SOPORTE[s]} %</span>
                    <input className={input} defaultValue={aPct(fr(s))} onChange={(e) => poner(s, dePct(e.target.value))} />
                  </label>
                ))}
                <button type="button" className="pb-2 text-xs underline" onClick={() => cambiar({ repartos: m.repartos.filter((_, k) => k !== i) })}>
                  Quitar
                </button>
              </div>
            );
          })}
          <button
            type="button"
            className="text-xs underline"
            onClick={() => cambiar({ repartos: [...m.repartos, { texto: "Plan integral", partes: [{ soporte: "radio", fraccion: 0.5 }, { soporte: "portal", fraccion: 0.5 }] }] })}
          >
            + Agregar contrato mixto
          </button>
        </div>
      </div>

      <div className="space-y-3 rounded-lg border border-borde bg-white p-4">
        <p className="font-medium">Costos compartidos</p>
        <p className="text-xs text-tinta-suave">
          Los costos sin soporte (gerencia, administración, oficinas) se reparten entre soportes para el margen después de compartidos. La contribución
          directa no depende de esta regla.
        </p>
        <select
          className={input}
          value={m.compartidos.regla}
          onChange={(e) => cambiar({ compartidos: { ...m.compartidos, regla: e.target.value as "ingresos" | "fijo" } })}
        >
          <option value="ingresos">En proporción a los ingresos del mes de cada soporte</option>
          <option value="fijo">En porcentajes fijos por soporte</option>
        </select>
        {m.compartidos.regla === "fijo" && (
          <div className="grid grid-cols-3 gap-2">
            {(["portal", "radio", "tv_cable"] as const).map((s) => (
              <label key={s} className="block">
                <span className="text-xs text-tinta-suave">{NOMBRE_SOPORTE[s]} %</span>
                <input
                  className={input}
                  defaultValue={aPct(m.compartidos.fijo.find((f) => f.soporte === s)?.fraccion ?? 0)}
                  onChange={(e) => {
                    const fijo = [...m.compartidos.fijo.filter((f) => f.soporte !== s), { soporte: s, fraccion: dePct(e.target.value) }].filter((f) => f.fraccion > 0);
                    cambiar({ compartidos: { ...m.compartidos, fijo } });
                  }}
                />
              </label>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
