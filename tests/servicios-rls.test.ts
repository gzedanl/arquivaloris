/**
 * Accesos por servicio, portada del cliente y mapas, contra las migraciones reales en un Postgres embebido.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { CATALOGO, serviciosInvitados } from "@/lib/servicios/catalogo";

const U = {
  equipo: "00000000-0000-0000-0000-0000000000e1",
  antiguo: "00000000-0000-0000-0000-0000000000a1",
  lector: "00000000-0000-0000-0000-0000000000a2",
  nuevo: "00000000-0000-0000-0000-0000000000a3",
  otraEmpresa: "00000000-0000-0000-0000-0000000000b1",
  ajeno: "00000000-0000-0000-0000-0000000000f1",
};
const A = "20000000-0000-0000-0000-00000000000a";
const B = "20000000-0000-0000-0000-00000000000b";
const SALA = "30000000-0000-0000-0000-00000000000a";
const MIGRACION = "20261223000000_servicios_clientes.sql";

let db: PGlite;

async function como<T = Record<string, unknown>>(uid: string | null, sql: string, rol: "anon" | "authenticated" = "authenticated") {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false); set role ${rol};`);
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec("reset role;");
  }
}
const ve = async (uid: string) => ({
  tablero: (await como(uid, "select * from tmc_tableros")).length,
  sala: (await como(uid, "select * from salas")).length,
});
type Portada = { empresaId: string; nombre: string; servicios: { servicio: string; rol: string | null; enlace: string | null }[]; solicitados: string[] }[];
const portada = async (uid: string) => (await como<{ p: Portada }>(uid, "select srv_mi_portada() p"))[0].p;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant usage on schema public to anon, authenticated;
    grant all on schema public to anon, authenticated;
    -- Como en Supabase: las tablas y funciones nuevas nacen con permisos que cada migración debe quitar
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  `);
  const dir = path.join(import.meta.dirname, "..", "supabase", "migrations");
  const aplicar = async (f: string) => db.exec(readFileSync(path.join(dir, f), "utf8").replace("create extension if not exists pgcrypto;", ""));
  const archivos = readdirSync(dir).sort();
  for (const f of archivos.filter((f) => f < MIGRACION)) await aplicar(f);
  // Datos de antes del módulo: la empresa A ya usa el Tablero y la Sala, con dos personas
  await db.exec(`
    insert into auth.users values ('${U.equipo}', 'e@x.cl'), ('${U.antiguo}', 'antiguo@a.cl'), ('${U.lector}', 'lector@a.cl'),
      ('${U.nuevo}', 'nuevo@a.cl'), ('${U.otraEmpresa}', 'b@b.cl'), ('${U.ajeno}', 'z@z.cl');
    insert into equipo (user_id, nombre, correo, rol) values ('${U.equipo}', 'Equipo', 'e@x.cl', 'consultor');
    insert into empresas (id, nombre, responsable_id) values ('${A}', 'Empresa A', '${U.equipo}'), ('${B}', 'Empresa B', null);
    insert into tmc_tableros (empresa_id) values ('${A}');
    insert into salas (id, empresa_id, nombre, nda_version) values ('${SALA}', '${A}', 'Ronda', 'v1');
    insert into miembros_empresa (empresa_id, user_id, rol) values
      ('${A}', '${U.antiguo}', 'dueno'), ('${A}', '${U.lector}', 'lector'), ('${B}', '${U.otraEmpresa}', 'dueno');
  `);
  for (const f of archivos.filter((f) => f >= MIGRACION)) await aplicar(f);
});

describe("accesos por servicio", () => {
  it("quienes ya entraban conservan su acceso y su rol", async () => {
    expect(await ve(U.antiguo)).toEqual({ tablero: 1, sala: 1 });
    expect(await ve(U.lector)).toEqual({ tablero: 1, sala: 1 });
    const editado = (uid: string) => como(uid, `update tmc_tableros set correos_alerta = '{}' where empresa_id = '${A}' returning empresa_id`);
    expect(await editado(U.antiguo)).toHaveLength(1);
    expect(await editado(U.lector)).toHaveLength(0);
  });

  it("una persona invitada al Tablero no ve la Sala", async () => {
    await como(U.equipo, `select srv_dar_acceso('${A}', '${U.nuevo}', 'tablero', 'editor')`);
    expect(await ve(U.nuevo)).toEqual({ tablero: 1, sala: 0 });
  });

  it("el rol es por servicio", async () => {
    await como(U.equipo, `select srv_dar_acceso('${A}', '${U.nuevo}', 'sala', 'lector')`);
    const [r] = await como<{ t: string; s: string }>(U.nuevo, `select srv_mi_rol('${A}', 'tablero') t, srv_mi_rol('${A}', 'sala') s`);
    expect(r).toEqual({ t: "editor", s: "lector" });
  });

  it("quitar un servicio deja los demás; sin ninguno, la persona sale de la empresa", async () => {
    await como(U.equipo, `select srv_quitar_acceso('${A}', '${U.nuevo}', 'tablero')`);
    expect(await ve(U.nuevo)).toEqual({ tablero: 0, sala: 1 });
    await como(U.equipo, `select srv_quitar_acceso('${A}', '${U.nuevo}', 'sala')`);
    expect(await como(U.nuevo, "select * from empresas")).toHaveLength(0);
  });

  it("pausar corta el acceso del cliente, no el del equipo, y reactivar lo devuelve", async () => {
    await como(U.equipo, `update srv_servicios_empresa set estado = 'pausado' where empresa_id = '${A}' and servicio = 'tablero'`);
    expect(await ve(U.antiguo)).toEqual({ tablero: 0, sala: 1 });
    expect(await ve(U.equipo)).toEqual({ tablero: 1, sala: 1 });
    await como(U.equipo, `update srv_servicios_empresa set estado = 'activo' where empresa_id = '${A}' and servicio = 'tablero'`);
    expect(await ve(U.antiguo)).toEqual({ tablero: 1, sala: 1 });
  });

  it("crear un tablero deja el servicio activo", async () => {
    await como(U.equipo, `insert into tmc_tableros (empresa_id) values ('${B}')`);
    expect(await como(U.equipo, `select estado from srv_servicios_empresa where empresa_id = '${B}' and servicio = 'tablero'`)).toEqual([{ estado: "activo" }]);
    // La persona de B no gana acceso sola: lo da el equipo
    expect(await ve(U.otraEmpresa)).toEqual({ tablero: 0, sala: 0 });
  });

  it("un cliente no puede activarse servicios ni darse accesos", async () => {
    await expect(como(U.antiguo, `insert into srv_servicios_empresa (empresa_id, servicio) values ('${A}', 'mapa')`)).rejects.toThrow(/row-level security/);
    await expect(como(U.antiguo, `insert into srv_accesos values ('${A}', '${U.antiguo}', 'mapa', 'dueno')`)).rejects.toThrow(/permission denied/);
    await expect(como(U.lector, `select srv_dar_acceso('${A}', '${U.lector}', 'tablero', 'dueno')`)).rejects.toThrow(/solo el equipo/);
    await expect(como(U.antiguo, `select srv_quitar_acceso('${A}', '${U.lector}')`)).rejects.toThrow(/solo el equipo/);
    expect(await como(U.antiguo, `select * from srv_personas('${A}')`)).toHaveLength(0);
    expect(await como(U.antiguo, "select * from srv_servicios_empresa")).toHaveLength(0);
  });

  it("anon no tiene ningún permiso", async () => {
    for (const t of ["srv_catalogo", "srv_servicios_empresa", "srv_accesos", "srv_solicitudes", "dep_cuestionarios", "dep_mapas", "sol_modelos", "sol_evaluaciones", "neg_modelos", "neg_diagnosticos"])
      await expect(como(null, `select * from ${t}`, "anon")).rejects.toThrow(/permission denied/);
    for (const f of ["srv_mi_portada()", `srv_solicitar('${A}', 'mapa')`, `srv_personas('${A}')`, `srv_mi_rol('${A}', 'sala')`, `srv_dar_acceso('${A}', '${U.ajeno}', 'sala', 'dueno')`, `srv_quitar_acceso('${A}', '${U.lector}')`])
      await expect(como(null, `select ${f}`, "anon")).rejects.toThrow(/permission denied/);
  });

  it("el catálogo de la base y el del código coinciden", async () => {
    const enBase = await como<{ id: string; nombre: string }>(U.equipo, "select id, nombre from srv_catalogo order by id");
    expect(enBase).toEqual(CATALOGO.map(({ id, nombre }) => ({ id, nombre })).sort((a, b) => (a.id < b.id ? -1 : 1)));
    // Las aplicaciones gratuitas invitan solo a servicios pagados
    expect(CATALOGO.filter((c) => c.gratis).map((c) => c.id)).toEqual(["mapa", "solvencia", "capital"]);
    for (const c of CATALOGO.filter((x) => x.gratis)) expect(serviciosInvitados(c.id).map((x) => x.gratis)).toEqual([false, false]);
  });
});

describe("portada y solicitudes", () => {
  it("muestra solo lo de su empresa y nunca la cuota", async () => {
    await como(U.equipo, `update srv_servicios_empresa set cuota_uf = 7.5 where empresa_id = '${A}'`);
    const p = await portada(U.antiguo);
    expect(p.map((e) => e.nombre)).toEqual(["Empresa A"]);
    expect(p[0].servicios.map((s) => s.servicio).sort()).toEqual(["sala", "tablero"]);
    expect(JSON.stringify(p)).not.toContain("7.5");
    expect(await portada(U.ajeno)).toEqual([]);
    expect((await portada(U.otraEmpresa))[0].servicios).toEqual([{ servicio: "tablero", rol: null, enlace: null }]);
  });

  it("solicitar deja una sola tarea para el responsable; activar la da por atendida", async () => {
    const pedir = async () => (await como<{ r: boolean }>(U.antiguo, `select srv_solicitar('${A}', 'mapa') r`))[0].r;
    expect(await pedir()).toBe(true);
    expect(await pedir()).toBe(false);
    expect((await portada(U.antiguo))[0].solicitados).toEqual(["mapa"]);
    expect(await como(U.equipo, `select titulo, asignado_id from erp_tareas where empresa_id = '${A}'`)).toEqual([
      { titulo: "El cliente solicitó: Mapa de dependencias", asignado_id: U.equipo },
    ]);
    await como(U.equipo, `insert into srv_servicios_empresa (empresa_id, servicio) values ('${A}', 'mapa')`);
    expect((await portada(U.antiguo))[0].solicitados).toEqual([]);
    await expect(pedir()).rejects.toThrow(/ya está activo/);
  });

  it("nadie pide servicios para una empresa ajena", async () => {
    await expect(como(U.ajeno, `select srv_solicitar('${A}', 'valorizacion')`)).rejects.toThrow(/sin acceso/);
    await expect(como(U.otraEmpresa, `select srv_solicitar('${A}', 'valorizacion')`)).rejects.toThrow(/sin acceso/);
  });
});

describe("mapas de dependencias", () => {
  const crear = (uid: string, empresa = A) =>
    como<{ id: string }>(uid, `insert into dep_mapas (empresa_id, nombre, cuestionario, consentimiento_version) values ('${empresa}', 'Mapa', 1, 'v1') returning id`);
  let mapa: string;

  beforeAll(async () => {
    await como(U.equipo, `insert into dep_cuestionarios (contenido) values ('{"ejemplo": true}')`);
    await como(U.equipo, `insert into srv_servicios_empresa (empresa_id, servicio) values ('${A}', 'mapa') on conflict do nothing`);
    await como(U.equipo, `select srv_dar_acceso('${A}', '${U.antiguo}', 'mapa', 'dueno'), srv_dar_acceso('${A}', '${U.lector}', 'mapa', 'lector')`);
    [{ id: mapa }] = await crear(U.antiguo);
  });

  it("el lector mira pero no crea, cambia ni borra", async () => {
    expect(await como(U.lector, "select * from dep_mapas")).toHaveLength(1);
    await expect(crear(U.lector)).rejects.toThrow(/row-level security/);
    expect(await como(U.lector, `update dep_mapas set nombre = 'x' returning id`)).toHaveLength(0);
    expect(await como(U.lector, `delete from dep_mapas returning id`)).toHaveLength(0);
  });

  it("otra empresa no ve los mapas ni el cuestionario", async () => {
    for (const uid of [U.otraEmpresa, U.ajeno]) {
      expect(await como(uid, "select * from dep_mapas")).toHaveLength(0);
      expect(await como(uid, "select * from dep_cuestionarios")).toHaveLength(0);
      await expect(crear(uid)).rejects.toThrow(/row-level security/);
    }
    expect(await como(U.lector, "select * from dep_cuestionarios")).toHaveLength(1);
    await expect(como(U.antiguo, `insert into dep_cuestionarios (contenido) values ('{}')`)).rejects.toThrow(/row-level security/);
  });

  it("no se crea sin consentimiento", async () => {
    await expect(como(U.antiguo, `insert into dep_mapas (empresa_id, nombre, cuestionario) values ('${A}', 'Mapa', 1)`)).rejects.toThrow(/null value/);
  });

  it("la versión sube con cada cambio, así dos personas no se pisan", async () => {
    const guardar = (v: number, r: string) => como<{ version: number }>(U.antiguo, `update dep_mapas set respuestas = '${r}' where id = '${mapa}' and version = ${v} returning version`);
    expect(await guardar(0, '{"a": []}')).toEqual([{ version: 1 }]);
    expect(await guardar(0, '{"b": []}')).toHaveLength(0);
    await expect(como(U.antiguo, `update dep_mapas set empresa_id = '${B}'`)).rejects.toThrow(/permission denied/);
  });

  it("con el servicio pausado el cliente no ve nada; el dueño puede borrar su mapa", async () => {
    await como(U.equipo, `update srv_servicios_empresa set estado = 'pausado' where empresa_id = '${A}' and servicio = 'mapa'`);
    expect(await como(U.antiguo, "select * from dep_mapas")).toHaveLength(0);
    expect(await como(U.antiguo, "select * from dep_cuestionarios")).toHaveLength(0);
    await como(U.equipo, `update srv_servicios_empresa set estado = 'activo' where empresa_id = '${A}' and servicio = 'mapa'`);
    expect(await como(U.antiguo, `delete from dep_mapas where id = '${mapa}' returning id`)).toHaveLength(1);
  });
});

describe("índice de solvencia", () => {
  const crear = (uid: string, corte: string, empresa = A) =>
    como<{ id: string }>(uid, `insert into sol_evaluaciones (empresa_id, corte, modelo, moneda, cifras, consentimiento_version) values ('${empresa}', '${corte}', 1, 'clp', '{}', 'v1') returning id`);

  beforeAll(async () => {
    await como(U.equipo, `insert into sol_modelos (contenido) values ('{"ejemplo": true}')`);
    await como(U.equipo, `insert into srv_servicios_empresa (empresa_id, servicio) values ('${A}', 'solvencia')`);
    await como(U.equipo, `select srv_dar_acceso('${A}', '${U.antiguo}', 'solvencia', 'dueno'), srv_dar_acceso('${A}', '${U.lector}', 'solvencia', 'lector')`);
    await crear(U.antiguo, "2025-12-31");
  });

  it("el dueño guarda y corrige; el lector solo mira", async () => {
    expect(await como(U.antiguo, `update sol_evaluaciones set cifras = '{"a": 1}' returning id`)).toHaveLength(1);
    expect(await como(U.lector, "select * from sol_evaluaciones")).toHaveLength(1);
    await expect(crear(U.lector, "2024-12-31")).rejects.toThrow(/row-level security/);
    expect(await como(U.lector, "update sol_evaluaciones set moneda = 'uf' returning id")).toHaveLength(0);
    expect(await como(U.lector, "delete from sol_evaluaciones returning id")).toHaveLength(0);
  });

  it("hay un solo balance por fecha y no se cambia de empresa ni de modelo", async () => {
    await expect(crear(U.antiguo, "2025-12-31")).rejects.toThrow(/duplicate key/);
    await expect(como(U.antiguo, `update sol_evaluaciones set empresa_id = '${B}'`)).rejects.toThrow(/permission denied/);
    await expect(como(U.antiguo, "update sol_evaluaciones set modelo = 1")).rejects.toThrow(/permission denied/);
  });

  it("quien no tiene este servicio no ve los balances ni el modelo", async () => {
    for (const uid of [U.otraEmpresa, U.ajeno]) {
      expect(await como(uid, "select * from sol_evaluaciones")).toHaveLength(0);
      expect(await como(uid, "select * from sol_modelos")).toHaveLength(0);
      await expect(crear(uid, "2025-12-31")).rejects.toThrow(/row-level security/);
    }
    await expect(como(U.antiguo, `insert into sol_modelos (contenido) values ('{}')`)).rejects.toThrow(/row-level security/);
  });

  it("al pausar, el cliente deja de ver; al reactivar, el dueño puede borrar", async () => {
    await como(U.equipo, `update srv_servicios_empresa set estado = 'pausado' where empresa_id = '${A}' and servicio = 'solvencia'`);
    expect(await como(U.antiguo, "select * from sol_evaluaciones")).toHaveLength(0);
    expect(await como(U.antiguo, "select * from sol_modelos")).toHaveLength(0);
    await como(U.equipo, `update srv_servicios_empresa set estado = 'activo' where empresa_id = '${A}' and servicio = 'solvencia'`);
    expect(await como(U.antiguo, "delete from sol_evaluaciones returning id")).toHaveLength(1);
  });
});

describe("índice de negociabilidad", () => {
  const crear = (uid: string, empresa = A) =>
    como<{ id: string }>(uid, `insert into neg_diagnosticos (empresa_id, nombre, ruta, modelo, consentimiento_version) values ('${empresa}', 'Crédito', 'credito', 1, 'v1') returning id`);

  beforeAll(async () => {
    await como(U.equipo, `insert into neg_modelos (contenido) values ('{"ejemplo": true}')`);
    await como(U.equipo, `insert into srv_servicios_empresa (empresa_id, servicio) values ('${A}', 'capital')`);
    await como(U.equipo, `select srv_dar_acceso('${A}', '${U.antiguo}', 'capital', 'dueno'), srv_dar_acceso('${A}', '${U.lector}', 'capital', 'lector')`);
    await crear(U.antiguo);
  });

  it("el lector mira pero no crea, cambia ni borra", async () => {
    expect(await como(U.lector, "select * from neg_diagnosticos")).toHaveLength(1);
    await expect(crear(U.lector)).rejects.toThrow(/row-level security/);
    expect(await como(U.lector, `update neg_diagnosticos set respuestas = '{"a": 1}' returning id`)).toHaveLength(0);
    expect(await como(U.lector, "delete from neg_diagnosticos returning id")).toHaveLength(0);
  });

  it("la versión sube con cada cambio y no se cambia de empresa ni de modelo", async () => {
    const guardar = (v: number, r: string) => como(U.antiguo, `update neg_diagnosticos set respuestas = '${r}' where version = ${v} returning version`);
    expect(await guardar(0, '{"a": 1}')).toEqual([{ version: 1 }]);
    expect(await guardar(0, '{"a": 2}')).toHaveLength(0);
    await expect(como(U.antiguo, `update neg_diagnosticos set empresa_id = '${B}'`)).rejects.toThrow(/permission denied/);
    await expect(como(U.antiguo, "update neg_diagnosticos set modelo = 1")).rejects.toThrow(/permission denied/);
  });

  it("quien no tiene este servicio no ve los diagnósticos ni el modelo", async () => {
    for (const uid of [U.otraEmpresa, U.ajeno]) {
      expect(await como(uid, "select * from neg_diagnosticos")).toHaveLength(0);
      expect(await como(uid, "select * from neg_modelos")).toHaveLength(0);
      await expect(crear(uid)).rejects.toThrow(/row-level security/);
    }
    await expect(como(U.antiguo, `insert into neg_modelos (contenido) values ('{}')`)).rejects.toThrow(/row-level security/);
  });

  it("al pausar, el cliente deja de ver; al reactivar, el dueño puede borrar", async () => {
    await como(U.equipo, `update srv_servicios_empresa set estado = 'pausado' where empresa_id = '${A}' and servicio = 'capital'`);
    expect(await como(U.antiguo, "select * from neg_diagnosticos")).toHaveLength(0);
    expect(await como(U.antiguo, "select * from neg_modelos")).toHaveLength(0);
    await como(U.equipo, `update srv_servicios_empresa set estado = 'activo' where empresa_id = '${A}' and servicio = 'capital'`);
    expect(await como(U.antiguo, "delete from neg_diagnosticos returning id")).toHaveLength(1);
  });
});
