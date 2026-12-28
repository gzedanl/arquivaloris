import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { URL_CANONICA } from "@/lib/sitio";

const html = readFileSync("public/landing/index.html", "utf8");

describe("landing en buscadores", () => {
  it("se puede indexar y apunta al dominio definitivo", () => {
    expect(html).toMatch(/<meta name="robots" content="index, follow/);
    expect(html).toContain(`<link rel="canonical" href="${URL_CANONICA}"`);
    expect(html).toContain('<meta name="google-site-verification"');
  });

  it("los datos estructurados son válidos y coinciden con lo que muestra la página", () => {
    const json = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1];
    const grafo = JSON.parse(json)["@graph"] as { "@type": string; name: string; telephone?: string }[];
    const cuerpo = html.slice(html.indexOf("<body>"));
    for (const n of grafo.filter((n) => ["Person", "Service"].includes(n["@type"]))) expect(cuerpo).toContain(`>${n.name}</h3>`);
    expect(cuerpo).toContain(`tel:${grafo.find((n) => n.telephone)!.telephone}`);
  });
});
