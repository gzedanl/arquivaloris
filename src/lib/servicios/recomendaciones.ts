/**
 * Qué servicio pagado se recomienda según el resultado de cada aplicación gratuita. El primero es el principal;
 * si la empresa ya lo tiene, se muestra el siguiente.
 */
import type { ResultadoMapa } from "@/lib/mapa/motor";
import type { Resultado as ResultadoNegociabilidad, Ruta } from "@/lib/negociabilidad/motor";
import type { IndicadorId, ResultadoSolvencia } from "@/lib/solvencia/motor";
import type { ServicioId } from "./catalogo";

export interface Recomendacion {
  servicio: ServicioId;
  motivo: string;
}

export function recomendarPorMapa({ conteo }: Pick<ResultadoMapa, "conteo">): Recomendacion[] {
  const { critica: c, relevante: r, por_verificar: v } = conteo;
  const motivo =
    c > 0
      ? `Tu mapa muestra ${c === 1 ? "una dependencia crítica" : `${c} dependencias críticas`}. Un comprador o un inversionista las descuenta del valor de tu empresa. La hoja de ruta define cuáles resolver primero.`
      : r > 0
        ? `Tu mapa muestra ${r === 1 ? "una dependencia relevante" : `${r} dependencias relevantes`}. La hoja de ruta define cuáles conviene reducir primero y cuánto pesan en el valor de tu empresa.`
        : v > 0
          ? `Tu mapa tiene ${v === 1 ? "una dependencia" : `${v} dependencias`} por verificar. El diagnóstico levanta la información que falta y estima cuánto pesa en el valor de tu empresa.`
          : "Tu mapa no muestra dependencias sin controlar. Es una fortaleza que conviene respaldar y reflejar en el valor de tu empresa.";
  return [
    { servicio: "valorizacion", motivo },
    { servicio: "tablero", motivo: "Conocer tu caja de las próximas 13 semanas te dice cuánto tiempo podrías absorber una interrupción." },
  ];
}

/** Lo que se trabaja mes a mes con el Tablero. El patrimonio y las ventas sobre activos son de estructura. */
const DE_MARGEN_Y_CAJA: IndicadorId[] = ["ebitda_activos", "liquidez", "prueba_acida", "tendencia"];

export function recomendarPorSolvencia(r: Pick<ResultadoSolvencia, "nivel" | "indicadores">): Recomendacion[] {
  const debil = r.indicadores.reduce((a, b) => (b.puntos < a.puntos ? b : a));
  if (r.nivel.tono === "bien")
    return [
      { servicio: "valorizacion", motivo: "Tu solvencia es buena. Es un buen momento para saber cuánto vale tu empresa, con respaldo, y qué la haría valer más." },
      { servicio: "tablero", motivo: "Te permite seguir tu margen y tu caja todos los meses, para mantener este resultado." },
    ];
  const margenYCaja: Recomendacion = { servicio: "tablero", motivo: "Este servicio muestra qué clientes y productos dejan margen y cuánta caja tendrás en las próximas 13 semanas." };
  const valor: Recomendacion = { servicio: "valorizacion", motivo: "La hoja de ruta ordena qué corregir primero en la estructura financiera de tu empresa." };
  const punto = `Tu punto más débil es ${debil.nombre} (${debil.valor}). `;
  const [primero, segundo] = DE_MARGEN_Y_CAJA.includes(debil.id) ? [margenYCaja, valor] : [valor, margenYCaja];
  return [{ ...primero, motivo: punto + primero.motivo }, segundo];
}

/** Resultados del simulador de Negociación de capital. */
export const RECOMENDACION_SIMULADOR = {
  credito: [
    { servicio: "tablero", motivo: "Para conseguir mejor tasa, muéstrale al banco tu margen y tu caja proyectada a 13 semanas." },
    { servicio: "valorizacion", motivo: "La hoja de ruta ordena qué mejorar en tu empresa antes de negociar." },
  ],
  pide_mas: [
    { servicio: "valorizacion", motivo: "Te piden más participación de la que corresponde. Con una valorización respaldada puedes defender tu precio." },
    { servicio: "sala", motivo: "Con la evidencia ordenada es más fácil sostener el valor de tu empresa frente al inversionista." },
  ],
  acorde: [
    { servicio: "sala", motivo: "Lo que piden no supera lo que corresponde al aporte. Para avanzar, ordena la evidencia que el inversionista va a revisar." },
    { servicio: "valorizacion", motivo: "Este cálculo depende del valor que usaste para tu empresa. Una valorización le da respaldo." },
  ],
} satisfies Record<string, Recomendacion[]>;

export function recomendarPorNegociabilidad({ nivel }: Pick<ResultadoNegociabilidad, "nivel">, ruta: Ruta): Recomendacion[] {
  const listo = nivel.tono === "bien";
  if (ruta === "credito")
    return [
      {
        servicio: "tablero",
        motivo: listo
          ? "Tu empresa llega bien preparada. Muéstrale al banco tu margen y tu caja proyectada para negociar mejores condiciones."
          : "Antes de negociar el crédito, conviene ordenar tu margen y tu caja, que es lo que el banco va a revisar.",
      },
      { servicio: "valorizacion", motivo: "La hoja de ruta ordena qué mejorar en tu empresa antes de negociar." },
    ];
  const sala = (motivo: string): Recomendacion => ({ servicio: "sala", motivo });
  const valor = (motivo: string): Recomendacion => ({ servicio: "valorizacion", motivo });
  return listo
    ? [sala("Tu empresa llega bien preparada. El siguiente paso es ordenar la evidencia y compartirla con inversionistas."), valor("Una valorización respaldada te ayuda a defender tu precio.")]
    : [valor("Antes de recibir a un inversionista, conviene saber cuánto vale tu empresa y qué resolver primero."), sala("Te permite reunir desde ya la evidencia que un inversionista va a pedir.")];
}
