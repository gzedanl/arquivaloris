import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { clienteServicio, clienteUsuario } from "@/lib/supabase/clientes";
import { entorno } from "@/lib/entorno";
import { EMPRESA_EJEMPLO, corteEjemplo, generarEjemplo } from "../ejemplo";
import { EMPRESA_MEDIO_EJEMPLO, generarEjemploMedio } from "../ejemplo-medio";
import { perfilDe, type Perfil } from "../perfiles";
import { normalizarSupuestos } from "../supuestos";
import type { Carga, Compromiso, DatosTablero, DocumentoSii, Indicadores, LineaBase, MedicionAudiencia, Metas, TipoCarga } from "../tipos";
import { FILAS_POR_ENVIO } from "../importar/esquemas";
import type { AlmacenTablero, FichaTablero, Miembro } from "./tipos";

type Sb = SupabaseClient;

function fallar(contexto: string, error: { message: string } | null): never {
  throw new Error(`${contexto}: ${error?.message ?? "error desconocido"}`);
}

const PAGINA = 1000;

/** Lee todas las filas confirmadas de una tabla de datos, en páginas de 1.000 (límite de la API). */
async function todas<T>(sb: Sb, tabla: string, columnas: string, empresaId: string): Promise<T[]> {
  const pedir = (desde: number) =>
    sb
      .from(tabla)
      .select(`${columnas}, tmc_cargas!inner(estado)`, desde === 0 ? { count: "exact" } : undefined)
      .eq("empresa_id", empresaId)
      .eq("tmc_cargas.estado", "confirmada")
      .order("id")
      .range(desde, desde + PAGINA - 1);
  const primera = await pedir(0);
  if (primera.error) fallar(`leer ${tabla}`, primera.error);
  const total = primera.count ?? 0;
  const resto = await Promise.all(
    Array.from({ length: Math.max(0, Math.ceil(total / PAGINA) - 1) }, (_, i) => pedir((i + 1) * PAGINA)),
  );
  const filas = [...(primera.data ?? [])];
  for (const r of resto) {
    if (r.error) fallar(`leer ${tabla}`, r.error);
    filas.push(...(r.data ?? []));
  }
  return filas as T[];
}

const n = (x: unknown) => Number(x ?? 0);

/** Lee todos los datos confirmados de una empresa con el cliente dado (sesión del usuario o servicio). */
export async function leerDatos(sb: Sb, empresaId: string): Promise<DatosTablero> {
  type R = Record<string, unknown>;
  const [ventas, cobros, pagos, banco, sii, comp, costos, audiencia] = await Promise.all([
    todas<R>(sb, "tmc_ventas", "id, fecha, documento, cliente_codigo, cliente_nombre, producto, ruta, vendedor, cantidad, venta_neta, costo, descuento, soporte, tipo_cliente", empresaId),
    todas<R>(sb, "tmc_cobros", "id, documento, cliente_codigo, cliente_nombre, emision, vencimiento, monto, saldo, fecha_pago", empresaId),
    todas<R>(sb, "tmc_pagos", "id, documento, proveedor, emision, vencimiento, saldo", empresaId),
    todas<R>(sb, "tmc_banco", "id, fecha, descripcion, monto, saldo, cuenta", empresaId),
    todas<R>(sb, "tmc_sii", "id, libro, tipo_doc, folio, rut, razon_social, fecha, exento, neto, iva, total", empresaId),
    sb.from("tmc_compromisos").select("id, cliente_codigo, cliente_nombre, monto, fecha, nota, cumplido, created_at").eq("empresa_id", empresaId).order("fecha"),
    todas<R>(sb, "tmc_costos", "id, fecha, soporte, concepto, monto, centro", empresaId),
    todas<R>(sb, "tmc_audiencia", "id, fecha, soporte, metrica, valor, fuente", empresaId),
  ]);
  const d: DatosTablero = {
    ventas: ventas.map((r) => ({
      fecha: r.fecha as string, documento: r.documento as string, clienteCodigo: r.cliente_codigo as string, clienteNombre: r.cliente_nombre as string,
      producto: r.producto as string, ruta: (r.ruta as string) ?? null, vendedor: (r.vendedor as string) ?? null, cantidad: n(r.cantidad),
      ventaNeta: n(r.venta_neta), costo: n(r.costo), descuento: n(r.descuento),
      ...(r.soporte ? { soporte: r.soporte as string } : {}),
      ...(r.tipo_cliente ? { tipoCliente: r.tipo_cliente as string } : {}),
    })),
    cobros: cobros.map((r) => ({
      documento: r.documento as string, clienteCodigo: r.cliente_codigo as string, clienteNombre: r.cliente_nombre as string,
      emision: r.emision as string, vencimiento: r.vencimiento as string, monto: n(r.monto), saldo: n(r.saldo), fechaPago: (r.fecha_pago as string) ?? null,
    })),
    pagos: pagos.map((r) => ({ documento: r.documento as string, proveedor: r.proveedor as string, emision: (r.emision as string) ?? null, vencimiento: r.vencimiento as string, saldo: n(r.saldo) })),
    banco: banco.map((r) => ({ fecha: r.fecha as string, descripcion: r.descripcion as string, monto: n(r.monto), saldo: r.saldo === null ? null : n(r.saldo), cuenta: (r.cuenta as string) ?? null })),
    sii: sii.map((r) => ({
      libro: r.libro as DocumentoSii["libro"], tipoDoc: n(r.tipo_doc), folio: r.folio as string, rut: r.rut as string, razonSocial: r.razon_social as string,
      fecha: r.fecha as string, exento: n(r.exento), neto: n(r.neto), iva: n(r.iva), total: n(r.total),
    })),
    compromisos: (comp.data ?? []).map(
      (r): Compromiso => ({
        id: r.id, clienteCodigo: r.cliente_codigo, clienteNombre: r.cliente_nombre, monto: n(r.monto), fecha: r.fecha, nota: r.nota,
        cumplido: r.cumplido, autor: null, createdAt: r.created_at,
      }),
    ),
    costos: costos.map((r) => ({ fecha: r.fecha as string, soporte: (r.soporte as string) ?? null, concepto: r.concepto as string, monto: n(r.monto), centro: (r.centro as string) ?? null })),
    audiencia: audiencia.map((r) => ({
      fecha: r.fecha as string, soporte: r.soporte as MedicionAudiencia["soporte"], metrica: r.metrica as MedicionAudiencia["metrica"], valor: n(r.valor), fuente: (r.fuente as string) ?? null,
    })),
  };
  return d;
}


/** Convierte filas del navegador (camelCase) a columnas de la tabla. */
function aFilasTabla(tipo: TipoCarga, empresaId: string, cargaId: string, filas: unknown[]) {
  const base = { empresa_id: empresaId, carga_id: cargaId };
  return filas.map((f) => {
    const r = f as Record<string, unknown>;
    switch (tipo) {
      case "ventas":
        return {
          ...base, fecha: r.fecha, documento: r.documento, cliente_codigo: r.clienteCodigo, cliente_nombre: r.clienteNombre, producto: r.producto, ruta: r.ruta, vendedor: r.vendedor, cantidad: r.cantidad, venta_neta: r.ventaNeta, costo: r.costo, descuento: r.descuento,
          // Solo si vienen (perfil medio).
          ...(r.soporte ? { soporte: r.soporte } : {}),
          ...(r.tipoCliente ? { tipo_cliente: r.tipoCliente } : {}),
        };
      case "costos":
        return { ...base, fecha: r.fecha, soporte: r.soporte, concepto: r.concepto, monto: r.monto, centro: r.centro };
      case "audiencia":
        return { ...base, fecha: r.fecha, soporte: r.soporte, metrica: r.metrica, valor: r.valor, fuente: r.fuente };
      case "cobros":
        return { ...base, documento: r.documento, cliente_codigo: r.clienteCodigo, cliente_nombre: r.clienteNombre, emision: r.emision, vencimiento: r.vencimiento, monto: r.monto, saldo: r.saldo, fecha_pago: r.fechaPago };
      case "pagos":
        return { ...base, documento: r.documento, proveedor: r.proveedor, emision: r.emision, vencimiento: r.vencimiento, saldo: r.saldo };
      case "banco":
        return { ...base, fecha: r.fecha, descripcion: r.descripcion, monto: r.monto, saldo: r.saldo === null ? null : Math.round(n(r.saldo)), cuenta: r.cuenta };
      default:
        return { ...base, libro: r.libro, tipo_doc: r.tipoDoc, folio: r.folio, rut: r.rut, razon_social: r.razonSocial, fecha: r.fecha, exento: r.exento, neto: r.neto, iva: r.iva, total: r.total };
    }
  });
}

const TABLA: Record<TipoCarga, string> = {
  ventas: "tmc_ventas",
  cobros: "tmc_cobros",
  pagos: "tmc_pagos",
  banco: "tmc_banco",
  sii_ventas: "tmc_sii",
  sii_compras: "tmc_sii",
  costos: "tmc_costos",
  audiencia: "tmc_audiencia",
};

async function uid(sb: Sb) {
  const { data } = await sb.auth.getClaims();
  const id = data?.claims.sub;
  if (!id) throw new Error("sesión vencida");
  return id;
}

async function anotar(sb: Sb, empresaId: string, accion: string, detalle: Record<string, unknown> | null = null) {
  await sb.from("tmc_registro").insert({ empresa_id: empresaId, user_id: await uid(sb), accion, detalle });
}

/** Carga un conjunto de filas de punta a punta (crear, enviar en partes, confirmar). */
async function cargarCompleto(almacen: AlmacenTablero, empresaId: string, tipo: TipoCarga, archivo: string, filas: unknown[]) {
  if (filas.length === 0) return;
  const id = await almacen.crearCarga(empresaId, tipo, archivo);
  for (let i = 0; i < filas.length; i += FILAS_POR_ENVIO) {
    await almacen.agregarFilas(empresaId, id, tipo, filas.slice(i, i + FILAS_POR_ENVIO));
  }
  await almacen.confirmarCarga(empresaId, id);
}

/** Medio de ejemplo: misma mecánica que la distribuidora de ejemplo, con perfil medio. */
async function crearEjemploMedio(): Promise<string> {
  const { data: emp, error } = await clienteServicio()
    .from("empresas")
    .insert({ nombre: `${EMPRESA_MEDIO_EJEMPLO.nombre} (ejemplo)`, rut: EMPRESA_MEDIO_EJEMPLO.rut, rubro: EMPRESA_MEDIO_EJEMPLO.rubro, origen: "ejemplo", estado_comercial: "descartado" })
    .select("id")
    .single();
  if (error || !emp) fallar("crear empresa de ejemplo", error);
  const sb = await clienteUsuario();
  const { datos, supuestos } = generarEjemploMedio(corteEjemplo());
  const { error: e2 } = await sb.from("tmc_tableros").insert({ empresa_id: emp.id, supuestos, es_ejemplo: true, perfil: "medio" });
  if (e2) fallar("activar tablero de ejemplo", e2);
  const yo = almacenTableroSupabase;
  await cargarCompleto(yo, emp.id, "ventas", "Datos de ejemplo", datos.ventas);
  await cargarCompleto(yo, emp.id, "costos", "Datos de ejemplo", datos.costos);
  await cargarCompleto(yo, emp.id, "audiencia", "Datos de ejemplo", datos.audiencia);
  await cargarCompleto(yo, emp.id, "cobros", "Datos de ejemplo", datos.cobros);
  await cargarCompleto(yo, emp.id, "pagos", "Datos de ejemplo", datos.pagos);
  await cargarCompleto(yo, emp.id, "banco", "Datos de ejemplo", datos.banco);
  await cargarCompleto(yo, emp.id, "sii_ventas", "Datos de ejemplo", datos.sii.filter((d) => d.libro === "ventas"));
  await cargarCompleto(yo, emp.id, "sii_compras", "Datos de ejemplo", datos.sii.filter((d) => d.libro === "compras"));
  for (const c of datos.compromisos) await yo.agregarCompromiso(emp.id, c);
  return emp.id as string;
}

export const almacenTableroSupabase: AlmacenTablero = {
  async listarTableros() {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("tmc_tableros").select("empresa_id, es_ejemplo, perfil, empresas(nombre, rubro)").order("created_at");
    if (error) fallar("listar tableros", error);
    return (data ?? []).map((t) => {
      const e = t.empresas as unknown as { nombre: string; rubro: string | null } | null;
      return { empresaId: t.empresa_id, nombre: e?.nombre ?? "—", rubro: e?.rubro ?? null, esEjemplo: t.es_ejemplo, perfil: perfilDe(t.perfil) };
    });
  },

  async ficha(empresaId) {
    const sb = await clienteUsuario();
    const { data } = await sb
      .from("tmc_tableros")
      .select("empresa_id, es_ejemplo, perfil, supuestos, mapeos, correos_alerta, empresas(nombre, rubro)")
      .eq("empresa_id", empresaId)
      .maybeSingle();
    if (!data) return null;
    const e = data.empresas as unknown as { nombre: string; rubro: string | null } | null;
    return {
      empresaId: data.empresa_id,
      nombre: e?.nombre ?? "—",
      rubro: e?.rubro ?? null,
      esEjemplo: data.es_ejemplo,
      perfil: perfilDe(data.perfil),
      supuestos: normalizarSupuestos(data.supuestos),
      mapeos: (data.mapeos ?? {}) as FichaTablero["mapeos"],
      correosAlerta: data.correos_alerta ?? [],
    };
  },

  async datos(empresaId) {
    return leerDatos(await clienteUsuario(), empresaId);
  },

  async lineaBase(empresaId) {
    const sb = await clienteUsuario();
    const { data } = await sb.from("tmc_linea_base").select("periodo, indicadores, metas, fijada_at, fijada_por").eq("empresa_id", empresaId).maybeSingle();
    if (!data) return { lineaBase: null, metas: {} };
    let autor: string | null = null;
    if (data.fijada_por) {
      const { data: e } = await sb.from("equipo").select("nombre").eq("user_id", data.fijada_por).maybeSingle();
      autor = e?.nombre ?? null;
    }
    const lineaBase: LineaBase | null =
      data.periodo && data.indicadores ? { periodo: data.periodo, indicadores: data.indicadores as Indicadores, fijadaAt: data.fijada_at, fijadaPor: autor } : null;
    return { lineaBase, metas: (data.metas ?? {}) as Metas };
  },

  async cargas(empresaId) {
    const sb = await clienteUsuario();
    const { data, error } = await sb
      .from("tmc_cargas")
      .select("id, tipo, archivo, filas, desde, hasta, estado, created_at")
      .eq("empresa_id", empresaId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) fallar("listar cargas", error);
    return (data ?? []).map(
      (c): Carga => ({ id: c.id, tipo: c.tipo, archivo: c.archivo, filas: c.filas, desde: c.desde, hasta: c.hasta, estado: c.estado, autor: null, createdAt: c.created_at }),
    );
  },

  async registro(empresaId) {
    const sb = await clienteUsuario();
    const { data } = await sb.from("tmc_registro").select("accion, detalle, created_at").eq("empresa_id", empresaId).order("created_at", { ascending: false }).limit(50);
    return (data ?? []).map((r) => ({ accion: r.accion, detalle: r.detalle, fecha: r.created_at, autor: null }));
  },

  async guardarSupuestos(empresaId, s) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("tmc_tableros").update({ supuestos: s }).eq("empresa_id", empresaId).select("empresa_id");
    if (error || !data?.length) fallar("guardar supuestos", error ?? { message: "sin permiso" });
    await anotar(sb, empresaId, "supuestos");
  },

  async guardarCorreosAlerta(empresaId, correos) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("tmc_tableros").update({ correos_alerta: correos }).eq("empresa_id", empresaId).select("empresa_id");
    if (error || !data?.length) fallar("guardar correos", error ?? { message: "sin permiso" });
  },

  async guardarMapeo(empresaId, tipo, mapeo) {
    const sb = await clienteUsuario();
    const { data } = await sb.from("tmc_tableros").select("mapeos").eq("empresa_id", empresaId).maybeSingle();
    await sb.from("tmc_tableros").update({ mapeos: { ...(data?.mapeos ?? {}), [tipo]: mapeo } }).eq("empresa_id", empresaId);
  },

  async crearCarga(empresaId, tipo, archivo) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("tmc_cargas").insert({ empresa_id: empresaId, tipo, archivo, user_id: await uid(sb) }).select("id").single();
    if (error || !data) fallar("crear carga", error);
    return data.id as string;
  },

  async agregarFilas(empresaId, cargaId, tipo, filas) {
    const sb = await clienteUsuario();
    const { error } = await sb.from(TABLA[tipo]).insert(aFilasTabla(tipo, empresaId, cargaId, filas));
    if (error) fallar("guardar filas", error);
  },

  async confirmarCarga(_empresaId, cargaId) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.rpc("tmc_confirmar_carga", { p_carga: cargaId });
    if (error) fallar("confirmar carga", error);
    return Number(data);
  },

  async borrarCarga(empresaId, cargaId) {
    const sb = await clienteUsuario();
    const { error } = await sb.from("tmc_cargas").delete().eq("empresa_id", empresaId).eq("id", cargaId);
    if (error) fallar("borrar carga", error);
    await anotar(sb, empresaId, "carga_borrada", { carga: cargaId });
  },

  async fijarLineaBase(empresaId, periodo, indicadores) {
    const sb = await clienteUsuario();
    const fila = { empresa_id: empresaId, periodo, indicadores, fijada_por: await uid(sb), fijada_at: new Date().toISOString() };
    const { data: existe } = await sb.from("tmc_linea_base").select("empresa_id").eq("empresa_id", empresaId).maybeSingle();
    const { error } = existe
      ? await sb.from("tmc_linea_base").update(fila).eq("empresa_id", empresaId)
      : await sb.from("tmc_linea_base").insert(fila);
    if (error) fallar("fijar línea base", error);
    await anotar(sb, empresaId, "linea_base", { periodo });
  },

  async guardarMetas(empresaId, metas) {
    const sb = await clienteUsuario();
    const { data: existe } = await sb.from("tmc_linea_base").select("empresa_id").eq("empresa_id", empresaId).maybeSingle();
    const { error } = existe
      ? await sb.from("tmc_linea_base").update({ metas, updated_at: new Date().toISOString() }).eq("empresa_id", empresaId)
      : await sb.from("tmc_linea_base").insert({ empresa_id: empresaId, metas });
    if (error) fallar("guardar metas", error);
    await anotar(sb, empresaId, "metas", metas);
  },

  async agregarCompromiso(empresaId, c) {
    const sb = await clienteUsuario();
    const { error } = await sb.from("tmc_compromisos").insert({
      empresa_id: empresaId, cliente_codigo: c.clienteCodigo, cliente_nombre: c.clienteNombre, monto: c.monto, fecha: c.fecha, nota: c.nota, user_id: await uid(sb),
    });
    if (error) fallar("registrar compromiso", error);
    await anotar(sb, empresaId, "compromiso", { cliente: c.clienteNombre, monto: c.monto, fecha: c.fecha });
  },

  async marcarCompromiso(empresaId, id, cumplido) {
    const sb = await clienteUsuario();
    const { error } = await sb.from("tmc_compromisos").update({ cumplido }).eq("empresa_id", empresaId).eq("id", id);
    if (error) fallar("actualizar compromiso", error);
  },

  async empresasSinTablero() {
    const sb = await clienteUsuario();
    const [{ data: empresas }, { data: tableros }] = await Promise.all([
      sb.from("empresas").select("id, nombre, estado_comercial").order("created_at", { ascending: false }).limit(500),
      sb.from("tmc_tableros").select("empresa_id"),
    ]);
    const con = new Set((tableros ?? []).map((t) => t.empresa_id));
    return (empresas ?? []).filter((e) => !con.has(e.id)).map((e) => ({ id: e.id, nombre: e.nombre, estado: e.estado_comercial }));
  },

  async activarTablero(empresaId, perfil = "distribuidora") {
    const sb = await clienteUsuario();
    // La columna perfil solo se envía para el medio: la distribuidora usa el valor por defecto.
    const { error } = await sb.from("tmc_tableros").insert({ empresa_id: empresaId, supuestos: {}, ...(perfil === "medio" ? { perfil } : {}) });
    if (error) fallar("activar tablero", error);
  },

  async cambiarPerfil(empresaId, perfil) {
    const sb = await clienteUsuario();
    const { error } = await sb.rpc("tmc_cambiar_perfil", { p_empresa: empresaId, p_perfil: perfil });
    if (error) fallar("cambiar perfil", error);
  },

  async crearEjemplo(perfil: Perfil = "distribuidora") {
    if (perfil === "medio") return crearEjemploMedio();
    // La empresa se crea con la clave de servicio (la ficha común no admite altas desde la sesión);
    // el tablero y sus datos se cargan con la sesión del integrante del equipo, como cualquier carga.
    const { data: emp, error } = await clienteServicio()
      .from("empresas")
      .insert({ nombre: `${EMPRESA_EJEMPLO.nombre} (ejemplo)`, rut: EMPRESA_EJEMPLO.rut, rubro: EMPRESA_EJEMPLO.rubro, origen: "ejemplo", estado_comercial: "descartado" })
      .select("id")
      .single();
    if (error || !emp) fallar("crear empresa de ejemplo", error);
    const sb = await clienteUsuario();
    const corte = corteEjemplo();
    const { datos, supuestos } = generarEjemplo(corte);
    const { error: e2 } = await sb.from("tmc_tableros").insert({ empresa_id: emp.id, supuestos, es_ejemplo: true });
    if (e2) fallar("activar tablero de ejemplo", e2);
    const yo = almacenTableroSupabase;
    await cargarCompleto(yo, emp.id, "ventas", "Datos de ejemplo", datos.ventas);
    await cargarCompleto(yo, emp.id, "cobros", "Datos de ejemplo", datos.cobros);
    await cargarCompleto(yo, emp.id, "pagos", "Datos de ejemplo", datos.pagos);
    await cargarCompleto(yo, emp.id, "banco", "Datos de ejemplo", datos.banco);
    await cargarCompleto(yo, emp.id, "sii_ventas", "Datos de ejemplo", datos.sii.filter((d) => d.libro === "ventas"));
    await cargarCompleto(yo, emp.id, "sii_compras", "Datos de ejemplo", datos.sii.filter((d) => d.libro === "compras"));
    for (const c of datos.compromisos) await yo.agregarCompromiso(emp.id, c);
    return emp.id as string;
  },

  async miembros(empresaId) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.rpc("tmc_miembros", { p_empresa: empresaId });
    if (error) fallar("listar accesos", error);
    return ((data ?? []) as { user_id: string; correo: string; rol: Miembro["rol"] }[]).map((m) => ({ userId: m.user_id, correo: m.correo, rol: m.rol }));
  },

  async darAcceso(empresaId, correo, rol) {
    // Altas de usuarios y membresías: solo el servidor, después de verificar que quien llama es del equipo.
    const admin = clienteServicio();
    const { data: existente } = await admin.rpc("tmc_usuario_por_correo", { p_correo: correo });
    let userId = existente as string | null;
    let resultado: "invitado" | "agregado" = "agregado";
    if (!userId) {
      const { data, error } = await admin.auth.admin.inviteUserByEmail(correo, { redirectTo: `${entorno.urlSitio}/tablero/auth/confirmar` });
      if (error || !data.user) fallar("invitar", error);
      userId = data.user.id;
      resultado = "invitado";
    }
    const { error } = await admin.from("miembros_empresa").upsert({ empresa_id: empresaId, user_id: userId, rol }, { onConflict: "empresa_id,user_id" });
    if (error) fallar("dar acceso", error);
    return resultado;
  },

  async quitarAcceso(empresaId, userId) {
    const { error } = await clienteServicio().from("miembros_empresa").delete().eq("empresa_id", empresaId).eq("user_id", userId);
    if (error) fallar("quitar acceso", error);
  },
};
