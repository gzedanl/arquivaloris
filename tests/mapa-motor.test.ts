import { describe, expect, it } from "vitest";
import { CUESTIONARIO_EJEMPLO as C } from "@/lib/mapa/ejemplo";
import { calcularMapa, clasificar, cuestionarioSchema, validarRespuestas, type Dependencia } from "@/lib/mapa/motor";

let n = 0;
const dep = (d: Partial<Dependencia> = {}): Dependencia => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`,
  elemento: "El gas",
  funcion: "Encender el horno",
  importancia: "alta",
  alternativa: "no",
  capacidad: null,
  preparacion: null,
  recuperacion: "un_mes",
  tolerancia: "un_dia",
  ...d,
});

describe("cuestionario", () => {
  it("el de ejemplo es válido y se rechazan ids repetidos o campos desconocidos", () => {
    expect(cuestionarioSchema.safeParse(C).success).toBe(true);
    expect(cuestionarioSchema.safeParse({ ...C, bloques: [C.bloques[0], C.bloques[0]] }).success).toBe(false);
    expect(cuestionarioSchema.safeParse({ ...C, reglas: [{ ...C.reglas[0], si: { importansia: ["alta"] } }] }).success).toBe(false);
    expect(cuestionarioSchema.safeParse({ ...C, reglas: [{ ...C.reglas[0], si: { importancia: ["altisima"] } }] }).success).toBe(false);
  });
});

describe("clasificación", () => {
  const nivel = (d: Partial<Dependencia>) => clasificar(C, dep(d)).nivel;

  it("aplica la primera regla que calza", () => {
    expect(nivel({})).toBe("critica");
    expect(nivel({ importancia: "baja" })).toBe("relevante");
    expect(nivel({ alternativa: "si", capacidad: "suficiente", preparacion: "lista" })).toBe("controlada");
  });

  it("recuperarse justo en el plazo tolerable es a tiempo", () => {
    expect(nivel({ recuperacion: "una_semana", tolerancia: "una_semana" })).toBe("relevante");
    expect(nivel({ recuperacion: "un_mes", tolerancia: "una_semana" })).toBe("critica");
  });

  it("sin saber los tiempos, o si ninguna regla calza, queda por verificar", () => {
    expect(nivel({ recuperacion: "no_se" })).toBe("por_verificar");
    expect(clasificar({ ...C, reglas: [C.reglas[0]] }, dep())).toEqual({ nivel: "por_verificar", interpretacion: null });
  });

  it("ignora la descripción de una alternativa que ya no existe", () => {
    const reglas = [{ si: { preparacion: ["lista" as const] }, nivel: "controlada" as const, interpretacion: "x" }];
    expect(clasificar({ ...C, reglas }, dep({ alternativa: "no", preparacion: "lista" })).nivel).toBe("por_verificar");
  });
});

describe("resultado", () => {
  it("cuenta los bloques realmente respondidos, incluidos los que no tienen dependencias", () => {
    const r = calcularMapa(C, { horno: [dep()], mostrador: [] });
    expect([r.respondidos, r.totalBloques]).toEqual([2, 3]);
    expect(r.conteo).toEqual({ critica: 1, relevante: 0, controlada: 0, por_verificar: 0 });
  });

  it("ordena de lo más urgente a lo menos y propone hasta tres prioridades", () => {
    const r = calcularMapa(C, {
      horno: [dep({ elemento: "R", importancia: "baja" }), dep({ elemento: "C1" }), dep({ elemento: "V", recuperacion: "no_se" })],
      reparto: [dep({ elemento: "C2" }), dep({ elemento: "R2", importancia: "media" })],
    });
    expect(r.dependencias.map((d) => d.elemento)).toEqual(["C1", "C2", "R2", "R", "V"]);
    expect(r.prioridades.map((p) => p.texto)).toEqual(["Busca hoy un reemplazo para C1.", "Busca hoy un reemplazo para C2.", "Prepara un reemplazo para R2."]);
  });

  it("no interpreta como plantilla lo que escribió la empresa", () => {
    const r = calcularMapa(C, { horno: [dep({ elemento: "$& {funcion}" })] });
    expect(r.dependencias[0].preguntaEstrategica).toBe("¿Qué harías mañana sin $& {funcion}?");
  });
});

describe("validación de respuestas", () => {
  it("acepta lo correcto y rechaza bloques, tiempos o ids que no corresponden", () => {
    const d = dep();
    expect(validarRespuestas(C, { horno: [d] })).toEqual({ horno: [d] });
    expect(validarRespuestas(C, { otro: [d] })).toBeNull();
    expect(validarRespuestas(C, { horno: [{ ...d, recuperacion: "un_siglo" }] })).toBeNull();
    expect(validarRespuestas(C, { horno: [d], mostrador: [d] })).toBeNull();
    expect(validarRespuestas(C, { horno: [{ ...d, alternativa: "si" }] })).toBeNull();
    expect(validarRespuestas(C, { horno: [{ ...d, elemento: "  " }] })).toBeNull();
  });
});
