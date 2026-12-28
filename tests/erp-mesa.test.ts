import { describe, expect, it } from "vitest";
import { leerPlanilla, resumirMesa, revisarEnlace, siguienteCodigo, type Etapa, type Requerimiento } from "@/lib/erp/mesa";

const req = (d: Partial<Requerimiento> = {}): Requerimiento => ({
  id: Math.random().toString(36),
  codigo: "FIN-001",
  categoria: "contable_financiera",
  descripcion: "Balance",
  finalidad: null,
  prioridad: "media",
  proveedor: null,
  analista: null,
  solicitadoEl: null,
  comprometidoEl: null,
  estado: "solicitado",
  enlace: null,
  observaciones: null,
  etapaId: null,
  archivado: false,
  ...d,
});
const etapa = (numero: number, estado: Etapa["estado"], cumplidas: boolean[]): Etapa => ({
  id: `e${numero}`,
  numero,
  nombre: `Etapa ${numero}`,
  objetivo: null,
  estado,
  inicio: null,
  fin: null,
  cerradaAt: estado === "cerrada" ? "2026-12-20T12:00:00Z" : null,
  cerradaPor: null,
  condiciones: cumplidas.map((c, i) => ({ id: `c${numero}${i}`, etapaId: `e${numero}`, texto: "x", orden: i, cumplidaAt: c ? "2026-12-20T12:00:00Z" : null, cumplidaPor: null })),
});

describe("mesa de trabajo", () => {
  it("el código sigue el correlativo de su categoría, contando los archivados", () => {
    expect(siguienteCodigo("contable_financiera", [])).toBe("FIN-001");
    expect(siguienteCodigo("contable_financiera", ["FIN-001", "FIN-007", "TRI-009"])).toBe("FIN-008");
    expect(siguienteCodigo("personas", ["RRHH-002"])).toBe("RRHH-003");
    expect(() => siguienteCodigo("inventada", [])).toThrow();
  });

  it("solo acepta enlaces https a carpetas de documentos conocidas", () => {
    expect(revisarEnlace("https://drive.google.com/file/d/abc/view")).toMatchObject({ ok: true });
    expect(revisarEnlace("https://empresa.sharepoint.com/sites/x")).toMatchObject({ ok: true });
    expect(revisarEnlace("http://drive.google.com/x")).toMatchObject({ ok: false });
    expect(revisarEnlace("https://drive.google.com.malo.cl/x")).toMatchObject({ ok: false });
    expect(revisarEnlace("https://user:clave@drive.google.com/x")).toMatchObject({ ok: false });
    expect(revisarEnlace("no es un enlace")).toMatchObject({ ok: false });
  });

  it("el avance se mide por resultados y una etapa abierta no llega al 100 %", () => {
    const etapas = [etapa(0, "cerrada", [true, true]), etapa(1, "en_curso", [true, true]), etapa(2, "pendiente", [false])];
    const r = resumirMesa(etapas, [], "2026-12-23");
    expect(r.etapaActual?.numero).toBe(1);
    expect(r.etapasCerradas).toBe(1);
    expect(r.condicionesCumplidas).toBe(4);
    expect(r.avance).toBe(63); // (1 + 0,9 + 0) / 3
  });

  it("cuenta vencidos solo lo que espera al cliente, y separa lo que revisa el equipo", () => {
    const lista = [
      req({ codigo: "FIN-001", comprometidoEl: "2026-12-20", estado: "solicitado" }),
      req({ codigo: "FIN-002", comprometidoEl: "2026-12-20", estado: "en_revision" }),
      req({ codigo: "FIN-003", comprometidoEl: "2026-12-30", estado: "solicitado" }),
      req({ codigo: "FIN-004", comprometidoEl: "2026-12-19", estado: "observado" }),
      req({ codigo: "FIN-005", estado: "validado", enlace: "https://drive.google.com/x", analista: { id: "a", nombre: "A" } }),
      req({ codigo: "FIN-006", comprometidoEl: "2026-12-01", archivado: true }),
    ];
    const r = resumirMesa([], lista, "2026-12-23");
    expect(r.vencidos.map((x) => x.codigo)).toEqual(["FIN-004", "FIN-001"]);
    expect(r.porRevisar.map((x) => x.codigo)).toEqual(["FIN-002"]);
    expect(r.requerimientos).toBe(5);
    expect(r.validados).toBe(1);
    expect(r.porAnalista.find((a) => a.persona?.id === "a")).toMatchObject({ validados: 1, abiertos: 0 });
  });

  it("lee filas pegadas de una planilla y avisa las que no entiende", () => {
    const texto = [
      "Categoría\tDescripción\tFinalidad\tPrioridad\tQuién entrega\tFecha",
      "Información tributaria\tF29 de 2025\tCaja real\tAlta\tContador\t15-01-2027",
      "FIN\tBalance 2025\t\t\t\t2027-01-10",
      "Otra cosa\tX",
      "LEG\t\t",
      "TRI\tF22\t\turgente",
    ].join("\n");
    const { filas, errores } = leerPlanilla(texto);
    expect(filas).toEqual([
      { categoria: "tributaria", descripcion: "F29 de 2025", finalidad: "Caja real", prioridad: "alta", proveedor: "Contador", comprometidoEl: "2027-01-15" },
      { categoria: "contable_financiera", descripcion: "Balance 2025", finalidad: null, prioridad: "media", proveedor: null, comprometidoEl: "2027-01-10" },
    ]);
    expect(errores).toHaveLength(3);
    expect(errores[0]).toMatch(/Fila 4/);
  });
});
