/**
 * Datos de ejemplo: "Distribuidora Ejemplo SpA", una distribuidora ficticia con 60 clientes,
 * 5 rutas y 24 productos. Sirve para mostrar el tablero sin datos reales de un piloto.
 * Es determinista: con la misma fecha de corte genera siempre los mismos datos.
 */
import { aFecha, aIso, diaDelMes, mesesEntre, sumarDias, sumarMeses } from "./fechas";
import { SUPUESTOS_POR_DEFECTO, type Supuestos } from "./supuestos";
import type { DatosTablero, DocumentoCobro, DocumentoPago, DocumentoSii, LineaVenta, MovimientoBanco } from "./tipos";

/** Generador pseudoaleatorio determinista (mulberry32). */
export function azar(semilla: number) {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const EMPRESA_EJEMPLO = { nombre: "Distribuidora Ejemplo SpA", rut: "76.000.000-0", rubro: "Distribución" };

const RUTAS = [
  { nombre: "Centro", costo: 2_600_000 },
  { nombre: "Norte", costo: 3_100_000 },
  { nombre: "Sur", costo: 3_400_000 },
  { nombre: "Oriente", costo: 2_900_000 },
  { nombre: "Costa", costo: 4_200_000 },
];
const VENDEDORES = ["Carolina Muñoz", "Diego Rojas", "Javiera Soto", "Matías Fuentes"];
const PRODUCTOS: [string, number, number][] = [
  // nombre, precio de lista por caja, costo como fracción del precio
  ["Bebida cola 1,5 L x6", 9800, 0.72],
  ["Bebida naranja 1,5 L x6", 9200, 0.7],
  ["Agua mineral 1,6 L x6", 6400, 0.62],
  ["Jugo néctar durazno 1 L x12", 14900, 0.68],
  ["Cerveza lager lata x24", 21900, 0.76],
  ["Cerveza artesanal ámbar x12", 23400, 0.64],
  ["Vino tinto reserva x6", 26900, 0.6],
  ["Aceite maravilla 1 L x12", 23900, 0.83],
  ["Arroz grado 1 1 kg x10", 14500, 0.84],
  ["Fideos spaghetti 400 g x20", 15800, 0.79],
  ["Azúcar 1 kg x10", 11200, 0.86],
  ["Harina 1 kg x10", 9900, 0.85],
  ["Atún lomitos x24", 34900, 0.74],
  ["Leche entera 1 L x12", 13900, 0.81],
  ["Yogur batido x24", 12600, 0.7],
  ["Galletas surtidas x30", 18500, 0.66],
  ["Papas fritas 250 g x12", 21800, 0.58],
  ["Café instantáneo 170 g x6", 29900, 0.63],
  ["Té 100 bolsitas x10", 17500, 0.65],
  ["Detergente 3 L x4", 27900, 0.73],
  ["Papel higiénico x48", 24900, 0.8],
  ["Lavaloza 750 ml x12", 15600, 0.69],
  ["Cloro 1 L x12", 8900, 0.67],
  ["Servilletas x24", 11900, 0.71],
];
const TIPOS_CLIENTE = ["Minimarket", "Almacén", "Botillería", "Restaurant", "Casino", "Supermercado", "Hotel", "Panadería"];
const APELLIDOS = [
  "Los Aromos", "El Sol", "Don Pepe", "La Esquina", "San Andrés", "Santa Rosa", "El Roble", "Las Palmas", "Doña Inés",
  "El Faro", "Los Andes", "La Estrella", "Don Lucho", "El Trébol", "Las Rosas", "Mi Barrio", "El Molino", "La Vega",
  "Los Pinos", "Don Ramón", "Bellavista", "El Arrayán", "La Pérgola", "El Puerto", "Las Lomas", "San Pedro", "El Bosque",
  "La Cumbre", "Don Tito", "El Mirador",
];
const PROVEEDORES = ["Embotelladora Andina Sur", "Alimentos del Valle", "Cervecera del Pacífico", "Viña Los Robles", "Higiene Total", "Lácteos Austral"];

interface ClienteEj {
  codigo: string;
  nombre: string;
  rut: string;
  ruta: string;
  vendedor: string;
  pedidosMes: number;
  lineas: [number, number];
  cajas: number;
  descuento: number;
  plazo: number;
  /** Atraso promedio al pagar. */
  atraso: number;
  /** Deja de pagar desde este mes atrás (moroso). */
  moroso: boolean;
}

function clientes(r: () => number): ClienteEj[] {
  const lista: ClienteEj[] = [];
  for (let i = 0; i < 60; i++) {
    const tipo = TIPOS_CLIENTE[Math.floor(r() * TIPOS_CLIENTE.length)];
    const grande = tipo === "Supermercado" || tipo === "Casino" || tipo === "Hotel";
    const tamano = grande ? 2 + r() * 3 : 0.4 + r() * 1.4;
    // La ruta Costa tiene clientes más chicos y más lejos: ahí el costo de servir pesa más.
    const ruta = RUTAS[i % 5].nombre;
    const chico = ruta === "Costa" ? 0.55 : 1;
    const perfil = r();
    lista.push({
      codigo: `C${String(1001 + i)}`,
      nombre: `${tipo} ${APELLIDOS[i % APELLIDOS.length]}${i >= APELLIDOS.length ? " II" : ""}`,
      rut: `${String(76100000 + i * 3917).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}-${(i * 7) % 10}`,
      ruta,
      vendedor: VENDEDORES[Math.floor(r() * VENDEDORES.length)],
      pedidosMes: Math.max(2, Math.round((grande ? 8 : 4) * (0.6 + r() * 0.8))),
      lineas: grande ? [4, 8] : [2, 5],
      cajas: tamano * chico * 0.4,
      // Los grandes negocian más descuento.
      descuento: grande ? 0.06 + r() * 0.06 : r() * 0.05,
      plazo: grande ? 45 : [0, 15, 30, 30][Math.floor(r() * 4)],
      atraso: perfil < 0.5 ? r() * 6 : perfil < 0.82 ? 8 + r() * 20 : perfil < 0.95 ? 30 + r() * 35 : 70 + r() * 40,
      moroso: perfil >= 0.97,
    });
  }
  return lista;
}

/** Genera seis meses completos más el mes en curso hasta la fecha de corte. */
export function generarEjemplo(corte: string): { datos: DatosTablero; supuestos: Supuestos } {
  const r = azar(20261214);
  const cls = clientes(r);
  const mesCorte = corte.slice(0, 7);
  const inicio = `${sumarMeses(mesCorte, -6)}-01`;
  const ventas: LineaVenta[] = [];
  const cobros: DocumentoCobro[] = [];
  const sii: DocumentoSii[] = [];
  let folio = 20001;

  for (const mes of mesesEntre(inicio.slice(0, 7), mesCorte)) {
    const estacional = 1 + 0.12 * Math.sin((Number(mes.slice(5)) / 12) * 2 * Math.PI);
    for (const c of cls) {
      for (let p = 0; p < c.pedidosMes; p++) {
        const dia = 1 + Math.floor(r() * 27);
        const fecha = diaDelMes(mes, dia);
        if (fecha > corte) continue;
        // Evitar domingos.
        if (aFecha(fecha).getUTCDay() === 0) continue;
        const doc = String(folio++);
        const n = c.lineas[0] + Math.floor(r() * (c.lineas[1] - c.lineas[0] + 1));
        let neto = 0;
        const usados = new Set<number>();
        for (let k = 0; k < n; k++) {
          let ip = Math.floor(r() * PRODUCTOS.length);
          while (usados.has(ip)) ip = (ip + 1) % PRODUCTOS.length;
          usados.add(ip);
          const [nombre, precio, costoFr] = PRODUCTOS[ip];
          const cajas = Math.max(1, Math.round(c.cajas * estacional * (4 + r() * 14)));
          const lista = precio * cajas;
          const desc = Math.round(lista * c.descuento * (0.7 + r() * 0.6));
          const vn = lista - desc;
          ventas.push({
            fecha,
            documento: doc,
            clienteCodigo: c.codigo,
            clienteNombre: c.nombre,
            producto: nombre,
            ruta: c.ruta,
            vendedor: c.vendedor,
            cantidad: cajas,
            ventaNeta: vn,
            costo: Math.round(lista * costoFr * (0.97 + r() * 0.06)),
            descuento: desc,
          });
          neto += vn;
        }
        const total = Math.round(neto * 1.19);
        const venc = sumarDias(fecha, c.plazo);
        let pago: string | null = sumarDias(venc, Math.round(c.atraso * (0.5 + r())));
        if (c.moroso && fecha >= `${sumarMeses(mesCorte, -4)}-01`) pago = null;
        if (pago && pago > corte) pago = null;
        cobros.push({
          documento: doc,
          clienteCodigo: c.codigo,
          clienteNombre: c.nombre,
          emision: fecha,
          vencimiento: venc,
          monto: total,
          saldo: pago ? 0 : total,
          fechaPago: pago,
        });
        sii.push({ libro: "ventas", tipoDoc: 33, folio: doc, rut: c.rut, razonSocial: c.nombre, fecha, exento: 0, neto, iva: total - neto, total });
      }
    }
  }

  // Diferencias con el SII en un mes: tres facturas emitidas fuera del ERP y una nota de crédito.
  const mesDif = sumarMeses(mesCorte, -3);
  for (let k = 0; k < 3; k++) {
    const neto = 1_200_000 + Math.round(r() * 2_000_000);
    sii.push({
      libro: "ventas", tipoDoc: 33, folio: String(90001 + k), rut: cls[k].rut, razonSocial: cls[k].nombre,
      fecha: diaDelMes(mesDif, 10 + k * 5), exento: 0, neto, iva: Math.round(neto * 0.19), total: Math.round(neto * 1.19),
    });
  }
  sii.push({
    libro: "ventas", tipoDoc: 61, folio: "501", rut: cls[4].rut, razonSocial: cls[4].nombre,
    fecha: diaDelMes(mesDif, 22), exento: 0, neto: 640_000, iva: 121_600, total: 761_600,
  });

  // Compras a proveedores: semanales, al nivel del costo de lo vendido.
  const pagos: DocumentoPago[] = [];
  const costoSemanal = new Map<string, number>();
  for (const l of ventas) {
    const semana = sumarDias(l.fecha, -((aFecha(l.fecha).getUTCDay() + 6) % 7));
    costoSemanal.set(semana, (costoSemanal.get(semana) ?? 0) + l.costo);
  }
  let folioCompra = 5001;
  const pagosProveedores: { fecha: string; monto: number; prov: string }[] = [];
  for (const [semana, costo] of [...costoSemanal.entries()].sort()) {
    for (let k = 0; k < PROVEEDORES.length; k++) {
      const neto = Math.round((costo / PROVEEDORES.length) * (0.85 + r() * 0.3));
      const fecha = sumarDias(semana, k % 5);
      if (fecha > corte) continue;
      const total = Math.round(neto * 1.19);
      const venc = sumarDias(fecha, 30);
      sii.push({ libro: "compras", tipoDoc: 33, folio: String(folioCompra), rut: `96.${500 + k}.000-${k}`, razonSocial: PROVEEDORES[k], fecha, exento: 0, neto, iva: total - neto, total });
      if (venc > corte) {
        pagos.push({ documento: String(folioCompra), proveedor: PROVEEDORES[k], emision: fecha, vencimiento: venc, saldo: total });
      } else {
        pagosProveedores.push({ fecha: venc, monto: total, prov: PROVEEDORES[k] });
      }
      folioCompra++;
    }
  }

  // Cartola: los últimos 90 días, con cobros, pagos a proveedores, remuneraciones, impuestos y egresos fijos.
  const supuestos: Supuestos = {
    ...SUPUESTOS_POR_DEFECTO,
    margen: { tasaFinancieraMensual: 0.015, fletes: RUTAS.map((x) => ({ ruta: x.nombre, costoMensual: x.costo })), fletePorEntrega: 9000 },
    caja: {
      ...SUPUESTOS_POR_DEFECTO.caja,
      remuneracionesMensuales: 19_500_000,
      diaRemuneraciones: 30,
      tasaPpm: 0.012,
      diaImpuestos: 20,
      plazoProveedores: 30,
      egresos: [
        { concepto: "Arriendo bodega", monto: 3_400_000, frecuencia: "mensual", dia: 5, fecha: null },
        { concepto: "Cuota crédito bancario", monto: 4_200_000, frecuencia: "mensual", dia: 15, fecha: null },
        { concepto: "Leasing camiones", monto: 2_600_000, frecuencia: "mensual", dia: 10, fecha: null },
        { concepto: "Combustible y mantención de flota", monto: 3_800_000, frecuencia: "mensual", dia: 25, fecha: null },
      ],
      saldoMinimo: 15_000_000,
    },
  };
  const desdeBanco = sumarDias(corte, -89);
  const movs: Omit<MovimientoBanco, "saldo">[] = [];
  for (const c of cobros) {
    if (c.fechaPago && c.fechaPago >= desdeBanco && c.fechaPago <= corte) {
      movs.push({ fecha: c.fechaPago, descripcion: `Transferencia ${c.clienteNombre}`, monto: c.monto, cuenta: "Cuenta corriente" });
    }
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
  // Saldo inicial calibrado para cerrar en torno a $24 millones.
  const neto = movs.reduce((a, m) => a + m.monto, 0);
  let saldo = 24_000_000 - neto;
  const banco: MovimientoBanco[] = movs.map((m) => {
    saldo += m.monto;
    return { ...m, saldo };
  });

  const compromisos = cobros
    .filter((c) => !c.fechaPago && c.vencimiento < sumarDias(corte, -20))
    .slice(0, 3)
    .map((c, i) => ({
      id: `ejemplo-${i + 1}`,
      clienteCodigo: c.clienteCodigo,
      clienteNombre: c.clienteNombre,
      monto: Math.round(c.saldo / 1000) * 1000,
      fecha: sumarDias(corte, 3 + i * 4),
      nota: ["Promete transferir el viernes", "Paga con cheque al día", "Abono parcial, resto a fin de mes"][i],
      cumplido: null,
      autor: "Datos de ejemplo",
      createdAt: `${corte}T12:00:00Z`,
    }));

  return { datos: { ventas, cobros, pagos, banco, sii, compromisos, costos: [], audiencia: [] }, supuestos };
}

/** Fecha de corte para los datos de ejemplo: ayer. */
export const corteEjemplo = () => aIso(new Date(Date.now() - 86_400_000));
