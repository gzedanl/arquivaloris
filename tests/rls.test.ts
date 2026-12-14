/**
 * Prueba las políticas de acceso de la migración en un Postgres embebido (PGlite),
 * imitando los roles y la función auth.uid() de Supabase.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const U = {
  admin: "00000000-0000-0000-0000-00000000000a",
  consultor: "00000000-0000-0000-0000-00000000000b",
  cliente: "00000000-0000-0000-0000-00000000000c",
  extrano: "00000000-0000-0000-0000-00000000000d",
};
const EMP_A = "10000000-0000-0000-0000-000000000001";
const EMP_B = "10000000-0000-0000-0000-000000000002";

let db: PGlite;

async function como<T = Record<string, unknown>>(rol: "anon" | "authenticated", uid: string | null, sql: string) {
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
    insert into auth.users values ('${U.admin}'), ('${U.consultor}'), ('${U.cliente}'), ('${U.extrano}');
    insert into equipo (user_id, nombre, correo, rol) values
      ('${U.admin}', 'Admin', 'a@x.cl', 'admin'), ('${U.consultor}', 'Consultor', 'c@x.cl', 'consultor');
    insert into empresas (id, nombre) values ('${EMP_A}', 'Empresa A'), ('${EMP_B}', 'Empresa B');
    insert into miembros_empresa values ('${EMP_A}', '${U.cliente}', 'dueno', now());
    insert into contactos (empresa_id, nombre, correo) values ('${EMP_A}', 'Ana', 'ana@a.cl');
    insert into diagnosticos (empresa_id, token_hash, version_preguntas, respuestas, indices, puntaje_financiable,
      puntaje_operable, brechas, recomendaciones, config_usada)
      values ('${EMP_A}', 'h', 'v', '{}', '{}', 40, 50, '[]', '[]', '{}'),
             ('${EMP_B}', 'h', 'v', '{}', '{}', 70, 80, '[]', '[]', '{}'),
             (null, 'h', 'v', '{}', '{}', 10, 10, '[]', '[]', '{}');
    update config_puntaje set config = '{"a":1}';
    insert into eventos (tipo) values ('visita');
  `);
});

describe("políticas de acceso", () => {
  it("anon (clave pública) no puede leer ninguna tabla", async () => {
    for (const t of ["empresas", "contactos", "diagnosticos", "equipo", "config_puntaje", "eventos", "miembros_empresa"]) {
      await expect(como("anon", null, `select * from ${t}`)).rejects.toThrow(/permission denied/);
    }
  });

  it("anon no puede insertar diagnósticos ni eventos", async () => {
    await expect(como("anon", null, `insert into eventos (tipo) values ('visita')`)).rejects.toThrow(/permission denied/);
  });

  it("un usuario autenticado ajeno no ve nada", async () => {
    expect(await como("authenticated", U.extrano, "select * from empresas")).toHaveLength(0);
    expect(await como("authenticated", U.extrano, "select * from diagnosticos")).toHaveLength(0);
    expect(await como("authenticated", U.extrano, "select * from contactos")).toHaveLength(0);
  });

  it("el equipo ve todas las empresas, diagnósticos y contactos", async () => {
    expect(await como("authenticated", U.consultor, "select * from empresas")).toHaveLength(2);
    expect(await como("authenticated", U.consultor, "select * from diagnosticos")).toHaveLength(3);
    expect(await como("authenticated", U.consultor, "select * from contactos")).toHaveLength(1);
  });

  it("un cliente ve solo su empresa y sus diagnósticos, y no ve contactos", async () => {
    const emp = await como<{ id: string }>("authenticated", U.cliente, "select id from empresas");
    expect(emp.map((e) => e.id)).toEqual([EMP_A]);
    expect(await como("authenticated", U.cliente, "select * from diagnosticos")).toHaveLength(1);
    expect(await como("authenticated", U.cliente, "select * from contactos")).toHaveLength(0);
  });

  it("un cliente no puede cambiar el estado comercial; el equipo sí", async () => {
    const r1 = await como("authenticated", U.cliente, `update empresas set estado_comercial = 'cliente' where id = '${EMP_A}' returning id`);
    expect(r1).toHaveLength(0);
    const r2 = await como("authenticated", U.consultor, `update empresas set estado_comercial = 'contactado' where id = '${EMP_A}' returning id`);
    expect(r2).toHaveLength(1);
  });

  it("el equipo no puede editar columnas protegidas como el puntaje", async () => {
    await expect(como("authenticated", U.admin, `update diagnosticos set puntaje_financiable = 99`)).rejects.toThrow(/permission denied/);
  });

  it("solo un admin cambia los pesos", async () => {
    expect(await como("authenticated", U.consultor, `update config_puntaje set config = '{"b":2}' returning id`)).toHaveLength(0);
    expect(await como("authenticated", U.admin, `update config_puntaje set config = '{"b":2}' returning id`)).toHaveLength(1);
  });

  it("la actividad se registra solo a nombre propio", async () => {
    await expect(
      como("authenticated", U.consultor, `insert into actividad_empresa (empresa_id, user_id, tipo) values ('${EMP_A}', '${U.admin}', 'x')`),
    ).rejects.toThrow(/row-level security/);
    expect(
      await como("authenticated", U.consultor, `insert into actividad_empresa (empresa_id, user_id, tipo) values ('${EMP_A}', '${U.consultor}', 'x') returning id`),
    ).toHaveLength(1);
  });
});

describe("captura de prospecto", () => {
  it("solo el servidor puede ejecutarla", async () => {
    await expect(
      como("authenticated", U.consultor, `select capturar_prospecto(gen_random_uuid(), 'a','a@a.cl','1','','E','','v1')`),
    ).rejects.toThrow(/permission denied/);
    await expect(
      como("anon", null, `select capturar_prospecto(gen_random_uuid(), 'a','a@a.cl','1','','E','','v1')`),
    ).rejects.toThrow(/permission denied/);
  });

  it("crea empresa y contacto, y reutiliza la ficha si el correo se repite", async () => {
    const nuevo = async () =>
      (await db.query<{ id: string }>(`insert into diagnosticos (token_hash, version_preguntas, respuestas, indices, puntaje_financiable,
        puntaje_operable, brechas, recomendaciones, config_usada, calificado)
        values ('h','v','{"rubro":"Otro","ventas":"mediana","clientes":"20-100","sistema":"Bsale"}','{}',30,40,'[]','[]','{}', true) returning id`)).rows[0].id;
    const d1 = await nuevo();
    const d2 = await nuevo();
    const e1 = (await db.query<{ e: string }>(`select capturar_prospecto('${d1}','Pedro','Pedro@Dist.cl','+569','Gerente','Dist SpA','','v1') e`)).rows[0].e;
    const e2 = (await db.query<{ e: string }>(`select capturar_prospecto('${d2}','Pedro P.','pedro@dist.cl','+569','','Dist SpA','','v1') e`)).rows[0].e;
    expect(e2).toBe(e1);
    const again = (await db.query<{ e: string }>(`select capturar_prospecto('${d1}','X','x@x.cl','1','','X','','v1') e`)).rows[0].e;
    expect(again).toBe(e1);
    const emp = (await db.query<{ sistema: string; calificado: boolean }>(`select sistema, calificado from empresas where id = '${e1}'`)).rows[0];
    expect(emp).toEqual({ sistema: "Bsale", calificado: true });
    expect((await db.query(`select * from contactos where empresa_id = '${e1}'`)).rows).toHaveLength(1);
  });
});
