import "server-only";
import { Document, Page, Polygon, Rect, StyleSheet, Svg, Text, View, Circle, Line, renderToBuffer, G } from "@react-pdf/renderer";
import { MARCA } from "@/lib/marca";
import { PILARES, TRIADAS, preguntaPorId, DATOS_BASICOS } from "@/lib/diagnostico/preguntas";
import type { Respuestas, Resultado } from "@/lib/diagnostico/puntaje";
import { geometriaRadar } from "@/lib/diagnostico/radar";

const s = StyleSheet.create({
  pagina: { padding: 40, fontSize: 10, color: MARCA.tinta, fontFamily: "Helvetica", lineHeight: 1.4 },
  cabecera: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", borderBottomWidth: 2, borderBottomColor: MARCA.acento, paddingBottom: 8, marginBottom: 18 },
  marca: { fontSize: 18, fontFamily: "Helvetica-Bold", letterSpacing: 1 },
  pequeno: { fontSize: 8, color: MARCA.tintaSuave },
  h1: { fontSize: 16, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  h2: { fontSize: 12, fontFamily: "Helvetica-Bold", marginTop: 16, marginBottom: 6 },
  fila: { flexDirection: "row", gap: 12 },
  tarjeta: { flex: 1, borderWidth: 1, borderColor: MARCA.borde, borderRadius: 4, padding: 10 },
  numero: { fontSize: 28, fontFamily: "Helvetica-Bold" },
  tabla: { borderTopWidth: 1, borderTopColor: MARCA.borde },
  celda: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: MARCA.borde, paddingVertical: 4 },
  pie: { position: "absolute", bottom: 24, left: 40, right: 40, fontSize: 7, color: MARCA.tintaSuave, textAlign: "center" },
});

const colorPilar = (id: string) => (PILARES.find((p) => p.id === id)?.triada === "financiable" ? MARCA.financiable : MARCA.operable);
const coma = (n: number) => n.toFixed(1).replace(".", ",");

function Radar({ resultado }: { resultado: Resultado }) {
  const T = 230;
  const g = geometriaRadar(resultado.indices, T, 50);
  return (
    <Svg width={T} height={T} viewBox={`0 0 ${T} ${T}`}>
      {g.anillos.map((a, i) => (
        <Polygon key={i} points={a} fill="none" stroke={MARCA.borde} strokeWidth={i === 2 ? 1 : 0.6} />
      ))}
      {g.ejes.map((e, i) => (
        <Line key={i} {...e} stroke={MARCA.borde} strokeWidth={0.6} />
      ))}
      <Polygon points={g.forma} fill={MARCA.acento} fillOpacity={0.18} stroke={MARCA.acento} strokeWidth={1.5} />
      {g.vertices.map((v) => (
        <Circle key={v.pilar.id} cx={v.x} cy={v.y} r={3} fill={colorPilar(v.pilar.id)} />
      ))}
      {g.etiquetas.map((e) => (
        <G key={e.pilar.id}>
          <Text x={e.x} y={e.y} textAnchor={e.ancla} style={{ fontSize: 8, fontFamily: "Helvetica-Bold" }} fill={colorPilar(e.pilar.id)}>
            {e.pilar.nombre}
          </Text>
          <Text x={e.x} y={e.y + 9} textAnchor={e.ancla} style={{ fontSize: 7 }} fill={MARCA.tintaSuave}>
            {coma(resultado.indices[e.pilar.id])} / 5
          </Text>
        </G>
      ))}
    </Svg>
  );
}

function Barra({ valor, color }: { valor: number; color: string }) {
  return (
    <Svg width={90} height={6}>
      <Rect x={0} y={0} width={90} height={6} fill={MARCA.borde} />
      <Rect x={0} y={0} width={(90 * (valor - 1)) / 4} height={6} fill={color} />
    </Svg>
  );
}

export interface DatosInforme {
  empresa: string;
  nombre: string;
  fecha: Date;
  respuestas: Respuestas;
  resultado: Resultado;
}

function Informe({ d }: { d: DatosInforme }) {
  const { resultado: r } = d;
  const fecha = d.fecha.toLocaleDateString("es-CL", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Santiago" });
  const rubro = d.respuestas.rubro;
  const ventas = DATOS_BASICOS.ventas.opciones.find((o) => o.id === d.respuestas.ventas)?.texto ?? "";
  return (
    <Document title={`Diagnóstico Arquivaloris · ${d.empresa}`} author="Arquivaloris">
      <Page size="A4" style={s.pagina}>
        <View style={s.cabecera}>
          <Text style={s.marca}>ARQUIVALORIS</Text>
          <Text style={s.pequeno}>Diagnóstico en línea · {fecha}</Text>
        </View>

        <Text style={s.h1}>{d.empresa}</Text>
        <Text style={s.pequeno}>
          Preparado para {d.nombre} · {rubro} · Ventas anuales: {ventas}
        </Text>

        <View style={[s.fila, { marginTop: 16 }]}>
          {(["financiable", "operable"] as const).map((t) => (
            <View key={t} style={s.tarjeta}>
              <Text style={{ fontSize: 9, color: MARCA.tintaSuave }}>Puntaje {TRIADAS[t].nombre}</Text>
              <View style={{ flexDirection: "row", alignItems: "flex-end", marginTop: 2, marginBottom: 6, height: 34 }}>
                <Text style={[s.numero, { color: t === "financiable" ? MARCA.financiable : MARCA.operable, lineHeight: 1 }]}>
                  {r.puntajes[t]}
                </Text>
                <Text style={{ fontSize: 11, color: MARCA.tintaSuave, marginLeft: 4, marginBottom: 3 }}>/ 100</Text>
              </View>
              {TRIADAS[t].pilares.map((id) => (
                <View key={id} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 3 }}>
                  <Text style={{ fontSize: 9, width: 60 }}>{PILARES.find((p) => p.id === id)!.nombre}</Text>
                  <Barra valor={r.indices[id]} color={t === "financiable" ? MARCA.financiable : MARCA.operable} />
                  <Text style={{ fontSize: 9, width: 30, textAlign: "right" }}>{coma(r.indices[id])}</Text>
                </View>
              ))}
            </View>
          ))}
        </View>

        <View style={[s.fila, { marginTop: 12, alignItems: "center" }]}>
          <Radar resultado={r} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: "Helvetica-Bold", marginBottom: 4 }}>Cómo leer este resultado</Text>
            <Text style={{ fontSize: 9 }}>
              Cada pilar tiene un índice de 1 a 5, el promedio de sus preguntas. Los puntajes Financiable y Operable van de 0 a 100: un
              promedio de 3 equivale a 50. Financiable mide si tu empresa resiste la mirada de un banco o un inversionista (Caja, Riesgo,
              Evidencia). Operable mide si los datos y procesos que sostienen esas cifras funcionan sin depender de personas (Dato, Flujo,
              Control).
            </Text>
          </View>
        </View>

        <Text style={s.h2}>Siguiente paso recomendado</Text>
        {r.recomendaciones.map((rec) => (
          <View key={rec.id} style={{ marginBottom: 6, borderLeftWidth: 3, borderLeftColor: MARCA.acento, paddingLeft: 8 }}>
            <Text style={{ fontFamily: "Helvetica-Bold" }}>{rec.titulo}</Text>
            <Text style={{ fontSize: 9 }}>{rec.detalle}</Text>
          </View>
        ))}

        <Text style={s.pie} fixed>
          Este informe es una primera lectura basada en tus propias respuestas; no es una valorización ni una auditoría. Arquivaloris ·
          Tratamos tus datos según la Ley 21.719 y solo para contactarte sobre este diagnóstico.
        </Text>
      </Page>

      <Page size="A4" style={s.pagina}>
        <View style={s.cabecera} fixed>
          <Text style={s.marca}>ARQUIVALORIS</Text>
          <Text style={s.pequeno}>{d.empresa}</Text>
        </View>
        <Text style={s.h2}>Brechas detectadas</Text>
        {r.brechas.length === 0 ? (
          <Text>No hay preguntas con 1 o 2 puntos. Las oportunidades están en llevar cada pilar a 5.</Text>
        ) : (
          <View style={s.tabla}>
            {r.brechas.map((b) => (
              <View key={b.preguntaId} style={s.celda}>
                <Text style={{ width: 60, color: colorPilar(b.pilar), fontFamily: "Helvetica-Bold" }}>
                  {PILARES.find((p) => p.id === b.pilar)!.nombre}
                </Text>
                <Text style={{ flex: 1 }}>{b.texto}</Text>
                <Text style={{ width: 40, textAlign: "right", color: MARCA.alerta }}>{b.puntos} / 5</Text>
              </View>
            ))}
          </View>
        )}

        <Text style={s.h2}>Tus respuestas</Text>
        <View style={s.tabla}>
          {Object.entries(d.respuestas.puntos).map(([id, pts]) => {
            const p = preguntaPorId.get(id);
            if (!p) return null;
            return (
              <View key={id} style={s.celda} wrap={false}>
                <Text style={{ width: 24, color: MARCA.tintaSuave }}>{id}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 9 }}>{p.texto}</Text>
                  <Text style={{ fontSize: 8, color: MARCA.tintaSuave }}>{p.opciones.find((o) => o.puntos === pts)?.texto}</Text>
                </View>
                <Text style={{ width: 30, textAlign: "right" }}>{pts}</Text>
              </View>
            );
          })}
        </View>
        <Text style={s.pie} fixed>
          Arquivaloris · Arquitectura Financiable y Arquitectura Operable
        </Text>
      </Page>
    </Document>
  );
}

export function generarInformePdf(d: DatosInforme): Promise<Buffer> {
  return renderToBuffer(<Informe d={d} />);
}
