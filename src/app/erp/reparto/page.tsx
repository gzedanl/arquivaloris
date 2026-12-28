import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { formatoMoneda, MONEDAS, NOMBRE_ESTADO_COBRO, type Moneda } from "@/lib/erp/cobranza";
import { almacenEncargos, almacenPropuestas } from "@/lib/erp/datos";
import { fechaChile, hoyChile } from "@/lib/erp/pipeline";
import {
  avisosAsignacion,
  baseNecesariaClp,
  coberturaSueldos,
  liquidoHonorarios,
  mesesDesde,
  DESTINOS,
  LIBERADA,
  MODELOS,
  modeloLiberado,
  NOMBRE_DESTINO,
  NOMBRE_LIBERADA,
  NOMBRE_TIPO_PARTICIPANTE,
  repartirEncargo,
  retenidoPorPropiedad,
  TIPOS_PARTICIPANTE,
  totalizar,
  type Asignacion,
  type ConfigReparto,
  type LineaReparto,
  type Participante,
  type TotalesMoneda,
} from "@/lib/erp/reparto";
import type { Encargo } from "@/lib/erp/tipos";
import { ufDeHoy } from "@/lib/erp/uf";
import { Campo, claseInput } from "../_componentes/Campos";
import { FormAccion } from "../_componentes/Formularios";
import { BotonResultado } from "../_componentes/FormResultado";
import { borrarParticipante, guardarAsignacion, guardarParticipante, guardarSueldos, guardarSupuestosReparto } from "./acciones";

export default function PaginaReparto() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl">Reparto de ingresos</h1>
        <p className="mt-1 max-w-3xl text-sm text-tinta-suave">
          Cuánto le toca a cada socio, a la empresa y a terceros de lo que entra por cada encargo. Toma los cobros de Cobranza,
          descuenta los costos externos y aplica el modelo de la mesa comercial según quién trajo la venta y quién ejecuta.
        </p>
        <p className="mt-2 max-w-3xl text-sm">
          Esta pantalla es una proyección. Lo que se le debe a cada persona por los pagos recibidos está en{" "}
          <Link href="/erp/liquidaciones" className="underline">
            Liquidaciones
          </Link>
          , que usa el reparto de cada ítem de cobro y puede dar otro resultado.
        </p>
      </div>
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </div>
  );
}

const texto = (n: number) => String(n).replace(".", ",");
const pct = (n: number) => `${n.toLocaleString("es-CL", { maximumFractionDigits: 2 })}%`;

async function Contenido() {
  const yo = await exigirEquipo();
  const admin = yo.rol === "admin";
  const [cfg, encargos, cobros, calc, ufHoy] = await Promise.all([
    almacenPropuestas().reparto(),
    almacenEncargos().listar({}),
    almacenEncargos().cobros({}),
    almacenPropuestas().calculadora(),
    ufDeHoy(),
  ]);

  const porEncargo = encargos.map((e) => {
    const propios = cobros.filter((c) => c.encargoId === e.id);
    const a = cfg.encargos[e.id];
    return { e, propios, a, cobrado: repartirEncargo(propios, a, cfg, true), proyectado: repartirEncargo(propios, a, cfg, false) };
  });
  const cobrado = totalizar(porEncargo.flatMap((x) => x.cobrado.lineas), porEncargo.map((x) => x.cobrado.deficit));
  const proyectado = totalizar(porEncargo.flatMap((x) => x.proyectado.lineas), porEncargo.map((x) => x.proyectado.deficit));
  const monedas = MONEDAS.filter((m) => proyectado[m] || cobrado[m]);

  return (
    <div className="space-y-10">
      {cfg.participantes.length === 0 && (
        <p className="rounded-lg border border-acento/40 bg-acento/10 p-4 text-sm">
          Aún no hay participantes. {admin ? "Agrega a los socios (y a inversionistas o referidos si corresponde) más abajo." : "Pídele a un administrador que los cargue."}
        </p>
      )}

      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Cuánto le toca a cada uno</h2>
        {monedas.length === 0 && <p className="text-sm text-tinta-suave">Todavía no hay cobros en Cobranza.</p>}
        {monedas.map((m) => (
          <Resumen key={m} moneda={m} cobrado={cobrado[m]} proyectado={proyectado[m]} participantes={cfg.participantes} />
        ))}
        <p className="text-xs text-tinta-suave">
          Cobrado: solo cobros marcados como pagados. Proyectado: todos los cobros agendados que no están anulados, pagados o no.
          Montos netos de IVA, en la moneda de cada cobro.
        </p>
      </section>

      <Sueldos cfg={cfg} lineas={porEncargo.flatMap((x) => x.proyectado.lineas)} valorUf={cfg.sueldos.valorUfClp ?? calc.valorUfClp ?? ufHoy} admin={admin} />

      <section className="space-y-4">
        <h2 className="font-serif text-2xl">Por encargo</h2>
        {porEncargo.length === 0 && (
          <p className="text-sm text-tinta-suave">
            No hay encargos. Se abren desde una <Link href="/erp/propuestas" className="underline">propuesta aceptada</Link>.
          </p>
        )}
        {porEncargo.map(({ e, a, proyectado: p }) => (
          <TarjetaEncargo key={e.id} e={e} a={a} lineas={p.lineas} cfg={cfg} admin={admin} />
        ))}
      </section>

      <Supuestos cfg={cfg} admin={admin} />
    </div>
  );
}

function Resumen({ moneda, cobrado, proyectado, participantes }: { moneda: Moneda; cobrado?: TotalesMoneda; proyectado?: TotalesMoneda; participantes: Participante[] }) {
  const f = (n: number | undefined) => formatoMoneda(n ?? 0, moneda);
  const ids = new Set([...Object.keys(cobrado?.porParticipante ?? {}), ...Object.keys(proyectado?.porParticipante ?? {})]);
  const filas: { nombre: string; detalle?: string; c: number; p: number; fuerte?: boolean }[] = [
    ...participantes
      .filter((x) => ids.has(x.id))
      .map((x) => ({ nombre: x.nombre, detalle: NOMBRE_TIPO_PARTICIPANTE[x.tipo], c: cobrado?.porParticipante[x.id] ?? 0, p: proyectado?.porParticipante[x.id] ?? 0, fuerte: true })),
    ...[...ids]
      .filter((id) => !participantes.some((x) => x.id === id))
      .map((id) => ({ nombre: "Participante borrado", detalle: id, c: cobrado?.porParticipante[id] ?? 0, p: proyectado?.porParticipante[id] ?? 0 })),
    { nombre: "Empresa: basal", c: cobrado?.destinos.basal ?? 0, p: proyectado?.destinos.basal ?? 0 },
    { nombre: "Empresa: reinversión", c: cobrado?.destinos.reinversion ?? 0, p: proyectado?.destinos.reinversion ?? 0 },
    { nombre: "Sin asignar", detalle: "venta o ejecución sin dueño", c: cobrado?.sinAsignar ?? 0, p: proyectado?.sinAsignar ?? 0 },
    { nombre: "Costos externos", detalle: "proveedores", c: cobrado?.costo ?? 0, p: proyectado?.costo ?? 0 },
  ];
  const propiedad = proyectado ? retenidoPorPropiedad(proyectado, participantes) : {};
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border border-borde bg-white">
        <table className="columna-fija w-full text-sm">
          <thead className="border-b border-borde text-left text-xs text-tinta-suave">
            <tr>
              <th className="px-3 py-2 font-normal">En {moneda}</th>
              <th className="px-3 py-2 text-right font-normal">Cobrado</th>
              <th className="px-3 py-2 text-right font-normal">Proyectado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-borde">
            {filas.map((x, i) => (
              <tr key={i} className={x.c === 0 && x.p === 0 && !x.fuerte ? "text-tinta-suave" : ""}>
                <td className="px-3 py-2">
                  <span className={x.fuerte ? "font-medium" : ""}>{x.nombre}</span>
                  {x.detalle && <span className="block text-xs text-tinta-suave">{x.detalle}</span>}
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap">{f(x.c)}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap">{f(x.p)}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-tinta font-semibold">
              <td className="px-3 py-2">Total ingresos</td>
              <td className="px-3 py-2 text-right whitespace-nowrap">{f(cobrado?.ingreso)}</td>
              <td className="px-3 py-2 text-right whitespace-nowrap">{f(proyectado?.ingreso)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      {(cobrado?.deficit ?? 0) > 0 && (
        <p className="text-sm text-alerta">
          Faltan {f(cobrado?.deficit)} de cobros para cubrir costos externos ya comprometidos: hasta recuperarlos no se reparte esa parte.
        </p>
      )}
      {Object.keys(propiedad).length > 0 && (
        <p className="text-xs text-tinta-suave">
          Lo retenido por la empresa (basal + reinversión) no se reparte. Como referencia, según la propiedad corresponde a:{" "}
          {participantes
            .filter((x) => propiedad[x.id])
            .map((x) => `${x.nombre} ${f(propiedad[x.id])}`)
            .join(" · ")}
          .
        </p>
      )}
    </div>
  );
}

function TarjetaEncargo({ e, a, lineas, cfg, admin }: { e: Encargo; a?: Asignacion; lineas: LineaReparto[]; cfg: ConfigReparto; admin: boolean }) {
  const avisos = avisosAsignacion(a);
  const nombre = (id: string) => cfg.participantes.find((p) => p.id === id)?.nombre ?? "Participante borrado";
  const quien = (l: { participanteId: string; pct: number }[]) => (l.length ? l.map((x) => `${nombre(x.participanteId)} ${pct(x.pct)}`).join(", ") : "nadie");
  const visibles = cfg.participantes.filter((p) => lineas.some((l) => l.porParticipante[p.id]));
  return (
    <article className="rounded-lg border border-borde bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-serif text-xl">
          <Link href={`/erp/encargos/${e.id}`} className="hover:underline">
            {e.nombre}
          </Link>{" "}
          <span className="text-sm text-tinta-suave">· {e.empresa}</span>
        </h3>
        <span className="text-xs text-tinta-suave">{e.estado}</span>
      </div>
      <p className="mt-1 text-sm">
        {a?.todoBasal ? "Todo a basal de la empresa" : <>Venta: {quien(a?.venta ?? [])} · Ejecución: {quien(a?.ejecucion ?? [])}</>}
        {a?.terceros.length ? ` · Terceros: ${quien(a.terceros)}` : ""}
        {a?.costoExterno ? ` · Costo externo ${formatoMoneda(a.costoExterno, a.monedaCosto)}` : ""}
      </p>
      {avisos.length > 0 && (
        <ul className="mt-2 list-disc pl-5 text-sm text-acento">
          {avisos.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      )}

      {lineas.length > 0 ? (
        <div className="mt-3 overflow-x-auto">
          <table className="columna-fija w-full text-sm">
            <thead className="border-b border-borde text-left text-xs text-tinta-suave">
              <tr>
                <th className="px-2 py-2 font-normal">Cobro</th>
                <th className="px-2 py-2 text-right font-normal">Monto</th>
                <th className="px-2 py-2 text-right font-normal">Costo</th>
                <th className="px-2 py-2 text-right font-normal">Base</th>
                <th className="px-2 py-2 text-right font-normal">Modelo</th>
                {visibles.map((p) => (
                  <th key={p.id} className="px-2 py-2 text-right font-normal">
                    {p.nombre}
                  </th>
                ))}
                <th className="px-2 py-2 text-right font-normal">Empresa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borde">
              {lineas.map((l) => (
                <tr key={l.cobro.id}>
                  <td className="px-2 py-2">
                    {l.cobro.concepto}
                    <span className="block text-xs text-tinta-suave">
                      {fechaChile(l.cobro.vence)} · {NOMBRE_ESTADO_COBRO[l.cobro.estado]}
                    </span>
                  </td>
                  <Monto n={l.cobro.monto} m={l.cobro.moneda} />
                  <Monto n={l.costo} m={l.cobro.moneda} />
                  <Monto n={l.base} m={l.cobro.moneda} />
                  <td className="px-2 py-2 text-right text-xs whitespace-nowrap text-tinta-suave">{l.pct.map((x) => texto(x)).join("/")}</td>
                  {visibles.map((p) => (
                    <Monto key={p.id} n={l.porParticipante[p.id] ?? 0} m={l.cobro.moneda} />
                  ))}
                  <Monto n={l.destinos.basal + l.destinos.reinversion} m={l.cobro.moneda} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-3 text-sm text-tinta-suave">Sin cobros agendados.</p>
      )}

      {admin && cfg.participantes.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm underline">Definir quién vendió, quién ejecuta y los costos</summary>
          <FormAccion accion={guardarAsignacion.bind(null, e.id)} boton="Guardar reparto" className="mt-3">
            <div className="overflow-x-auto">
              <table className="text-sm">
                <thead className="text-left text-xs text-tinta-suave">
                  <tr>
                    <th className="py-1 pr-3 font-normal">Participante</th>
                    <th className="px-2 py-1 font-normal">Trajo la venta (%)</th>
                    <th className="px-2 py-1 font-normal">Ejecuta (%)</th>
                    <th className="px-2 py-1 font-normal">Tercero: % de la base</th>
                  </tr>
                </thead>
                <tbody>
                  {cfg.participantes.map((p) => {
                    const v = (l: { participanteId: string; pct: number }[] | undefined) => {
                      const x = l?.find((y) => y.participanteId === p.id);
                      return x ? texto(x.pct) : "";
                    };
                    return (
                      <tr key={p.id}>
                        <td className="py-1 pr-3">{p.nombre}</td>
                        {(["venta", "ejecucion", "terceros"] as const).map((k) => (
                          <td key={k} className="px-2 py-1">
                            <input name={`${k}_${p.id}`} inputMode="decimal" defaultValue={v(a?.[k])} aria-label={`${p.nombre}: ${k}`} className={`${claseInput} w-24`} />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <label className="mt-3 flex items-center gap-2 text-sm">
              <input type="checkbox" name="todoBasal" value="si" defaultChecked={a?.todoBasal} className="h-4 w-4" />
              Todo a basal: lo que deje este encargo queda en la caja de la empresa (ignora venta y ejecución)
            </label>
            <div className="mt-3 grid max-w-md gap-3 sm:grid-cols-2">
              <Campo etiqueta="Costo externo del encargo (neto)">
                <input name="costoExterno" inputMode="decimal" defaultValue={a ? texto(a.costoExterno) : "0"} className={claseInput} />
              </Campo>
              <Campo etiqueta="Moneda del costo">
                <select name="monedaCosto" defaultValue={a?.monedaCosto ?? "UF"} className={claseInput}>
                  {MONEDAS.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </Campo>
            </div>
            <p className="mt-2 text-xs text-tinta-suave">
              Venta y ejecución deben sumar 100% cada una. Los terceros (inversionistas, referidos) se llevan su porcentaje de la
              base antes de aplicar el modelo; déjalo vacío si no aplica.
            </p>
          </FormAccion>
        </details>
      )}
    </article>
  );
}

function Monto({ n, m }: { n: number; m: Moneda }) {
  return <td className={`px-2 py-2 text-right whitespace-nowrap ${n ? "" : "text-tinta-suave"}`}>{formatoMoneda(n, m)}</td>;
}

function Supuestos({ cfg, admin }: { cfg: ConfigReparto; admin: boolean }) {
  const elegido = Object.entries(MODELOS).find(([, m]) => m.pct.every((v, i) => v === cfg.modelo[i]))?.[0] ?? "D";
  const lib = modeloLiberado(cfg.modelo, cfg.liberada);
  return (
    <section className="space-y-4">
      <h2 className="font-serif text-2xl">Supuestos</h2>
      <div className="rounded-lg border border-borde bg-white p-5 text-sm">
        <p>
          <span className="font-medium">Modelo vigente:</span>{" "}
          {DESTINOS.map((d, i) => `${NOMBRE_DESTINO[d]} ${pct(cfg.modelo[i])}`).join(" · ")}
        </p>
        <p className="mt-1">
          <span className="font-medium">Mensualidades siguientes</span> (sin comisión de venta, {NOMBRE_LIBERADA[cfg.liberada].toLowerCase()}):{" "}
          {DESTINOS.map((d, i) => `${NOMBRE_DESTINO[d]} ${pct(lib[i])}`).join(" · ")}
        </p>
        <p className="mt-1">
          <span className="font-medium">Fee de éxito:</span> {cfg.exitoConVenta ? "paga comisión de venta, como un pago único" : "sin comisión de venta, como una mensualidad posterior"}.
        </p>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-tinta-suave">
          <li>Pago único: la comisión de venta se paga en cada cuota cobrada.</li>
          <li>Servicio mensual: la comisión se paga solo en la primera mensualidad del encargo.</li>
          <li>Los costos externos se descuentan antes de repartir; si superan lo cobrado, el déficit se recupera con los cobros siguientes.</li>
          <li>La parte de venta y de ejecución se divide entre quienes la tengan asignada en cada encargo.</li>
        </ul>
      </div>

      {admin ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-lg border border-borde bg-white p-5">
            <h3 className="mb-3 font-serif text-xl">Modelo de reparto</h3>
            <FormAccion accion={guardarSupuestosReparto} boton="Guardar">
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo etiqueta="Modelo" className="sm:col-span-2">
                  <select name="modelo" defaultValue={elegido} className={claseInput}>
                    {Object.entries(MODELOS).map(([k, m]) => (
                      <option key={k} value={k}>
                        {m.nombre}
                      </option>
                    ))}
                    <option value="D">Personalizado (usa los porcentajes de abajo)</option>
                  </select>
                </Campo>
                {DESTINOS.map((d, i) => (
                  <Campo key={d} etiqueta={`${NOMBRE_DESTINO[d]} (%)`}>
                    <input name={`pct_${d}`} inputMode="decimal" defaultValue={texto(cfg.modelo[i])} className={claseInput} />
                  </Campo>
                ))}
                <Campo etiqueta="Comisión liberada en mensualidades siguientes">
                  <select name="liberada" defaultValue={cfg.liberada} className={claseInput}>
                    {LIBERADA.map((l) => (
                      <option key={l} value={l}>
                        {NOMBRE_LIBERADA[l]}
                      </option>
                    ))}
                  </select>
                </Campo>
                <Campo etiqueta="Fee de éxito">
                  <select name="exitoConVenta" defaultValue={cfg.exitoConVenta ? "si" : "no"} className={claseInput}>
                    <option value="si">Con comisión de venta</option>
                    <option value="no">Sin comisión de venta</option>
                  </select>
                </Campo>
              </div>
            </FormAccion>
          </section>
          <section className="rounded-lg border border-borde bg-white p-5">
            <h3 className="mb-3 font-serif text-xl">Participantes</h3>
            <ul className="mb-4 divide-y divide-borde text-sm">
              {cfg.participantes.map((p) => (
                <li key={p.id} className="py-2">
                  <details>
                    <summary className="cursor-pointer">
                      <span className="font-medium">{p.nombre}</span> · {NOMBRE_TIPO_PARTICIPANTE[p.tipo]}
                      {p.propiedadPct > 0 && ` · ${pct(p.propiedadPct)} de la propiedad`}
                    </summary>
                    <div className="mt-2 space-y-3">
                      <FormAccion accion={guardarParticipante} boton="Guardar cambios">
                        <input type="hidden" name="id" value={p.id} />
                        <CamposParticipante p={p} />
                      </FormAccion>
                      <BotonResultado accion={borrarParticipante.bind(null, p.id)} confirmar={`¿Borrar a "${p.nombre}"?`} peligro>
                        Borrar
                      </BotonResultado>
                    </div>
                  </details>
                </li>
              ))}
              {cfg.participantes.length === 0 && <li className="py-2 text-tinta-suave">Sin participantes.</li>}
            </ul>
            <h4 className="mb-2 text-sm font-semibold">Agregar participante</h4>
            <FormAccion accion={guardarParticipante} boton="Agregar" limpiar>
              <CamposParticipante />
            </FormAccion>
          </section>
        </div>
      ) : (
        <p className="text-sm text-tinta-suave">Solo un administrador cambia el modelo, los participantes o el reparto de cada encargo.</p>
      )}
    </section>
  );
}

function CamposParticipante({ p }: { p?: Participante }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Campo etiqueta="Nombre" className="sm:col-span-3">
        <input name="nombre" required maxLength={120} defaultValue={p?.nombre} className={claseInput} />
      </Campo>
      <Campo etiqueta="Tipo">
        <select name="tipo" defaultValue={p?.tipo ?? "socio"} className={claseInput}>
          {TIPOS_PARTICIPANTE.map((t) => (
            <option key={t} value={t}>
              {NOMBRE_TIPO_PARTICIPANTE[t]}
            </option>
          ))}
        </select>
      </Campo>
      <Campo etiqueta="Propiedad de la empresa (%)" className="sm:col-span-2">
        <input name="propiedadPct" inputMode="decimal" defaultValue={p ? texto(p.propiedadPct) : "0"} className={claseInput} />
      </Campo>
    </div>
  );
}


const clp = (n: number) => formatoMoneda(n, "CLP");
const NOMBRE_MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const nombreMes = (m: string) => `${NOMBRE_MES[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;

function Sueldos({ cfg, lineas, valorUf, admin }: { cfg: ConfigReparto; lineas: LineaReparto[]; valorUf: number | null; admin: boolean }) {
  const s = cfg.sueldos;
  const socios = cfg.participantes.filter((p) => p.tipo === "socio");
  const meses = mesesDesde(hoyChile(), 12);
  const c = coberturaSueldos(lineas, meses, s, valorUf, socios.length);
  const necesaria = baseNecesariaClp(cfg.modelo[1], s.gastosFijosClp, s.sueldoBrutoClp, socios.length);
  const ret = s.retencionPct.toLocaleString("es-CL");
  const variable12 = (id: string) => meses.reduce((x, m) => x + (c.variable[m]?.[id] ?? 0), 0);
  return (
    <section className="space-y-3">
      <h2 className="font-serif text-2xl">¿Alcanza para un sueldo de los socios?</h2>
      <p className="max-w-3xl text-sm text-tinta-suave">
        El basal es caja de la empresa: primero paga los gastos fijos. Lo que sobra es lo máximo que se podría pagar como sueldo
        fijo a los socios sin desfinanciar la empresa, con boleta de honorarios (líquido = bruto − {ret}% de retención, que la
        empresa entera al SII). Próximos 12 meses, según los cobros agendados.
      </p>
      {!valorUf && <p className="text-sm text-alerta">Falta el valor de la UF para pasar los cobros en UF a pesos.</p>}
      {socios.length === 0 && <p className="text-sm text-alerta">No hay participantes de tipo socio.</p>}

      <div className="grid gap-3 sm:grid-cols-3">
        <Dato titulo="Basal promedio al mes" valor={clp(c.promedioBasalClp)} nota={`Gastos fijos: ${clp(s.gastosFijosClp)}`} />
        <Dato
          titulo="Sueldo posible por socio (promedio)"
          valor={`${clp(c.brutoPromedioClp)} bruto`}
          nota={`${clp(c.liquidoPromedioClp)} líquido`}
          alerta={c.brutoPromedioClp === 0}
        />
        {s.sueldoBrutoClp > 0 ? (
          <Dato
            titulo={`Sueldo buscado: ${clp(s.sueldoBrutoClp)} bruto c/u`}
            valor={`${c.mesesCubiertos} de 12 meses`}
            nota={`${clp(liquidoHonorarios(s.sueldoBrutoClp, s.retencionPct))} líquido. Necesita repartir ${necesaria === null ? "—" : clp(necesaria)} al mes.`}
            alerta={c.mesesCubiertos < 12}
          />
        ) : (
          <Dato titulo="Sueldo buscado" valor="Sin definir" nota="Defínelo abajo para ver cuántos meses alcanza." />
        )}
      </div>

      <div className="overflow-x-auto rounded-lg border border-borde bg-white">
        <table className="columna-fija w-full text-sm">
          <thead className="border-b border-borde text-left text-xs text-tinta-suave">
            <tr>
              <th className="px-3 py-2 font-normal">Mes</th>
              <th className="px-3 py-2 text-right font-normal">Basal</th>
              <th className="px-3 py-2 text-right font-normal">Gastos fijos</th>
              <th className="px-3 py-2 text-right font-normal">Sobra</th>
              <th className="px-3 py-2 text-right font-normal">Bruto por socio</th>
              <th className="px-3 py-2 text-right font-normal">Líquido por socio</th>
              {s.sueldoBrutoClp > 0 && <th className="px-3 py-2 text-right font-normal">Sueldo buscado</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-borde">
            {c.filas.map((f) => (
              <tr key={f.mes}>
                <td className="px-3 py-2">{nombreMes(f.mes)}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap">{clp(f.basalClp)}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap">{clp(f.gastosFijosClp)}</td>
                <td className={`px-3 py-2 text-right whitespace-nowrap ${f.disponibleClp < 0 ? "text-alerta" : ""}`}>{clp(f.disponibleClp)}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap">{clp(f.brutoPosibleClp)}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap">{clp(f.liquidoPosibleClp)}</td>
                {s.sueldoBrutoClp > 0 && (
                  <td className={`px-3 py-2 text-right whitespace-nowrap ${f.faltaClp > 0 ? "text-alerta" : "text-operable"}`}>
                    {f.faltaClp > 0 ? `Faltan ${clp(f.faltaClp)}` : "Alcanza"}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {socios.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-borde bg-white">
          <table className="columna-fija w-full text-sm">
            <thead className="border-b border-borde text-left text-xs text-tinta-suave">
              <tr>
                <th className="px-3 py-2 font-normal">Además, por venta y ejecución (12 meses)</th>
                <th className="px-3 py-2 text-right font-normal">Bruto</th>
                <th className="px-3 py-2 text-right font-normal">Líquido (−{ret}%)</th>
                <th className="px-3 py-2 text-right font-normal">Líquido al mes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borde">
              {socios.map((p) => {
                const v = variable12(p.id);
                return (
                  <tr key={p.id}>
                    <td className="px-3 py-2 font-medium">{p.nombre}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">{clp(v)}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">{clp(liquidoHonorarios(v, s.retencionPct))}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">{clp(liquidoHonorarios(v, s.retencionPct) / 12)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-tinta-suave">
        Si se paga un sueldo fijo además de venta y ejecución, se remunera dos veces el mismo trabajo (alerta de la mesa
        comercial). La alternativa es pagarlo como anticipo y descontarlo de lo variable de cada socio.
        {c.sinConvertir > 0 && ` ${c.sinConvertir} cobros quedan fuera por estar en una moneda que no se convierte a pesos.`}
      </p>

      {admin && (
        <details className="rounded-lg border border-borde bg-white p-5">
          <summary className="cursor-pointer text-sm font-medium">Cambiar gastos fijos, sueldo buscado y retención</summary>
          <FormAccion accion={guardarSueldos} boton="Guardar" className="mt-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Campo etiqueta="Gastos fijos sin socios ($ al mes)">
                <input name="gastosFijosClp" inputMode="decimal" defaultValue={s.gastosFijosClp ? texto(s.gastosFijosClp) : ""} className={claseInput} />
              </Campo>
              <Campo etiqueta="Sueldo bruto buscado por socio ($ al mes)">
                <input name="sueldoBrutoClp" inputMode="decimal" defaultValue={s.sueldoBrutoClp ? texto(s.sueldoBrutoClp) : ""} className={claseInput} />
              </Campo>
              <Campo etiqueta="Retención boleta de honorarios (%)">
                <input name="retencionPct" inputMode="decimal" defaultValue={texto(s.retencionPct)} className={claseInput} />
              </Campo>
              <Campo etiqueta="Valor UF en $ (vacío = automático)">
                <input name="valorUfClp" inputMode="decimal" defaultValue={s.valorUfClp ? texto(s.valorUfClp) : ""} className={claseInput} />
              </Campo>
            </div>
          </FormAccion>
        </details>
      )}
    </section>
  );
}

function Dato({ titulo, valor, nota, alerta = false }: { titulo: string; valor: string; nota?: string; alerta?: boolean }) {
  return (
    <div className="rounded-lg border border-borde bg-white p-4">
      <p className="text-xs text-tinta-suave">{titulo}</p>
      <p className={`mt-1 text-2xl font-semibold ${alerta ? "text-alerta" : "text-acento"}`}>{valor}</p>
      {nota && <p className="mt-1 text-xs text-tinta-suave">{nota}</p>}
    </div>
  );
}
