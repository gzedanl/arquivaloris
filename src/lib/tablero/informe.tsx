import "server-only";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { MARCA } from "@/lib/marca";
import { LogotipoPdf } from "@/lib/informe/MarcaPdf";
import type { Analisis } from "./calculos/analisis";
import { avance, cobrosMunicipales, indicadoresMes, NOMBRE_INDICADOR, SENTIDO } from "./calculos/analisis";
import { deudores, fotoCartera } from "./calculos/cartera";
import type { FilaLinea } from "./calculos/lineas";
import { calcularAlertas } from "./calculos/alertas";
import { TRAMOS } from "./calculos/cartera";
import { margenPor, margenTotal } from "./calculos/margen";
import { diaMes, fechaCorta, finDeMes, nombreMes } from "./fechas";
import { dias, formatoIndicador, millones, numero, pct, pesos } from "./formato";
import { cifrasMes, ultimosMeses } from "./medio";
import { configPerfil } from "./perfiles";
import type { FichaTablero } from "./datos/tipos";
import type { DatosTablero } from "./tipos";

const s = StyleSheet.create({
  pagina: { padding: 36, paddingBottom: 48, fontSize: 9, color: MARCA.tinta, fontFamily: "Helvetica", lineHeight: 1.35 },
  cabecera: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", borderBottomWidth: 2, borderBottomColor: MARCA.acento, paddingBottom: 6, marginBottom: 14 },
  pequeno: { fontSize: 7.5, color: MARCA.tintaSuave },
  h1: { fontSize: 15, fontFamily: "Helvetica-Bold", marginBottom: 6 },
  h2: { fontSize: 10.5, fontFamily: "Helvetica-Bold", marginTop: 14, marginBottom: 5 },
  fila: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: MARCA.borde, paddingVertical: 3 },
  encabezado: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: MARCA.tinta, paddingBottom: 3, fontFamily: "Helvetica-Bold", fontSize: 8 },
  tarjetas: { flexDirection: "row", gap: 8 },
  tarjeta: { flex: 1, borderWidth: 0.75, borderColor: MARCA.borde, borderRadius: 3, padding: 7 },
  grande: { fontSize: 15, fontFamily: "Helvetica-Bold", marginTop: 2 },
  pie: { position: "absolute", bottom: 20, left: 36, right: 36, fontSize: 7, color: MARCA.tintaSuave, flexDirection: "row", justifyContent: "space-between" },
});

const fmt = formatoIndicador;

function T({ cols, filas, anchos, alinear }: { cols: string[]; filas: (string | number)[][]; anchos: number[]; alinear?: ("l" | "r")[] }) {
  const estilo = (i: number) => ({ width: `${anchos[i]}%`, textAlign: (alinear?.[i] ?? (i === 0 ? "l" : "r")) === "r" ? ("right" as const) : ("left" as const), paddingHorizontal: 2 });
  return (
    <View>
      <View style={s.encabezado}>
        {cols.map((c, i) => (
          <Text key={i} style={estilo(i)}>
            {c}
          </Text>
        ))}
      </View>
      {filas.map((f, k) => (
        <View key={k} style={s.fila} wrap={false}>
          {f.map((c, i) => (
            <Text key={i} style={estilo(i)}>
              {String(c)}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

function Cabecera({ empresa, mes, producto = "Tablero de Margen y Caja" }: { empresa: string; mes: string; producto?: string }) {
  return (
    <View style={s.cabecera} fixed>
      <View>
        <LogotipoPdf alto={18} />
        <Text style={[s.pequeno, { marginTop: 4 }]}>Programa Margen y Caja · {producto}</Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text style={{ fontFamily: "Helvetica-Bold" }}>{empresa}</Text>
        <Text style={[s.pequeno, { marginTop: 2 }]}>Informe de {nombreMes(mes)}</Text>
      </View>
    </View>
  );
}

export async function generarInformeTablero(p: { ficha: FichaTablero; datos: DatosTablero; analisis: Analisis; mes: string }) {
  const { ficha, datos, analisis: a, mes } = p;
  const hasta = finDeMes(mes) > a.corte ? a.corte : finDeMes(mes);
  const delMes = a.lineas.filter((l) => l.fecha >= `${mes}-01` && l.fecha <= hasta);
  const ind = indicadoresMes(datos, a.lineas, mes, a.corte, a.medio);
  const perfil = configPerfil(ficha.perfil);
  const CLAVES = perfil.indicadores;
  const medio = ficha.perfil === "medio";
  const lb = a.lineaBase;
  const total = margenTotal(delMes);
  const rutas = margenPor(delMes, "ruta");
  const peores = margenPor(delMes, "cliente").sort((x, y) => x.margenContribucion - y.margenContribucion).slice(0, 7);
  const alertas = calcularAlertas(datos, ficha.supuestos, a.corte, a.caja);
  const cb = a.caja.base;
  const ce = a.caja.estresado;
  const conc = a.conciliacion.find((m) => m.mes === mes);

  const doc = (
    <Document title={`Informe ${nombreMes(mes)} · ${ficha.nombre}`} author="Arquivaloris">
      <Page size="A4" style={s.pagina}>
        <Cabecera empresa={ficha.nombre} mes={mes} producto={perfil.producto} />
        <Text style={s.h1}>Informe mensual para el comité · {nombreMes(mes)}</Text>
        <Text style={s.pequeno}>
          Datos al {fechaCorta(a.corte)}.{ficha.esEjemplo ? ` D${perfil.ejemplo.slice(1)}.` : ""}{" "}
          {lb ? `Línea base: ${nombreMes(lb.periodo)}.` : "Sin línea base fijada."}
        </Text>

        <Text style={s.h2}>Indicadores del programa</Text>
        <T
          cols={["Indicador", "Línea base", nombreMes(mes), "Meta", "Avance"]}
          anchos={[40, 15, 15, 15, 15]}
          filas={CLAVES.map((k) => {
            const av = avance(k, lb?.indicadores[k] ?? null, ind[k], a.metas[k]);
            return [`${NOMBRE_INDICADOR[k]} (${SENTIDO[k] === "menos" ? "menos" : "más"} es mejor)`, fmt(k, lb?.indicadores[k]), fmt(k, ind[k]), fmt(k, a.metas[k]), av === null ? "—" : `${Math.round(av * 100)}%`];
          })}
        />

        <Text style={s.h2}>Caja a 13 semanas (desde el {fechaCorta(a.corte)})</Text>
        <View style={s.tarjetas}>
          {[
            ["Saldo en bancos hoy", millones(cb.saldoHoy)],
            ["Saldo mínimo · base", `${millones(cb.saldoMinimo.saldo)} (S${cb.saldoMinimo.semana})`],
            ["Saldo mínimo · estresado", `${millones(ce.saldoMinimo.saldo)} (S${ce.saldoMinimo.semana})`],
            ["Primera semana negativa", cb.primeraNegativa ? `Base: S${cb.primeraNegativa}` : ce.primeraNegativa ? `Estresado: S${ce.primeraNegativa}` : "Ninguna"],
          ].map(([t, v]) => (
            <View key={t} style={s.tarjeta}>
              <Text style={s.pequeno}>{t}</Text>
              <Text style={s.grande}>{v}</Text>
            </View>
          ))}
        </View>
        <View style={{ marginTop: 6 }}>
          <T
            cols={["Semana", ...cb.semanas.map((w) => `S${w.n}`)]}
            anchos={[13.1, ...cb.semanas.map(() => 6.68)]}
            filas={[
              ["Termina", ...cb.semanas.map((w) => diaMes(w.hasta))],
              ["Base ($M)", ...cb.semanas.map((w) => (w.saldoFinal / 1e6).toFixed(0))],
              ["Estresado ($M)", ...ce.semanas.map((w) => (w.saldoFinal / 1e6).toFixed(0))],
            ]}
          />
        </View>

        <Text style={s.h2}>Alertas ({alertas.length})</Text>
        {alertas.length === 0 ? (
          <Text>Sin alertas esta semana.</Text>
        ) : (
          <T cols={["Alerta", "Detalle", "Monto"]} anchos={[32, 50, 18]} alinear={["l", "l", "r"]} filas={alertas.slice(0, 12).map((x) => [x.titulo, x.detalle, pesos(x.monto)])} />
        )}
        <View style={s.pie} fixed>
          <Text>Arquivaloris · Arquitectura Financiable y Arquitectura Operable</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>
      </Page>

      {medio ? <PaginaMedio ficha={ficha} datos={datos} a={a} mes={mes} /> : (
      <Page size="A4" style={s.pagina}>
        <Cabecera empresa={ficha.nombre} mes={mes} />
        <Text style={s.h2}>Margen de contribución de {nombreMes(mes)}: {pct(total.pctContribucion)} ({millones(total.margenContribucion)})</Text>
        <Text style={s.pequeno}>
          Venta neta {millones(total.ventaNeta)} · margen bruto {pct(total.ventaNeta ? total.margenBruto / total.ventaNeta : null)} · costo de servir{" "}
          {pct(total.ventaLista ? total.costoServir / total.ventaLista : null)} de la venta de lista (descuentos, flete y costo financiero).
        </Text>
        <View style={{ marginTop: 6 }}>
          <T
            cols={["Ruta", "Venta neta", "Desc. %", "Flete", "Costo fin.", "Contribución", "Contrib. %"]}
            anchos={[22, 16, 10, 13, 13, 15, 11]}
            filas={rutas.map((r) => [r.nombre, millones(r.ventaNeta), pct(r.ventaLista ? r.descuento / r.ventaLista : null), millones(r.flete), millones(r.costoFinanciero), millones(r.margenContribucion), pct(r.pctContribucion)])}
          />
        </View>
        <Text style={s.h2}>Clientes con menor margen de contribución</Text>
        <T
          cols={["Cliente", "Venta neta", "Entregas", "Ticket", "Contribución", "Contrib. %"]}
          anchos={[36, 15, 10, 13, 15, 11]}
          filas={peores.map((c) => [c.nombre, millones(c.ventaNeta), c.entregas, pesos(c.ticket), pesos(c.margenContribucion), pct(c.pctContribucion)])}
        />

        <Text style={s.h2}>Cartera al {fechaCorta(a.corte)}: {millones(a.cartera.saldo)}, {dias(a.cartera.diasCalle)} de calle</Text>
        <T
          cols={TRAMOS.map((t) => t.nombre)}
          anchos={TRAMOS.map(() => 20)}
          alinear={TRAMOS.map(() => "r")}
          filas={[TRAMOS.map((t) => millones(a.cartera.tramos[t.id])), TRAMOS.map((t) => pct(a.cartera.saldo ? a.cartera.tramos[t.id] / a.cartera.saldo : null))]}
        />
        <Text style={s.h2}>Prioridad de cobranza</Text>
        <T
          cols={["Cliente", "Saldo", "Vencido", "Atraso máx.", "Compromiso"]}
          anchos={[38, 15, 15, 12, 20]}
          filas={a.deudores.slice(0, 8).map((d) => [d.clienteNombre, pesos(d.saldo), pesos(d.vencido), d.atrasoMaximo > 0 ? `${d.atrasoMaximo} d` : "al día", d.compromiso ? `${pesos(d.compromiso.monto)} ${fechaCorta(d.compromiso.fecha)}` : ""])}
        />

        <Text style={s.h2}>Evidencia: ventas conciliadas con el SII</Text>
        <Text>
          {conc
            ? `${nombreMes(mes)}: ventas netas ERP ${pesos(conc.ventasErp)} y SII ${pesos(conc.ventasSii)}; diferencia ${pct(conc.pctDiferencia, 2)}: ${conc.cuadra ? "cuadra" : "no cuadra, hay folios por revisar"}.`
            : "Sin registro de ventas del SII para este mes."}{" "}
          {a.conciliacion.length > 0 && `En total, ${a.conciliacion.filter((m) => m.cuadra).length} de ${a.conciliacion.length} meses cuadran.`}
        </Text>
        <View style={s.pie} fixed>
          <Text>Supuestos de costo de servir y caja acordados con la empresa; se afinan mes a mes.</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
      )}
    </Document>
  );
  return renderToBuffer(doc);
}

const filasLinea = (filas: FilaLinea[], total: FilaLinea) =>
  [...filas, total].map((f) => [f.nombre, millones(f.ingresos), millones(f.costosDirectos), millones(f.costoFinanciero), pct(f.pctContribucion), millones(f.compartidos), pct(f.pctFinal)]);
const COLS_LINEA = ["Ingresos", "Costos dir.", "Costo fin.", "Contrib. %", "Compartidos", "Final %"];

/** Segunda página del perfil medio: margen por línea de negocio, audiencia y cartera de municipios. */
function PaginaMedio({ ficha, datos, a, mes }: { ficha: FichaTablero; datos: DatosTablero; a: Analisis; mes: string }) {
  const c = cifrasMes(a, datos, ficha.supuestos, mes);
  const previo = cifrasMes(a, datos, ficha.supuestos, ultimosMeses(mes, 2)[0]);
  const t = c.margen.total;
  const municipales = a.medio ? cobrosMunicipales(datos, a.medio) : [];
  const foto = municipales.length ? fotoCartera(municipales, a.corte, a.corte) : null;
  const deudas = municipales.length ? deudores(municipales, a.corte, datos.compromisos) : [];
  const conc = a.conciliacion.find((m) => m.mes === mes);
  const v = (x: number | null, dec = 0) => (x === null ? "—" : dec ? x.toFixed(dec).replace(".", ",") : numero(x));
  const r = (x: number | null) => (x === null ? "—" : pesos(x));
  return (
    <Page size="A4" style={s.pagina}>
      <Cabecera empresa={ficha.nombre} mes={mes} producto={configPerfil("medio").producto} />
      <Text style={s.h2}>
        Ingresos y margen de {nombreMes(mes)}: {millones(t.ingresos)}, contribución directa {pct(t.pctContribucion)}, margen final {pct(t.pctFinal)}
      </Text>
      <Text style={s.pequeno}>
        {c.margen.mesesSinCostos.length
          ? "Sin costos cargados para el mes: la contribución queda sobrestimada."
          : `Costos directos ${millones(t.costosDirectos)}, costo financiero del plazo ${millones(t.costoFinanciero)} y costos compartidos ${millones(c.margen.compartidos)}.`}
      </Text>
      <View style={{ marginTop: 6 }}>
        <T cols={["Soporte", ...COLS_LINEA]} anchos={[25, 13, 13, 12, 12, 13, 12]} filas={filasLinea(c.margen.porSoporte, t)} />
      </View>
      <View style={{ marginTop: 8 }}>
        <T cols={["Tipo de cliente", ...COLS_LINEA]} anchos={[25, 13, 13, 12, 12, 13, 12]} filas={filasLinea(c.margen.porTipo, t)} />
      </View>

      <Text style={s.h2}>Audiencia de {nombreMes(mes)}</Text>
      <T
        cols={["Soporte", "Métrica", nombreMes(previo.mes), nombreMes(mes), "Indicador cruzado", "Valor"]}
        anchos={[16, 16, 15, 15, 24, 14]}
        alinear={["l", "l", "r", "r", "l", "r"]}
        filas={[
          ["Portal web", "Visitas", v(previo.visitas), v(c.visitas), "Ingreso por mil visitas", r(c.cruces.ingresoPorMilVisitas)],
          ["", "", "", "", "Costo por mil visitas", r(c.cruces.costoPorMilVisitas)],
          ["Radio", "Oyentes", v(previo.oyentes), v(c.oyentes), "Ingreso por oyente", r(c.cruces.ingresoPorOyente)],
          ["TV por cable", "Rating", v(previo.rating, 2), v(c.rating, 2), "Ingreso por punto de rating", r(c.cruces.ingresoPorPuntoRating)],
        ]}
      />

      <Text style={s.h2}>
        Cartera de municipios al {fechaCorta(a.corte)}: {foto ? `${millones(foto.saldo)}, ${dias(foto.diasCalle)} de calle` : "sin documentos"}
      </Text>
      {foto && (
        <T
          cols={TRAMOS.map((x) => x.nombre)}
          anchos={TRAMOS.map(() => 20)}
          alinear={TRAMOS.map(() => "r")}
          filas={[TRAMOS.map((x) => millones(foto.tramos[x.id])), TRAMOS.map((x) => pct(foto.saldo ? foto.tramos[x.id] / foto.saldo : null))]}
        />
      )}
      {deudas.length > 0 && (
        <View style={{ marginTop: 8 }}>
          <T
            cols={["Municipio", "Saldo", "Vencido", "Atraso máx.", "Compromiso"]}
            anchos={[38, 15, 15, 12, 20]}
            filas={deudas.slice(0, 8).map((d) => [d.clienteNombre, pesos(d.saldo), pesos(d.vencido), d.atrasoMaximo > 0 ? `${d.atrasoMaximo} d` : "al día", d.compromiso ? `${pesos(d.compromiso.monto)} ${fechaCorta(d.compromiso.fecha)}` : ""])}
          />
        </View>
      )}

      <Text style={s.h2}>Evidencia: ventas conciliadas con el SII</Text>
      <Text>
        {conc
          ? `${nombreMes(mes)}: ventas netas ${pesos(conc.ventasErp)} y SII ${pesos(conc.ventasSii)}; diferencia ${pct(conc.pctDiferencia, 2)}: ${conc.cuadra ? "cuadra" : "no cuadra, hay folios por revisar"}.`
          : "Sin registro de ventas del SII para este mes."}
      </Text>
      <View style={s.pie} fixed>
        <Text>Costos compartidos repartidos según Supuestos; la contribución directa no depende de ese reparto.</Text>
        <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
      </View>
    </Page>
  );
}
