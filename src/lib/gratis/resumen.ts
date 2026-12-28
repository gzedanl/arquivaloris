/**
 * Lo que se muestra sin cuenta: el nivel y el punto más débil. El detalle, las prioridades y el servicio
 * recomendado se ven al crear la cuenta. Aquí no debe salir nada de los pesos ni de las reglas.
 */
import { calcularMapa, NIVELES, NOMBRE_NIVEL, type Cuestionario, type Nivel, type Respuestas } from "@/lib/mapa/motor";
import { calcularSolvencia, type Cifras, type Modelo, type Tono } from "@/lib/solvencia/motor";

export interface ResumenMapa {
  conteo: Record<Nivel, number>;
  /** La dependencia más urgente, si hay alguna sin controlar. */
  debil: { elemento: string; nivel: Nivel } | null;
  respondidos: number;
  total: number;
}

export function resumirMapa(c: Cuestionario, respuestas: Respuestas): ResumenMapa {
  const r = calcularMapa(c, respuestas);
  const d = r.dependencias.find((x) => x.nivel !== "controlada");
  return { conteo: r.conteo, debil: d ? { elemento: d.elemento, nivel: d.nivel } : null, respondidos: r.respondidos, total: r.totalBloques };
}

export interface ResumenSolvencia {
  nivel: { nombre: string; descripcion: string; tono: Tono };
  debil: { nombre: string; valor: string };
}

export function resumirSolvencia(m: Modelo, cifras: Cifras): ResumenSolvencia {
  const { nivel, indicadores } = calcularSolvencia(m, cifras);
  const debil = indicadores.reduce((a, b) => (b.puntos < a.puntos ? b : a));
  return { nivel: { nombre: nivel.nombre, descripcion: nivel.descripcion, tono: nivel.tono }, debil: { nombre: debil.nombre, valor: debil.valor } };
}

/** Una línea para la ficha y la tarea del equipo. */
export function textoMapa(r: ResumenMapa): string {
  const conteo = NIVELES.filter((n) => r.conteo[n]).map((n) => `${r.conteo[n]} ${(r.conteo[n] === 1 ? NOMBRE_NIVEL[n].uno : NOMBRE_NIVEL[n].varios).toLowerCase()}`);
  return `Mapa de dependencias: ${conteo.join(", ") || "sin dependencias"}.${r.debil ? ` La más urgente: ${r.debil.elemento}.` : ""}`;
}
export const textoSolvencia = (r: ResumenSolvencia) => `Índice de solvencia: ${r.nivel.nombre}. Punto más débil: ${r.debil.nombre} (${r.debil.valor}).`;
