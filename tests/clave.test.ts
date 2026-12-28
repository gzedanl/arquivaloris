import { describe, expect, it } from "vitest";
import { CLAVE_MIN, errorAlGuardarClave, revisarClave } from "../src/lib/clave";

describe("clave del equipo", () => {
  it("acepta una clave con el largo mínimo y bien repetida", () => {
    const clave = "a".repeat(CLAVE_MIN);
    expect(revisarClave(clave, clave)).toBeNull();
  });
  it("rechaza claves cortas, demasiado largas o mal repetidas", () => {
    const corta = "a".repeat(CLAVE_MIN - 1);
    expect(revisarClave(corta, corta)).toMatch(/al menos/);
    // 40 eñes son 80 bytes: bcrypt ignoraría el final
    expect(revisarClave("ñ".repeat(40), "ñ".repeat(40))).toMatch(/larga/);
    expect(revisarClave("una clave buena", "una clave buenA")).toMatch(/no coinciden/);
  });
  it("explica los rechazos conocidos de Supabase", () => {
    expect(errorAlGuardarClave({ code: "same_password" })).toMatch(/clave actual/);
    expect(errorAlGuardarClave({ code: undefined })).toMatch(/Intenta de nuevo/);
  });
});
