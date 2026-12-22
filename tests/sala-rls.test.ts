/**
 * Políticas de acceso de la Sala de inversionistas, probadas contra las migraciones reales en un
 * Postgres embebido (PGlite) que imita los roles y auth.uid() de Supabase.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const U = {
  equipo: "00000000-0000-0000-0000-0000000000a1",
  dueno: "00000000-0000-0000-0000-0000000000a2",
  editor: "00000000-0000-0000-0000-0000000000a3",
  lector: "00000000-0000-0000-0000-0000000000a4",
  inv1: "00000000-0000-0000-0000-0000000000b1",
  inv2: "00000000-0000-0000-0000-0000000000b2",
  dueno2: "00000000-0000-0000-0000-0000000000a5",
  extrano: "00000000-0000-0000-0000-0000000000ff",
};
const EMP = "10000000-0000-0000-0000-000000000001";
const EMP2 = "10000000-0000-0000-0000-000000000002";
const SALA = "20000000-0000-0000-0000-000000000001";
const SALA2 = "20000000-0000-0000-0000-000000000002";
const CARP_FIN = "30000000-0000-0000-0000-000000000001";
const CARP_LEGAL = "30000000-0000-0000-0000-000000000002";
const CARP_CONS = "30000000-0000-0000-0000-000000000003";
const CARP_S2 = "30000000-0000-0000-0000-000000000009";
const DOC_PUB = "40000000-0000-0000-0000-000000000001"; // publicado, carpeta financiero
const DOC_PRIV = "40000000-0000-0000-0000-000000000002"; // no publicado
const DOC_LEGAL = "40000000-0000-0000-0000-000000000003"; // publicado, carpeta legal
const DOC_VAL = "40000000-0000-0000-0000-000000000004"; // informe de valorización (consultora)
const INV1 = "50000000-0000-0000-0000-000000000001";
const INV2 = "50000000-0000-0000-0000-000000000002";

let db: PGlite;

async function como<T = Record<string, unknown>>(uid: string | null, sql: string, rol: "anon" | "authenticated" = "authenticated") {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false); set role ${rol};`);
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
  }
}
const n = async (uid: string | null, sql: string) => (await como(uid, sql)).length;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
    grant usage on schema auth to anon, authenticated;
    grant usage on schema public to anon, authenticated;
  `);
  const dir = path.join(import.meta.dirname, "..", "supabase", "migrations");
  for (const f of readdirSync(dir).sort()) {
    await db.exec(readFileSync(path.join(dir, f), "utf8").replace("create extension if not exists pgcrypto;", ""));
  }
  await db.exec(`
    insert into auth.users (id) select unnest(array['${Object.values(U).join("','")}'])::uuid;
    insert into equipo (user_id, nombre, correo, rol) values ('${U.equipo}', 'Equipo', 'e@x.cl', 'admin');
    insert into empresas (id, nombre) values ('${EMP}', 'Cliente SpA'), ('${EMP2}', 'Otra SpA');
    insert into miembros_empresa (empresa_id, user_id, rol) values
      ('${EMP}', '${U.dueno}', 'dueno'), ('${EMP}', '${U.editor}', 'editor'), ('${EMP}', '${U.lector}', 'lector'),
      ('${EMP2}', '${U.dueno2}', 'dueno');
    insert into salas (id, empresa_id, nombre, nda_version, estado, meta_monto) values
      ('${SALA}', '${EMP}', 'Serie A', 'nda-v1', 'abierta', 1000),
      ('${SALA2}', '${EMP2}', 'Otra ronda', 'nda-v1', 'abierta', 500);
    insert into srv_accesos (empresa_id, user_id, servicio, rol) select empresa_id, user_id, 'sala', rol from miembros_empresa;
    insert into sala_carpetas (id, sala_id, nombre, de_consultora) values
      ('${CARP_FIN}', '${SALA}', 'Financiero', false), ('${CARP_LEGAL}', '${SALA}', 'Legal', false),
      ('${CARP_CONS}', '${SALA}', 'Arquivaloris', true), ('${CARP_S2}', '${SALA2}', 'Financiero', false);
    insert into sala_documentos (id, sala_id, carpeta_id, nombre, visible_inversionistas, tipo_fijo) values
      ('${DOC_PUB}', '${SALA}', '${CARP_FIN}', 'EEFF 2025', true, null),
      ('${DOC_PRIV}', '${SALA}', '${CARP_FIN}', 'Borrador', false, null),
      ('${DOC_LEGAL}', '${SALA}', '${CARP_LEGAL}', 'Estatutos', true, null),
      ('${DOC_VAL}', '${SALA}', '${CARP_CONS}', 'Informe de Valorización', true, 'valorizacion');
    insert into sala_versiones (documento_id, sala_id, ruta, nombre_archivo, tipo_mime, bytes) values
      ('${DOC_PUB}', '${SALA}', '${SALA}/${DOC_PUB}/a.pdf', 'a.pdf', 'application/pdf', 10),
      ('${DOC_PUB}', '${SALA}', '${SALA}/${DOC_PUB}/b.pdf', 'b.pdf', 'application/pdf', 10),
      ('${DOC_PRIV}', '${SALA}', '${SALA}/${DOC_PRIV}/c.pdf', 'c.pdf', 'application/pdf', 10),
      ('${DOC_LEGAL}', '${SALA}', '${SALA}/${DOC_LEGAL}/d.pdf', 'd.pdf', 'application/pdf', 10);
    insert into sala_checklist (sala_id, pilar, tema, titulo) values ('${SALA}', 'caja', 'financiero', 'Flujo 13 semanas');
    -- inv1: activo, acuerdo aceptado, solo carpeta financiero. inv2: activo, sin acuerdo.
    insert into sala_inversionistas (id, sala_id, nombre, correo, user_id, acceso_activo, carpetas_permitidas,
      nda_version, nda_aceptado_at, monto_comprometido) values
      ('${INV1}', '${SALA}', 'Inv Uno', 'uno@fondo.cl', '${U.inv1}', true, array['${CARP_FIN}']::uuid[], 'nda-v1', now(), 300),
      ('${INV2}', '${SALA}', 'Inv Dos', 'dos@fondo.cl', '${U.inv2}', true, null, null, null, 200);
    insert into sala_preguntas (sala_id, inversionista_id, texto) values ('${SALA}', '${INV2}', '¿Cuál es el EBITDA?');
  `);
});

describe("sala: anon y extraños", () => {
  it("la clave pública no lee ninguna tabla de la sala", async () => {
    for (const t of ["salas", "sala_carpetas", "sala_documentos", "sala_versiones", "sala_checklist", "sala_inversionistas",
      "sala_preguntas", "sala_vistas", "sala_registro"]) {
      await expect(como(null, `select * from ${t}`, "anon")).rejects.toThrow(/permission denied/);
    }
  });

  it("la clave pública no ejecuta las funciones de la sala", async () => {
    await expect(como(null, `select * from sala_mi_acceso('${SALA}')`, "anon")).rejects.toThrow(/permission denied/);
  });

  it("un usuario sin relación no ve nada", async () => {
    for (const t of ["salas", "sala_documentos", "sala_versiones", "sala_checklist", "sala_inversionistas", "sala_preguntas", "sala_registro"]) {
      expect(await n(U.extrano, `select * from ${t}`)).toBe(0);
    }
    expect(await n(U.extrano, `select * from sala_mi_acceso('${SALA}')`)).toBe(0);
  });

  it("el dueño de otra empresa no ve esta sala", async () => {
    expect(await n(U.dueno2, `select * from salas where id = '${SALA}'`)).toBe(0);
    expect(await n(U.dueno2, `select * from sala_inversionistas where sala_id = '${SALA}'`)).toBe(0);
    expect(await n(U.dueno2, `select * from sala_documentos where sala_id = '${SALA}'`)).toBe(0);
  });
});

describe("sala: equipo y miembros de la empresa", () => {
  it("el equipo ve todo", async () => {
    expect(await n(U.equipo, "select * from salas")).toBe(2);
    expect(await n(U.equipo, `select * from sala_versiones where sala_id = '${SALA}'`)).toBe(4);
    expect(await n(U.equipo, "select * from sala_inversionistas")).toBe(2);
  });

  it("todos los miembros ven documentos y checklist; solo el dueño ve la ronda y el registro", async () => {
    for (const u of [U.dueno, U.editor, U.lector]) {
      expect(await n(u, "select * from sala_documentos")).toBe(4);
      expect(await n(u, "select * from sala_checklist")).toBe(1);
    }
    expect(await n(U.dueno, "select * from sala_inversionistas")).toBe(2);
    expect(await n(U.dueno, "select * from sala_registro")).toBeGreaterThan(0);
    for (const u of [U.editor, U.lector]) {
      expect(await n(u, "select * from sala_inversionistas")).toBe(0);
      expect(await n(u, "select * from sala_registro")).toBe(0);
      expect(await n(u, "select * from sala_vistas")).toBe(0);
    }
  });

  it("el lector no sube documentos ni cambia el checklist", async () => {
    await expect(
      como(U.lector, `insert into sala_documentos (sala_id, carpeta_id, nombre) values ('${SALA}', '${CARP_FIN}', 'x')`),
    ).rejects.toThrow(/row-level security/);
    expect(await n(U.lector, `update sala_checklist set estado = 'en_proceso' returning id`)).toBe(0);
  });

  it("el editor sube a carpetas del cliente pero no a la de la consultora ni publica", async () => {
    expect(await n(U.editor, `insert into sala_documentos (sala_id, carpeta_id, nombre) values ('${SALA}', '${CARP_FIN}', 'Balance') returning id`)).toBe(1);
    await expect(
      como(U.editor, `insert into sala_documentos (sala_id, carpeta_id, nombre) values ('${SALA}', '${CARP_CONS}', 'x')`),
    ).rejects.toThrow(/solo la consultora/);
    await expect(
      como(U.editor, `insert into sala_documentos (sala_id, carpeta_id, nombre, visible_inversionistas) values ('${SALA}', '${CARP_FIN}', 'x', true)`),
    ).rejects.toThrow(/solo la consultora/);
    await expect(como(U.editor, `update sala_documentos set visible_inversionistas = true where id = '${DOC_PRIV}'`)).rejects.toThrow(/solo la consultora/);
    await expect(
      como(U.editor, `insert into sala_versiones (documento_id, sala_id, ruta, nombre_archivo, tipo_mime, bytes)
        values ('${DOC_VAL}', '${SALA}', '${SALA}/${DOC_VAL}/z.pdf', 'z.pdf', 'application/pdf', 5)`),
    ).rejects.toThrow(/solo la consultora/);
  });

  it("el editor no puede crear documentos en carpetas de otra sala", async () => {
    await expect(
      como(U.editor, `insert into sala_documentos (sala_id, carpeta_id, nombre) values ('${SALA}', '${CARP_S2}', 'x')`),
    ).rejects.toThrow(/no pertenece/);
    await expect(
      como(U.editor, `insert into sala_documentos (sala_id, carpeta_id, nombre) values ('${SALA2}', '${CARP_S2}', 'x')`),
    ).rejects.toThrow(/row-level security/);
  });

  it("las versiones se numeran solas y la ruta debe ser de su documento", async () => {
    const r = await como<{ numero: number }>(U.editor, `insert into sala_versiones (documento_id, sala_id, ruta, nombre_archivo, tipo_mime, bytes)
      values ('${DOC_PUB}', '${SALA2}', '${SALA}/${DOC_PUB}/e.pdf', 'e.pdf', 'application/pdf', 5) returning numero, sala_id`);
    expect(r[0]).toEqual({ numero: 3, sala_id: SALA });
    await expect(
      como(U.editor, `insert into sala_versiones (documento_id, sala_id, ruta, nombre_archivo, tipo_mime, bytes)
        values ('${DOC_PUB}', '${SALA}', '${SALA2}/otro/e.pdf', 'e.pdf', 'application/pdf', 5)`),
    ).rejects.toThrow(/ruta/);
  });

  it("el cliente entrega, pero solo la consultora aprueba", async () => {
    expect(await n(U.editor, `update sala_checklist set estado = 'entregado' returning id`)).toBe(1);
    await expect(como(U.editor, `update sala_checklist set estado = 'aprobado'`)).rejects.toThrow(/solo la consultora/);
    expect(await n(U.equipo, `update sala_checklist set estado = 'aprobado' returning id`)).toBe(1);
    await expect(como(U.dueno, `update sala_checklist set estado = 'pendiente'`)).rejects.toThrow(/reabrir/);
  });

  it("solo el equipo crea salas, cambia su estado y registra inversionistas", async () => {
    await expect(
      como(U.dueno, `insert into salas (empresa_id, nombre, nda_version) values ('${EMP}', 'x', 'v')`),
    ).rejects.toThrow(/row-level security/);
    expect(await n(U.dueno, `update salas set estado = 'cerrada' returning id`)).toBe(0);
    expect(await n(U.dueno, `update sala_inversionistas set monto_cerrado = 1 returning id`)).toBe(0);
    await expect(
      como(U.dueno, `insert into sala_inversionistas (sala_id, nombre, correo) values ('${SALA}', 'x', 'x@x.cl')`),
    ).rejects.toThrow(/row-level security/);
  });

  it("nadie con sesión escribe el registro ni las vistas, ni borra filas", async () => {
    await expect(como(U.equipo, `insert into sala_registro (sala_id, tipo) values ('${SALA}', 'x')`)).rejects.toThrow(/permission denied/);
    await expect(como(U.equipo, `delete from sala_registro`)).rejects.toThrow(/permission denied/);
    await expect(como(U.equipo, `update sala_registro set tipo = 'x'`)).rejects.toThrow(/permission denied/);
    await expect(
      como(U.inv1, `insert into sala_vistas (sala_id, documento_id, version_id, user_id, tipo) select '${SALA}', '${DOC_PUB}', id, '${U.inv1}', 'vista' from sala_versiones limit 1`),
    ).rejects.toThrow(/permission denied/);
    await expect(como(U.equipo, `delete from sala_documentos`)).rejects.toThrow(/permission denied/);
  });

  it("los cambios de la ronda quedan en el registro", async () => {
    await como(U.equipo, `update sala_inversionistas set etapa = 'oferta', monto_comprometido = 350 where id = '${INV1}'`);
    const r = await como<{ detalle: { cambios: Record<string, { de: unknown; a: unknown }> } }>(
      U.equipo, `select detalle from sala_registro where tipo = 'sala_inversionistas.cambio' order by id desc limit 1`);
    expect(r[0].detalle.cambios.etapa).toEqual({ de: "contactado", a: "oferta" });
    expect(r[0].detalle.cambios.monto_comprometido).toEqual({ de: 300, a: 350 });
  });
});

describe("sala: inversionistas", () => {
  it("no leen la sala, la ronda, el checklist ni el registro", async () => {
    for (const u of [U.inv1, U.inv2]) {
      expect(await n(u, "select * from salas")).toBe(0);
      expect(await n(u, "select * from sala_inversionistas")).toBe(0);
      expect(await n(u, "select * from sala_checklist")).toBe(0);
      expect(await n(u, "select * from sala_registro")).toBe(0);
      expect(await n(u, "select * from sala_vistas")).toBe(0);
    }
  });

  it("ven sus propios datos de acceso, sin montos ni fee", async () => {
    const r = await como<Record<string, unknown>>(U.inv2, `select * from sala_mi_acceso('${SALA}')`);
    expect(r).toHaveLength(1);
    expect(r[0].nda_aceptado).toBe(false);
    expect(Object.keys(r[0])).not.toContain("monto_comprometido");
  });

  it("sin acuerdo de confidencialidad no ven documentos ni carpetas", async () => {
    expect(await n(U.inv2, "select * from sala_documentos")).toBe(0);
    expect(await n(U.inv2, "select * from sala_versiones")).toBe(0);
    expect(await n(U.inv2, "select * from sala_carpetas")).toBe(0);
  });

  it("con acuerdo ven solo lo publicado de sus carpetas, y solo la versión vigente", async () => {
    const docs = await como<{ id: string }>(U.inv1, "select id from sala_documentos");
    expect(docs.map((d) => d.id)).toEqual([DOC_PUB]);
    const vers = await como<{ numero: number }>(U.inv1, "select numero from sala_versiones");
    expect(vers.map((v) => v.numero)).toEqual([3]);
    expect((await como<{ id: string }>(U.inv1, "select id from sala_carpetas")).map((c) => c.id)).toEqual([CARP_FIN]);
  });

  it("pierden el acceso al desactivarlo, al cerrar la sala o al cambiar la versión del acuerdo", async () => {
    await db.exec(`update sala_inversionistas set acceso_activo = false where id = '${INV1}'`);
    expect(await n(U.inv1, "select * from sala_documentos")).toBe(0);
    await db.exec(`update sala_inversionistas set acceso_activo = true where id = '${INV1}'`);
    await db.exec(`update salas set estado = 'cerrada' where id = '${SALA}'`);
    expect(await n(U.inv1, "select * from sala_documentos")).toBe(0);
    expect(await n(U.inv1, `select * from sala_mi_acceso('${SALA}')`)).toBe(0);
    await db.exec(`update salas set estado = 'abierta', nda_version = 'nda-v2' where id = '${SALA}'`);
    expect(await n(U.inv1, "select * from sala_documentos")).toBe(0);
    await db.exec(`update salas set nda_version = 'nda-v1' where id = '${SALA}'`);
    expect(await n(U.inv1, "select * from sala_documentos")).toBe(1);
  });

  it("solo el servidor registra la aceptación del acuerdo, y solo para la versión vigente", async () => {
    await expect(como(U.inv2, `select sala_aceptar_nda('${SALA}', '${U.inv2}', 'nda-v1', 'Dos', '1.1.1.1')`)).rejects.toThrow(/permission denied/);
    expect((await db.query<{ r: boolean }>(`select sala_aceptar_nda('${SALA}', '${U.inv2}', 'nda-v0', 'Dos', 'ip') r`)).rows[0].r).toBe(false);
    expect((await db.query<{ r: boolean }>(`select sala_aceptar_nda('${SALA}', '${U.extrano}', 'nda-v1', 'X', 'ip') r`)).rows[0].r).toBe(false);
    expect((await db.query<{ r: boolean }>(`select sala_aceptar_nda('${SALA}', '${U.inv2}', 'nda-v1', 'Dos', 'ip') r`)).rows[0].r).toBe(true);
    // inv2 no tiene carpetas restringidas: ve los tres documentos publicados (incluido el Informe de Valorización)
    expect(await n(U.inv2, "select * from sala_documentos")).toBe(3);
    expect(await n(U.inv2, `select * from sala_documentos where id = '${DOC_PRIV}'`)).toBe(0);
  });

  it("no pueden escribir documentos, versiones ni cambiar su propio acceso", async () => {
    await expect(
      como(U.inv1, `insert into sala_documentos (sala_id, carpeta_id, nombre) values ('${SALA}', '${CARP_FIN}', 'x')`),
    ).rejects.toThrow(/row-level security/);
    expect(await n(U.inv1, `update sala_inversionistas set puede_descargar = true returning id`)).toBe(0);
    expect(await n(U.inv1, `update sala_documentos set nombre = 'x' returning id`)).toBe(0);
  });

  it("preguntan solo a su nombre y no pueden autorresponderse", async () => {
    const r = await como<{ respuesta: string | null; compartida: boolean }>(
      U.inv1, `insert into sala_preguntas (sala_id, inversionista_id, texto, respuesta, compartida)
        values ('${SALA}', '${INV1}', '¿Deuda?', 'ninguna', true) returning respuesta, compartida`);
    expect(r[0]).toEqual({ respuesta: null, compartida: false });
    await expect(
      como(U.inv1, `insert into sala_preguntas (sala_id, inversionista_id, texto) values ('${SALA}', '${INV2}', 'suplantación')`),
    ).rejects.toThrow(/row-level security/);
    expect(await n(U.inv1, `update sala_preguntas set respuesta = 'x' returning id`)).toBe(0);
  });

  it("ven sus preguntas y las respuestas compartidas, no las preguntas privadas de otros", async () => {
    expect(await n(U.inv1, "select * from sala_preguntas")).toBe(1);
    await como(U.equipo, `update sala_preguntas set respuesta = 'EBITDA 12%', compartida = true where inversionista_id = '${INV2}'`);
    const vis = await como<{ texto: string }>(U.inv1, "select texto from sala_preguntas order by created_at");
    expect(vis.map((v) => v.texto)).toEqual(["¿Cuál es el EBITDA?", "¿Deuda?"]);
    const resp = await como<{ respondida_por: string }>(U.equipo, `select respondida_por from sala_preguntas where inversionista_id = '${INV2}'`);
    expect(resp[0].respondida_por).toBe(U.equipo);
  });

  it("un inversionista de una sala no ve otra sala de la misma persona", async () => {
    expect(await n(U.inv1, `select * from sala_mi_acceso('${SALA2}')`)).toBe(0);
  });
});

describe("sala: tipo startup y términos de la ronda", () => {
  it("el equipo crea una sala startup y define los términos; el tipo no se cambia después", async () => {
    const r = await como<{ tipo: string }>(
      U.equipo,
      `insert into salas (empresa_id, nombre, nda_version, tipo) values ('${EMP2}', 'Pre-semilla', 'nda-v1', 'startup') returning tipo`,
    );
    expect(r[0].tipo).toBe("startup");
    expect(
      await n(
        U.equipo,
        `update salas set instrumento = 'safe', tope_valorizacion = 2000000, descuento_pct = 20, ticket_minimo = 10000,
           fee_minimo = 5000 where id = '${SALA}' returning id`,
      ),
    ).toBe(1);
    await expect(como(U.equipo, `update salas set tipo = 'startup' where id = '${SALA}'`)).rejects.toThrow(/permission denied/);
    await expect(como(U.equipo, `update salas set instrumento = 'bono' where id = '${SALA}'`)).rejects.toThrow(/check constraint/);
  });

  it("el dueño de la empresa no cambia los términos ni el fee mínimo", async () => {
    expect(await n(U.dueno, `update salas set fee_minimo = 0, instrumento = 'acciones' where id = '${SALA}' returning id`)).toBe(0);
  });

  it("el inversionista con acuerdo ve los términos, pero no la meta ni el fee", async () => {
    const t = await como(U.inv1, `select * from sala_terminos('${SALA}')`);
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ instrumento: "safe", descuento_pct: "20.00" });
    expect(Object.keys(t[0])).not.toEqual(expect.arrayContaining(["meta_monto"]));
    expect(Object.keys(t[0]).some((k) => k.startsWith("fee"))).toBe(false);
    expect(Object.keys(t[0]).some((k) => k.startsWith("meta"))).toBe(false);
  });

  it("sin acuerdo, sin relación o sin sesión no se ven los términos", async () => {
    // Una prueba anterior registra la aceptación de inv2: aquí la quitamos.
    await db.exec(`update sala_inversionistas set nda_aceptado_at = null, nda_version = null where id = '${INV2}'`);
    expect(await n(U.inv2, `select * from sala_terminos('${SALA}')`)).toBe(0);
    expect(await n(U.extrano, `select * from sala_terminos('${SALA}')`)).toBe(0);
    expect(await n(U.inv1, `select * from sala_terminos('${SALA2}')`)).toBe(0);
    await expect(como(null, `select * from sala_terminos('${SALA}')`, "anon")).rejects.toThrow(/permission denied/);
  });
});

describe("sala: eliminar", () => {
  it("solo el equipo elimina salas, y solo escribiendo el nombre exacto", async () => {
    await expect(como(U.dueno, `select * from sala_eliminar('${SALA}', 'Serie A')`)).rejects.toThrow(/solo la consultora/);
    await expect(como(U.inv1, `select * from sala_eliminar('${SALA}', 'Serie A')`)).rejects.toThrow(/solo la consultora/);
    await expect(como(null, `select * from sala_eliminar('${SALA}', 'Serie A')`, "anon")).rejects.toThrow(/permission denied/);
    await expect(como(U.equipo, `select * from sala_eliminar('${SALA}', 'serie a')`)).rejects.toThrow(/confirmación no coincide/);
    expect(await n(U.equipo, `select id from salas where id = '${SALA}'`)).toBe(1);
  });

  it("borra la sala con todo lo suyo, devuelve las rutas de archivos y no toca otras salas ni la empresa", async () => {
    await db.exec(`
      insert into erp_encargos (empresa_id, sala_id, nombre) values ('${EMP}', '${SALA}', 'Levantamiento');
      insert into sala_vistas (sala_id, documento_id, version_id, user_id, inversionista_id, tipo)
        select '${SALA}', '${DOC_PUB}', id, '${U.inv1}', '${INV1}', 'vista' from sala_versiones where documento_id = '${DOC_PUB}' limit 1;
      update sala_checklist set documento_id = '${DOC_PUB}' where sala_id = '${SALA}';
    `);
    const rutas = (await como<{ sala_eliminar: string }>(U.equipo, `select * from sala_eliminar('${SALA}', '  Serie A ')`)).map(
      (r) => r.sala_eliminar,
    );
    expect(rutas).toEqual(expect.arrayContaining([`${SALA}/${DOC_PUB}/a.pdf`, `${SALA}/${DOC_LEGAL}/d.pdf`]));
    expect(rutas.length).toBeGreaterThanOrEqual(4);
    expect(rutas.every((r) => r.startsWith(`${SALA}/`))).toBe(true);
    for (const t of [
      "salas where id", "sala_carpetas where sala_id", "sala_documentos where sala_id", "sala_versiones where sala_id",
      "sala_checklist where sala_id", "sala_inversionistas where sala_id", "sala_preguntas where sala_id",
      "sala_vistas where sala_id", "sala_registro where sala_id",
    ]) {
      expect((await db.query(`select 1 from ${t} = '${SALA}'`)).rows, t).toHaveLength(0);
    }
    expect((await db.query(`select 1 from salas where id = '${SALA2}'`)).rows).toHaveLength(1);
    expect((await db.query(`select 1 from sala_carpetas where sala_id = '${SALA2}'`)).rows).toHaveLength(1);
    expect((await db.query(`select 1 from empresas where id = '${EMP}'`)).rows).toHaveLength(1);
    expect((await db.query(`select sala_id from erp_encargos where nombre = 'Levantamiento'`)).rows).toEqual([{ sala_id: null }]);
    await expect(como(U.equipo, `select * from sala_eliminar('${SALA}', 'Serie A')`)).rejects.toThrow(/no encontrada/);
  });
});
