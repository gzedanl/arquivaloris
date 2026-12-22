/**
 * Políticas de acceso del ERP (fase CRM), contra las migraciones reales en un Postgres embebido (PGlite)
 * que imita los roles y auth.uid() de Supabase.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const U = {
  equipo: "00000000-0000-0000-0000-0000000000e1",
  cliente: "00000000-0000-0000-0000-0000000000c1",
  ajeno: "00000000-0000-0000-0000-0000000000f1",
};
const A = "30000000-0000-0000-0000-00000000000a";

let db: PGlite;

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
    insert into auth.users values ('${U.equipo}', 'e@x.cl'), ('${U.cliente}', 'c@a.cl'), ('${U.ajeno}', 'z@z.cl');
    insert into equipo (user_id, nombre, correo, rol) values ('${U.equipo}', 'Equipo', 'e@x.cl', 'consultor');
    insert into empresas (id, nombre) values ('${A}', 'Empresa A');
    insert into miembros_empresa values ('${A}', '${U.cliente}', 'dueno', now());
    insert into erp_tareas (empresa_id, titulo, vence) values ('${A}', 'Llamar', '2026-12-20');
    insert into erp_citas (empresa_id, titulo, inicio) values ('${A}', 'Reunión', '2026-12-20 13:00+00');
  `);
});

describe("ERP: CRM", () => {
  it("el equipo crea empresas con datos comerciales", async () => {
    const [e] = await como<{ id: string }>(
      U.equipo,
      `insert into empresas (nombre, origen, responsable_id, valor_estimado_uf, servicio_interes)
       values ('Referida SpA', 'referido', '${U.equipo}', 350, 'margen_caja') returning id`,
    );
    expect(e.id).toBeTruthy();
  });

  it("un cliente o un ajeno no puede crear empresas", async () => {
    await expect(como(U.cliente, `insert into empresas (nombre) values ('X')`)).rejects.toThrow(/row-level security/);
    await expect(como(U.ajeno, `insert into empresas (nombre) values ('X')`)).rejects.toThrow(/row-level security/);
    await expect(como(null, `insert into empresas (nombre) values ('X')`, "anon")).rejects.toThrow(/permission denied/);
  });

  it("el cliente no puede cambiar los datos comerciales de su propia empresa", async () => {
    const r = await como(U.cliente, `update empresas set valor_estimado_uf = 1 where id = '${A}' returning id`);
    expect(r).toHaveLength(0);
  });

  it("el equipo gestiona contactos; el cliente no los ve ni los agrega", async () => {
    await como(U.equipo, `insert into contactos (empresa_id, nombre, correo) values ('${A}', 'Ana', 'ana@a.cl')`);
    const [c] = await como<{ id: string }>(U.equipo, `update contactos set cargo = 'Gerente' where empresa_id = '${A}' returning id`);
    expect(c.id).toBeTruthy();
    expect(await como(U.cliente, `select * from contactos`)).toHaveLength(0);
    await expect(como(U.cliente, `insert into contactos (empresa_id, nombre, correo) values ('${A}', 'Yo', 'y@a.cl')`)).rejects.toThrow(
      /row-level security/,
    );
    expect(await como(U.cliente, `delete from contactos returning id`)).toHaveLength(0);
    expect(await como(U.equipo, `delete from contactos where id = '${c.id}' returning id`)).toHaveLength(1);
  });

  it("tareas y citas: solo el equipo las ve y las escribe", async () => {
    expect(await como(U.equipo, `select * from erp_tareas`)).toHaveLength(1);
    expect(await como(U.equipo, `select * from erp_citas`)).toHaveLength(1);
    for (const uid of [U.cliente, U.ajeno]) {
      expect(await como(uid, `select * from erp_tareas`)).toHaveLength(0);
      expect(await como(uid, `select * from erp_citas`)).toHaveLength(0);
      await expect(como(uid, `insert into erp_tareas (empresa_id, titulo, vence) values ('${A}', 'x', '2026-12-20')`)).rejects.toThrow(/row-level security/);
    }
    for (const t of ["erp_tareas", "erp_citas"]) {
      await expect(como(null, `select * from ${t}`, "anon")).rejects.toThrow(/permission denied/);
    }
  });

  it("la tarea registra quién la creó y se puede marcar hecha", async () => {
    const [t] = await como<{ created_by: string }>(
      U.equipo,
      `insert into erp_tareas (titulo, vence, asignado_id) values ('Preparar propuesta', '2026-12-18', '${U.equipo}') returning created_by`,
    );
    expect(t.created_by).toBe(U.equipo);
    const r = await como(U.equipo, `update erp_tareas set hecha_at = now() where titulo = 'Preparar propuesta' returning id`);
    expect(r).toHaveLength(1);
  });

  it("created_by no se puede falsear", async () => {
    await expect(como(U.equipo, `insert into erp_tareas (titulo, vence, created_by) values ('x', '2026-12-18', '${U.ajeno}')`)).rejects.toThrow(
      /permission denied/,
    );
  });

});

describe("ERP: propuestas", () => {
  let P: string;
  beforeAll(async () => {
    const [p] = await como<{ id: string }>(U.equipo, `insert into erp_propuestas (empresa_id, titulo) values ('${A}', 'Margen y Caja') returning id`);
    P = p.id;
    await como(U.equipo, `insert into erp_propuesta_items (propuesta_id, descripcion, modalidad, monto_uf) values ('${P}', 'Puesta en marcha', 'unico', 120)`);
    await como(U.equipo, `insert into erp_propuesta_items (propuesta_id, descripcion, modalidad, pct_exito) values ('${P}', 'Éxito', 'exito', 7)`);
  });

  it("solo el equipo ve propuestas; el cliente no ve ni sus montos", async () => {
    expect(await como(U.equipo, `select * from erp_propuestas`)).toHaveLength(1);
    expect(await como(U.cliente, `select * from erp_propuestas`)).toHaveLength(0);
    expect(await como(U.cliente, `select * from erp_propuesta_items`)).toHaveLength(0);
    await expect(como(null, `select * from erp_propuestas`, "anon")).rejects.toThrow(/permission denied/);
  });

  it("un ítem mensual sin meses no se acepta", async () => {
    await expect(
      como(U.equipo, `insert into erp_propuesta_items (propuesta_id, descripcion, modalidad, monto_uf) values ('${P}', 'x', 'mensual', 10)`),
    ).rejects.toThrow(/check constraint/);
  });

  it("solo un administrador cambia los parámetros del cotizador", async () => {
    expect(await como(U.equipo, `update erp_config set config = '{"feeExitoPct": 5}' returning id`)).toHaveLength(0);
  });

  it("el cliente no puede responder la propuesta directo en la base de datos", async () => {
    await expect(
      como(U.cliente, `select erp_responder_propuesta('${P}', 'h', true, 'Ana', '1-9', '', '', '')`),
    ).rejects.toThrow(/permission denied/);
  });

  it("una vez enviada, ni el texto ni los ítems cambian", async () => {
    await como(U.equipo, `update erp_propuestas set estado = 'enviada', token_hash = 'hash', valida_hasta = '2099-01-01' where id = '${P}'`);
    await expect(como(U.equipo, `update erp_propuestas set titulo = 'Otro' where id = '${P}'`)).rejects.toThrow(/ya fue enviada/);
    await expect(como(U.equipo, `update erp_propuesta_items set monto_uf = 1 where propuesta_id = '${P}'`)).rejects.toThrow(/ya fue enviada/);
    expect(await como(U.equipo, `delete from erp_propuestas where id = '${P}' returning id`)).toHaveLength(0);
  });

  it("con el token correcto, aceptar deja a la empresa como cliente y registra la actividad", async () => {
    await expect(db.query(`select erp_responder_propuesta('${P}', 'otro', true, 'Ana', '76.1-9', '', '', '1.1.1.1')`)).rejects.toThrow(/no encontrada/);
    await expect(db.query(`select erp_responder_propuesta('${P}', 'hash', true, '', '', '', '', '')`)).rejects.toThrow(/faltan nombre/);
    const r = await db.query<{ r: string }>(`select erp_responder_propuesta('${P}', 'hash', true, 'Ana', '76.1-9', 'Gerenta', '', '1.1.1.1') as r`);
    expect(r.rows[0].r).toBe("aceptada");
    const e = await db.query<{ estado_comercial: string }>(`select estado_comercial from empresas where id = '${A}'`);
    expect(e.rows[0].estado_comercial).toBe("cliente");
    const act = await db.query(`select tipo from actividad_empresa where empresa_id = '${A}' and tipo in ('propuesta_aceptada', 'estado')`);
    expect(act.rows).toHaveLength(2);
    // Una segunda respuesta no cambia nada
    const r2 = await db.query<{ r: string }>(`select erp_responder_propuesta('${P}', 'hash', false, '', '', '', 'no', '') as r`);
    expect(r2.rows[0].r).toBe("aceptada");
    await expect(como(U.equipo, `update erp_propuestas set estado = 'rechazada' where id = '${P}'`)).rejects.toThrow(/ya fue respondida/);
  });

  it("una propuesta vencida no se puede aceptar", async () => {
    const [p] = await como<{ id: string }>(U.equipo, `insert into erp_propuestas (empresa_id, titulo) values ('${A}', 'Vieja') returning id`);
    await como(U.equipo, `update erp_propuestas set estado = 'enviada', token_hash = 'h2', valida_hasta = '2020-01-01' where id = '${p.id}'`);
    await expect(db.query(`select erp_responder_propuesta('${p.id}', 'h2', true, 'Ana', '1-9', '', '', '')`)).rejects.toThrow(/vencida/);
  });

  it("un borrador se borra con sus ítems", async () => {
    const [p] = await como<{ id: string }>(U.equipo, `insert into erp_propuestas (empresa_id, titulo) values ('${A}', 'Borrador') returning id`);
    await como(U.equipo, `insert into erp_propuesta_items (propuesta_id, descripcion, modalidad, monto_uf) values ('${p.id}', 'x', 'unico', 1)`);
    expect(await como(U.equipo, `delete from erp_propuestas where id = '${p.id}' returning id`)).toHaveLength(1);
  });
});

describe("ERP: encargos y cobranza", () => {
  let E: string;
  const OTRO = "00000000-0000-0000-0000-0000000000e2";
  beforeAll(async () => {
    await db.exec(`insert into auth.users values ('${OTRO}', 'o@x.cl'); insert into equipo (user_id, nombre, correo) values ('${OTRO}', 'Otro', 'o@x.cl');`);
    const [e] = await como<{ id: string }>(U.equipo, `insert into erp_encargos (empresa_id, nombre) values ('${A}', 'Margen y Caja') returning id`);
    E = e.id;
  });

  it("solo el equipo ve encargos, horas y cobros", async () => {
    await como(U.equipo, `insert into erp_cobros (encargo_id, concepto, monto, vence) values ('${E}', 'Puesta en marcha', 120, '2026-12-14')`);
    for (const t of ["erp_encargos", "erp_cobros", "erp_horas", "erp_hitos"]) {
      expect(await como(U.cliente, `select * from ${t}`)).toHaveLength(0);
      await expect(como(null, `select * from ${t}`, "anon")).rejects.toThrow(/permission denied/);
    }
    await expect(como(U.cliente, `insert into erp_cobros (encargo_id, concepto, monto, vence) values ('${E}', 'x', 1, '2026-12-14')`)).rejects.toThrow(
      /row-level security/,
    );
  });

  it("cada uno registra y borra solo sus horas", async () => {
    const [h] = await como<{ id: string; user_id: string }>(U.equipo, `insert into erp_horas (encargo_id, fecha, horas) values ('${E}', '2026-12-14', 3) returning id, user_id`);
    expect(h.user_id).toBe(U.equipo);
    await expect(como(U.equipo, `insert into erp_horas (encargo_id, fecha, horas, user_id) values ('${E}', '2026-12-14', 3, '${OTRO}')`)).rejects.toThrow(
      /permission denied/,
    );
    expect(await como(OTRO, `select * from erp_horas`)).toHaveLength(1);
    expect(await como(OTRO, `delete from erp_horas where id = '${h.id}' returning id`)).toHaveLength(0);
    expect(await como(OTRO, `update erp_horas set horas = 9 where id = '${h.id}' returning id`)).toHaveLength(0);
    await expect(como(U.equipo, `insert into erp_horas (encargo_id, fecha, horas) values ('${E}', '2026-12-14', 30)`)).rejects.toThrow(/check constraint/);
  });

  it("un cobro facturado necesita folio y ya no cambia de monto; solo se borran pendientes", async () => {
    const [c] = await como<{ id: string }>(U.equipo, `insert into erp_cobros (encargo_id, concepto, monto, vence) values ('${E}', 'Mes 1', 40, '2026-12-14') returning id`);
    await expect(como(U.equipo, `update erp_cobros set estado = 'facturado' where id = '${c.id}'`)).rejects.toThrow(/check constraint/);
    await como(U.equipo, `update erp_cobros set estado = 'facturado', folio_sii = '1234', facturado_el = '2026-12-14' where id = '${c.id}'`);
    await expect(como(U.equipo, `update erp_cobros set monto = 1 where id = '${c.id}'`)).rejects.toThrow(/ya fue facturado/);
    expect(await como(U.equipo, `delete from erp_cobros where id = '${c.id}' returning id`)).toHaveLength(0);
    await como(U.equipo, `update erp_cobros set estado = 'anulado' where id = '${c.id}'`);
    await expect(como(U.equipo, `update erp_cobros set estado = 'pendiente' where id = '${c.id}'`)).rejects.toThrow(/anulado/);
  });

  it("una propuesta abre a lo más un encargo", async () => {
    const [p] = await como<{ id: string }>(U.equipo, `insert into erp_propuestas (empresa_id, titulo) values ('${A}', 'Única') returning id`);
    await como(U.equipo, `insert into erp_encargos (empresa_id, propuesta_id, nombre) values ('${A}', '${p.id}', 'Uno')`);
    await expect(como(U.equipo, `insert into erp_encargos (empresa_id, propuesta_id, nombre) values ('${A}', '${p.id}', 'Dos')`)).rejects.toThrow(/duplicate key/);
  });
});


describe("ERP: solicitudes del formulario de la landing", () => {
  const llamar = (correo: string, empresa = "Web SpA", mensaje = "Queremos ordenar la caja") =>
    db.query<{ empresa_id: string; nueva: boolean }>(
      `select * from erp_solicitud_web('Carla Rojas', '${correo}', 'CFO', '${empresa}', 'margen-caja', 'margen_caja', '${mensaje}')`,
    );

  it("solo el servidor puede llamarla", async () => {
    await expect(como(null, `select * from erp_solicitud_web('a','a@a.cl','c','E','integral','valorizacion','')`, "anon")).rejects.toThrow(/permission denied/);
    await expect(como(U.equipo, `select * from erp_solicitud_web('a','a@a.cl','c','E','integral','valorizacion','')`)).rejects.toThrow(/permission denied/);
  });

  it("crea la oportunidad nueva con contacto, historial y una tarea para hoy", async () => {
    const [r] = (await llamar("Carla@Web.cl")).rows;
    expect(r.nueva).toBe(true);
    const [e] = (await db.query<{ estado_comercial: string; origen: string; servicio_interes: string }>(
      `select estado_comercial, origen, servicio_interes from empresas where id = '${r.empresa_id}'`,
    )).rows;
    expect(e).toEqual({ estado_comercial: "nuevo", origen: "landing", servicio_interes: "margen_caja" });
    const c = (await db.query(`select correo, cargo from contactos where empresa_id = '${r.empresa_id}'`)).rows;
    expect(c).toEqual([{ correo: "carla@web.cl", cargo: "CFO" }]);
    const a = (await db.query<{ tipo: string }>(`select tipo from actividad_empresa where empresa_id = '${r.empresa_id}'`)).rows;
    expect(a.map((x) => x.tipo)).toEqual(["solicitud_web"]);
    const t = (await db.query<{ tipo: string; detalle: string }>(`select tipo, detalle from erp_tareas where empresa_id = '${r.empresa_id}'`)).rows;
    expect(t).toEqual([{ tipo: "correo", detalle: "Queremos ordenar la caja" }]);
  });

  it("si el correo ya existe, se suma a la misma ficha sin duplicar la tarea abierta", async () => {
    const [primera] = (await llamar("repite@web.cl")).rows;
    const [segunda] = (await llamar("REPITE@web.cl", "Otro nombre SpA", "Segundo mensaje")).rows;
    expect(segunda).toEqual({ empresa_id: primera.empresa_id, nueva: false });
    const n = (await db.query<{ n: number }>(`select count(*)::int n from erp_tareas where empresa_id = '${primera.empresa_id}'`)).rows[0].n;
    expect(n).toBe(1);
    const s = (await db.query<{ n: number }>(`select count(*)::int n from actividad_empresa where empresa_id = '${primera.empresa_id}' and tipo = 'solicitud_web'`)).rows[0].n;
    expect(s).toBe(2);
  });

  it("un prospecto descartado que vuelve a escribir vuelve a Nuevo", async () => {
    const [r] = (await llamar("vuelve@web.cl")).rows;
    await db.exec(`update empresas set estado_comercial = 'descartado', motivo_descarte = 'sin presupuesto' where id = '${r.empresa_id}'`);
    await llamar("vuelve@web.cl");
    const [e] = (await db.query(`select estado_comercial, motivo_descarte from empresas where id = '${r.empresa_id}'`)).rows;
    expect(e).toEqual({ estado_comercial: "nuevo", motivo_descarte: null });
  });
});

describe("ERP: equipo", () => {
  const ADM = "00000000-0000-0000-0000-0000000000a1";
  const CON = "00000000-0000-0000-0000-0000000000a2";
  beforeAll(async () => {
    await db.exec(`
      insert into auth.users values ('${ADM}', 'adm@x.cl'), ('${CON}', 'con@x.cl');
      insert into equipo (user_id, nombre, correo, rol) values ('${ADM}', 'Admin', 'adm@x.cl', 'admin'), ('${CON}', 'Consultor', 'con@x.cl', 'consultor');
    `);
  });

  it("solo un administrador cambia roles y avisos", async () => {
    expect(await como(CON, `update equipo set rol = 'admin' where user_id = '${U.equipo}' returning user_id`)).toHaveLength(0);
    expect(await como(ADM, `update equipo set recibe_avisos = false where user_id = '${CON}' returning user_id`)).toHaveLength(1);
    await expect(como(ADM, `update equipo set correo = 'otro@x.cl' where user_id = '${CON}'`)).rejects.toThrow(/permission denied/);
    await expect(como(null, `update equipo set rol = 'admin'`, "anon")).rejects.toThrow(/permission denied/);
  });

  it("nadie se cambia su propio rol ni se quita el acceso", async () => {
    await expect(como(ADM, `update equipo set rol = 'consultor' where user_id = '${ADM}'`)).rejects.toThrow(/propio rol/);
    await expect(como(ADM, `update equipo set activo = false where user_id = '${ADM}'`)).rejects.toThrow(/propio rol/);
  });

  it("quitar el acceso lo saca de todas las políticas sin borrar su fila", async () => {
    expect(await como(CON, `select id from erp_tareas`)).not.toHaveLength(0);
    await como(ADM, `update equipo set activo = false where user_id = '${CON}'`);
    expect(await como(CON, `select id from erp_tareas`)).toHaveLength(0);
    expect(await como(CON, `select user_id from equipo`)).toHaveLength(0);
    expect(await como(ADM, `select nombre from equipo where user_id = '${CON}'`)).toEqual([{ nombre: "Consultor" }]);
    await como(ADM, `update equipo set activo = true where user_id = '${CON}'`);
    expect(await como(CON, `select id from erp_tareas`)).not.toHaveLength(0);
  });

  it("siempre queda un administrador activo", async () => {
    await como(ADM, `update equipo set rol = 'admin' where user_id = '${CON}'`);
    await como(CON, `update equipo set rol = 'consultor' where user_id = '${ADM}'`);
    // CON es el único admin: ADM (ya consultor) no puede cambiarlo, y por SQL tampoco se puede dejar sin admins
    await db.exec("select set_config('request.jwt.claim.sub', '', false)");
    await expect(db.query(`update equipo set rol = 'consultor' where user_id = '${CON}'`)).rejects.toThrow(/al menos un administrador/);
    await como(CON, `update equipo set rol = 'admin' where user_id = '${ADM}'`);
  });
});

describe("ERP: liquidaciones", () => {
  const ADM = "00000000-0000-0000-0000-0000000000a3";
  const CON = "00000000-0000-0000-0000-0000000000a4";
  let E: string;
  let CUOTAS: string;
  let EXITO: string;
  const reparto = (neto: number) =>
    JSON.stringify([
      { rol: "consultor", participante_id: "a", beneficiario: "Ana", pct: 70, monto: Math.round(neto * 0.7) },
      { rol: "empresa", participante_id: null, beneficiario: null, pct: 30, monto: neto - Math.round(neto * 0.7) },
    ]);
  const pagar = (uid: string, item: string, monto: number, uf: number | null, neto: number, descuento = 0, cobro: string | null = null, r = reparto(neto)) =>
    como<{ id: string }>(uid, `select erp_registrar_pago('${item}', ${cobro ? `'${cobro}'` : "null"}, '2026-12-22', ${monto}, ${uf}, ${neto}, ${descuento}, null, '${r}'::jsonb) as id`).then((f) => f[0].id);
  const estado = async (id: string) => (await db.query<{ estado: string }>(`select estado from erp_cobros where id = '${id}'`)).rows[0]?.estado;

  beforeAll(async () => {
    await db.exec(`
      insert into auth.users values ('${ADM}', 'adm3@x.cl'), ('${CON}', 'con4@x.cl');
      insert into equipo (user_id, nombre, correo, rol) values ('${ADM}', 'Admin 3', 'adm3@x.cl', 'admin'), ('${CON}', 'Consultor 4', 'con4@x.cl', 'consultor');
    `);
    E = (await como<{ id: string }>(ADM, `insert into erp_encargos (empresa_id, nombre) values ('${A}', 'Levantamiento') returning id`))[0].id;
    await como(ADM, `insert into erp_acuerdos (encargo_id, consultor_a) values ('${E}', 'a')`);
    CUOTAS = (await como<{ id: string }>(ADM, `insert into erp_items (encargo_id, nombre, forma, valor, cuotas, descuenta_exito) values ('${E}', 'Evaluación', 'cuotas', 100, 2, true) returning id`))[0].id;
    EXITO = (await como<{ id: string }>(ADM, `insert into erp_items (encargo_id, nombre, forma, moneda, fee_pct, pct_referidor) values ('${E}', 'Éxito', 'exito', 'CLP', 8, 0) returning id`))[0].id;
  });

  it("solo un administrador ve repartos, y nadie los escribe sin pasar por las funciones", async () => {
    await expect(pagar(CON, CUOTAS, 10, 40000, 400000)).rejects.toThrow(/Solo un administrador/);
    await expect(pagar(U.cliente, CUOTAS, 10, 40000, 400000)).rejects.toThrow(/Solo un administrador/);
    expect(await como(CON, `select * from erp_acuerdos`)).toHaveLength(0);
    expect(await como(CON, `select * from erp_items where encargo_id = '${E}'`)).toHaveLength(2);
    expect(await como(CON, `update erp_items set valor = 1 where id = '${CUOTAS}' returning id`)).toHaveLength(0);
    expect(await como(U.cliente, `select * from erp_items`)).toHaveLength(0);
    for (const t of ["erp_acuerdos", "erp_items", "erp_pagos", "erp_liquidaciones"]) await expect(como(null, `select * from ${t}`, "anon")).rejects.toThrow(/permission denied/);
    await expect(como(ADM, `insert into erp_pagos (encargo_id, item_id, fecha, monto_origen, monto_neto) values ('${E}', '${CUOTAS}', '2026-12-22', 1, 1)`)).rejects.toThrow(/permission denied/);
    await expect(como(ADM, `update erp_liquidaciones set estado = 'pagado'`)).rejects.toThrow(/permission denied/);
    await expect(como(null, `select erp_eliminar_pago('${E}')`, "anon")).rejects.toThrow(/permission denied/);
  });

  it("rechaza montos y repartos que no cuadran", async () => {
    await expect(pagar(ADM, CUOTAS, 10, 40000, 500000)).rejects.toThrow(/no cuadra/);
    await expect(pagar(ADM, CUOTAS, 10, 40000, 400000, 0, null, reparto(300000))).rejects.toThrow(/no suma/);
    await expect(pagar(ADM, CUOTAS, 101, 40000, 4040000)).rejects.toThrow(/supera/);
    await expect(pagar(ADM, CUOTAS, 10, null, 400000)).rejects.toThrow(/UF/);
  });

  it("un cobro ligado a un ítem se paga registrando el pago; un abono lo deja abierto", async () => {
    const [c] = await como<{ id: string }>(ADM, `insert into erp_cobros (encargo_id, item_id, concepto, origen, monto, vence) values ('${E}', '${CUOTAS}', 'Cuota 1', 'unico', 50, '2026-12-22') returning id`);
    await expect(como(ADM, `update erp_cobros set estado = 'pagado', pagado_el = '2026-12-22' where id = '${c.id}'`)).rejects.toThrow(/registra el pago/);
    const abono = await pagar(ADM, CUOTAS, 20, 40000, 800000, 0, c.id);
    expect(await estado(c.id)).toBe("pendiente");
    await expect(como(ADM, `update erp_cobros set estado = 'pagado', pagado_el = '2026-12-22' where id = '${c.id}'`)).rejects.toThrow(/registra el pago/);
    await expect(como(CON, `update erp_cobros set estado = 'anulado' where id = '${c.id}'`)).rejects.toThrow(/pagos registrados/);
    const resto = await pagar(ADM, CUOTAS, 30, 40000, 1200000, 0, c.id);
    expect(await estado(c.id)).toBe("pagado");
    await como(ADM, `select erp_eliminar_pago('${resto}')`);
    expect(await estado(c.id)).toBe("pendiente");
    await como(ADM, `select erp_eliminar_pago('${abono}')`);
    expect(await como(ADM, `delete from erp_cobros where id = '${c.id}' returning id`)).toHaveLength(1);
  });

  it("un pago no agendado aparece en Cobranza, se liquida una sola vez y se descuenta del éxito una sola vez", async () => {
    const p = await pagar(ADM, CUOTAS, 100, 52000, 5200000);
    const [c] = (await db.query<{ estado: string; monto: string }>(`select c.estado, c.monto from erp_cobros c join erp_pagos p on p.cobro_id = c.id where p.id = '${p}'`)).rows;
    expect(c).toMatchObject({ estado: "pagado", monto: "100.00" });

    await expect(pagar(ADM, EXITO, 100000000, null, 8000000)).rejects.toThrow(/por descontar cambió/);
    const x = await pagar(ADM, EXITO, 100000000, null, 2800000, 5200000);
    await expect(pagar(ADM, EXITO, 100000000, null, 2800000, 5200000)).rejects.toThrow(/por descontar cambió/);
    await expect(como(ADM, `select erp_eliminar_pago('${p}')`)).rejects.toThrow(/ya se descontó/);

    const [l] = await como<{ id: string }>(ADM, `select id from erp_liquidaciones where pago_id = '${x}' and rol = 'consultor'`);
    const [emp] = await como<{ id: string }>(ADM, `select id from erp_liquidaciones where pago_id = '${x}' and rol = 'empresa'`);
    await como(ADM, `select erp_pagar_liquidacion('${l.id}', '2026-12-23')`);
    await expect(como(ADM, `select erp_pagar_liquidacion('${l.id}', '2026-12-23')`)).rejects.toThrow(/ya estaba pagada/);
    await expect(como(ADM, `select erp_pagar_liquidacion('${emp.id}', '2026-12-23')`)).rejects.toThrow(/no existe/);
    await expect(como(CON, `select erp_deshacer_liquidacion('${l.id}')`)).rejects.toThrow(/Solo un administrador/);
    await expect(como(ADM, `select erp_eliminar_pago('${x}')`)).rejects.toThrow(/deshaz primero/);
    await como(ADM, `select erp_deshacer_liquidacion('${l.id}')`);
    await como(ADM, `select erp_eliminar_pago('${x}')`);
    await como(ADM, `select erp_eliminar_pago('${p}')`);
    expect((await db.query(`select id from erp_cobros where encargo_id = '${E}'`)).rows).toHaveLength(0);
    expect((await db.query(`select id from erp_liquidaciones`)).rows).toHaveLength(0);
  });

  it("supuestos: solo un administrador los ve y los cambia", async () => {
    const [s] = await como<{ id: string; created_by: string }>(ADM, `insert into erp_supuestos (encargo_id, nombre, datos) values ('${E}', 'Base', '{}') returning id, created_by`);
    expect(s.created_by).toBe(ADM);
    await como(ADM, `insert into erp_supuestos (proyecto, nombre, datos) values ('Proyecto nuevo', 'Base', '{}')`);
    await expect(como(ADM, `insert into erp_supuestos (nombre, datos) values ('Sin proyecto', '{}')`)).rejects.toThrow(/check constraint/);
    for (const uid of [CON, U.cliente]) {
      expect(await como(uid, `select * from erp_supuestos`)).toHaveLength(0);
      expect(await como(uid, `update erp_supuestos set nombre = 'x' returning id`)).toHaveLength(0);
      await expect(como(uid, `insert into erp_supuestos (proyecto, nombre, datos) values ('x', 'x', '{}')`)).rejects.toThrow(/row-level security/);
    }
    await expect(como(null, `select * from erp_supuestos`, "anon")).rejects.toThrow(/permission denied/);
    expect(await como(ADM, `update erp_supuestos set nombre = 'Optimista' where id = '${s.id}' returning id`)).toHaveLength(1);
    expect(await como(ADM, `delete from erp_supuestos returning id`)).toHaveLength(2);
  });
});
