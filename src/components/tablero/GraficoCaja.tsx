"use client";

import { useState } from "react";

export interface PuntoCaja {
  etiqueta: string;
  base: number;
  estresado: number;
}

const COLOR = { base: "#257de0", estresado: "#f47230" };
const NOMBRE = { base: "Base", estresado: "Estresado" };

const compacto = (n: number) => {
  const a = Math.abs(n);
  const s = a >= 1e6 ? `${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1).replace(".", ",")} M` : a >= 1e3 ? `${Math.round(a / 1e3)} mil` : `${Math.round(a)}`;
  return `${n < 0 ? "-" : ""}$${s}`;
};

/** Ticks redondos que cubren el rango. */
function ticks(min: number, max: number) {
  const rango = max - min || 1;
  const paso0 = rango / 4;
  const mag = 10 ** Math.floor(Math.log10(paso0));
  const paso = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((p) => p >= paso0)!;
  const r: number[] = [];
  const tope = Math.ceil(max / paso) * paso;
  for (let v = Math.floor(min / paso) * paso; v <= tope + paso * 0.01; v += paso) r.push(v);
  return r;
}

/**
 * Saldo de caja proyectado, semana a semana, en los dos escenarios. Una sola escala; el cero y el
 * saldo mínimo como líneas de referencia; tooltip con ambos valores al pasar el cursor.
 */
export function GraficoCaja({ puntos, minimo, alto = 260 }: { puntos: PuntoCaja[]; minimo: number; alto?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const ancho = 1100;
  const m = { izq: 70, der: 150, arr: 16, aba: 28 };
  const valores = puntos.flatMap((p) => [p.base, p.estresado]).concat([0, minimo]);
  const t = ticks(Math.min(...valores), Math.max(...valores));
  const yMin = t[0];
  const yMax = t[t.length - 1];
  const x = (i: number) => m.izq + (i / (puntos.length - 1)) * (ancho - m.izq - m.der);
  const y = (v: number) => m.arr + (1 - (v - yMin) / (yMax - yMin || 1)) * (alto - m.arr - m.aba);
  const linea = (k: "base" | "estresado") => puntos.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join(" ");
  const ultimo = puntos.length - 1;
  // Etiquetas finales sin chocar.
  let yb = y(puntos[ultimo].base);
  let ye = y(puntos[ultimo].estresado);
  if (Math.abs(yb - ye) < 14) {
    const medio = (yb + ye) / 2;
    const arriba = puntos[ultimo].base >= puntos[ultimo].estresado;
    yb = medio + (arriba ? -7 : 7);
    ye = medio + (arriba ? 7 : -7);
  }

  return (
    <figure className="rounded-lg border border-borde bg-white p-4">
      <div className="mb-2 flex flex-wrap items-center gap-4 text-xs text-tinta-suave">
        {(["base", "estresado"] as const).map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 rounded" style={{ background: COLOR[k] }} />
            Escenario {NOMBRE[k].toLowerCase()}
          </span>
        ))}
      </div>
      <div className="relative">
        <svg
          viewBox={`0 0 ${ancho} ${alto}`}
          className="w-full"
          role="img"
          aria-label="Saldo de caja proyectado por semana, escenarios base y estresado"
          onMouseLeave={() => setHover(null)}
          onMouseMove={(ev) => {
            const r = ev.currentTarget.getBoundingClientRect();
            const px = ((ev.clientX - r.left) / r.width) * ancho;
            const i = Math.round(((px - m.izq) / (ancho - m.izq - m.der)) * (puntos.length - 1));
            setHover(Math.max(0, Math.min(ultimo, i)));
          }}
        >
          {t.map((v) => (
            <g key={v}>
              <line x1={m.izq} x2={ancho - m.der} y1={y(v)} y2={y(v)} stroke="#ece9e2" strokeWidth={1} />
              <text x={m.izq - 8} y={y(v) + 4} textAnchor="end" fontSize={11} fill="#4a5568">
                {compacto(v)}
              </text>
            </g>
          ))}
          {puntos.map((p, i) => (
            <text key={i} x={x(i)} y={alto - 8} textAnchor="middle" fontSize={11} fill="#4a5568">
              {i % 2 === 0 ? p.etiqueta : ""}
            </text>
          ))}
          {/* Referencias: cero y saldo mínimo */}
          <line x1={m.izq} x2={ancho - m.der} y1={y(0)} y2={y(0)} stroke="#4a5568" strokeWidth={1} />
          {minimo > 0 && (
            <>
              <line x1={m.izq} x2={ancho - m.der} y1={y(minimo)} y2={y(minimo)} stroke="#4a5568" strokeWidth={1.5} strokeDasharray="6 4" />
              <text x={m.izq + 4} y={y(minimo) - 5} fontSize={11} fill="#4a5568">
                Saldo mínimo {compacto(minimo)}
              </text>
            </>
          )}
          {(["base", "estresado"] as const).map((k) => (
            <path key={k} d={linea(k)} fill="none" stroke={COLOR[k]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {(["base", "estresado"] as const).map((k) => (
            <circle key={k} cx={x(ultimo)} cy={y(puntos[ultimo][k])} r={4} fill={COLOR[k]} stroke="#fff" strokeWidth={2} />
          ))}
          <text x={x(ultimo) + 8} y={yb + 4} fontSize={11} fill="#14213d">
            {NOMBRE.base} {compacto(puntos[ultimo].base)}
          </text>
          <text x={x(ultimo) + 8} y={ye + 4} fontSize={11} fill="#14213d">
            {NOMBRE.estresado} {compacto(puntos[ultimo].estresado)}
          </text>
          {hover !== null && (
            <g pointerEvents="none">
              <line x1={x(hover)} x2={x(hover)} y1={m.arr} y2={alto - m.aba} stroke="#4a5568" strokeWidth={1} />
              {(["base", "estresado"] as const).map((k) => (
                <circle key={k} cx={x(hover)} cy={y(puntos[hover][k])} r={4} fill={COLOR[k]} stroke="#fff" strokeWidth={2} />
              ))}
            </g>
          )}
          <rect x={m.izq} y={m.arr} width={ancho - m.izq - m.der} height={alto - m.arr - m.aba} fill="transparent" />
        </svg>
        {hover !== null && (
          <div
            className="pointer-events-none absolute top-2 rounded-md border border-borde bg-white px-3 py-2 text-xs shadow-sm"
            style={{ left: `${Math.min(70, (x(hover) / ancho) * 100 + 1)}%` }}
          >
            <p className="font-medium text-tinta">{puntos[hover].etiqueta}</p>
            {(["base", "estresado"] as const).map((k) => (
              <p key={k} className="flex items-center gap-1.5 tabular-nums text-tinta">
                <span className="inline-block h-2 w-2 rounded-full" style={{ background: COLOR[k] }} />
                {NOMBRE[k]}: {compacto(puntos[hover][k])}
              </p>
            ))}
          </div>
        )}
      </div>
    </figure>
  );
}
