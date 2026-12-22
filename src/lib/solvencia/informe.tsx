import "server-only";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { LogotipoPdf } from "@/lib/informe/MarcaPdf";
import { MARCA } from "@/lib/marca";
import { formatoMonto } from "@/lib/montos";
import { fechaInicio } from "@/lib/servicios/catalogo";
import type { Evaluacion } from "./datos";
import { calcularSolvencia, CIFRAS, formatoPuntaje, MONEDAS } from "./motor";

const s = StyleSheet.create({
  pagina: { padding: 40, paddingBottom: 52, fontSize: 10, color: MARCA.tinta, fontFamily: "Helvetica", lineHeight: 1.4 },
  cabecera: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", borderBottomWidth: 2, borderBottomColor: MARCA.acento, paddingBottom: 8, marginBottom: 18 },
  suave: { color: MARCA.tintaSuave, fontSize: 9 },
  negrita: { fontFamily: "Helvetica-Bold" },
  puntaje: { fontSize: 34, lineHeight: 1.1, fontFamily: "Helvetica-Bold" },
  h2: { fontSize: 12, fontFamily: "Helvetica-Bold", marginTop: 16, marginBottom: 6 },
  fila: { flexDirection: "row", justifyContent: "space-between", gap: 16, borderBottomWidth: 0.5, borderBottomColor: MARCA.borde, paddingVertical: 5 },
  pie: { position: "absolute", bottom: 22, left: 40, right: 40, fontSize: 8, color: MARCA.tintaSuave },
});

export function generarInformeSolvencia(e: Evaluacion): Promise<Buffer> {
  const r = calcularSolvencia(e.modelo, e.cifras);
  return renderToBuffer(
    <Document title={`Índice de solvencia · ${e.empresa}`} author="Arquivaloris" language="es">
      <Page size="A4" style={s.pagina}>
        <View style={s.cabecera}>
          <LogotipoPdf alto={18} />
          <View style={{ alignItems: "flex-end" }}>
            <Text style={s.negrita}>{e.empresa}</Text>
            <Text style={s.suave}>Balance al {fechaInicio(e.corte)}</Text>
          </View>
        </View>

        <Text style={{ fontSize: 16, fontFamily: "Helvetica-Bold", marginBottom: 8 }}>Índice de solvencia</Text>
        <Text style={s.puntaje}>{formatoPuntaje(r.puntaje)} de 100</Text>
        <Text style={{ fontSize: 13, fontFamily: "Helvetica-Bold", marginTop: 4 }}>{r.nivel.nombre}</Text>
        <Text style={{ marginTop: 4 }}>{r.nivel.descripcion}</Text>
        {r.nivelSinAlertas && <Text style={[s.suave, { marginTop: 4 }]}>Por puntaje sería “{r.nivelSinAlertas.nombre}”, pero las alertas limitan el nivel.</Text>}

        {r.alertas.length > 0 && <Text style={s.h2}>Alertas</Text>}
        {r.alertas.map((a) => (
          <View key={a.titulo} wrap={false} style={{ marginBottom: 6 }}>
            <Text style={s.negrita}>{a.titulo}</Text>
            <Text>{a.texto}</Text>
          </View>
        ))}

        <Text style={s.h2}>Cómo se compone</Text>
        {r.indicadores.map((i) => (
          <View key={i.id} style={s.fila} wrap={false}>
            <View style={{ flex: 1 }}>
              <Text style={s.negrita}>
                {i.nombre}: {i.valor}
              </Text>
              <Text style={s.suave}>{i.descripcion}</Text>
            </View>
            <Text style={{ width: 70, textAlign: "right" }}>{formatoPuntaje(i.puntos)} de 100</Text>
          </View>
        ))}

        <View wrap={false}>
          <Text style={s.h2}>Cifras usadas ({MONEDAS[e.moneda].toLowerCase().replace("uf", "UF")})</Text>
          {CIFRAS.map((c) => {
            const v = e.cifras[c.id];
            return (
              <View key={c.id} style={[s.fila, { paddingVertical: 3 }]}>
                <Text>{c.nombre}</Text>
                <Text>{v === null ? "Sin dato" : formatoMonto(v)}</Text>
              </View>
            );
          })}
        </View>
        <Text style={s.pie} fixed>
          Arquivaloris · Calculado con las cifras que entregó la empresa. Es una referencia y no reemplaza una revisión de los estados financieros.
        </Text>
      </Page>
    </Document>,
  );
}
