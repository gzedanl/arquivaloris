import { describe, expect, it } from "vitest";
import { EJES, ejeMasDebil, INFO_EJE, PARES, promedios } from "@/lib/espacio/ejes";

describe("Seis ejes del espacio del cliente", () => {
  it("cada par une un eje financiable con uno operable y cubre los seis", () => {
    for (const [f, o] of PARES) {
      expect(INFO_EJE[f].arquitectura).toBe("financiable");
      expect(INFO_EJE[o].arquitectura).toBe("operable");
    }
    expect(new Set(PARES.flat())).toEqual(new Set(EJES));
  });

  it("promedia cada arquitectura solo con los ejes que tienen puntaje", () => {
    const p = promedios([
      { eje: "evidencia", puntaje: 2, hallazgo: null },
      { eje: "caja", puntaje: 3, hallazgo: null },
      { eje: "dato", puntaje: 4, hallazgo: null },
    ]);
    expect(p).toEqual({ financiable: 2.5, operable: 4 });
    expect(promedios([])).toEqual({ financiable: null, operable: null });
  });

  it("el eje más débil es el de menor puntaje y, en empate, el primero del método", () => {
    expect(ejeMasDebil([])).toBeNull();
    const d = ejeMasDebil([
      { eje: "control", puntaje: 2, hallazgo: null },
      { eje: "caja", puntaje: 2, hallazgo: null },
      { eje: "dato", puntaje: 4, hallazgo: null },
    ]);
    expect(d?.eje).toBe("caja");
  });

  it("los identificadores coinciden con los que acepta la base", async () => {
    const { readFileSync } = await import("node:fs");
    const path = await import("node:path");
    const sql = readFileSync(path.join(import.meta.dirname, "..", "supabase", "migrations", "20261231000000_espacio_cliente.sql"), "utf8");
    const m = sql.match(/eje in \(([^)]+)\)/);
    expect(m?.[1].split(",").map((s) => s.trim().replace(/'/g, ""))).toEqual([...EJES]);
  });
});
