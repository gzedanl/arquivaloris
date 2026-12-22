/**
 * Índice de solvencia: valida el modelo y calcula el puntaje.
 *
 * Aquí solo está la mecánica. Los pesos, los tramos, las alertas y los textos son datos: viven en la base
 * (sol_modelos) y no en el repositorio, porque el repositorio es público.
 */
import { z } from "zod";

export const CIFRAS = [
  { id: "ventas", nombre: "Ventas", ayuda: "De los últimos 12 meses" },
  { id: "ebitda", nombre: "EBITDA", ayuda: "De los últimos 12 meses. Si fue pérdida, con signo menos" },
  { id: "ebitdaAnterior", nombre: "EBITDA del año anterior", ayuda: "De los 12 meses previos. Déjalo vacío si no existe" },
  { id: "activos", nombre: "Activos totales", ayuda: "A la fecha del balance" },
  { id: "activosCorrientes", nombre: "Activos corrientes", ayuda: "Caja, cuentas por cobrar, inventario y otros a menos de un año" },
  { id: "inventario", nombre: "Inventario", ayuda: "Escribe 0 si no tienes" },
  { id: "pasivosCorrientes", nombre: "Pasivos corrientes", ayuda: "Deudas que vencen en menos de un año. Escribe 0 si no tienes" },
  { id: "patrimonio", nombre: "Patrimonio", ayuda: "Activos menos deudas. Puede ser negativo" },
] as const;
export type CifraId = (typeof CIFRAS)[number]["id"];

export const MONEDAS = {
  clp: "Pesos",
  clp_miles: "Miles de pesos",
  clp_millones: "Millones de pesos",
  uf: "UF",
  usd: "Dólares",
  usd_miles: "Miles de dólares",
} as const;
export type Moneda = keyof typeof MONEDAS;
export const IDS_MONEDA = Object.keys(MONEDAS) as [Moneda, ...Moneda[]];

const monto = (nombre: string) => z.number({ error: `Revisa ${nombre}: escribe un número, con punto solo para los miles.` }).min(-1e15).max(1e15);
const noNegativo = (nombre: string) => monto(nombre).min(0, `${nombre} no puede ser negativo.`);

export const cifrasSchema = z
  .strictObject({
    ventas: noNegativo("Ventas"),
    ebitda: monto("EBITDA"),
    ebitdaAnterior: monto("EBITDA del año anterior").nullable(),
    activos: monto("Activos totales").positive("Los activos totales deben ser mayores que cero."),
    activosCorrientes: noNegativo("Activos corrientes"),
    inventario: noNegativo("Inventario"),
    pasivosCorrientes: noNegativo("Pasivos corrientes"),
    patrimonio: monto("Patrimonio"),
  })
  .refine((c) => c.activosCorrientes <= c.activos, "Los activos corrientes no pueden superar los activos totales.")
  .refine((c) => c.inventario <= c.activosCorrientes, "El inventario no puede superar los activos corrientes.")
  .refine((c) => c.patrimonio <= c.activos, "El patrimonio no puede superar los activos totales.")
  // Activos = pasivos + patrimonio: las deudas de corto plazo no pueden superar el total de deudas (con holgura por redondeo)
  .refine(
    (c) => c.pasivosCorrientes <= (c.activos - c.patrimonio) * 1.001 + 1,
    "Las cifras no cuadran: los pasivos corrientes superan el total de deudas (activos menos patrimonio).",
  );
export type Cifras = z.infer<typeof cifrasSchema>;

export const RAZONES = ["ebitda_activos", "patrimonio_activos", "liquidez", "prueba_acida", "ventas_activos"] as const;
export type RazonId = (typeof RAZONES)[number];
export type IndicadorId = RazonId | "tendencia";
export const NOMBRE_INDICADOR: Record<IndicadorId, string> = {
  ebitda_activos: "EBITDA sobre activos",
  patrimonio_activos: "Patrimonio sobre activos",
  liquidez: "Liquidez corriente",
  prueba_acida: "Prueba ácida",
  ventas_activos: "Ventas sobre activos",
  tendencia: "Tendencia del EBITDA",
};
const EN_PORCENTAJE: IndicadorId[] = ["ebitda_activos", "patrimonio_activos"];

export const TENDENCIAS = ["recupera", "mejora_negativo", "empeora_negativo", "crece", "cae", "pasa_a_negativo", "sin_comparacion"] as const;
export type Tendencia = (typeof TENDENCIAS)[number];
export const NOMBRE_TENDENCIA: Record<Tendencia, string> = {
  recupera: "Pasó de negativo a positivo",
  mejora_negativo: "Sigue negativo, pero mejora",
  empeora_negativo: "Sigue negativo y no mejora",
  crece: "Positivo y se mantiene o crece",
  cae: "Positivo, pero cayó",
  pasa_a_negativo: "Pasó de positivo a cero o negativo",
  sin_comparacion: "Sin comparación con el año anterior",
};

export const TONOS = ["alerta", "atencion", "bien"] as const;
export type Tono = (typeof TONOS)[number];

const texto = (max = 600) => z.string().trim().min(1).max(max);
const idCorto = z.string().regex(/^[a-z0-9_]{1,40}$/, "usa minúsculas, números y guion bajo");
const puntos = z.number().min(0).max(100);
const peso = z.number().positive().max(100);

/** Tramos de menor a mayor. `hasta` null: todo lo que queda. `incluye`: el límite pertenece a este tramo. */
const tramos = z
  .array(z.strictObject({ hasta: z.number().nullable(), incluye: z.boolean().default(false), puntos }))
  .min(1)
  .max(20)
  .refine((t) => t.every((x, i) => (i === t.length - 1 ? x.hasta === null : x.hasta !== null && (i === 0 || x.hasta > t[i - 1].hasta!))), "los tramos van de menor a mayor y el último termina en null");
const razon = z.strictObject({ peso, descripcion: texto(), tramos });
/** Con división por los pasivos corrientes: qué puntaje corresponde si la empresa no tiene ninguno. */
const razonCorriente = razon.extend({ sinPasivos: puntos });

export const modeloSchema = z
  .strictObject({
    introduccion: texto(1500),
    indicadores: z.strictObject({
      ebitda_activos: razon,
      patrimonio_activos: razon,
      liquidez: razonCorriente,
      prueba_acida: razonCorriente,
      ventas_activos: razon,
      tendencia: z.strictObject({
        peso,
        descripcion: texto(),
        puntos: z.strictObject(Object.fromEntries(TENDENCIAS.map((t) => [t, puntos])) as Record<Tendencia, typeof puntos>),
      }),
    }),
    /** De peor a mejor. `hasta` incluye el límite; el último llega a 100. */
    niveles: z
      .array(z.strictObject({ id: idCorto, hasta: puntos, nombre: texto(60), descripcion: texto(), tono: z.enum(TONOS) }))
      .min(2)
      .max(10)
      .refine((n) => n.every((x, i) => i === 0 || x.hasta > n[i - 1].hasta) && n.at(-1)?.hasta === 100, "los niveles van de menor a mayor y el último llega a 100")
      .refine((n) => new Set(n.map((x) => x.id)).size === n.length, "hay niveles con el mismo id"),
    /** Se activa si la razón es menor que el límite. El nivel no puede quedar por encima de `nivelMaximo`. */
    alertas: z.array(z.strictObject({ indicador: z.enum(RAZONES), menorQue: z.number(), titulo: texto(100), texto: texto(), nivelMaximo: idCorto })).max(20),
  })
  .refine((m) => m.alertas.every((a) => m.niveles.some((n) => n.id === a.nivelMaximo)), { path: ["alertas"], message: "una alerta apunta a un nivel que no existe" });
export type Modelo = z.infer<typeof modeloSchema>;

/** Razones financieras; las dos primeras en porcentaje. null: no se puede dividir (sin pasivos corrientes). */
export function razones(c: Cifras): Record<RazonId, number | null> {
  const sobrePasivos = (n: number) => (c.pasivosCorrientes > 0 ? n / c.pasivosCorrientes : null);
  return {
    ebitda_activos: (c.ebitda / c.activos) * 100,
    patrimonio_activos: (c.patrimonio / c.activos) * 100,
    liquidez: sobrePasivos(c.activosCorrientes),
    prueba_acida: sobrePasivos(c.activosCorrientes - c.inventario),
    ventas_activos: c.ventas / c.activos,
  };
}

export function tendencia({ ebitda: hoy, ebitdaAnterior: antes }: Pick<Cifras, "ebitda" | "ebitdaAnterior">): Tendencia {
  if (antes === null || antes === 0) return "sin_comparacion";
  if (antes > 0) return hoy <= 0 ? "pasa_a_negativo" : hoy >= antes ? "crece" : "cae";
  if (hoy > 0) return "recupera";
  // Un EBITDA que llega a cero desde una pérdida también mejora
  return hoy > antes ? "mejora_negativo" : "empeora_negativo";
}

const puntosTramo = (t: z.infer<typeof tramos>, v: number) => t.find((x) => x.hasta === null || v < x.hasta || (x.incluye && v === x.hasta))!.puntos;

export interface IndicadorCalculado {
  id: IndicadorId;
  nombre: string;
  descripcion: string;
  valor: string;
  puntos: number;
}

export interface ResultadoSolvencia {
  /** 0 a 100, con un decimal. */
  puntaje: number;
  nivel: Modelo["niveles"][number];
  /** Nivel que daba el puntaje solo, si una alerta lo bajó. */
  nivelSinAlertas: Modelo["niveles"][number] | null;
  alertas: { titulo: string; texto: string }[];
  indicadores: IndicadorCalculado[];
}

const decimal = (n: number, d: number) => n.toLocaleString("es-CL", { minimumFractionDigits: d, maximumFractionDigits: d });
export const formatoPuntaje = (n: number) => n.toLocaleString("es-CL", { maximumFractionDigits: 1 });

export function calcularSolvencia(m: Modelo, c: Cifras): ResultadoSolvencia {
  const r = razones(c);
  const t = tendencia(c);
  const indicadores: (IndicadorCalculado & { peso: number })[] = RAZONES.map((id) => {
    const conf = m.indicadores[id];
    const v = r[id];
    return {
      id,
      nombre: NOMBRE_INDICADOR[id],
      descripcion: conf.descripcion,
      valor: v === null ? "Sin deudas de corto plazo" : EN_PORCENTAJE.includes(id) ? `${decimal(v, 1)}%` : decimal(v, 2),
      puntos: v === null ? ("sinPasivos" in conf ? conf.sinPasivos : 0) : puntosTramo(conf.tramos, v),
      peso: conf.peso,
    };
  });
  const conf = m.indicadores.tendencia;
  indicadores.push({ id: "tendencia", nombre: NOMBRE_INDICADOR.tendencia, descripcion: conf.descripcion, valor: NOMBRE_TENDENCIA[t], puntos: conf.puntos[t], peso: conf.peso });

  const total = indicadores.reduce((s, i) => s + i.puntos * i.peso, 0) / indicadores.reduce((s, i) => s + i.peso, 0);
  // Se redondea antes de clasificar, para que el nivel siempre calce con el puntaje que se muestra
  const puntaje = Math.round(total * 10) / 10;
  const porPuntaje = m.niveles.findIndex((n) => puntaje <= n.hasta);
  const alertas = m.alertas.filter((a) => r[a.indicador] !== null && r[a.indicador]! < a.menorQue);
  const final = Math.min(porPuntaje, ...alertas.map((a) => m.niveles.findIndex((n) => n.id === a.nivelMaximo)));
  return {
    puntaje,
    nivel: m.niveles[final],
    nivelSinAlertas: final < porPuntaje ? m.niveles[porPuntaje] : null,
    alertas: alertas.map(({ titulo, texto }) => ({ titulo, texto })),
    // Sin los pesos: son parte del modelo y no se muestran al cliente
    indicadores: indicadores.map(({ id, nombre, descripcion, valor, puntos }) => ({ id, nombre, descripcion, valor, puntos })),
  };
}
