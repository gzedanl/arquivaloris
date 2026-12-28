/** Cuentas gratuitas: el resumen sin cuenta y la activación, contra las migraciones reales en un Postgres embebido. */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { cuentaSchema, HERRAMIENTAS } from "@/lib/gratis/cuenta";
import { resumirMapa, resumirSolvencia, textoMapa } from "@/lib/gratis/resumen";
import { CUESTIONARIO_EJEMPLO } from "@/lib/mapa/ejemplo";
import type { Respuestas } from "@/lib/mapa/motor";
import { CATALOGO } from "@/lib/servicios/catalogo";
import { MODELO_EJEMPLO } from "@/lib/solvencia/ejemplo";

const RESPUESTAS: Respuestas = {
  horno: [
    { id: "40000000-0000-4000-8000-000000000001", elemento: "El gas", funcion: "Encender", importancia: "alta", alternativa: "no", capacidad: null, preparacion: null, recuperacion: "un_mes", tolerancia: "un_dia" },
  ],
};
const CIFRAS = { ventas: 1200, ebitda: 90, ebitdaAnterior: null, activos: 1000, activosCorrientes: 380, inventario: 100, pasivosCorrientes: 420, patrimonio: 450 };

describe("resumen sin cuenta", () => {
  it("se ofrecen sin cuenta exactamente las gratuitas del catálogo", () => {
    expect([...HERRAMIENTAS].sort()).toEqual(CATALOGO.filter((s) => s.gratis).map((s) => s.id).sort());
  });
  it("el mapa muestra el conteo y lo más urgente, sin interpretaciones", () => {
    const r = resumirMapa(CUESTIONARIO_EJEMPLO, RESPUESTAS);
    expect(r).toEqual({ conteo: { critica: 1, relevante: 0, controlada: 0, por_verificar: 0 }, debil: { elemento: "El gas", nivel: "critica" }, respondidos: 1, total: 3 });
    expect(textoMapa(r)).toBe("Mapa de dependencias: 1 crítica. La más urgente: El gas.");
  });
  it("la solvencia muestra nivel y punto débil, sin puntaje ni puntos", () => {
    const r = resumirSolvencia(MODELO_EJEMPLO, CIFRAS);
    expect(Object.keys(r.nivel).sort()).toEqual(["descripcion", "nombre", "tono"]);
    expect(Object.keys(r.debil).sort()).toEqual(["nombre", "valor"]);
  });
  it("revisa los datos de contacto", () => {
    const base = { nombre: "Ana", empresa: "Panadería", correo: " Ana@Ejemplo.CL ", telefono: "+56 9 1234 5678", acepto: "on", herramienta: "mapa" };
    expect(cuentaSchema.parse(base).correo).toBe("ana@ejemplo.cl");
    for (const malo of [{ telefono: "123" }, { telefono: "llámame ya" }, { correo: "ana" }, { acepto: undefined }, { herramienta: "sala" }]) expect(cuentaSchema.safeParse({ ...base, ...malo }).success).toBe(false);
  });
});

let db: PGlite;
let n = 0;
const uuid = (p: string) => `${p}0000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const filas = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;

async function como<T = Record<string, unknown>>(uid: string | null, sql: string, rol = "authenticated") {
  await db.exec(`select set_config('request.jwt.claim.sub', '${uid ?? ""}', false); set role ${rol};`);
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
  }
}
async function usuario(correo: string) {
  const id = uuid("a");
  await db.query("insert into auth.users values ($1, $2)", [id, correo]);
  return id;
}
async function registro(correo: string, herramienta: "mapa" | "solvencia" | "capital" = "mapa", corte = "2026-06-30") {
  const datos = { mapa: RESPUESTAS, solvencia: { corte, moneda: "clp", cifras: CIFRAS }, capital: null }[herramienta];
  const [r] = await filas<{ id: string }>(
    `insert into srv_registros (nombre, empresa, correo, telefono, herramienta, datos, modelo, resumen, pide_clave, consentimiento_version)
     values ('Ana', 'Panadería Ejemplo', $1, '+56 9 1234 5678', $2, $3, $4, 'Resumen', true, 'v1') returning id`,
    [correo, herramienta, datos && JSON.stringify(datos), datos ? 1 : null],
  );
  return r.id;
}
const activar = async (reg: string, uid: string) =>
  (await como<{ empresa_id: string; item_id: string | null; nueva: boolean }>(null, `select * from srv_activar_registro('${reg}', '${uid}')`, "service_role"))[0];
async function empresa(correo: string | null, extra = "") {
  const id = uuid("b");
  await db.query("insert into empresas (id, nombre) values ($1, 'Existente')", [id]);
  if (correo) await db.query("insert into contactos (empresa_id, nombre, correo) values ($1, 'Contacto', $2)", [id, correo]);
  if (extra) await db.exec(extra.replaceAll("$E", id));
  return id;
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated, service_role;
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  `);
  const dir = path.join(import.meta.dirname, "..", "supabase", "migrations");
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(path.join(dir, f), "utf8").replace("create extension if not exists pgcrypto;", ""));
  await db.query("insert into dep_cuestionarios (contenido) values ($1)", [JSON.stringify(CUESTIONARIO_EJEMPLO)]);
  await db.query("insert into sol_modelos (contenido) values ($1)", [JSON.stringify(MODELO_EJEMPLO)]);
});

describe("activar la cuenta", () => {
  it("crea el prospecto con su resultado, solo las gratuitas y una tarea para llamar", async () => {
    const u = await usuario("nueva@x.cl");
    const reg = await registro("nueva@x.cl");
    const a = await activar(reg, u);
    expect(a.nueva).toBe(true);
    const mapa = await como<{ respuestas: Respuestas }>(u, `select respuestas from dep_mapas where id = '${a.item_id}'`);
    expect(mapa[0].respuestas).toEqual(RESPUESTAS);
    const [p] = await como<{ p: { nombre: string; servicios: { servicio: string; rol: string }[] }[] }>(u, "select srv_mi_portada() p");
    expect(p.p).toHaveLength(1);
    expect(p.p[0].servicios.map((s) => `${s.servicio}:${s.rol}`).sort()).toEqual(["capital:dueno", "mapa:dueno", "solvencia:dueno"]);
    for (const t of ["tmc_tableros", "salas", "erp_tareas", "actividad_empresa", "contactos"]) expect(await como(u, `select * from ${t}`)).toHaveLength(0);
    expect(await filas("select origen, estado_comercial from empresas where id = $1", [a.empresa_id])).toEqual([{ origen: "herramientas", estado_comercial: "nuevo" }]);
    expect(await filas("select titulo, tipo, detalle from erp_tareas where empresa_id = $1", [a.empresa_id])).toEqual([
      { titulo: "Llamar: creó su cuenta gratuita", tipo: "llamada", detalle: "Ana · +56 9 1234 5678\nResumen" },
    ]);
    expect(await filas("select datos, usado_at is not null usado from srv_registros where id = $1", [reg])).toEqual([{ datos: null, usado: true }]);
    // Repetir no duplica nada
    expect(await activar(reg, u)).toEqual({ ...a, nueva: false });
    // Otra herramienta con la misma cuenta: misma empresa y una sola tarea abierta
    const b = await activar(await registro("nueva@x.cl", "solvencia"), u);
    expect(b.empresa_id).toBe(a.empresa_id);
    expect(await como(u, `select id from sol_evaluaciones where id = '${b.item_id}'`)).toHaveLength(1);
    expect(await filas("select 1 from erp_tareas where empresa_id = $1", [a.empresa_id])).toHaveLength(1);
    // Mismo cierre otra vez: se respeta el balance que estaba
    expect((await activar(await registro("nueva@x.cl", "solvencia"), u)).item_id).toBeNull();
  });

  it("nadie activa un registro con el correo de otra persona", async () => {
    await usuario("victima@x.cl");
    const otro = await usuario("otro@x.cl");
    await expect(activar(await registro("victima@x.cl"), otro)).rejects.toThrow("otro correo");
  });

  it("el contacto de una empresa sin personas ni datos queda en ella, y se reactiva si estaba descartada", async () => {
    const e = await empresa("contacto@x.cl", "update empresas set estado_comercial = 'descartado', motivo_descarte = 'x' where id = '$E'");
    const a = await activar(await registro("contacto@x.cl", "capital"), await usuario("contacto@x.cl"));
    expect(a).toEqual({ empresa_id: e, item_id: null, nueva: false });
    expect(await filas("select estado_comercial, motivo_descarte from empresas where id = $1", [e])).toEqual([{ estado_comercial: "nuevo", motivo_descarte: null }]);
    expect(await filas("select telefono from contactos where empresa_id = $1", [e])).toEqual([{ telefono: "+56 9 1234 5678" }]);
  });

  it("ser contacto no abre una empresa que ya tiene personas o datos: queda aparte, con aviso", async () => {
    const duena = await usuario("duena@x.cl");
    const conPersonas = await empresa("contador@x.cl", `insert into miembros_empresa values ('$E', '${duena}', 'dueno')`);
    const conDatos = await empresa("asesora@x.cl", "insert into dep_mapas (empresa_id, nombre, cuestionario, consentimiento_version) values ('$E', 'Privado', 1, 'v1')");
    for (const [correo, e] of [["contador@x.cl", conPersonas], ["asesora@x.cl", conDatos]]) {
      const u = await usuario(correo);
      const a = await activar(await registro(correo), u);
      expect(a.nueva).toBe(true);
      expect(a.empresa_id).not.toBe(e);
      expect(await como(u, `select * from empresas where id = '${e}'`)).toHaveLength(0);
      expect((await filas<{ detalle: string }>("select detalle from erp_tareas where empresa_id = $1", [a.empresa_id]))[0].detalle).toContain("ya figura en otra empresa");
    }
  });

  it("quien ya es de una empresa no gana acceso a un servicio que la empresa ya usa ni reactiva uno pausado", async () => {
    const u = await usuario("editor@x.cl");
    const e = await empresa(null, `
      insert into miembros_empresa values ('$E', '${u}', 'editor');
      insert into srv_servicios_empresa (empresa_id, servicio, estado) values ('$E', 'solvencia', 'activo'), ('$E', 'mapa', 'pausado');`);
    const a = await activar(await registro("editor@x.cl", "solvencia"), u);
    expect(a).toEqual({ empresa_id: e, item_id: null, nueva: false });
    expect((await activar(await registro("editor@x.cl", "mapa"), u)).item_id).toBeNull();
    expect(await filas("select servicio, rol from srv_accesos where user_id = $1", [u])).toEqual([{ servicio: "capital", rol: "editor" }]);
    expect(await filas("select estado from srv_servicios_empresa where empresa_id = $1 and servicio = 'mapa'", [e])).toEqual([{ estado: "pausado" }]);
  });
});

describe("solo el servidor", () => {
  it("ni visitantes ni cuentas leen registros o llaman a las funciones", async () => {
    const u = await usuario("curiosa@x.cl");
    const reg = await registro("curiosa@x.cl");
    for (const rol of ["anon", "authenticated"])
      for (const sql of ["select * from srv_registros", "select * from srv_envios", "select srv_puede_enviar('a@b.cl')", `select * from srv_activar_registro('${reg}', '${u}')`])
        await expect(como(u, sql, rol)).rejects.toThrow("permission denied");
  });
  it("pone tope a los correos y borra lo que nadie confirmó en 30 días", async () => {
    const viejo = await registro("vieja@x.cl");
    await db.query("update srv_registros set created_at = now() - interval '31 days' where id = $1", [viejo]);
    const puede = async (c: string) => (await como<{ p: boolean }>(null, `select srv_puede_enviar('${c}') p`, "service_role"))[0].p;
    expect([await puede("a@x.cl"), await puede("A@x.cl"), await puede("a@x.cl"), await puede("a@x.cl"), await puede("a@x.cl")]).toEqual([true, true, true, true, false]);
    expect(await puede("b@x.cl")).toBe(true);
    expect(await filas("select 1 from srv_registros where id = $1", [viejo])).toHaveLength(0);
    await db.exec("insert into srv_envios (correo) select 'x' || i from generate_series(1, 100) i");
    expect(await puede("c@x.cl")).toBe(false);
  });
});
