import { readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET } from "@/app/erp.webmanifest/route";
import { permiteInstalar } from "@/lib/sitio";

const pedir = (host: string) => GET(new NextRequest(`https://${host}/erp.webmanifest`, { headers: { host } }));

describe("App instalable del ERP", () => {
  it("solo se ofrece en el dominio definitivo", async () => {
    expect((await pedir("www.arquivaloris.com")).status).toBe(200);
    expect((await pedir("diagnostico-arquivaloris.vercel.app")).status).toBe(404);
    expect(permiteInstalar("arquivaloris.vercel.app")).toBe(false);
    expect(permiteInstalar("www.arquivaloris.com.otro.cl")).toBe(false);
  });

  it("abre el ERP y sus íconos existen con el tamaño declarado", async () => {
    const m = await (await pedir("www.arquivaloris.com")).json();
    expect(m.start_url).toBe("/erp");
    for (const icono of m.icons) {
      const png = readFileSync(`public${icono.src}`);
      expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(icono.sizes);
    }
  });
});
