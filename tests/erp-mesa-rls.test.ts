/**
 * Mesa de trabajo: permisos, reglas de avance de etapas e historial, contra las migraciones reales en PGlite.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const ADM = "00000000-0000-0000-0000-0000000000a1";
const CON = "00000000-0000-0000-0000-0000000000a2";
const CLI = "00000000-0000-0000-0000-0000000000c1";
const A = "30000000-0000-0000-0000-00000000000a";
let db: PGlite;
let E: string;
let etapa0: string;

async function como<T = Record<string, unknown>>(uid: string | null, sql: string, rol: "anon" | "authenticated" = "authenticated") {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false); set role ${rol};`);
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec("reset role;");
  }
}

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
  `);
  const dir = path.join(import.meta.dirname, "..", "supabase", "migrations");
  for (const f of readdirSync(dir).sort()) {
    await db.exec(readFileSync(path.join(dir, f), "utf8").replace("create extension if not exists pgcrypto;", ""));
  }
  await db.exec(`
    insert into auth.users values ('${ADM}', 'a@x.cl'), ('${CON}', 'c@x.cl'), ('${CLI}', 'cli@a.cl');
    insert into equipo (user_id, nombre, correo, rol) values ('${ADM}', 'Admin', 'a@x.cl', 'admin'), ('${CON}', 'Consultor', 'c@x.cl', 'consultor');
    insert into empresas (id, nombre) values ('${A}', 'Empresa A');
    insert into miembros_empresa values ('${A}', '${CLI}', 'dueno', now());
  `);
  E = (await como<{ id: string }>(ADM, `insert into erp_encargos (empresa_id, nombre) values ('${A}', 'Levantamiento') returning id`))[0].id;
  etapa0 = (await como<{ id: string }>(CON, `insert into mesa_etapas (encargo_id, numero, nombre, estado) values ('${E}', 0, 'Formalización', 'en_curso') returning id`))[0].id;
  await como(CON, `insert into mesa_condiciones (etapa_id, encargo_id, texto) values ('${etapa0}', '${E}', 'Confidencialidad firmada'), ('${etapa0}', '${E}', 'Honorarios formalizados')`);
});

describe("Mesa de trabajo", () => {
  it("el cliente y un anónimo no ven ni escriben nada de la mesa", async () => {
    for (const t of ["mesa_etapas", "mesa_condiciones", "mesa_requerimientos", "mesa_cambios"]) {
      expect(await como(CLI, `select * from ${t}`)).toHaveLength(0);
      await expect(como(null, `select * from ${t}`, "anon")).rejects.toThrow(/permission denied/);
    }
    await expect(
      como(CLI, `insert into mesa_requerimientos (encargo_id, codigo, categoria, descripcion) values ('${E}', 'FIN-001', 'contable_financiera', 'Balance')`),
    ).rejects.toThrow(/row-level security/);
  });

  it("una etapa con condiciones pendientes no se cierra, y solo un administrador la cierra", async () => {
    await expect(como(ADM, `update mesa_etapas set estado = 'cerrada' where id = '${etapa0}'`)).rejects.toThrow(/condiciones pendientes/);
    await como(CON, `update mesa_condiciones set cumplida_at = now() where etapa_id = '${etapa0}'`);
    const [c] = await como<{ cumplida_por: string }>(CON, `select cumplida_por from mesa_condiciones where etapa_id = '${etapa0}' limit 1`);
    expect(c.cumplida_por).toBe(CON);
    await expect(como(CON, `update mesa_etapas set estado = 'cerrada' where id = '${etapa0}'`)).rejects.toThrow(/Solo un administrador/);
    const [e] = await como<{ cerrada_por: string; cerrada_at: string }>(ADM, `update mesa_etapas set estado = 'cerrada' where id = '${etapa0}' returning cerrada_por, cerrada_at`);
    expect(e.cerrada_por).toBe(ADM);
    expect(e.cerrada_at).toBeTruthy();
  });

  it("las condiciones de una etapa cerrada no cambian hasta reabrirla", async () => {
    await expect(como(CON, `update mesa_condiciones set cumplida_at = null where etapa_id = '${etapa0}'`)).rejects.toThrow(/cerrada/);
    await expect(como(CON, `insert into mesa_condiciones (etapa_id, encargo_id, texto) values ('${etapa0}', '${E}', 'Otra')`)).rejects.toThrow(/cerrada/);
    await expect(como(CON, `update mesa_etapas set estado = 'en_curso' where id = '${etapa0}'`)).rejects.toThrow(/Solo un administrador/);
    const [e] = await como<{ cerrada_at: string | null }>(ADM, `update mesa_etapas set estado = 'en_curso' where id = '${etapa0}' returning cerrada_at`);
    expect(e.cerrada_at).toBeNull();
  });

  it("un requerimiento validado necesita enlace y analista; los códigos no se repiten", async () => {
    await como(CON, `insert into mesa_requerimientos (encargo_id, codigo, categoria, descripcion) values ('${E}', 'FIN-001', 'contable_financiera', 'Balance 2025')`);
    await expect(
      como(CON, `insert into mesa_requerimientos (encargo_id, codigo, categoria, descripcion) values ('${E}', 'FIN-001', 'contable_financiera', 'Otro')`),
    ).rejects.toThrow(/duplicate key/);
    await expect(como(CON, `update mesa_requerimientos set estado = 'validado' where codigo = 'FIN-001'`)).rejects.toThrow(/check constraint/);
    await expect(como(CON, `update mesa_requerimientos set enlace = 'http://inseguro.cl/x' where codigo = 'FIN-001'`)).rejects.toThrow(/check constraint/);
    const r = await como(
      CON,
      `update mesa_requerimientos set estado = 'validado', enlace = 'https://drive.google.com/x', analista_id = '${CON}' where codigo = 'FIN-001' returning id`,
    );
    expect(r).toHaveLength(1);
  });

  it("cada cambio queda en el historial con quién lo hizo, y nadie puede editarlo", async () => {
    const cambios = await como<{ campo: string; antes: string | null; despues: string | null; user_id: string }>(
      CON,
      `select c.campo, c.antes, c.despues, c.user_id from mesa_cambios c join mesa_requerimientos r on r.id = c.fila_id where r.codigo = 'FIN-001' order by c.id`,
    );
    expect(cambios.map((c) => c.campo)).toEqual(expect.arrayContaining(["creado", "estado", "enlace", "analista_id"]));
    expect(cambios.find((c) => c.campo === "estado")).toMatchObject({ antes: "pendiente_solicitar", despues: "validado", user_id: CON });
    const etapa = await como<{ campo: string }>(ADM, `select campo from mesa_cambios where fila_id = '${etapa0}' order by id`);
    expect(etapa.map((c) => c.campo)).toEqual(["creado", "estado", "cerrada_at", "estado", "cerrada_at"]);
    await expect(como(ADM, `update mesa_cambios set despues = 'x'`)).rejects.toThrow(/permission denied/);
    await expect(como(ADM, `delete from mesa_cambios`)).rejects.toThrow(/permission denied/);
    await expect(como(ADM, `insert into mesa_cambios (encargo_id, tabla, fila_id, campo) values ('${E}', 'x', '${E}', 'y')`)).rejects.toThrow(/permission denied/);
  });

  it("un consultor archiva pero no borra requerimientos; un administrador sí puede", async () => {
    expect(await como(CON, `update mesa_requerimientos set archivado = true where codigo = 'FIN-001' returning id`)).toHaveLength(1);
    expect(await como(CON, `delete from mesa_requerimientos where codigo = 'FIN-001' returning id`)).toHaveLength(0);
    expect(await como(ADM, `delete from mesa_requerimientos where codigo = 'FIN-001' returning id`)).toHaveLength(1);
    const [b] = await como<{ n: number }>(ADM, `select count(*)::int n from mesa_cambios where campo = 'borrado' and tabla = 'mesa_requerimientos'`);
    expect(b.n).toBe(1);
  });

  it("borrar el encargo se lleva la mesa y su historial", async () => {
    await db.exec(`delete from erp_encargos where id = '${E}'`);
    const [n] = (await db.query<{ n: number }>(`select (select count(*) from mesa_etapas) + (select count(*) from mesa_cambios) n`)).rows;
    expect(Number(n.n)).toBe(0);
  });
});
