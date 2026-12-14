import "server-only";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { LogotipoPdf } from "@/lib/informe/MarcaPdf";
import { MARCA } from "@/lib/marca";
import { NOMBRE_MODALIDAD, precioItem, totalesPropuesta } from "./propuestas";
import type { Propuesta } from "./tipos";

const s = StyleSheet.create({
  pagina: { padding: 44, paddingBottom: 60, fontSize: 10, color: MARCA.tinta, fontFamily: "Helvetica", lineHeight: 1.45 },
  cabecera: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderBottomWidth: 2, borderBottomColor: MARCA.acento, paddingBottom: 8, marginBottom: 20 },
  pequeno: { fontSize: 8, color: MARCA.tintaSuave },
  h1: { fontSize: 18, fontFamily: "Helvetica-Bold", lineHeight: 1.25, marginBottom: 6 },
  h2: { fontSize: 12, fontFamily: "Helvetica-Bold", marginTop: 18, marginBottom: 6 },
  fila: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: MARCA.borde, paddingVertical: 5 },
  total: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 },
  firma: { marginTop: 24, padding: 10, borderWidth: 1, borderColor: MARCA.acento, borderRadius: 4 },
  pie: { position: "absolute", bottom: 26, left: 44, right: 44, fontSize: 7, color: MARCA.tintaSuave, textAlign: "center" },
});

const uf = (n: number) => `${n.toLocaleString("es-CL", { maximumFractionDigits: 2 })} UF`;
const fecha = (aaaammdd: string) => aaaammdd.split("-").reverse().join("-");

function DocumentoPropuesta({ p }: { p: Propuesta }) {
  const t = totalesPropuesta(p.items);
  return (
    <Document title={`Propuesta ${p.numero} · ${p.empresa}`} author="Arquivaloris">
      <Page size="A4" style={s.pagina}>
        <View style={s.cabecera}>
          <LogotipoPdf />
          <Text style={s.pequeno}>Propuesta N° {p.numero}</Text>
        </View>
        <Text style={s.h1}>{p.titulo}</Text>
        <Text style={s.pequeno}>
          Para {p.empresa}
          {p.contacto ? `, a la atención de ${p.contacto.nombre}` : ""}
          {p.validaHasta ? ` · Válida hasta el ${fecha(p.validaHasta)}` : ""}
        </Text>

        {p.alcance ? (
          <>
            <Text style={s.h2}>Alcance</Text>
            <Text>{p.alcance}</Text>
          </>
        ) : null}

        <Text style={s.h2}>Honorarios</Text>
        <View style={{ borderTopWidth: 1, borderTopColor: MARCA.borde }}>
          {p.items.map((it, i) => (
            <View key={i} style={s.fila} wrap={false}>
              <Text style={{ flex: 3, paddingRight: 10 }}>{it.descripcion}</Text>
              <Text style={{ flex: 1.2, color: MARCA.tintaSuave }}>{NOMBRE_MODALIDAD[it.modalidad]}</Text>
              <Text style={{ flex: 2, textAlign: "right" }}>{precioItem(it)}</Text>
            </View>
          ))}
        </View>
        <View style={{ marginTop: 8, marginLeft: "45%" }}>
          {t.unicoUf > 0 && (
            <View style={s.total}>
              <Text>Pagos únicos</Text>
              <Text>{uf(t.unicoUf)}</Text>
            </View>
          )}
          {t.mensualUf > 0 && (
            <View style={s.total}>
              <Text>Mensualidad</Text>
              <Text>
                {uf(t.mensualUf)} × {t.meses} meses
              </Text>
            </View>
          )}
          <View style={[s.total, { borderTopWidth: 1, borderTopColor: MARCA.borde, fontFamily: "Helvetica-Bold" }]}>
            <Text>Total comprometido</Text>
            <Text>{uf(t.contratoUf)}</Text>
          </View>
          {t.exitoPct.length > 0 && (
            <View style={s.total}>
              <Text>Además, fee de éxito</Text>
              <Text>{t.exitoPct.join(" + ")}% del capital levantado</Text>
            </View>
          )}
          <Text style={s.pequeno}>Valores netos, más IVA.</Text>
        </View>

        {p.condiciones ? (
          <>
            <Text style={s.h2}>Condiciones</Text>
            <Text style={{ color: MARCA.tintaSuave }}>{p.condiciones}</Text>
          </>
        ) : null}

        {p.aceptada && p.respondidaAt ? (
          <View style={s.firma} wrap={false}>
            <Text style={{ fontFamily: "Helvetica-Bold" }}>Aceptada en línea</Text>
            <Text>
              {p.aceptada.nombre}, RUT {p.aceptada.rut}
              {p.aceptada.cargo ? `, ${p.aceptada.cargo}` : ""}, en representación de {p.empresa}, el{" "}
              {new Date(p.respondidaAt).toLocaleString("es-CL", { timeZone: "America/Santiago", dateStyle: "long", timeStyle: "short" })}
            </Text>
          </View>
        ) : null}

        <Text style={s.pie} fixed render={({ pageNumber, totalPages }) => `Arquivaloris · Propuesta N° ${p.numero} · Página ${pageNumber} de ${totalPages}`} />
      </Page>
    </Document>
  );
}

export function generarPropuestaPdf(p: Propuesta): Promise<Buffer> {
  return renderToBuffer(<DocumentoPropuesta p={p} />);
}

export const nombreArchivoPropuesta = (p: Propuesta) =>
  `Propuesta-${p.numero}-${p.empresa.normalize("NFD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "")}.pdf`;
