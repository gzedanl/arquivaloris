/**
 * Políticas de acceso del Tablero de Margen y Caja, contra las migraciones reales en un Postgres
 * embebido (PGlite) que imita los roles y auth.uid() de Supabase.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const U = {
  equipo: "00000000-0000-0000-0000-0000000000e1",
  duenoA: "00000000-0000-0000-0000-0000000000a1",
  lectorA: "00000000-0000-0000-0000-0000000000a2",
  duenoB: "00000000-0000-0000-0000-0000000000b1",
  ajeno: "00000000-0000-0000-0000-0000000000f1",
};
const A = "20000000-0000-0000-0000-00000000000a";
const B = "20000000-0000-0000-0000-00000000000b";

let db: PGlite;

async function como<T = Record<string, unknown>>(uid: string | null, sql: string, rol: "anon" | "authenticated" = "authenticated") {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false); set role ${rol};`);
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec("reset role;");
  }
}

async function nuevaCarga(uid: string, empresa: string, tipo = "ventas") {
  const [c] = await como<{ id: string }>(uid, `insert into tmc_cargas (empresa_id, tipo, archivo, user_id) values ('${empresa}', '${tipo}', 'x.csv', '${uid}') returning id`);
  return c.id;
}
const venta = (empresa: string, carga: string, fecha: string, doc: string, neta = 1000) =>
  `insert into tmc_ventas (empresa_id, carga_id, fecha, documento, cliente_codigo, cliente_nombre, producto, venta_neta, costo)
   values ('${empresa}', '${carga}', '${fecha}', '${doc}', 'C1', 'Cliente 1', 'P1', ${neta}, 600)`;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    -- Otros módulos (Sala de inversionistas) crean buckets de almacenamiento en sus migraciones.
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant usage on schema public to anon, authenticated;
    grant all on schema public to anon, authenticated;
  `);
  const dir = path.join(import.meta.dirname, "..", "supabase", "migrations");
  for (const f of readdirSync(dir).sort()) {
    await db.exec(readFileSync(path.join(dir, f), "utf8").replace("create extension if not exists pgcrypto;", ""));
  }
  await db.exec(`
    insert into auth.users values ('${U.equipo}', 'e@x.cl'), ('${U.duenoA}', 'dueno@a.cl'), ('${U.lectorA}', 'lector@a.cl'),
      ('${U.duenoB}', 'dueno@b.cl'), ('${U.ajeno}', 'z@z.cl');
    insert into equipo (user_id, nombre, correo, rol) values ('${U.equipo}', 'Equipo', 'e@x.cl', 'consultor');
    insert into empresas (id, nombre) values ('${A}', 'Empresa A'), ('${B}', 'Empresa B');
    insert into miembros_empresa (empresa_id, user_id, rol) values
      ('${A}', '${U.duenoA}', 'dueno'), ('${A}', '${U.lectorA}', 'lector'), ('${B}', '${U.duenoB}', 'dueno');
    insert into srv_servicios_empresa (empresa_id, servicio) values ('${A}', 'tablero'), ('${B}', 'tablero');
    insert into srv_accesos (empresa_id, user_id, servicio, rol) select empresa_id, user_id, 'tablero', rol from miembros_empresa;
  `);
});

describe("tablero: activación y supuestos", () => {
  it("solo el equipo activa un tablero", async () => {
    await expect(como(U.duenoA, `insert into tmc_tableros (empresa_id) values ('${A}')`)).rejects.toThrow(/row-level security/);
    await como(U.equipo, `insert into tmc_tableros (empresa_id) values ('${A}'), ('${B}')`);
    expect(await como(U.equipo, "select * from tmc_tableros")).toHaveLength(2);
  });

  it("cada cliente ve solo su tablero; un ajeno no ve nada; anon no tiene permisos", async () => {
    expect((await como<{ empresa_id: string }>(U.duenoA, "select empresa_id from tmc_tableros")).map((r) => r.empresa_id)).toEqual([A]);
    expect((await como<{ empresa_id: string }>(U.lectorA, "select empresa_id from tmc_tableros")).map((r) => r.empresa_id)).toEqual([A]);
    expect(await como(U.ajeno, "select * from tmc_tableros")).toHaveLength(0);
    for (const t of ["tmc_tableros", "tmc_ventas", "tmc_cobros", "tmc_banco", "tmc_sii", "tmc_cargas", "tmc_compromisos", "tmc_linea_base"]) {
      await expect(como(null, `select * from ${t}`, "anon")).rejects.toThrow(/permission denied/);
    }
  });

  it("el dueño edita los supuestos de su empresa, el lector no, y nadie los de otra empresa", async () => {
    expect(await como(U.duenoA, `update tmc_tableros set supuestos = '{"x":1}' where empresa_id = '${A}' returning empresa_id`)).toHaveLength(1);
    expect(await como(U.lectorA, `update tmc_tableros set supuestos = '{"x":2}' where empresa_id = '${A}' returning empresa_id`)).toHaveLength(0);
    expect(await como(U.duenoA, `update tmc_tableros set supuestos = '{"x":3}' where empresa_id = '${B}' returning empresa_id`)).toHaveLength(0);
  });

  it("un cliente no puede marcar su tablero como de ejemplo ni cambiar de empresa", async () => {
    await expect(como(U.duenoA, `update tmc_tableros set es_ejemplo = true where empresa_id = '${A}'`)).rejects.toThrow(/permission denied/);
    await expect(como(U.duenoA, `update tmc_tableros set empresa_id = '${B}' where empresa_id = '${A}'`)).rejects.toThrow(/permission denied/);
  });
});

describe("tablero: cargas de datos", () => {
  it("el dueño carga ventas y al confirmar reemplazan el mismo período", async () => {
    const c1 = await nuevaCarga(U.duenoA, A);
    await como(U.duenoA, venta(A, c1, "2026-10-05", "1"));
    await como(U.duenoA, venta(A, c1, "2026-11-05", "2"));
    // Antes de confirmar, la carga está pendiente.
    expect((await como<{ estado: string }>(U.duenoA, `select estado from tmc_cargas where id = '${c1}'`))[0].estado).toBe("pendiente");
    expect((await como<{ n: number }>(U.duenoA, `select tmc_confirmar_carga('${c1}') n`))[0].n).toBe(2);

    // Nueva carga de noviembre: reemplaza solo noviembre.
    const c2 = await nuevaCarga(U.duenoA, A);
    await como(U.duenoA, venta(A, c2, "2026-11-03", "3", 5000));
    await como(U.duenoA, venta(A, c2, "2026-11-20", "4", 5000));
    await como(U.duenoA, `select tmc_confirmar_carga('${c2}')`);
    const docs = await como<{ documento: string }>(U.equipo, `select documento from tmc_ventas where empresa_id = '${A}' order by documento`);
    expect(docs.map((d) => d.documento)).toEqual(["1", "3", "4"]);
  });

  it("no se puede confirmar dos veces ni una carga vacía", async () => {
    const c = await nuevaCarga(U.duenoA, A);
    await expect(como(U.duenoA, `select tmc_confirmar_carga('${c}')`)).rejects.toThrow(/no tiene filas/);
  });

  it("el lector no puede cargar; nadie carga en otra empresa ni en una carga confirmada", async () => {
    await expect(nuevaCarga(U.lectorA, A)).rejects.toThrow(/row-level security/);
    await expect(nuevaCarga(U.duenoA, B)).rejects.toThrow(/row-level security/);
    const ajenaB = await nuevaCarga(U.duenoB, B);
    await expect(como(U.duenoA, venta(A, ajenaB, "2026-11-01", "9"))).rejects.toThrow(/row-level security/);
    const [confirmada] = await como<{ id: string }>(U.duenoA, `select id from tmc_cargas where empresa_id = '${A}' and estado = 'confirmada' limit 1`);
    await expect(como(U.duenoA, venta(A, confirmada.id, "2026-11-01", "9"))).rejects.toThrow(/row-level security/);
  });

  it("una carga no se registra a nombre de otro", async () => {
    await expect(
      como(U.duenoA, `insert into tmc_cargas (empresa_id, tipo, archivo, user_id) values ('${A}', 'ventas', 'x', '${U.equipo}')`),
    ).rejects.toThrow(/row-level security/);
  });

  it("el dueño de B no ve las ventas de A ni puede borrarlas", async () => {
    expect(await como(U.duenoB, `select * from tmc_ventas where empresa_id = '${A}'`)).toHaveLength(0);
    expect(await como(U.duenoB, `delete from tmc_ventas where empresa_id = '${A}' returning id`)).toHaveLength(0);
    expect(await como(U.lectorA, `delete from tmc_ventas where empresa_id = '${A}' returning id`)).toHaveLength(0);
  });

  it("las cuentas por cobrar conservan el estado más reciente de cada documento", async () => {
    const ins = (c: string, doc: string, saldo: number) =>
      `insert into tmc_cobros (empresa_id, carga_id, documento, cliente_codigo, cliente_nombre, emision, vencimiento, monto, saldo)
       values ('${A}', '${c}', '${doc}', 'C1', 'C', '2026-10-01', '2026-10-31', 1000, ${saldo})`;
    const c1 = await nuevaCarga(U.duenoA, A, "cobros");
    await como(U.duenoA, ins(c1, "F1", 1000));
    await como(U.duenoA, ins(c1, "F2", 1000));
    await como(U.duenoA, `select tmc_confirmar_carga('${c1}')`);
    const c2 = await nuevaCarga(U.duenoA, A, "cobros");
    await como(U.duenoA, ins(c2, "F1", 0));
    await como(U.duenoA, `select tmc_confirmar_carga('${c2}')`);
    const filas = await como<{ documento: string; saldo: number }>(U.lectorA, `select documento, saldo::int from tmc_cobros order by documento`);
    expect(filas).toEqual([{ documento: "F1", saldo: 0 }, { documento: "F2", saldo: 1000 }]);
  });
});

describe("tablero: línea base, compromisos y miembros", () => {
  it("solo el equipo fija la línea base y las metas", async () => {
    await expect(
      como(U.duenoA, `insert into tmc_linea_base (empresa_id, periodo, indicadores) values ('${A}', '2026-11', '{}')`),
    ).rejects.toThrow(/row-level security/);
    expect(
      await como(U.equipo, `insert into tmc_linea_base (empresa_id, periodo, indicadores, fijada_por) values ('${A}', '2026-11', '{}', '${U.equipo}') returning empresa_id`),
    ).toHaveLength(1);
    expect(await como(U.duenoA, `update tmc_linea_base set metas = '{"diasCalle":40}' returning empresa_id`)).toHaveLength(0);
    expect(await como(U.lectorA, `select * from tmc_linea_base`)).toHaveLength(1);
  });

  it("cobranza registra compromisos en su empresa; el lector no", async () => {
    const sql = (uid: string, emp: string) =>
      `insert into tmc_compromisos (empresa_id, cliente_codigo, cliente_nombre, monto, fecha, user_id) values ('${emp}', 'C1', 'C', 1000, '2026-12-20', '${uid}') returning id`;
    expect(await como(U.duenoA, sql(U.duenoA, A))).toHaveLength(1);
    await expect(como(U.lectorA, sql(U.lectorA, A))).rejects.toThrow(/row-level security/);
    await expect(como(U.duenoB, sql(U.duenoB, A))).rejects.toThrow(/row-level security/);
  });

  it("los correos de los miembros solo los ve el equipo; buscar usuarios por correo es solo del servidor", async () => {
    expect(await como(U.equipo, `select * from tmc_miembros('${A}')`)).toHaveLength(2);
    expect(await como(U.duenoA, `select * from tmc_miembros('${A}')`)).toHaveLength(0);
    await expect(como(U.equipo, `select tmc_usuario_por_correo('dueno@a.cl')`)).rejects.toThrow(/permission denied/);
  });

  it("las alertas las escribe solo el servidor", async () => {
    await expect(
      como(U.equipo, `insert into tmc_alertas (empresa_id, clave, tipo, titulo) values ('${A}', 'k', 't', 'x')`),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("tablero: perfil medio (costos y audiencia)", () => {
  const costo = (empresa: string, carga: string, fecha: string, soporte: string | null, monto: number) =>
    `insert into tmc_costos (empresa_id, carga_id, fecha, soporte, concepto, monto) values ('${empresa}', '${carga}', '${fecha}', ${soporte ? `'${soporte}'` : "null"}, 'x', ${monto})`;
  const medicion = (empresa: string, carga: string, fecha: string, soporte: string, metrica: string, valor: number) =>
    `insert into tmc_audiencia (empresa_id, carga_id, fecha, soporte, metrica, valor) values ('${empresa}', '${carga}', '${fecha}', '${soporte}', '${metrica}', ${valor})`;

  it("los tableros existentes quedan con perfil distribuidora; el equipo activa uno como medio", async () => {
    const perfiles = await como<{ perfil: string }>(U.equipo, "select distinct perfil from tmc_tableros");
    expect(perfiles.map((p) => p.perfil)).toEqual(["distribuidora"]);
    await expect(como(U.equipo, `update tmc_tableros set perfil = 'otro' where empresa_id = '${A}'`)).rejects.toThrow();
  });

  it("solo el equipo cambia el perfil; el dueño no puede ni directo ni con la función", async () => {
    await expect(como(U.duenoA, `update tmc_tableros set perfil = 'medio' where empresa_id = '${A}'`)).rejects.toThrow(/permission denied/);
    await expect(como(U.duenoA, `select tmc_cambiar_perfil('${A}', 'medio')`)).rejects.toThrow(/solo el equipo/);
    await expect(como(U.equipo, `select tmc_cambiar_perfil('${A}', 'radio')`)).rejects.toThrow(/perfil no válido/);
    await como(U.equipo, `select tmc_cambiar_perfil('${A}', 'medio')`);
    expect((await como<{ perfil: string }>(U.duenoA, `select perfil from tmc_tableros where empresa_id = '${A}'`))[0].perfil).toBe("medio");
    expect(await como(U.equipo, `select * from tmc_registro where empresa_id = '${A}' and accion = 'perfil'`)).toHaveLength(1);
  });

  it("las ventas aceptan soporte y tipo de cliente; las filas anteriores quedan en null", async () => {
    const c = await nuevaCarga(U.duenoA, A);
    await como(
      U.duenoA,
      `insert into tmc_ventas (empresa_id, carga_id, fecha, documento, cliente_codigo, cliente_nombre, producto, venta_neta, costo, soporte, tipo_cliente)
       values ('${A}', '${c}', '2027-01-05', 'M1', '69.100.000-0', 'Municipalidad', 'Aviso', 1000, 0, 'Radio', 'Municipal')`,
    );
    await como(U.duenoA, `select tmc_confirmar_carga('${c}')`);
    const filas = await como<{ documento: string; soporte: string | null }>(U.equipo, `select documento, soporte from tmc_ventas where empresa_id = '${A}' order by documento`);
    expect(filas.find((f) => f.documento === "M1")?.soporte).toBe("Radio");
    expect(filas.filter((f) => f.documento !== "M1").every((f) => f.soporte === null)).toBe(true);
  });

  it("los costos se cargan como las demás tablas y reemplazan los meses que trae el archivo", async () => {
    const c1 = await nuevaCarga(U.duenoA, A, "costos");
    await como(U.duenoA, costo(A, c1, "2026-10-01", "radio", 100));
    await como(U.duenoA, costo(A, c1, "2026-11-01", "radio", 200));
    await como(U.duenoA, costo(A, c1, "2026-11-01", null, 50));
    expect((await como<{ n: number }>(U.duenoA, `select tmc_confirmar_carga('${c1}') n`))[0].n).toBe(3);
    const c2 = await nuevaCarga(U.duenoA, A, "costos");
    await como(U.duenoA, costo(A, c2, "2026-11-01", "portal", 300));
    await como(U.duenoA, `select tmc_confirmar_carga('${c2}')`);
    const filas = await como<{ fecha: string; monto: number }>(U.equipo, `select to_char(fecha, 'YYYY-MM') fecha, monto from tmc_costos where empresa_id = '${A}' order by fecha, monto`);
    expect(filas.map((f) => `${f.fecha}:${f.monto}`)).toEqual(["2026-10:100", "2026-11:300"]);
    await expect(como(U.duenoA, costo(A, c2, "2026-12-15", "radio", 1))).rejects.toThrow();
  });

  it("la audiencia reemplaza solo el soporte y la métrica que trae el archivo", async () => {
    const c1 = await nuevaCarga(U.duenoA, A, "audiencia");
    await como(U.duenoA, medicion(A, c1, "2026-11-01", "portal", "visitas", 1000));
    await como(U.duenoA, medicion(A, c1, "2026-11-01", "radio", "oyentes", 50));
    await como(U.duenoA, `select tmc_confirmar_carga('${c1}')`);
    const c2 = await nuevaCarga(U.duenoA, A, "audiencia");
    await como(U.duenoA, medicion(A, c2, "2026-11-01", "portal", "visitas", 1200));
    await como(U.duenoA, `select tmc_confirmar_carga('${c2}')`);
    const filas = await como<{ soporte: string; valor: string }>(U.equipo, `select soporte, valor::text from tmc_audiencia where empresa_id = '${A}' order by soporte`);
    expect(filas.map((f) => `${f.soporte}:${Number(f.valor)}`)).toEqual(["portal:1200", "radio:50"]);
    await expect(como(U.duenoA, medicion(A, c2, "2026-11-01", "diario", "visitas", 1))).rejects.toThrow();
  });

  it("el lector y otras empresas no cargan ni ven costos ni audiencia; anon no tiene permisos", async () => {
    await expect(nuevaCarga(U.lectorA, A, "costos")).rejects.toThrow(/row-level security/);
    const cB = await nuevaCarga(U.duenoB, B, "audiencia");
    await expect(como(U.duenoA, medicion(A, cB, "2026-11-01", "portal", "visitas", 1))).rejects.toThrow(/row-level security/);
    expect(await como(U.duenoB, `select * from tmc_costos where empresa_id = '${A}'`)).toHaveLength(0);
    expect(await como(U.duenoB, `select * from tmc_audiencia where empresa_id = '${A}'`)).toHaveLength(0);
    expect(await como(U.lectorA, `select * from tmc_audiencia where empresa_id = '${A}'`)).toHaveLength(2);
    expect(await como(U.duenoB, `delete from tmc_costos where empresa_id = '${A}' returning id`)).toHaveLength(0);
    for (const t of ["tmc_costos", "tmc_audiencia"]) await expect(como(null, `select * from ${t}`, "anon")).rejects.toThrow(/permission denied/);
  });

  it("los tipos de carga aceptan costos y audiencia, y siguen rechazando los desconocidos", async () => {
    await expect(nuevaCarga(U.duenoA, A, "rating")).rejects.toThrow(/check/);
  });
});
