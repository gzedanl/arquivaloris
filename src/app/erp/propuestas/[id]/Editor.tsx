"use client";

import { useMemo, useState, useTransition } from "react";
import {
  cotizar,
  MODALIDADES,
  NOMBRE_MODALIDAD,
  NOMBRE_ROL,
  precioItem,
  ROLES,
  totalesPropuesta,
  type ConfigCotizador,
  type Contexto,
  type EntradaCotizador,
  type ItemPropuesta,
  type Modalidad,
  type Nivel,
} from "@/lib/erp/propuestas";
import { SERVICIOS } from "@/lib/erp/tipos";
import { guardarPropuesta } from "../acciones";

const input = "w-full rounded-md border border-borde bg-white px-3 py-1.5 text-sm";
const uf = (n: number) => `${n.toLocaleString("es-CL", { maximumFractionDigits: 1 })} UF`;
const numero = (s: string) => {
  const t = s.replace(/\./g, "").replace(",", ".").trim();
  return t === "" ? null : Number(t);
};

interface Props {
  id: string;
  inicial: {
    titulo: string;
    contactoId: string | null;
    servicio: string | null;
    alcance: string;
    condiciones: string;
    items: ItemPropuesta[];
    cotizador: EntradaCotizador | null;
  };
  contactos: { id: string; nombre: string }[];
  config: ConfigCotizador;
}

const COTIZADOR_VACIO: EntradaCotizador = {
  horas: { socio: 0, senior: 0, analista: 0 },
  valorAnualUf: 0,
  contexto: { competencia: "media", urgencia: "media", relacion: "nuevo" },
};

export function EditorPropuesta({ id, inicial, contactos, config }: Props) {
  const [titulo, setTitulo] = useState(inicial.titulo);
  const [contactoId, setContactoId] = useState(inicial.contactoId ?? "");
  const [servicio, setServicio] = useState(inicial.servicio ?? "");
  const [alcance, setAlcance] = useState(inicial.alcance);
  const [condiciones, setCondiciones] = useState(inicial.condiciones);
  const [items, setItems] = useState<(ItemPropuesta & { clave: number })[]>(inicial.items.map((it, i) => ({ ...it, clave: i })));
  const [cot, setCot] = useState<EntradaCotizador>(inicial.cotizador ?? COTIZADOR_VACIO);
  const [pendiente, iniciar] = useTransition();
  const [estado, setEstado] = useState<{ ok: boolean; mensaje: string } | null>(null);
  const [sucio, setSucio] = useState(false);

  const resultado = useMemo(() => cotizar(cot, config), [cot, config]);
  const totales = totalesPropuesta(items);

  const cambiar = <T,>(f: (v: T) => void) => (v: T) => {
    f(v);
    setSucio(true);
  };
  const editarItem = (clave: number, cambios: Partial<ItemPropuesta>) =>
    cambiar(setItems)(items.map((it) => (it.clave === clave ? { ...it, ...cambios } : it)));
  const cambiarModalidad = (clave: number, m: Modalidad) =>
    editarItem(clave, {
      modalidad: m,
      montoUf: m === "exito" ? null : (items.find((i) => i.clave === clave)?.montoUf ?? 0),
      meses: m === "mensual" ? 6 : null,
      pctExito: m === "exito" ? config.feeExitoPct : null,
    });
  const mover = (clave: number, d: -1 | 1) => {
    const i = items.findIndex((it) => it.clave === clave);
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const copia = [...items];
    [copia[i], copia[j]] = [copia[j], copia[i]];
    cambiar(setItems)(copia);
  };

  const guardar = () =>
    iniciar(async () => {
      const r = await guardarPropuesta(id, {
        contactoId: contactoId || null,
        titulo,
        servicio: servicio || null,
        alcance: alcance || null,
        condiciones: condiciones || null,
        items: items.map(({ clave: _c, ...it }) => (void _c, it)),
        cotizador: cot,
      });
      setEstado(r);
      if (r.ok) setSucio(false);
    });

  const nivel = (k: "competencia" | "urgencia") => (
    <select
      value={cot.contexto[k]}
      onChange={(e) => cambiar(setCot)({ ...cot, contexto: { ...cot.contexto, [k]: e.target.value as Nivel } })}
      className={input}
    >
      <option value="baja">Baja</option>
      <option value="media">Media</option>
      <option value="alta">Alta</option>
    </select>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <section className="space-y-3 rounded-lg border border-borde bg-white p-5">
          <label className="block text-sm">
            <span className="mb-1 block text-xs text-tinta-suave">Título</span>
            <input value={titulo} onChange={(e) => cambiar(setTitulo)(e.target.value)} maxLength={300} className={input} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block text-xs text-tinta-suave">Dirigida a</span>
              <select value={contactoId} onChange={(e) => cambiar(setContactoId)(e.target.value)} className={input}>
                <option value="">Sin contacto</option>
                {contactos.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs text-tinta-suave">Servicio</span>
              <select value={servicio} onChange={(e) => cambiar(setServicio)(e.target.value)} className={input}>
                <option value="">Otro</option>
                {SERVICIOS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block text-sm">
            <span className="mb-1 block text-xs text-tinta-suave">Alcance (lo que ve el cliente)</span>
            <textarea value={alcance} onChange={(e) => cambiar(setAlcance)(e.target.value)} rows={6} maxLength={20000} className={input} />
          </label>
        </section>

        <section className="rounded-lg border border-borde bg-white p-5">
          <h2 className="mb-3 font-serif text-xl">Honorarios</h2>
          <ul className="space-y-3">
            {items.map((it, i) => (
              <li key={it.clave} className="rounded-md border border-borde p-3">
                <div className="flex gap-2">
                  <input
                    value={it.descripcion}
                    onChange={(e) => editarItem(it.clave, { descripcion: e.target.value })}
                    maxLength={500}
                    aria-label={`Descripción del ítem ${i + 1}`}
                    className={input}
                  />
                  <button type="button" onClick={() => mover(it.clave, -1)} className="px-1 text-tinta-suave" aria-label="Subir">
                    ↑
                  </button>
                  <button type="button" onClick={() => mover(it.clave, 1)} className="px-1 text-tinta-suave" aria-label="Bajar">
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => cambiar(setItems)(items.filter((x) => x.clave !== it.clave))}
                    className="px-1 text-tinta-suave hover:text-alerta"
                    aria-label={`Quitar el ítem ${i + 1}`}
                  >
                    ×
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  <select
                    value={it.modalidad}
                    onChange={(e) => cambiarModalidad(it.clave, e.target.value as Modalidad)}
                    aria-label="Modalidad"
                    className="rounded-md border border-borde bg-white px-2 py-1.5"
                  >
                    {MODALIDADES.map((m) => (
                      <option key={m} value={m}>
                        {NOMBRE_MODALIDAD[m]}
                      </option>
                    ))}
                  </select>
                  {it.modalidad !== "exito" ? (
                    <label className="flex items-center gap-1">
                      <input
                        inputMode="decimal"
                        value={it.montoUf ?? ""}
                        onChange={(e) => editarItem(it.clave, { montoUf: numero(e.target.value) })}
                        aria-label="Monto en UF"
                        className="w-28 rounded-md border border-borde px-2 py-1.5 text-right"
                      />
                      UF{it.modalidad === "mensual" && " al mes"}
                    </label>
                  ) : (
                    <label className="flex items-center gap-1">
                      <input
                        inputMode="decimal"
                        value={it.pctExito ?? ""}
                        onChange={(e) => editarItem(it.clave, { pctExito: numero(e.target.value) })}
                        aria-label="Porcentaje de éxito"
                        className="w-20 rounded-md border border-borde px-2 py-1.5 text-right"
                      />
                      % del capital levantado
                    </label>
                  )}
                  {it.modalidad === "mensual" && (
                    <label className="flex items-center gap-1">
                      ×
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={it.meses ?? ""}
                        onChange={(e) => editarItem(it.clave, { meses: numero(e.target.value) })}
                        aria-label="Meses"
                        className="w-16 rounded-md border border-borde px-2 py-1.5 text-right"
                      />
                      meses
                    </label>
                  )}
                  {it.modalidad !== "exito" && it.montoUf !== null && resultado.sugeridoUf > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        editarItem(it.clave, {
                          montoUf: Math.round((it.modalidad === "mensual" ? resultado.sugeridoUf / (it.meses || 1) : resultado.sugeridoUf) * 10) / 10,
                        })
                      }
                      className="text-xs underline"
                    >
                      Usar sugerido
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() =>
              cambiar(setItems)([
                ...items,
                { clave: Math.max(0, ...items.map((x) => x.clave)) + 1, descripcion: "", modalidad: "unico", montoUf: 0, meses: null, pctExito: null },
              ])
            }
            className="mt-3 text-sm underline"
          >
            Agregar ítem
          </button>
          <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-borde pt-3 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-xs text-tinta-suave">Pagos únicos</dt>
              <dd className="font-medium">{uf(totales.unicoUf)}</dd>
            </div>
            <div>
              <dt className="text-xs text-tinta-suave">Mensualidad</dt>
              <dd className="font-medium">{totales.mensualUf ? `${uf(totales.mensualUf)} × ${totales.meses}` : "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-tinta-suave">Total comprometido</dt>
              <dd className="font-medium">{uf(totales.contratoUf)}</dd>
            </div>
            <div>
              <dt className="text-xs text-tinta-suave">Fee de éxito</dt>
              <dd className="font-medium">{totales.exitoPct.length ? totales.exitoPct.map((p) => `${p}%`).join(" + ") : "—"}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-lg border border-borde bg-white p-5">
          <label className="block text-sm">
            <span className="mb-1 block text-xs text-tinta-suave">Condiciones</span>
            <textarea value={condiciones} onChange={(e) => cambiar(setCondiciones)(e.target.value)} rows={4} maxLength={5000} className={input} />
          </label>
        </section>

        <div className="sticky bottom-0 flex items-center gap-3 border-t border-borde bg-papel/95 py-3">
          <button onClick={guardar} disabled={pendiente} className="rounded-md bg-tinta px-5 py-2 text-sm font-medium text-white disabled:opacity-50">
            {pendiente ? "Guardando…" : "Guardar borrador"}
          </button>
          {sucio && !pendiente && <span className="text-sm text-tinta-suave">Hay cambios sin guardar.</span>}
          {estado && !sucio && <span className={`text-sm ${estado.ok ? "text-operable" : "text-alerta"}`}>{estado.mensaje}</span>}
        </div>
      </div>

      <aside className="h-fit space-y-4 rounded-lg border border-borde bg-white p-5 lg:sticky lg:top-4">
        <h2 className="font-serif text-xl">Cotizador</h2>
        <p className="text-xs text-tinta-suave">Referencia interna: el cliente no la ve. Para mensualidades, piensa en el total del contrato.</p>
        <fieldset className="space-y-2">
          <legend className="text-xs font-medium">Horas estimadas</legend>
          {ROLES.map((r) => (
            <label key={r} className="flex items-center justify-between gap-2 text-sm">
              <span>
                {NOMBRE_ROL[r]} <span className="text-xs text-tinta-suave">({config.costoHoraUf[r]} UF/h)</span>
              </span>
              <input
                type="number"
                min={0}
                value={cot.horas[r] || ""}
                onChange={(e) => cambiar(setCot)({ ...cot, horas: { ...cot.horas, [r]: Number(e.target.value) || 0 } })}
                className="w-20 rounded-md border border-borde px-2 py-1 text-right"
              />
            </label>
          ))}
        </fieldset>
        <label className="block text-sm">
          <span className="mb-1 block text-xs text-tinta-suave">Valor para el cliente en un año (UF)</span>
          <input
            inputMode="decimal"
            value={cot.valorAnualUf || ""}
            onChange={(e) => cambiar(setCot)({ ...cot, valorAnualUf: numero(e.target.value) ?? 0 })}
            className={input}
            placeholder="Margen recuperado, caja liberada, valor ganado…"
          />
        </label>
        <div className="grid grid-cols-3 gap-2 text-sm">
          <label>
            <span className="mb-1 block text-xs text-tinta-suave">Competencia</span>
            {nivel("competencia")}
          </label>
          <label>
            <span className="mb-1 block text-xs text-tinta-suave">Urgencia</span>
            {nivel("urgencia")}
          </label>
          <label>
            <span className="mb-1 block text-xs text-tinta-suave">Relación</span>
            <select
              value={cot.contexto.relacion}
              onChange={(e) => cambiar(setCot)({ ...cot, contexto: { ...cot.contexto, relacion: e.target.value as Contexto["relacion"] } })}
              className={input}
            >
              <option value="nuevo">Nuevo</option>
              <option value="recurrente">Recurrente</option>
            </select>
          </label>
        </div>
        <dl className="space-y-1 border-t border-borde pt-3 text-sm">
          {[
            ["Costo", uf(resultado.costoUf)],
            ["Piso", uf(resultado.pisoUf)],
            ["Por margen objetivo", uf(resultado.objetivoUf)],
            ["Techo por valor", resultado.techoUf === null ? "—" : uf(resultado.techoUf)],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between">
              <dt className="text-tinta-suave">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
          <div className="flex items-baseline justify-between pt-2">
            <dt className="font-medium">Sugerido</dt>
            <dd className="font-serif text-2xl">{uf(resultado.sugeridoUf)}</dd>
          </div>
          <p
            className={`text-xs ${resultado.semaforo === "verde" ? "text-operable" : resultado.semaforo === "amarillo" ? "text-acento" : "text-alerta"}`}
          >
            Margen {resultado.margenPct === null ? "—" : `${Math.round(resultado.margenPct)}%`} (objetivo {config.margenObjetivoPct}%)
          </p>
          {resultado.alertas.map((a) => (
            <p key={a} className="text-xs text-alerta">
              {a}
            </p>
          ))}
        </dl>
        <p className="text-xs text-tinta-suave">Vista previa: {items.map((it) => precioItem(it)).join(" · ") || "sin ítems"}</p>
      </aside>
    </div>
  );
}
