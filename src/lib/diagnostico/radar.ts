import { PILARES } from "./preguntas";
import type { Resultado } from "./puntaje";

/** Geometría del gráfico de seis pilares, compartida por la pantalla y el PDF. */
export function geometriaRadar(indices: Resultado["indices"], tamano: number, margen = 46) {
  const c = tamano / 2;
  const r = c - margen;
  const n = PILARES.length;
  const angulo = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const punto = (i: number, valor: number) => {
    const k = (valor - 0) / 5; // escala 0..5, el centro es 0 para que un 1 se vea
    return [c + Math.cos(angulo(i)) * r * k, c + Math.sin(angulo(i)) * r * k] as const;
  };
  const anillos = [1, 2, 3, 4, 5].map((v) => PILARES.map((_, i) => punto(i, v).join(",")).join(" "));
  const ejes = PILARES.map((_, i) => ({ x1: c, y1: c, x2: punto(i, 5)[0], y2: punto(i, 5)[1] }));
  const forma = PILARES.map((p, i) => punto(i, indices[p.id]).join(",")).join(" ");
  const vertices = PILARES.map((p, i) => {
    const [x, y] = punto(i, indices[p.id]);
    return { pilar: p, x, y, valor: indices[p.id] };
  });
  const etiquetas = PILARES.map((p, i) => {
    const [x, y] = punto(i, 5.9);
    const cos = Math.cos(angulo(i));
    return { pilar: p, x, y, ancla: Math.abs(cos) < 0.2 ? "middle" : cos > 0 ? "start" : "end" } as const;
  });
  return { c, r, anillos, ejes, forma, vertices, etiquetas };
}
