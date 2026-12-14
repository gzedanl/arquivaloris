import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { GraficoCaja } from "@/components/tablero/GraficoCaja";
import { Kpi, Seccion, SinDatos, Tabla } from "@/components/tablero/Kpi";
import { baseProyeccion, type SemanaCaja } from "@/lib/tablero/calculos/caja";
import { diaMes, fechaCorta } from "@/lib/tablero/fechas";
import { dias, millones, pct, pesos } from "@/lib/tablero/formato";
import { obtenerTablero } from "../comun";

export default function Caja(props: PageProps<"/tablero/[empresa]/caja">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido {...props} />
    </Suspense>
  );
}

const FILAS: { k: keyof SemanaCaja; nombre: string; signo: 1 | -1 }[] = [
  { k: "cobrosCartera", nombre: "Cobros de la cartera actual", signo: 1 },
  { k: "cobrosVentasNuevas", nombre: "Cobros de ventas nuevas", signo: 1 },
  { k: "proveedores", nombre: "Proveedores", signo: -1 },
  { k: "remuneraciones", nombre: "Remuneraciones", signo: -1 },
  { k: "impuestos", nombre: "Impuestos (IVA y PPM)", signo: -1 },
  { k: "otros", nombre: "Otros egresos fijos", signo: -1 },
];

const m = (n: number) => (n === 0 ? "—" : (n / 1e6).toFixed(1).replace(".", ","));

async function Contenido({ params, searchParams }: PageProps<"/tablero/[empresa]/caja">) {
  const [{ ficha, datos, analisis: a }, sp] = await Promise.all([obtenerTablero(params), searchParams]);
  if (!a) return <SinDatos>Sube la cartola, las cuentas por cobrar y por pagar en Datos para proyectar la caja.</SinDatos>;
  const esc = sp.escenario === "estresado" ? "estresado" : "base";
  const p = a.caja[esc];
  const s = ficha.supuestos;
  const b = baseProyeccion(datos, s, a.corte);
  const href = (e: string) => `/tablero/${ficha.empresaId}/caja?escenario=${e}`;

  return (
    <div className="space-y-8">
      {!datos.banco.length && (
        <p className="rounded-md bg-alerta/10 p-3 text-sm text-alerta">Sin cartola cargada: la proyección parte de un saldo de $0.</p>
      )}
      <Seccion titulo="Saldo proyectado">
        <GraficoCaja
          alto={300}
          minimo={s.caja.saldoMinimo}
          puntos={[
            { etiqueta: "Hoy", base: a.caja.base.saldoHoy, estresado: a.caja.estresado.saldoHoy },
            ...a.caja.base.semanas.map((w, i) => ({ etiqueta: `S${w.n} · ${diaMes(w.hasta)}`, base: w.saldoFinal, estresado: a.caja.estresado.semanas[i].saldoFinal })),
          ]}
        />
      </Seccion>

      <Seccion
        titulo={`Semana a semana · escenario ${esc} (millones de pesos)`}
        accion={
          <span className="flex gap-1.5 text-sm">
            {(["base", "estresado"] as const).map((e) => (
              <Link key={e} href={href(e)} className={`rounded-full border px-3 py-1 ${e === esc ? "border-tinta bg-tinta text-white" : "border-borde bg-white"}`}>
                {e === "base" ? "Base" : "Estresado"}
              </Link>
            ))}
          </span>
        }
      >
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi titulo="Saldo hoy" valor={millones(p.saldoHoy)} detalle={b.fechaSaldo ? `Cartola al ${fechaCorta(b.fechaSaldo)}` : "Sin cartola"} />
          <Kpi titulo="Saldo mínimo" valor={millones(p.saldoMinimo.saldo)} detalle={`Semana ${p.saldoMinimo.semana}`} tono={p.saldoMinimo.saldo < 0 ? "alerta" : "normal"} />
          <Kpi
            titulo="Primera semana negativa"
            valor={p.primeraNegativa ? `Semana ${p.primeraNegativa}` : "Ninguna"}
            detalle={p.primeraNegativa ? `Del ${diaMes(p.semanas[p.primeraNegativa - 1].desde)} al ${diaMes(p.semanas[p.primeraNegativa - 1].hasta)}` : "En las 13 semanas"}
            tono={p.primeraNegativa ? "alerta" : "bien"}
          />
          <Kpi
            titulo="Bajo el saldo mínimo"
            valor={p.primeraBajoMinimo ? `Desde la semana ${p.primeraBajoMinimo}` : "Nunca"}
            detalle={`Mínimo definido: ${millones(s.caja.saldoMinimo)}`}
            tono={p.primeraBajoMinimo ? "alerta" : "normal"}
          />
        </div>
        <Tabla>
          <thead>
            <tr>
              <th />
              {p.semanas.map((w) => (
                <th key={w.n} className="num whitespace-nowrap">
                  S{w.n}
                  <span className="block font-normal">{diaMes(w.desde)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="whitespace-nowrap text-tinta-suave">Saldo inicial</td>
              {p.semanas.map((w) => (
                <td key={w.n} className="num text-tinta-suave">{m(w.saldoInicial)}</td>
              ))}
            </tr>
            {FILAS.map((f) => (
              <tr key={f.k}>
                <td className="whitespace-nowrap">{f.signo > 0 ? "+" : "−"} {f.nombre}</td>
                {p.semanas.map((w) => (
                  <td key={w.n} className="num">{m(w[f.k] as number)}</td>
                ))}
              </tr>
            ))}
            <tr className="font-medium">
              <td>Saldo final</td>
              {p.semanas.map((w) => (
                <td key={w.n} className={`num ${w.saldoFinal < 0 ? "text-alerta" : w.saldoFinal < s.caja.saldoMinimo ? "text-acento" : ""}`}>{m(w.saldoFinal)}</td>
              ))}
            </tr>
          </tbody>
        </Tabla>
      </Seccion>

      <Seccion titulo="Cómo se calcula" accion={<Link href={`/tablero/${ficha.empresaId}/supuestos`} className="text-sm underline">Cambiar supuestos</Link>}>
        <ul className="list-disc space-y-1 pl-5 text-sm text-tinta-suave">
          <li>
            <strong className="text-tinta">Cobros de la cartera:</strong> cada documento abierto se espera en su vencimiento más el atraso con que paga
            históricamente ese cliente. Lo ya atrasado, la semana 1; lo que pasa de {s.estresado.incobrableDias} días, la mitad en la semana 4.
          </li>
          <li>
            <strong className="text-tinta">Ventas nuevas:</strong> {pesos(b.ventaSemanalNeta)} netos por semana (promedio de {s.caja.semanasHistoria} semanas), cobradas a{" "}
            {dias(b.diasPagoGeneral)}, el plazo promedio real de la cartera.
          </li>
          <li>
            <strong className="text-tinta">Proveedores:</strong> cuentas por pagar abiertas en su vencimiento y compras de {pesos(b.compraSemanalNeta)} netos
            por semana pagadas a {s.caja.plazoProveedores} días.
          </li>
          <li>
            <strong className="text-tinta">Remuneraciones e impuestos:</strong> {pesos(s.caja.remuneracionesMensuales)} el día {s.caja.diaRemuneraciones}; IVA neto y PPM de{" "}
            {pct(s.caja.tasaPpm)} el día {s.caja.diaImpuestos}. Otros egresos fijos: {s.caja.egresos.length ? s.caja.egresos.map((e) => e.concepto).join(", ") : "ninguno definido"}.
          </li>
          <li>
            <strong className="text-tinta">Escenario estresado:</strong> ventas {pct(s.estresado.caidaVentas, 0)} más bajas, todos los cobros {s.estresado.atrasoDias} días más tarde
            y nada de lo que pasa de {s.estresado.incobrableDias} días de atraso.
          </li>
        </ul>
      </Seccion>
    </div>
  );
}
