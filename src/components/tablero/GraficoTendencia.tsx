"use client";

import { useState } from "react";

export interface SerieTendencia {
  nombre: string;
  color: string;
  valores: (number | null)[];
}

const formatear = (unidad: "pesos" | "numero" | "decimal", n: number) => {
  const a = Math.abs(n);
  if (unidad === "decimal") return n.toFixed(2).replace(".", ",");
  const s = a >= 1e6 ? `${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1).replace(".", ",")} M` : a >= 1e3 ? `${Math.round(a / 1e3)} mil` : `${Math.round(a)}`;
  return `${n < 0 ? "-" : ""}${unidad === "pesos" ? "$" : ""}${s}`;
};

function ticks(max: number) {
  const paso0 = (max || 1) / 4;
  const mag = 10 ** Math.floor(Math.log10(paso0));
  const paso = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((p) => p >= paso0)!;
  const r: number[] = [];
  for (let v = 0; v <= Math.ceil(max / paso) * paso + paso * 0.01; v += paso) r.push(v);
  return r;
}

/** Trazo de una línea; los meses sin dato la cortan. */
function trazo(valores: (number | null)[], x: (i: number) => number, y: (v: number) => number) {
  let d = "";
  valores.forEach((v, i) => {
    if (v === null) return;
    d += `${i > 0 && valores[i - 1] !== null ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
  });
  return d;
}

/**
 * Tendencia mensual. "barras": barras apiladas (partes de un total, como los ingresos por soporte);
 * "lineas": una línea por serie sobre la misma escala. Tooltip con todos los valores del mes.
 */
export function GraficoTendencia({
  etiquetas,
  series,
  tipo = "barras",
  unidad = "pesos",
  alto = 220,
  titulo,
}: {
  etiquetas: string[];
  series: SerieTendencia[];
  tipo?: "barras" | "lineas";
  unidad?: "pesos" | "numero" | "decimal";
  alto?: number;
  titulo: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const ancho = 1100;
  const m = { izq: 70, der: 20, arr: 12, aba: 26 };
  const n = etiquetas.length;
  const totales = etiquetas.map((_, i) => series.reduce((a, s) => a + Math.max(0, s.valores[i] ?? 0), 0));
  const max = tipo === "barras" ? Math.max(0, ...totales) : Math.max(0, ...series.flatMap((s) => s.valores.map((v) => v ?? 0)));
  const t = ticks(max);
  const yMax = t[t.length - 1] || 1;
  const banda = (ancho - m.izq - m.der) / Math.max(1, n);
  const xc = (i: number) => m.izq + banda * (i + 0.5);
  const y = (v: number) => m.arr + (1 - v / yMax) * (alto - m.arr - m.aba);

  return (
    <figure className="rounded-lg border border-borde bg-white p-4">
      <figcaption className="mb-2 flex flex-wrap items-center gap-4 text-xs text-tinta-suave">
        <span className="font-medium text-tinta">{titulo}</span>
        {series.map((s) => (
          <span key={s.nombre} className="flex items-center gap-1.5">
            <span className={`inline-block ${tipo === "barras" ? "h-2.5 w-2.5 rounded-sm" : "h-0.5 w-4 rounded"}`} style={{ background: s.color }} />
            {s.nombre}
          </span>
        ))}
      </figcaption>
      <div className="relative">
        <svg
          viewBox={`0 0 ${ancho} ${alto}`}
          className="w-full"
          role="img"
          aria-label={titulo}
          onMouseLeave={() => setHover(null)}
          onMouseMove={(ev) => {
            const r = ev.currentTarget.getBoundingClientRect();
            const px = ((ev.clientX - r.left) / r.width) * ancho;
            const i = Math.floor((px - m.izq) / banda);
            setHover(i >= 0 && i < n ? i : null);
          }}
        >
          {t.map((v) => (
            <g key={v}>
              <line x1={m.izq} x2={ancho - m.der} y1={y(v)} y2={y(v)} stroke="#e5e7eb" strokeWidth={1} />
              <text x={m.izq - 8} y={y(v) + 4} textAnchor="end" fontSize={11} fill="#6b7280">
                {formatear(unidad, v)}
              </text>
            </g>
          ))}
          {hover !== null && <rect x={m.izq + banda * hover} y={m.arr} width={banda} height={alto - m.arr - m.aba} fill="#f3f4f6" />}
          {tipo === "barras"
            ? etiquetas.map((_, i) => {
                let base = 0;
                return (
                  <g key={i}>
                    {series.map((s) => {
                      const v = Math.max(0, s.valores[i] ?? 0);
                      const r = <rect key={s.nombre} x={xc(i) - banda * 0.32} width={banda * 0.64} y={y(base + v)} height={Math.max(0, y(base) - y(base + v))} fill={s.color} />;
                      base += v;
                      return r;
                    })}
                  </g>
                );
              })
            : series.map((s) => (
                <g key={s.nombre}>
                  <path
                    d={trazo(s.valores, xc, y)}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={2}
                  />
                  {s.valores.map((v, i) => (v === null ? null : <circle key={i} cx={xc(i)} cy={y(v)} r={hover === i ? 4 : 2.5} fill={s.color} />))}
                </g>
              ))}
          {etiquetas.map((e, i) => (
            <text key={e} x={xc(i)} y={alto - 8} textAnchor="middle" fontSize={11} fill="#6b7280">
              {e}
            </text>
          ))}
        </svg>
        {hover !== null && (
          <div
            className="pointer-events-none absolute top-2 rounded-md border border-borde bg-white px-3 py-2 text-xs shadow-sm"
            style={{ left: `${Math.min(75, (xc(hover) / ancho) * 100)}%` }}
          >
            <p className="mb-1 font-medium">{etiquetas[hover]}</p>
            {series.map((s) => (
              <p key={s.nombre} className="flex justify-between gap-4 tabular-nums">
                <span style={{ color: s.color }}>{s.nombre}</span>
                <span>{s.valores[hover] === null ? "—" : formatear(unidad, s.valores[hover]!)}</span>
              </p>
            ))}
            {tipo === "barras" && (
              <p className="mt-1 flex justify-between gap-4 border-t border-borde pt-1 font-medium tabular-nums">
                <span>Total</span>
                <span>{formatear(unidad, totales[hover])}</span>
              </p>
            )}
          </div>
        )}
      </div>
    </figure>
  );
}
