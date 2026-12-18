/** Cálculos del perfil medio: clasificación, margen por línea, audiencia, cargas nuevas y el medio de ejemplo. */
import { describe, expect, it } from "vitest";
import { analizar } from "@/lib/tablero/calculos/analisis";
import { audienciaMensual, cruces } from "@/lib/tablero/calculos/audiencia";
import { margenPorLinea, soporteDeCosto } from "@/lib/tablero/calculos/lineas";
import { costearLineas, margenPor } from "@/lib/tablero/calculos/margen";
import { clasificarVentas, soporteDeTexto, tipoDeCliente } from "@/lib/tablero/clasificar";
import { generarEjemplo } from "@/lib/tablero/ejemplo";
import { generarEjemploMedio } from "@/lib/tablero/ejemplo-medio";
import { aFechaIso, aMes, filaEncabezado, leerCsv } from "@/lib/tablero/importar/leer";
import { camposFaltantes, convertir, proponerMapeo } from "@/lib/tablero/importar/mapeo";
import { configPerfil } from "@/lib/tablero/perfiles";
import { normalizarSupuestos, SUPUESTOS_MEDIO_POR_DEFECTO, SUPUESTOS_POR_DEFECTO, type SupuestosMedio } from "@/lib/tablero/supuestos";
import type { CostoLinea, LineaVenta, MedicionAudiencia } from "@/lib/tablero/tipos";

const linea = (p: Partial<LineaVenta>): LineaVenta => ({
  fecha: "2026-11-10", documento: "1", clienteCodigo: "76.111.111-1", clienteNombre: "Ferretería", producto: "Aviso web", ruta: null,
  vendedor: null, cantidad: 1, ventaNeta: 100_000, costo: 0, descuento: 0, ...p,
});
const M: SupuestosMedio = SUPUESTOS_MEDIO_POR_DEFECTO;
const sinCostoFinanciero = (l: LineaVenta[]) => costearLineas(l, { tasaFinancieraMensual: 0, fletes: [], fletePorEntrega: 0 }, new Map());

describe("clasificación de ventas", () => {
  it("reconoce el soporte del archivo y, si no viene, lo asigna por las reglas del producto", () => {
    expect(soporteDeTexto("Radio FM")).toBe("radio");
    expect(soporteDeTexto("TV cable")).toBe("tv_cable");
    expect(soporteDeTexto("Portal web")).toBe("portal");
    expect(soporteDeTexto("tv_cable")).toBe("tv_cable");
    expect(soporteDeTexto("Diario impreso")).toBeNull();
    const [a, b, c, d] = clasificarVentas(
      [linea({ soporte: "Radio" }), linea({ producto: "Frase de 30 segundos" }), linea({ producto: "Spot TV cable" }), linea({ producto: "Inserto impreso" })],
      M,
    );
    expect([a.soporte, b.soporte, c.soporte, d.soporte]).toEqual(["radio", "radio", "tv_cable", null]);
  });

  it("el tipo de cliente sale del archivo, de las reglas, del RUT 69 o, si nada calza, es privado", () => {
    expect(tipoDeCliente("69.100.000-0", "Cliente X", M)).toBe("municipal");
    expect(tipoDeCliente("69100000-0", "Cliente X", M)).toBe("municipal");
    expect(tipoDeCliente("69.100.000-0", "Cliente X", { ...M, rut69Municipal: false })).toBe("privado");
    expect(tipoDeCliente("C1", "Ilustre Municipalidad de Valle", M)).toBe("municipal");
    expect(tipoDeCliente("76.000.000-0", "Gobierno Regional", { ...M, reglasTipoCliente: [{ texto: "gobierno", tipo: "otro" }] })).toBe("otro");
    expect(tipoDeCliente("76.000.000-0", "Ferretería", M)).toBe("privado");
    const [l] = clasificarVentas([linea({ clienteCodigo: "69.100.000-0", tipoCliente: "Privado" })], M);
    expect(l.tipoCliente).toBe("privado");
  });

  it("reparte un contrato mixto entre soportes sin perder ni un peso", () => {
    const m = { ...M, repartos: [{ texto: "plan integral", partes: [{ soporte: "radio" as const, fraccion: 0.5 }, { soporte: "portal" as const, fraccion: 0.3 }, { soporte: "tv_cable" as const, fraccion: 0.2 }] }] };
    const partes = clasificarVentas([linea({ producto: "Plan Integral Municipal", ventaNeta: 1_000_001, descuento: 333 })], m);
    expect(partes.map((p) => p.soporte)).toEqual(["radio", "portal", "tv_cable"]);
    expect(partes.reduce((a, p) => a + p.ventaNeta, 0)).toBe(1_000_001);
    expect(partes.reduce((a, p) => a + p.descuento, 0)).toBe(333);
    expect(Math.abs(partes[0].ventaNeta - 500_000)).toBeLessThanOrEqual(1);
    // Si el archivo dice el soporte, no se reparte.
    expect(clasificarVentas([linea({ producto: "Plan integral", soporte: "Radio" })], m)).toHaveLength(1);
  });
});

describe("margen por línea de negocio", () => {
  const ventas = clasificarVentas(
    [
      linea({ documento: "1", producto: "Frase radial", ventaNeta: 600_000, clienteCodigo: "69.100.000-0", clienteNombre: "Municipalidad A" }),
      linea({ documento: "2", producto: "Aviso web", ventaNeta: 300_000, clienteCodigo: "69.100.000-0", clienteNombre: "Municipalidad A" }),
      linea({ documento: "3", producto: "Frase radial", ventaNeta: 200_000 }),
      linea({ documento: "4", producto: "Aviso web", ventaNeta: 100_000, fecha: "2026-12-02" }),
    ],
    M,
  );
  const costos: CostoLinea[] = [
    { fecha: "2026-11-01", soporte: "Radio", concepto: "Sueldos", monto: 400_000, centro: null },
    { fecha: "2026-11-01", soporte: null, concepto: "Gerencia", monto: 110_000, centro: null },
    { fecha: "2026-11-01", soporte: "Compartido", concepto: "Oficina", monto: 90_000, centro: null },
    { fecha: "2026-11-01", soporte: "TV cable", concepto: "Transmisión", monto: 50_000, centro: null },
  ];

  it("reconoce costos compartidos y el soporte por centro de costo", () => {
    expect(soporteDeCosto({ soporte: null, centro: null })).toBe("compartido");
    expect(soporteDeCosto({ soporte: "Administración general", centro: null })).toBe("compartido");
    expect(soporteDeCosto({ soporte: null, centro: "Radio" })).toBe("radio");
    expect(soporteDeCosto({ soporte: "Eventos", centro: null })).toBe("otro");
  });

  it("resta costos directos y reparte los compartidos por ingresos; las filas suman el total", () => {
    const m = margenPorLinea(sinCostoFinanciero(ventas), costos, "2026-11-01", "2026-11-30", M.compartidos);
    const radio = m.porSoporte.find((f) => f.clave === "radio")!;
    const portal = m.porSoporte.find((f) => f.clave === "portal")!;
    expect(radio.ingresos).toBe(800_000);
    expect(radio.costosDirectos).toBe(400_000);
    expect(radio.contribucionDirecta).toBe(400_000);
    // Compartidos 200.000 entre radio (800) y portal (300), por ingresos.
    expect(radio.compartidos).toBeCloseTo((200_000 * 800) / 1100, 6);
    expect(portal.compartidos).toBeCloseTo((200_000 * 300) / 1100, 6);
    // La TV no tuvo ingresos: su costo queda visible como soporte sin ingresos.
    const tv = m.porSoporte.find((f) => f.clave === "tv_cable")!;
    expect(tv.ingresos).toBe(0);
    expect(tv.costosDirectos).toBe(50_000);
    expect(m.porTipo.find((f) => f.clave === "(sin ingresos)")!.costosDirectos).toBe(50_000);
    // Cuadra: la suma por soporte y por tipo es el total.
    const suma = (fs: typeof m.porSoporte, k: "ingresos" | "costosDirectos" | "compartidos" | "margenFinal") => fs.reduce((a, f) => a + f[k], 0);
    for (const k of ["ingresos", "costosDirectos", "compartidos", "margenFinal"] as const) {
      expect(suma(m.porSoporte, k)).toBeCloseTo(m.total[k], 6);
      expect(suma(m.porTipo, k)).toBeCloseTo(m.total[k], 6);
    }
    expect(m.total.margenFinal).toBeCloseTo(1_100_000 - 450_000 - 200_000, 6);
    expect(m.mesesConCostos).toEqual(["2026-11"]);
  });

  it("los costos de la radio se reparten entre municipios y privados según lo que compró cada uno", () => {
    const m = margenPorLinea(sinCostoFinanciero(ventas), costos, "2026-11-01", "2026-11-30", M.compartidos);
    const muni = m.celdas.find((c) => c.soporte === "radio" && c.tipo === "municipal")!.fila;
    expect(muni.costosDirectos).toBeCloseTo((400_000 * 600) / 800, 6);
  });

  it("con reparto fijo, los compartidos van según los porcentajes; sin costos, el mes queda marcado", () => {
    const fijo = { regla: "fijo" as const, fijo: [{ soporte: "radio" as const, fraccion: 0.75 }, { soporte: "portal" as const, fraccion: 0.25 }] };
    const m = margenPorLinea(sinCostoFinanciero(ventas), costos, "2026-11-01", "2026-11-30", fijo);
    expect(m.porSoporte.find((f) => f.clave === "radio")!.compartidos).toBeCloseTo(150_000, 6);
    const dic = margenPorLinea(sinCostoFinanciero(ventas), costos, "2026-12-01", "2026-12-31", M.compartidos);
    expect(dic.mesesSinCostos).toEqual(["2026-12"]);
    expect(dic.total.ingresos).toBe(100_000);
  });

  it("en el perfil medio no hay flete y el costo financiero castiga al que paga tarde", () => {
    const { datos, supuestos } = generarEjemploMedio("2026-12-17");
    const a = analizar(datos, supuestos, null, {}, "medio")!;
    expect(a.lineas.every((l) => l.flete === 0)).toBe(true);
    const porTipo = margenPor(a.lineas, "tipoCliente");
    const muni = porTipo.find((f) => f.clave === "municipal")!;
    const priv = porTipo.find((f) => f.clave === "privado")!;
    expect(muni.costoFinanciero / muni.ventaNeta).toBeGreaterThan(priv.costoFinanciero / priv.ventaNeta);
  });
});

describe("audiencia", () => {
  const med = (p: Partial<MedicionAudiencia>): MedicionAudiencia => ({ fecha: "2026-11-01", soporte: "portal", metrica: "visitas", valor: 0, fuente: null, ...p });

  it("suma visitas, promedia oyentes y rating, y marca usuarios diarios como aproximados", () => {
    const mapa = audienciaMensual([
      med({ fecha: "2026-11-01", valor: 1000 }),
      med({ fecha: "2026-11-02", valor: 500 }),
      med({ soporte: "radio", metrica: "oyentes", valor: 30_000 }),
      med({ soporte: "radio", metrica: "oyentes", fecha: "2026-11-15", valor: 40_000 }),
      med({ soporte: "tv_cable", metrica: "rating", valor: 2 }),
      med({ metrica: "usuarios", fecha: "2026-11-01", valor: 300 }),
      med({ metrica: "usuarios", fecha: "2026-11-02", valor: 200 }),
    ]);
    expect(mapa.get("2026-11|portal|visitas")!.valor).toBe(1500);
    expect(mapa.get("2026-11|radio|oyentes")!.valor).toBe(35_000);
    expect(mapa.get("2026-11|portal|usuarios")!.aproximado).toBe(true);
    expect(mapa.get("2026-11|portal|visitas")!.aproximado).toBe(false);
    const c = cruces(mapa, "2026-11", { portal: 3_000_000, radio: 7_000_000, tv_cable: 1_000_000 }, { portal: 1_500_000 });
    expect(c.ingresoPorMilVisitas).toBe(2_000_000);
    expect(c.costoPorMilVisitas).toBe(1_000_000);
    expect(c.ingresoPorOyente).toBe(200);
    expect(c.ingresoPorPuntoRating).toBe(500_000);
    expect(cruces(mapa, "2026-10", { portal: 1 }, {}).ingresoPorMilVisitas).toBeNull();
  });
});

describe("cargas nuevas", () => {
  it("lee fechas de Google Analytics y meses sueltos", () => {
    expect(aFechaIso("20261105")).toBe("2026-11-05");
    expect(aFechaIso(20261105)).toBe("2026-11-05");
    expect(aMes("2026-11")).toBe("2026-11");
    expect(aMes("nov-2026")).toBe("2026-11");
    expect(aMes("Noviembre 2026")).toBe("2026-11");
    expect(aMes("11/2026")).toBe("2026-11");
    expect(aMes("202611")).toBe("2026-11");
    expect(aMes("15-11-2026")).toBe("2026-11");
    expect(aMes("hola")).toBeNull();
  });

  it("lee una exportación de Google Analytics con comentarios y la convierte en una fila por métrica", () => {
    const csv = "# ----------------------------------------\n# Informe\n# Fecha de inicio: 20261101\n\nDate,Sessions,Total users,Views\n20261101,1200,400,3000\n20261102,1300,,3100\n";
    const tabla = leerCsv(csv);
    const i = filaEncabezado(tabla);
    const enc = tabla[i].map(String);
    expect(enc).toEqual(["Date", "Sessions", "Total users", "Views"]);
    const mapeo = proponerMapeo("audiencia", enc, undefined, "medio");
    expect(mapeo).toMatchObject({ fecha: 0, visitas: 1, usuarios: 2, paginas_vistas: 3, soporte: null });
    expect(camposFaltantes("audiencia", mapeo, { perfil: "medio" }).map((c) => c.id)).toEqual(["soporte"]);
    expect(camposFaltantes("audiencia", mapeo, { perfil: "medio", soporteFijo: "portal" })).toEqual([]);
    const { filas, errores } = convertir("audiencia", tabla.slice(i + 1), mapeo, i + 2, { perfil: "medio", soporteFijo: "portal" });
    expect(errores).toEqual([]);
    expect(filas).toHaveLength(5);
    expect(filas[0]).toEqual({ fecha: "2026-11-01", soporte: "portal", metrica: "visitas", valor: 1200, fuente: null });
  });

  it("toma el soporte de la columna cuando viene y avisa si no lo reconoce", () => {
    const tabla = leerCsv("Mes;Soporte;Oyentes;Rating\nnov-2026;Radio;35.000;\nnov-2026;TV cable;;2,1\nnov-2026;Diario;10;\n");
    const enc = tabla[0].map(String);
    const mapeo = proponerMapeo("audiencia", enc, undefined, "medio");
    const { filas, errores } = convertir("audiencia", tabla.slice(1), mapeo, 2, { perfil: "medio" });
    expect(filas).toEqual([
      { fecha: "2026-11-01", soporte: "radio", metrica: "oyentes", valor: 35_000, fuente: null },
      { fecha: "2026-11-01", soporte: "tv_cable", metrica: "rating", valor: 2.1, fuente: null },
    ]);
    expect(errores[0].mensaje).toMatch(/soporte no reconocido/);
  });

  it("convierte la planilla de costos; vacío es compartido", () => {
    const tabla = leerCsv("Mes;Soporte;Concepto;Monto\n2026-11;Radio;Sueldos;$ 13.800.000\n2026-11;;Gerencia;8.700.000\n2026-11;Radio;Nada;0\n");
    const mapeo = proponerMapeo("costos", tabla[0].map(String), undefined, "medio");
    const { filas } = convertir("costos", tabla.slice(1), mapeo, 2, { perfil: "medio" });
    expect(filas).toEqual([
      { fecha: "2026-11-01", soporte: "Radio", concepto: "Sueldos", monto: 13_800_000, centro: null },
      { fecha: "2026-11-01", soporte: null, concepto: "Gerencia", monto: 8_700_000, centro: null },
    ]);
  });

  it("en el medio la venta no necesita costo; en la distribuidora sí, y no se le ofrecen columnas del medio", () => {
    const enc = ["Fecha", "Folio", "Cliente", "Producto", "Soporte", "Segmento", "Venta Neta"];
    const medio = proponerMapeo("ventas", enc, undefined, "medio");
    expect(medio).toMatchObject({ soporte: 4, tipoCliente: 5 });
    expect(camposFaltantes("ventas", medio, { perfil: "medio" })).toEqual([]);
    const { filas } = convertir("ventas", [["05-11-2026", "1", "Ferretería", "Aviso web", "Portal", "Privado", "100.000"]], medio, 2, { perfil: "medio" });
    expect(filas[0]).toMatchObject({ costo: 0, soporte: "Portal", tipoCliente: "Privado", ventaNeta: 100_000 });

    const distribuidora = proponerMapeo("ventas", enc);
    expect(distribuidora.soporte).toBeUndefined();
    expect(camposFaltantes("ventas", distribuidora).map((c) => c.id)).toContain("costo");
    const fila = convertir("ventas", [["05-11-2026", "1", "Almacén", "Arroz", "60.000", "", "100.000"]], { ...distribuidora, costo: 4 }, 2).filas[0];
    expect(fila).toMatchObject({ costo: 60_000, ventaNeta: 100_000 });
    expect(fila).not.toHaveProperty("soporte");
  });
});

describe("perfil y supuestos", () => {
  it("los supuestos del medio se completan solo si existen", () => {
    expect(normalizarSupuestos({})).not.toHaveProperty("medio");
    const s = normalizarSupuestos({ medio: { rut69Municipal: false } });
    expect(s.medio).toEqual({ ...SUPUESTOS_MEDIO_POR_DEFECTO, rut69Municipal: false });
    expect(normalizarSupuestos({ ...SUPUESTOS_POR_DEFECTO })).toEqual(SUPUESTOS_POR_DEFECTO);
  });

  it("cada perfil tiene sus cuatro indicadores y sus pestañas", () => {
    expect(configPerfil("distribuidora").indicadores).toEqual(["diasCalle", "carteraVencida30", "montoRecuperado", "margenContribucion"]);
    expect(configPerfil("medio").indicadores).toHaveLength(4);
    expect(configPerfil("distribuidora").pestanas.map((p) => p.ruta)).not.toContain("/audiencia");
    expect(configPerfil("medio").pestanas.map((p) => p.ruta)).toContain("/audiencia");
  });

  it("la distribuidora de ejemplo da lo mismo con el perfil explícito que sin él", () => {
    const { datos, supuestos } = generarEjemplo("2026-11-30");
    const sin = analizar(datos, supuestos)!;
    const con = analizar(datos, supuestos, null, {}, "distribuidora")!;
    expect(con.indicadores).toEqual(sin.indicadores);
    expect(con.lineas).toEqual(sin.lineas);
    expect(con.medio).toBeNull();
  });
});

describe("medio de ejemplo", () => {
  it("genera un tablero de margen y audiencia completo y coherente", () => {
    const { datos, supuestos } = generarEjemploMedio("2026-12-17");
    const a = analizar(datos, supuestos, null, {}, "medio")!;
    expect(a.corte).toBe("2026-12-17");
    expect(a.meses).toHaveLength(13);
    // Todas las ventas quedan con soporte (reglas y contrato mixto) y tipo de cliente.
    expect(a.lineas.every((l) => l.soporte && l.tipoCliente)).toBe(true);
    expect(new Set(a.lineas.map((l) => l.soporte))).toEqual(new Set(["portal", "radio", "tv_cable"]));
    const nov = a.indicadores.find((i) => i.mes === "2026-11")!;
    // Los municipios pagan más tarde que el promedio.
    expect(nov.diasCalleMunicipal!).toBeGreaterThan(nov.diasCalle!);
    expect(nov.margenContribucion!).toBeGreaterThan(0);
    expect(nov.ingresoPorMilVisitas!).toBeGreaterThan(0);
    // El mes en curso no tiene costos cargados: su margen no se informa.
    expect(a.actual.margenContribucion).toBeNull();
    // La TV por cable deja menos margen que la radio.
    const m = margenPorLinea(a.lineas, datos.costos, "2026-06-01", "2026-11-30", supuestos.medio!.compartidos);
    const pctDe = (k: string) => m.porSoporte.find((f) => f.clave === k)!.pctFinal!;
    expect(pctDe("tv_cable")).toBeLessThan(pctDe("radio"));
    // Ventas cuadran con el SII y la audiencia cubre 24 meses.
    expect(a.conciliacion.every((x) => x.cuadra)).toBe(true);
    expect(new Set(datos.audiencia.map((x) => x.fecha)).size).toBe(24);
    // Datos ficticios: ningún municipio con nombre de comuna real de la lista de ejemplo se repite y todos son RUT 69.
    expect(datos.cobros.filter((c) => c.clienteNombre.startsWith("Municipalidad")).every((c) => c.clienteCodigo.startsWith("69."))).toBe(true);
    // Determinista.
    expect(generarEjemploMedio("2026-12-17").datos.ventas).toEqual(datos.ventas);
  });
});
