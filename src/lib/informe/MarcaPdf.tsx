import { G, Path, Svg, Text, View } from "@react-pdf/renderer";
import { ISOTIPO, MARCA } from "@/lib/marca";

/** Isotipo Arquivaloris para informes PDF (@react-pdf/renderer), en vectores. */
export function IsotipoPdf({ alto = 22 }: { alto?: number }) {
  return (
    <Svg width={alto * ISOTIPO.proporcion} height={alto} viewBox={ISOTIPO.viewBox}>
      {ISOTIPO.rellenos.map((r) => (
        <Path key={r.d} d={r.d} fill={r.color} />
      ))}
      <G stroke={ISOTIPO.trazos.color} strokeWidth={ISOTIPO.trazos.grosor} fill="none">
        {ISOTIPO.trazos.d.map((d) => (
          <Path key={d} d={d} />
        ))}
      </G>
    </Svg>
  );
}

/** Isotipo + "ARQUIVALORIS", para la cabecera de los informes PDF de todos los módulos. */
export function LogotipoPdf({ alto = 22 }: { alto?: number }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <IsotipoPdf alto={alto} />
      <Text style={{ marginLeft: alto * 0.35, fontSize: alto * 0.78, fontFamily: "Helvetica-Bold", letterSpacing: 1, color: MARCA.tinta }}>
        ARQUIVALORIS
      </Text>
    </View>
  );
}
