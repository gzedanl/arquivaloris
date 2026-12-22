import { describe, expect, it } from "vitest";
import { servicioPorId } from "@/lib/servicios/catalogo";
import { RECOMENDACION_SIMULADOR, recomendarPorMapa, recomendarPorNegociabilidad, recomendarPorSolvencia, type Recomendacion } from "@/lib/servicios/recomendaciones";
import type { IndicadorId, Tono } from "@/lib/solvencia/motor";

const mapa = (critica: number, relevante = 0, por_verificar = 0) => recomendarPorMapa({ conteo: { critica, relevante, por_verificar, controlada: 1 } });
const nivel = (tono: Tono) => ({ id: "n", hasta: 100, nombre: "Nivel", descripcion: "Texto", tono });
const solvencia = (tono: Tono, debil: IndicadorId) =>
  recomendarPorSolvencia({
    nivel: nivel(tono),
    indicadores: (["ebitda_activos", "patrimonio_activos", "liquidez", "prueba_acida", "ventas_activos", "tendencia"] as const).map((id) => ({
      id,
      nombre: `Nombre ${id}`,
      descripcion: "",
      valor: "0,80",
      puntos: id === debil ? 10 : 60,
    })),
  });
const ids = (r: Recomendacion[]) => r.map((x) => x.servicio);

describe("recomendaciones", () => {
  it("siempre ofrecen dos servicios pagados y distintos", () => {
    const todas = [
      mapa(1),
      mapa(0),
      solvencia("bien", "liquidez"),
      solvencia("alerta", "liquidez"),
      solvencia("alerta", "patrimonio_activos"),
      ...Object.values(RECOMENDACION_SIMULADOR),
      ...(["credito", "inversion"] as const).flatMap((r) => (["bien", "alerta"] as const).map((t) => recomendarPorNegociabilidad({ nivel: nivel(t) }, r))),
    ];
    for (const r of todas) {
      expect(new Set(ids(r)).size).toBe(2);
      expect(r.every((x) => !servicioPorId(x.servicio)!.gratis)).toBe(true);
    }
  });

  it("el mapa cita lo más grave que encontró", () => {
    expect(mapa(1, 3)[0].motivo).toContain("una dependencia crítica.");
    expect(mapa(2)[0].motivo).toContain("2 dependencias críticas");
    expect(mapa(0, 1, 1)[0].motivo).toContain("una dependencia relevante");
    expect(mapa(0, 0, 2)[0].motivo).toContain("2 dependencias por verificar");
  });

  it("la solvencia recomienda según el indicador más débil, salvo que el nivel sea bueno", () => {
    expect(ids(solvencia("alerta", "liquidez"))).toEqual(["tablero", "valorizacion"]);
    expect(solvencia("atencion", "tendencia")[0].motivo).toContain("Nombre tendencia (0,80)");
    expect(ids(solvencia("alerta", "patrimonio_activos"))).toEqual(["valorizacion", "tablero"]);
    expect(ids(solvencia("bien", "liquidez"))).toEqual(["valorizacion", "tablero"]);
  });

  it("la negociación depende de lo que se busca y del nivel", () => {
    const p = (t: Tono, r: "credito" | "inversion") => recomendarPorNegociabilidad({ nivel: nivel(t) }, r)[0].servicio;
    expect([p("bien", "credito"), p("alerta", "credito"), p("bien", "inversion"), p("atencion", "inversion")]).toEqual(["tablero", "tablero", "sala", "valorizacion"]);
  });
});
