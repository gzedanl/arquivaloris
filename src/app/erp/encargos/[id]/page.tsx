import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { feeExito, formatoMoneda, MONEDAS } from "@/lib/erp/cobranza";
import { almacenEncargos, almacenErp, almacenLiquidaciones, almacenPropuestas } from "@/lib/erp/datos";
import { exitoPorAgendar, pendienteItem, saldoPorDescontar, type Item } from "@/lib/erp/liquidaciones";
import { fechaChile, hoyChile } from "@/lib/erp/pipeline";
import type { DetalleEncargo as Detalle } from "@/lib/erp/tipos";
import { agregarHito, borrarHito, borrarHoras, cobrarExito, crearCobro, guardarEncargo, registrarHoras } from "../acciones";
import { Campo, claseInput, SelectorPersona } from "../../_componentes/Campos";
import { CasillaHito } from "../../_componentes/CasillaHito";
import { BotonResultado, FormResultado } from "../../_componentes/FormResultado";
import { FormPago } from "../../_componentes/FormPago";
import { Items } from "../../_componentes/Items";
import { ListaPagos } from "../../_componentes/Liquidaciones";
import { TablaCobros } from "../../_componentes/TablaCobros";
import { guardarEquipo } from "../../liquidaciones/acciones";

export default function DetalleEncargo({ params }: PageProps<"/erp/encargos/[id]">) {
  return (
    <div className="space-y-6">
      <Link href="/erp/encargos" className="text-sm text-tinta-suave hover:underline">
        ← Encargos
      </Link>
      <Suspense fallback={<Cargando />}>
        <Contenido params={params} />
      </Suspense>
    </div>
  );
}

const Tarjeta = ({ titulo, children, className = "" }: { titulo: string; children: React.ReactNode; className?: string }) => (
  <section className={`rounded-lg border border-borde bg-white p-5 ${className}`}>
    <h2 className="mb-3 font-serif text-xl">{titulo}</h2>
    {children}
  </section>
);

async function Contenido({ params }: { params: PageProps<"/erp/encargos/[id]">["params"] }) {
  const yo = await exigirEquipo();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const almacen = almacenEncargos();
  const e = await almacen.obtener(id);
  if (!e) notFound();
  const [equipo, salas, items] = await Promise.all([almacenErp().equipo(), almacen.salasDeEmpresa(e.empresaId), almacenLiquidaciones().items({ encargoId: id })]);
  const hoy = hoyChile();

  const vigentes = e.cobros.filter((c) => c.estado !== "anulado");
  const ingresosUf = vigentes.filter((c) => c.moneda === "UF").reduce((s, c) => s + c.monto, 0);
  const cobradoUf = vigentes.filter((c) => c.moneda === "UF" && c.estado === "pagado").reduce((s, c) => s + c.monto, 0);
  const tarifa = e.horasRegistradas > 0 ? ingresosUf / e.horasRegistradas : null;
  const exito =
    e.ronda && e.feeExitoPct !== null
      ? feeExito(e.ronda.cerrado, e.feeExitoPct, vigentes.filter((c) => c.origen === "exito").reduce((s, c) => s + c.monto, 0))
      : null;
  const itemExito = items.find((i) => i.forma === "exito" && i.activo);
  const pctExito = itemExito?.feePct ?? e.feeExitoPct;
  const porPersona = new Map<string, number>();
  for (const h of e.horas) porPersona.set(h.persona.nombre, (porPersona.get(h.persona.nombre) ?? 0) + h.horas);

  return (
    <>
      <div>
        <p className="text-sm">
          <Link href={`/erp/empresas/${e.empresaId}`} className="underline">
            {e.empresa}
          </Link>
          {e.propuestaId && (
            <>
              {" · "}
              <Link href={`/erp/propuestas/${e.propuestaId}`} className="underline">
                Propuesta aceptada
              </Link>
            </>
          )}
          {" · "}
          <Link href={`/erp/encargos/${e.id}/mesa`} className="underline">
            Mesa de trabajo
          </Link>
          {yo.rol === "admin" && (
            <>
              {" · "}
              <Link href={`/erp/supuestos?encargo=${e.id}`} className="underline">
                Supuestos
              </Link>
            </>
          )}
        </p>
        <h1 className="font-serif text-3xl">{e.nombre}</h1>
        <p className="text-sm text-tinta-suave">Desde el {fechaChile(e.inicio)}</p>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {
            t: "Horas",
            v: `${e.horasRegistradas.toLocaleString("es-CL")}${e.horasPresupuestadas ? ` de ${e.horasPresupuestadas.toLocaleString("es-CL")}` : ""}`,
            alerta: Boolean(e.horasPresupuestadas && e.horasRegistradas > e.horasPresupuestadas),
          },
          { t: "Honorarios en UF", v: formatoMoneda(ingresosUf, "UF"), alerta: false },
          { t: "Cobrado en UF", v: formatoMoneda(cobradoUf, "UF"), alerta: false },
          { t: "UF por hora trabajada", v: tarifa === null ? "—" : tarifa.toLocaleString("es-CL", { maximumFractionDigits: 2 }), alerta: false },
        ].map((k) => (
          <div key={k.t} className="rounded-lg border border-borde bg-white p-3 sm:p-4">
            <p className="text-xs text-tinta-suave">{k.t}</p>
            <p className={`font-serif text-lg sm:text-2xl ${k.alerta ? "text-alerta" : ""}`}>{k.v}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {yo.rol === "admin" && <Reparto e={e} items={items} hoy={hoy} />}

          <Tarjeta titulo="Cobros">
            <TablaCobros cobros={e.cobros} />
            <details className="mt-4">
              <summary className="cursor-pointer text-sm underline">Agregar cobro</summary>
              <FormResultado accion={crearCobro.bind(null, e.id)} boton="Agregar" className="mt-3 grid gap-2 sm:grid-cols-4">
                <input name="concepto" required maxLength={300} placeholder="Concepto" aria-label="Concepto" className={`${claseInput} sm:col-span-4`} />
                <select name="moneda" defaultValue="UF" aria-label="Moneda" className={claseInput}>
                  {MONEDAS.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
                <input name="monto" required inputMode="decimal" placeholder="Monto neto" aria-label="Monto neto" className={claseInput} />
                <input name="vence" type="date" required defaultValue={hoy} aria-label="Vence" className={claseInput} />
                {items.some((i) => i.forma !== "exito") && (
                  <select name="itemId" defaultValue="" aria-label="Ítem" className={claseInput}>
                    <option value="">Sin ítem (no se reparte)</option>
                    {items
                      .filter((i) => i.forma !== "exito")
                      .map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.nombre}
                        </option>
                      ))}
                  </select>
                )}
              </FormResultado>
            </details>
          </Tarjeta>

          {pctExito !== null && (
            <Tarjeta titulo={`Fee de éxito (${pctExito}%)`}>
              {e.ronda && itemExito ? (
                yo.rol === "admin" && <ExitoConDescuento e={e} item={itemExito} items={items} />
              ) : e.ronda && exito ? (
                <div className="space-y-2 text-sm">
                  <p>
                    Ronda de{" "}
                    <Link href={`/sala/${e.salaId}/ronda`} className="underline">
                      {e.ronda.salaNombre}
                    </Link>
                    : {formatoMoneda(e.ronda.cerrado, e.ronda.moneda)} cerrados de {formatoMoneda(e.ronda.comprometido, e.ronda.moneda)} comprometidos.
                  </p>
                  <p>
                    Fee sobre lo cerrado: <strong>{formatoMoneda(exito.total, e.ronda.moneda)}</strong> · ya agendado{" "}
                    {formatoMoneda(exito.yaCobrado, e.ronda.moneda)} · por agendar <strong>{formatoMoneda(exito.pendiente, e.ronda.moneda)}</strong>
                  </p>
                  {exito.pendiente > 0 && <BotonResultado accion={cobrarExito.bind(null, e.id)}>Agendar cobro del fee</BotonResultado>}
                </div>
              ) : (
                <p className="text-sm text-tinta-suave">Vincula la sala de la empresa en los datos del encargo para calcular el fee con lo cerrado en la ronda.</p>
              )}
            </Tarjeta>
          )}

          <Tarjeta titulo="Horas">
            <FormResultado accion={registrarHoras.bind(null, e.id)} boton="Registrar" className="grid gap-2 sm:grid-cols-4">
              <input name="fecha" type="date" required defaultValue={hoy} aria-label="Fecha" className={claseInput} />
              <input name="horas" required inputMode="decimal" placeholder="Horas" aria-label="Horas" className={claseInput} />
              <input name="descripcion" maxLength={1000} placeholder="Qué hiciste" aria-label="Qué hiciste" className={`${claseInput} sm:col-span-2`} />
            </FormResultado>
            {porPersona.size > 0 && (
              <p className="mt-3 text-xs text-tinta-suave">
                {[...porPersona].map(([n, h]) => `${n}: ${h.toLocaleString("es-CL")} h`).join(" · ")}
              </p>
            )}
            <ul className="mt-3 divide-y divide-borde text-sm">
              {e.horas.slice(0, 50).map((h) => (
                <li key={h.id} className="flex items-start justify-between gap-3 py-2">
                  <span>
                    {fechaChile(h.fecha)} · <strong>{h.horas.toLocaleString("es-CL")} h</strong> · {h.persona.nombre}
                    {h.descripcion && <span className="block text-xs text-tinta-suave">{h.descripcion}</span>}
                  </span>
                  {(h.persona.id === yo.id) && (
                    <BotonResultado accion={borrarHoras.bind(null, h.id)} confirmar="¿Borrar?">
                      Borrar
                    </BotonResultado>
                  )}
                </li>
              ))}
            </ul>
          </Tarjeta>
        </div>

        <div className="space-y-4">
          <Tarjeta titulo="Hitos">
            <ul className="space-y-2 text-sm">
              {e.hitos.map((h) => (
                <li key={h.id} className="flex items-start gap-2">
                  <CasillaHito id={h.id} hecho={Boolean(h.hechoAt)} nombre={h.nombre} />
                  <span className={`flex-1 ${h.hechoAt ? "text-tinta-suave line-through" : ""}`}>
                    {h.nombre}
                    {h.fecha && <span className="block text-xs text-tinta-suave">{fechaChile(h.fecha)}</span>}
                  </span>
                  <form action={borrarHito.bind(null, h.id)}>
                    <button className="text-xs text-tinta-suave hover:text-alerta" aria-label={`Borrar "${h.nombre}"`}>
                      ×
                    </button>
                  </form>
                </li>
              ))}
            </ul>
            <FormResultado accion={agregarHito.bind(null, e.id)} boton="Agregar hito" className="mt-3 space-y-2">
              <input name="nombre" required maxLength={300} placeholder="Nuevo hito" aria-label="Nuevo hito" className={claseInput} />
              <input name="fecha" type="date" aria-label="Fecha del hito" className={claseInput} />
            </FormResultado>
          </Tarjeta>

          <Tarjeta titulo="Datos del encargo">
            <FormResultado accion={guardarEncargo.bind(null, e.id)} boton="Guardar" className="space-y-3">
              <Campo etiqueta="Estado">
                <select name="estado" defaultValue={e.estado} className={claseInput}>
                  <option value="activo">Activo</option>
                  <option value="pausado">Pausado</option>
                  <option value="terminado">Terminado</option>
                </select>
              </Campo>
              <Campo etiqueta="Responsable">
                <SelectorPersona nombre="responsableId" equipo={equipo} valor={e.responsable?.id} />
              </Campo>
              <Campo etiqueta="Horas presupuestadas">
                <input name="horasPresupuestadas" inputMode="decimal" defaultValue={e.horasPresupuestadas ?? ""} className={claseInput} />
              </Campo>
              <Campo etiqueta="Sala (para el fee de éxito)">
                <select name="salaId" defaultValue={e.salaId ?? ""} className={claseInput}>
                  <option value="">Sin sala</option>
                  {salas.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Término">
                <input name="fin" type="date" defaultValue={e.fin ?? ""} className={claseInput} />
              </Campo>
              <Campo etiqueta="Notas">
                <textarea name="notas" rows={3} maxLength={5000} defaultValue={e.notas ?? ""} className={claseInput} />
              </Campo>
            </FormResultado>
          </Tarjeta>
        </div>
      </div>
    </>
  );
}

/** Fee sobre lo cerrado en la ronda, menos lo pagado por los ítems que se descuentan. */
async function ExitoConDescuento({ e, item, items }: { e: Detalle; item: Item; items: Item[] }) {
  const ronda = e.ronda!;
  const f = exitoPorAgendar(ronda.cerrado, item, items, await almacenLiquidaciones().pagos({ encargoId: e.id }), e.cobros);
  return (
    <div className="space-y-2 text-sm">
      <p>
        Ronda de{" "}
        <Link href={`/sala/${e.salaId}/ronda`} className="underline">
          {ronda.salaNombre}
        </Link>
        : {formatoMoneda(ronda.cerrado, ronda.moneda)} cerrados de {formatoMoneda(ronda.comprometido, ronda.moneda)} comprometidos.
      </p>
      {ronda.moneda !== "CLP" ? (
        <p>La ronda no está en pesos. Registra el pago en pesos cuando llegue.</p>
      ) : (
        <>
          <p>
            Sobre lo que falta cobrar: {formatoMoneda(f.fee, "CLP")}, menos {formatoMoneda(f.descuento, "CLP")} ya pagados. Quedan{" "}
            <strong>{formatoMoneda(f.neto, "CLP")}</strong>.
          </p>
          {f.agendado ? (
            <p className="text-tinta-suave">Ya hay un cobro de éxito abierto.</p>
          ) : (
            f.neto > 0 && <BotonResultado accion={cobrarExito.bind(null, e.id)}>Agendar cobro del fee</BotonResultado>
          )}
        </>
      )}
    </div>
  );
}

/** Equipo, ítems de cobro y pagos del encargo, con lo que le toca a cada uno. Solo administradores. */
async function Reparto({ e, items, hoy }: { e: Detalle; items: Item[]; hoy: string }) {
  const almacen = almacenLiquidaciones();
  const [[acuerdo], pagos, cfg] = await Promise.all([almacen.acuerdos({ encargoId: e.id }), almacen.pagos({ encargoId: e.id }), almacenPropuestas().reparto()]);
  const personas = cfg.participantes.map(({ id, nombre }) => ({ id, nombre }));
  const pendientes = Object.fromEntries(items.map((i) => [i.id, pendienteItem(i, pagos, hoy)]));
  const saldo = saldoPorDescontar(items, pagos);
  const abiertos = e.cobros
    .filter((c) => c.itemId && (c.estado === "pendiente" || c.estado === "facturado"))
    .map((c) => ({ ...c, falta: Math.max(0, Math.round((c.monto - pagos.filter((p) => p.cobroId === c.id).reduce((s, p) => s + (p.montoOrigen ?? 0), 0)) * 100) / 100) }));
  const selector = (nombre: string, vacio: string, valor: string | null | undefined, requerido = false) => (
    <select name={nombre} defaultValue={valor ?? ""} required={requerido} className={claseInput}>
      <option value="">{vacio}</option>
      {personas.map((p) => (
        <option key={p.id} value={p.id}>
          {p.nombre}
        </option>
      ))}
    </select>
  );
  return (
    <>
      <Tarjeta titulo="Equipo del encargo">
        <FormResultado key={JSON.stringify(acuerdo ?? null)} accion={guardarEquipo.bind(null, e.id)} boton="Guardar equipo">
          <div className="grid gap-3 sm:grid-cols-3">
            <Campo etiqueta="Consultor 1">{selector("consultorA", "Elige", acuerdo?.consultorA, true)}</Campo>
            <Campo etiqueta="Consultor 2 (opcional)">{selector("consultorB", "Nadie más", acuerdo?.consultorB)}</Campo>
            <Campo etiqueta="Quién trajo al cliente (opcional)">{selector("referidor", "Nadie: queda en la empresa", acuerdo?.referidor)}</Campo>
          </div>
        </FormResultado>
        <p className="mt-2 text-xs text-tinta-suave">
          La división entre los dos consultores se elige en cada ítem. Si falta una persona, agrégala en{" "}
          <Link href="/erp/reparto" className="underline">
            Reparto
          </Link>
          .
        </p>
      </Tarjeta>

      <Tarjeta titulo="Ítems de cobro">
        <Items encargoId={e.id} acuerdo={acuerdo ?? null} items={items} pendientes={pendientes} personas={personas} valores={cfg.valoresItem} hoy={hoy} />
      </Tarjeta>

      <Tarjeta titulo="Pagos y reparto">
        <div className="space-y-5">
          {saldo > 0 && items.some((i) => i.forma === "exito") && (
            <p className="text-sm">
              Ya pagado, por descontar de la comisión de éxito: <strong>{formatoMoneda(saldo, "CLP")}</strong>
            </p>
          )}
          {!acuerdo ? (
            <p className="text-sm text-tinta-suave">Guarda el equipo para registrar pagos.</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-tinta-suave">Agrega un ítem de cobro para registrar pagos.</p>
          ) : (
            <FormPago encargoId={e.id} acuerdo={acuerdo} items={items} cobros={abiertos} pendientes={pendientes} saldo={saldo} personas={personas} hoy={hoy} />
          )}
          <ListaPagos pagos={pagos} items={items} />
        </div>
      </Tarjeta>
    </>
  );
}
