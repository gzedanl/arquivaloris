import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { contextoInterno, veRonda } from "@/lib/sala/acceso";
import { ETAPAS_RONDA, ORIGENES, formatoMonto, resumirRonda, type EtapaRonda } from "@/lib/sala/calculos";
import { listarCarpetasYDocumentos, listarInversionistas, listarVistas, type Carpeta, type Inversionista } from "@/lib/sala/datos";
import { agregarInversionista, guardarAccesoInversionista, guardarInversionista, invitarInversionista } from "../../acciones";
import { BotonAccion, FormAccion, claseCampo, claseEtiqueta } from "../../_componentes/Formularios";
import { fechaHora } from "../../_componentes/formato";

export default function Ronda({ params }: PageProps<"/sala/[salaId]/ronda">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({ params }: { params: PageProps<"/sala/[salaId]/ronda">["params"] }) {
  const { salaId } = await params;
  const { sala, rol } = await contextoInterno(salaId, veRonda);
  const [invs, { carpetas }, vistas] = await Promise.all([
    listarInversionistas(sala.id),
    listarCarpetasYDocumentos(sala.id),
    listarVistas(sala.id),
  ]);
  const r = resumirRonda(invs, sala.metaMonto, sala.feeExitoPct, sala.feeMinimo);
  const m = (n: number | null) => formatoMonto(n, sala.moneda);
  const esEquipo = rol === "equipo";
  const ultimaVista = new Map<string, string>();
  for (const v of vistas) if (v.inversionistaId && !ultimaVista.has(v.inversionistaId)) ultimaVista.set(v.inversionistaId, v.inicio);

  return (
    <div className="space-y-8">
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { t: "Meta", v: m(r.meta) },
          { t: "Comprometido (ofertas y cierres)", v: m(r.comprometido) },
          { t: "Cerrado", v: m(r.cerrado), s: r.avanceMeta !== null ? `${r.avanceMeta}% de la meta` : "" },
          {
            t: `Fee de éxito (${r.feePct}%) sobre lo cerrado`,
            v: m(r.fee),
            s: r.aplicaMinimo ? "Aplica el fee mínimo" : r.feeMinimo !== null ? `Mínimo ${m(r.feeMinimo)}` : "",
          },
        ].map((k) => (
          <div key={k.t} className="rounded-lg border border-borde bg-white p-3 sm:p-4">
            <p className="text-xs text-tinta-suave">{k.t}</p>
            <p className="font-serif text-lg lg:text-2xl">{k.v}</p>
            {k.s && <p className="text-xs text-tinta-suave">{k.s}</p>}
          </div>
        ))}
      </section>
      {r.meta !== null && r.meta > 0 && (
        <div className="h-3 overflow-hidden rounded bg-tinta/10" title="Avance contra la meta">
          <div className="h-3 bg-operable" style={{ width: `${Math.min(100, (r.cerrado / r.meta) * 100)}%` }} />
        </div>
      )}
      <p className="text-sm text-tinta-suave">
        Cerrado por origen: Arquivaloris {m(r.cerradoPorOrigen.consultora)} · Cliente {m(r.cerradoPorOrigen.cliente)} · Otro{" "}
        {m(r.cerradoPorOrigen.otro)}. Cada cambio de etapa, origen y monto queda en el registro con fecha y autor.
      </p>

      <section className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {(Object.keys(ETAPAS_RONDA) as EtapaRonda[]).map((e) => (
          <div key={e} className="rounded-md border border-borde bg-white p-3 text-center">
            <p className="font-serif text-2xl">{r.porEtapa[e]}</p>
            <p className="text-xs text-tinta-suave">{ETAPAS_RONDA[e]}</p>
          </div>
        ))}
      </section>

      <section className="rounded-lg border border-borde bg-white">
        <header className="border-b border-borde px-4 py-3">
          <h2 className="font-serif text-xl">Inversionistas</h2>
        </header>
        {invs.length === 0 ? (
          <p className="px-4 py-4 text-sm text-tinta-suave">Aún no hay inversionistas registrados.</p>
        ) : (
          <ul className="divide-y divide-borde">
            {invs.map((i) => (
              <FilaInversionista
                key={i.id}
                i={i}
                salaId={sala.id}
                moneda={sala.moneda}
                esEquipo={esEquipo}
                carpetas={carpetas}
                ultimaVista={ultimaVista.get(i.id) ?? null}
              />
            ))}
          </ul>
        )}
      </section>

      {esEquipo && (
        <section className="rounded-lg border border-borde bg-white p-5">
          <h2 className="font-serif text-xl">Registrar inversionista</h2>
          <p className="mt-1 text-sm text-tinta-suave">
            Registrarlo no le da acceso: eso ocurre al invitarlo, con la sala abierta. El origen respalda el fee de éxito.
          </p>
          <FormAccion accion={agregarInversionista.bind(null, sala.id)} boton="Registrar" className="mt-3">
            <CamposInversionista moneda={sala.moneda} />
          </FormAccion>
        </section>
      )}
    </div>
  );
}

function estadoAcceso(i: Inversionista) {
  if (!i.vinculado) return { texto: "Sin invitar", clase: "text-tinta-suave" };
  if (!i.accesoActivo) return { texto: "Acceso pausado", clase: "text-alerta" };
  if (!i.ndaAceptadoAt) return { texto: "Invitado, sin acuerdo", clase: "text-acento" };
  return { texto: `Acuerdo aceptado ${fechaHora(i.ndaAceptadoAt)}`, clase: "text-operable" };
}

function FilaInversionista({
  i,
  salaId,
  moneda,
  esEquipo,
  carpetas,
  ultimaVista,
}: {
  i: Inversionista;
  salaId: string;
  moneda: string;
  esEquipo: boolean;
  carpetas: Carpeta[];
  ultimaVista: string | null;
}) {
  const acc = estadoAcceso(i);
  return (
    <li className="px-4 py-3">
      <details>
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className="min-w-40 flex-1">
            <span className="font-medium">{i.nombre}</span>
            {i.organizacion && <span className="text-tinta-suave"> · {i.organizacion}</span>}
          </span>
          <span className="rounded bg-tinta/5 px-2 py-0.5 text-xs">{ETAPAS_RONDA[i.etapa]}</span>
          <span className="text-xs text-tinta-suave">{ORIGENES[i.origen]}</span>
          <span className="w-32 text-right text-xs">{formatoMonto(i.montoCerrado ?? i.montoComprometido, moneda)}</span>
          <span className={`text-xs ${acc.clase}`}>{acc.texto}</span>
          {ultimaVista && <span className="text-xs text-tinta-suave">Última vista {fechaHora(ultimaVista)}</span>}
        </summary>
        <div className="mt-4 space-y-5 text-sm">
          <p className="text-tinta-suave">
            {i.correo} · registrado {fechaHora(i.createdAt)}
            {i.invitadoAt && ` · invitado ${fechaHora(i.invitadoAt)}`}
          </p>
          {!esEquipo && i.notas && <p className="whitespace-pre-wrap">{i.notas}</p>}
          {esEquipo && (
            <>
              <FormAccion accion={guardarInversionista.bind(null, salaId, i.id)} boton="Guardar">
                <CamposInversionista moneda={moneda} i={i} />
              </FormAccion>
              <div className="rounded-md border border-borde p-4">
                <h3 className="font-medium">Acceso a la sala</h3>
                <FormAccion accion={guardarAccesoInversionista.bind(null, salaId, i.id)} boton="Guardar acceso" className="mt-2 space-y-2">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" name="activo" defaultChecked={i.accesoActivo} /> Acceso activo
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" name="descargar" defaultChecked={i.puedeDescargar} /> Puede descargar (los PDF salen con marca de
                    agua)
                  </label>
                  <fieldset className="space-y-1">
                    <label className="flex items-center gap-2">
                      <input type="checkbox" name="todas" defaultChecked={i.carpetasPermitidas === null} /> Todas las carpetas (solo lo
                      publicado)
                    </label>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 pl-6 text-xs">
                      {carpetas.map((c) => (
                        <label key={c.id} className="flex items-center gap-1">
                          <input type="checkbox" name="carpetas" value={c.id} defaultChecked={i.carpetasPermitidas?.includes(c.id) ?? false} />
                          {c.nombre}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </FormAccion>
                <div className="mt-3 border-t border-borde pt-3">
                  <BotonAccion accion={invitarInversionista.bind(null, salaId, i.id)} variante="primario" confirmar={`¿Enviar el enlace de ingreso a ${i.correo}?`}>
                    {i.vinculado ? "Reenviar invitación" : "Invitar a la sala"}
                  </BotonAccion>
                </div>
              </div>
            </>
          )}
        </div>
      </details>
    </li>
  );
}

function CamposInversionista({ moneda, i }: { moneda: string; i?: Inversionista }) {
  return (
    <div className="grid gap-3 sm:grid-cols-4">
      <label className={claseEtiqueta}>
        Nombre
        <input name="nombre" required maxLength={200} defaultValue={i?.nombre} className={claseCampo} />
      </label>
      {!i && (
        <label className={claseEtiqueta}>
          Correo
          <input name="correo" type="email" required className={claseCampo} />
        </label>
      )}
      <label className={claseEtiqueta}>
        Organización
        <input name="organizacion" maxLength={200} defaultValue={i?.organizacion ?? ""} className={claseCampo} />
      </label>
      <label className={claseEtiqueta}>
        Etapa
        <select name="etapa" defaultValue={i?.etapa ?? "contactado"} className={claseCampo}>
          {Object.entries(ETAPAS_RONDA).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label className={claseEtiqueta}>
        Origen
        <select name="origen" defaultValue={i?.origen ?? "consultora"} className={claseCampo}>
          {Object.entries(ORIGENES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label className={claseEtiqueta}>
        Comprometido ({moneda})
        <input name="montoComprometido" inputMode="decimal" defaultValue={i?.montoComprometido ?? ""} className={claseCampo} />
      </label>
      <label className={claseEtiqueta}>
        Cerrado ({moneda})
        <input name="montoCerrado" inputMode="decimal" defaultValue={i?.montoCerrado ?? ""} className={claseCampo} />
      </label>
      <label className={`${claseEtiqueta} sm:col-span-4`}>
        Notas internas
        <textarea name="notas" rows={2} maxLength={5000} defaultValue={i?.notas ?? ""} className={claseCampo} />
      </label>
    </div>
  );
}
