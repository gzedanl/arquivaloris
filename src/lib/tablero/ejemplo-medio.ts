/**
 * Datos de ejemplo del perfil medio: "Medio Ejemplo SpA", un medio regional ficticio con portal web,
 * radio y TV por cable, 8 municipios y 30 anunciantes privados. Todos los nombres, RUT y montos son
 * inventados. Es determinista: con la misma fecha de corte genera siempre los mismos datos.
 *
 * Muestra lo que el tablero debe hacer visible: los municipios pagan a 60–120 días, la TV por cable deja
 * poco margen, y los contratos municipales "integrales" cubren varios soportes y se reparten con Supuestos.
 */
import { azar } from "./ejemplo";
import { aFecha, aIso, diaDelMes, mesesEntre, sumarDias, sumarMeses } from "./fechas";
import { SUPUESTOS_MEDIO_POR_DEFECTO, SUPUESTOS_POR_DEFECTO, type Supuestos } from "./supuestos";
import type { CostoLinea, DatosTablero, DocumentoCobro, DocumentoPago, DocumentoSii, LineaVenta, MedicionAudiencia, MovimientoBanco, Soporte } from "./tipos";

export const EMPRESA_MEDIO_EJEMPLO = { nombre: "Medio Ejemplo SpA", rut: "76.000.001-8", rubro: "Medios de comunicación" };

/** Comunas inventadas: no corresponden a municipios reales. */
const MUNICIPIOS = ["Valle Norte", "Puerto Arena", "Altos del Viento", "Bahía Serena", "Cerro Plateado", "Llanura Verde", "Monte Alerce", "Laguna Quieta"];
const ANUNCIANTES = [
  "Ferretería El Faro", "Clínica Dental Sonrisa", "Automotora Ruta Sur", "Supermercado La Cosecha", "Inmobiliaria Altos del Valle",
  "Farmacia Vida Sana", "Instituto Técnico del Sur", "Mueblería Don Roble", "Óptica Visión Clara", "Banco Ejemplo Regional",
  "Constructora Piedra Azul", "Panadería La Espiga", "Hotel Mirador del Lago", "Gimnasio Fuerza Austral", "Tienda Deportiva Cumbre",
  "Restaurant El Fogón", "Agencia Creativa Norte", "Distribuidora de Gas Austral", "Veterinaria Patitas", "Librería Papel y Tinta",
  "Corredora de Propiedades Sur", "Centro Médico Bienestar", "Cooperativa Agrícola Valle", "Joyería Brillo", "Lavandería Burbuja",
  "Escuela de Conductores Vía", "Feria Artesanal del Puerto", "Tienda de Electrónica Chip", "Viña Ejemplo del Sur", "Pastelería Dulce Hogar",
];
const VENDEDORES = ["Ejecutiva Comercial 1", "Ejecutivo Comercial 2", "Ejecutiva Comercial 3"];

/** Productos: nombre, soporte, precio neto mensual de referencia. Los nombres hacen calzar las reglas de Supuestos. */
const PRODUCTOS_PRIVADOS: [string, Soporte, number][] = [
  ["Aviso web destacado", "portal", 380_000],
  ["Banner portal mensual", "portal", 620_000],
  ["Nota patrocinada web", "portal", 450_000],
  ["Frase radial 30 segundos", "radio", 540_000],
  ["Auspicio programa de radio", "radio", 1_150_000],
  ["Spot TV cable 30 segundos", "tv_cable", 780_000],
  ["Auspicio noticiero TV", "tv_cable", 1_400_000],
];
const PLAN_INTEGRAL = "Plan integral municipal";
const PRODUCTOS_MUNICIPALES: [string, number][] = [
  [PLAN_INTEGRAL, 3_900_000],
  ["Difusión radio municipal", 1_600_000],
  ["Publicación web municipal", 700_000],
];

const COSTOS_MENSUALES: [Soporte | null, string, number][] = [
  ["radio", "Sueldos equipo radio", 13_800_000],
  ["radio", "Arriendo de antenas", 2_200_000],
  ["radio", "Derechos musicales", 950_000],
  ["radio", "Energía planta transmisora", 1_150_000],
  ["portal", "Sueldos equipo digital", 7_900_000],
  ["portal", "Plataforma web y hosting", 1_350_000],
  ["portal", "Publicidad en redes sociales", 850_000],
  ["tv_cable", "Sueldos equipo TV", 11_200_000],
  ["tv_cable", "Transmisión por cable", 4_600_000],
  ["tv_cable", "Mantención de equipos de TV", 1_250_000],
  [null, "Gerencia y administración", 8_700_000],
  [null, "Arriendo de oficinas", 3_100_000],
  [null, "Contabilidad y asesoría legal", 1_450_000],
];
const PROVEEDOR_DE: Record<string, string> = {
  "Arriendo de antenas": "Torres y Antenas del Sur SpA",
  "Derechos musicales": "Sociedad de Derechos Ejemplo",
  "Energía planta transmisora": "Eléctrica Regional Ejemplo",
  "Plataforma web y hosting": "Nube Austral Servicios",
  "Publicidad en redes sociales": "Redes Digitales Ejemplo",
  "Transmisión por cable": "Cable Regional Ejemplo SA",
  "Mantención de equipos de TV": "Técnica Audiovisual Sur",
  "Arriendo de oficinas": "Inmobiliaria Centro Ejemplo",
  "Contabilidad y asesoría legal": "Asesorías Contables Ejemplo",
};

const conPuntos = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

interface ClienteMedio {
  codigo: string;
  nombre: string;
  municipal: boolean;
  vendedor: string;
  /** Productos que compra cada mes (índices). */
  productos: number[];
  tamano: number;
  plazo: number;
  atraso: number;
  moroso: boolean;
}

function clientes(r: () => number): ClienteMedio[] {
  const lista: ClienteMedio[] = [];
  MUNICIPIOS.forEach((m, i) => {
    lista.push({
      // RUT 69.xxx.xxx: el tablero los reconoce como municipales sin que el archivo lo diga.
      codigo: `69.${conPuntos(100_000 + i * 7_331).padStart(7, "0")}-${(i * 3) % 10}`,
      nombre: `Municipalidad de ${m}`,
      municipal: true,
      vendedor: VENDEDORES[i % VENDEDORES.length],
      productos: [0, ...(r() < 0.6 ? [1] : []), ...(r() < 0.5 ? [2] : [])],
      tamano: 0.6 + r() * 0.9,
      plazo: 30,
      // Los municipios pagan tarde: entre 30 y 90 días después del vencimiento.
      atraso: 30 + r() * 60,
      moroso: i === 3,
    });
  });
  ANUNCIANTES.forEach((a, i) => {
    const n = 1 + Math.floor(r() * 3);
    const productos = new Set<number>();
    while (productos.size < n) productos.add(Math.floor(r() * PRODUCTOS_PRIVADOS.length));
    const perfil = r();
    lista.push({
      codigo: `76.${conPuntos(210_000 + i * 4_177)}-${(i * 7) % 10}`,
      nombre: a,
      municipal: false,
      vendedor: VENDEDORES[Math.floor(r() * VENDEDORES.length)],
      productos: [...productos],
      tamano: 0.5 + r() * 1.2,
      plazo: [0, 15, 30, 30][Math.floor(r() * 4)],
      atraso: perfil < 0.6 ? r() * 5 : perfil < 0.9 ? 5 + r() * 20 : 25 + r() * 30,
      moroso: false,
    });
  });
  return lista;
}

/** Genera doce meses completos más el mes en curso; la audiencia, 24 meses. */
export function generarEjemploMedio(corte: string): { datos: DatosTablero; supuestos: Supuestos } {
  const r = azar(20261221);
  const cls = clientes(r);
  const mesCorte = corte.slice(0, 7);
  const inicio = sumarMeses(mesCorte, -12);
  const ventas: LineaVenta[] = [];
  const cobros: DocumentoCobro[] = [];
  const sii: DocumentoSii[] = [];
  let folio = 70001;

  for (const mes of mesesEntre(inicio, mesCorte)) {
    // Más avisaje en marzo y diciembre; menos en febrero.
    const m = Number(mes.slice(5));
    const estacional = m === 2 ? 0.7 : m === 12 ? 1.25 : m === 3 ? 1.12 : 1;
    for (const c of cls) {
      // Los privados no avisan todos los meses.
      if (!c.municipal && r() < 0.18) continue;
      const fecha = diaDelMes(mes, c.municipal ? 5 + Math.floor(r() * 5) : 1 + Math.floor(r() * 26));
      if (fecha > corte) continue;
      if (aFecha(fecha).getUTCDay() === 0) continue;
      const doc = String(folio++);
      let neto = 0;
      for (const ip of c.productos) {
        const [nombre, precio] = c.municipal ? PRODUCTOS_MUNICIPALES[ip] : [PRODUCTOS_PRIVADOS[ip][0], PRODUCTOS_PRIVADOS[ip][2]];
        const lista = Math.round((precio * c.tamano * estacional * (0.85 + r() * 0.3)) / 1000) * 1000;
        const desc = c.municipal ? 0 : Math.round((lista * r() * 0.12) / 1000) * 1000;
        const vn = lista - desc;
        ventas.push({
          fecha, documento: doc, clienteCodigo: c.codigo, clienteNombre: c.nombre, producto: nombre, ruta: null,
          vendedor: c.vendedor, cantidad: 1, ventaNeta: vn, costo: 0, descuento: desc,
        });
        neto += vn;
      }
      const total = Math.round(neto * 1.19);
      const venc = sumarDias(fecha, c.plazo);
      let pago: string | null = sumarDias(venc, Math.round(c.atraso * (0.6 + r() * 0.8)));
      if (c.moroso && fecha >= `${sumarMeses(mesCorte, -5)}-01`) pago = null;
      if (pago && pago > corte) pago = null;
      cobros.push({ documento: doc, clienteCodigo: c.codigo, clienteNombre: c.nombre, emision: fecha, vencimiento: venc, monto: total, saldo: pago ? 0 : total, fechaPago: pago });
      sii.push({ libro: "ventas", tipoDoc: 33, folio: doc, rut: c.codigo, razonSocial: c.nombre, fecha, exento: 0, neto, iva: total - neto, total });
    }
  }

  // Costos por mes y soporte (los del mes en curso se cargan al cierre: no hay).
  const costos: CostoLinea[] = [];
  const pagos: DocumentoPago[] = [];
  const pagosProveedores: { fecha: string; monto: number; prov: string }[] = [];
  let folioCompra = 8001;
  for (const mes of mesesEntre(inicio, sumarMeses(mesCorte, -1))) {
    const meses = mesesEntre(inicio, mes).length;
    for (const [soporte, concepto, base] of COSTOS_MENSUALES) {
      // Sueldos con reajuste a mitad de año; el resto con variación mensual.
      const monto = Math.round((base * (1 + (meses > 6 && concepto.startsWith("Sueldos") ? 0.04 : 0)) * (0.95 + r() * 0.1)) / 1000) * 1000;
      costos.push({
        fecha: `${mes}-01`, soporte: soporte ?? "Compartido", concepto, monto,
        centro: soporte === "radio" ? "Radio" : soporte === "portal" ? "Digital" : soporte === "tv_cable" ? "Televisión" : "Administración",
      });
      const prov = PROVEEDOR_DE[concepto];
      if (!prov) continue;
      const fecha = diaDelMes(mes, 3 + (folioCompra % 20));
      const total = Math.round(monto * 1.19);
      const vencimiento = sumarDias(fecha, 30);
      sii.push({ libro: "compras", tipoDoc: 33, folio: String(folioCompra), rut: `77.${100 + (folioCompra % 40)}.500-${folioCompra % 10}`, razonSocial: prov, fecha, exento: 0, neto: monto, iva: total - monto, total });
      if (vencimiento > corte) pagos.push({ documento: String(folioCompra), proveedor: prov, emision: fecha, vencimiento, saldo: total });
      else pagosProveedores.push({ fecha: vencimiento, monto: total, prov });
      folioCompra++;
    }
  }

  // Audiencia mensual de 24 meses: el portal crece, la radio estable, la TV por cable baja.
  const audiencia: MedicionAudiencia[] = [];
  const meses24 = mesesEntre(sumarMeses(mesCorte, -24), sumarMeses(mesCorte, -1));
  meses24.forEach((mes, i) => {
    const m = Number(mes.slice(5));
    const est = m === 2 ? 0.82 : m === 12 ? 1.08 : 1;
    const fecha = `${mes}-01`;
    const crec = 1 + i * 0.012;
    const visitas = Math.round(420_000 * crec * est * (0.94 + r() * 0.12));
    audiencia.push(
      { fecha, soporte: "portal", metrica: "visitas", valor: visitas, fuente: "Google Analytics" },
      { fecha, soporte: "portal", metrica: "usuarios", valor: Math.round(visitas * (0.34 + r() * 0.04)), fuente: "Google Analytics" },
      { fecha, soporte: "portal", metrica: "paginas_vistas", valor: Math.round(visitas * (2.3 + r() * 0.4)), fuente: "Google Analytics" },
      { fecha, soporte: "radio", metrica: "oyentes", valor: Math.round(36_000 * est * (0.95 + r() * 0.1)), fuente: "Estudio de audiencia radial" },
      { fecha, soporte: "tv_cable", metrica: "rating", valor: Math.round(2.4 * (1 - i * 0.008) * (0.93 + r() * 0.14) * 100) / 100, fuente: "Medición del operador de cable" },
    );
  });

  const remuneraciones = COSTOS_MENSUALES.filter(([, c]) => c.startsWith("Sueldos")).reduce((a, [, , m]) => a + m, 0) + 7_500_000;
  const supuestos: Supuestos = {
    ...SUPUESTOS_POR_DEFECTO,
    margen: { tasaFinancieraMensual: 0.015, fletes: [], fletePorEntrega: 0 },
    caja: {
      ...SUPUESTOS_POR_DEFECTO.caja,
      remuneracionesMensuales: remuneraciones,
      diaRemuneraciones: 30,
      tasaPpm: 0.01,
      diaImpuestos: 20,
      plazoProveedores: 30,
      egresos: [{ concepto: "Cuota crédito equipos", monto: 2_100_000, frecuencia: "mensual", dia: 15, fecha: null }],
      saldoMinimo: 10_000_000,
    },
    medio: {
      ...SUPUESTOS_MEDIO_POR_DEFECTO,
      // El plan integral municipal cubre radio, portal y TV.
      repartos: [{ texto: PLAN_INTEGRAL, partes: [{ soporte: "radio", fraccion: 0.5 }, { soporte: "portal", fraccion: 0.3 }, { soporte: "tv_cable", fraccion: 0.2 }] }],
    },
  };

  // Cartola de los últimos 90 días.
  const desdeBanco = sumarDias(corte, -89);
  const movs: Omit<MovimientoBanco, "saldo">[] = [];
  for (const c of cobros) {
    if (c.fechaPago && c.fechaPago >= desdeBanco && c.fechaPago <= corte) movs.push({ fecha: c.fechaPago, descripcion: `Transferencia ${c.clienteNombre}`, monto: c.monto, cuenta: "Cuenta corriente" });
  }
  for (const p of pagosProveedores) {
    if (p.fecha >= desdeBanco && p.fecha <= corte) movs.push({ fecha: p.fecha, descripcion: `Pago proveedor ${p.prov}`, monto: -p.monto, cuenta: "Cuenta corriente" });
  }
  for (const mes of mesesEntre(desdeBanco.slice(0, 7), mesCorte)) {
    const ventasMes = ventas.filter((l) => l.fecha.startsWith(sumarMeses(mes, -1))).reduce((a, l) => a + l.ventaNeta, 0);
    const comprasMes = sii.filter((d) => d.libro === "compras" && d.fecha.startsWith(sumarMeses(mes, -1))).reduce((a, d) => a + d.neto, 0);
    const fijos: [string, string, number][] = [
      [diaDelMes(mes, 30), "Remuneraciones", supuestos.caja.remuneracionesMensuales],
      [diaDelMes(mes, 20), "Pago F29 SII", Math.max(0, (ventasMes - comprasMes) * 0.19) + ventasMes * supuestos.caja.tasaPpm],
      ...supuestos.caja.egresos.map((e) => [diaDelMes(mes, e.dia ?? 1), e.concepto, e.monto] as [string, string, number]),
    ];
    for (const [fecha, desc, monto] of fijos) {
      if (fecha >= desdeBanco && fecha <= corte && monto > 0) movs.push({ fecha, descripcion: desc, monto: -Math.round(monto), cuenta: "Cuenta corriente" });
    }
  }
  movs.sort((a, b) => a.fecha.localeCompare(b.fecha) || b.monto - a.monto);
  const neto = movs.reduce((a, m) => a + m.monto, 0);
  let saldo = 18_000_000 - neto;
  const banco: MovimientoBanco[] = movs.map((m) => {
    saldo += m.monto;
    return { ...m, saldo };
  });

  const compromisos = cobros
    .filter((c) => !c.fechaPago && c.vencimiento < sumarDias(corte, -30) && c.clienteNombre.startsWith("Municipalidad"))
    .slice(0, 2)
    .map((c, i) => ({
      id: `ejemplo-medio-${i + 1}`,
      clienteCodigo: c.clienteCodigo,
      clienteNombre: c.clienteNombre,
      monto: Math.round(c.saldo / 1000) * 1000,
      fecha: sumarDias(corte, 5 + i * 7),
      nota: ["Decreto de pago en trámite", "Pasa a firma del alcalde esta semana"][i],
      cumplido: null,
      autor: "Datos de ejemplo",
      createdAt: `${corte}T12:00:00Z`,
    }));

  return { datos: { ventas, cobros, pagos, banco, sii, compromisos, costos, audiencia }, supuestos };
}

/** Fecha de corte para el ejemplo (ayer), igual que la distribuidora. */
export const corteEjemploMedio = () => aIso(new Date(Date.now() - 86_400_000));
