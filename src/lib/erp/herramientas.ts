/**
 * Herramientas HTML del equipo: páginas autónomas (por ejemplo, un modelo de negocio con simuladores) que antes guardaban
 * sus datos en el navegador. El ERP las muestra en un marco aislado y les cambia `localStorage` por uno que envía cada
 * cambio al ERP, así todo el equipo ve y edita los mismos datos sin tocar el archivo original.
 */
import type { Persona } from "./tipos";

/** Lo que la herramienta guardaba en localStorage: clave → texto. */
export type EstadoHerramienta = Record<string, string>;

export interface HerramientaResumen {
  id: string;
  nombre: string;
  descripcion: string | null;
  version: number;
  estadoActualizadoAt: string | null;
  estadoActualizadoPor: Persona | null;
  htmlActualizadoAt: string;
  htmlActualizadoPor: Persona | null;
}

export interface Herramienta extends HerramientaResumen {
  html: string;
  estado: EstadoHerramienta;
}

export interface VersionHerramienta {
  version: number;
  guardadoAt: string;
  guardadoPor: Persona | null;
}

export interface VersionActual {
  version: number;
  at: string | null;
  por: string | null;
}

export type ResultadoGuardar =
  | { ok: true; version: number; at: string }
  | { ok: false; conflicto: true; actual: VersionActual }
  | { ok: false; conflicto: false; mensaje: string };

export interface AlmacenHerramientas {
  lista(): Promise<HerramientaResumen[]>;
  obtener(id: string): Promise<Herramienta | null>;
  crear(d: { nombre: string; descripcion: string | null; html: string }): Promise<string>;
  reemplazarHtml(id: string, html: string): Promise<void>;
  /** Guarda solo si nadie guardó desde `version`; si no, devuelve la versión que está en la base. */
  guardarEstado(id: string, version: number, estado: EstadoHerramienta): Promise<ResultadoGuardar>;
  versionActual(id: string): Promise<VersionActual | null>;
  /** El estado y la versión que hay ahora en la base (sin el HTML). */
  estadoActual(id: string): Promise<{ estado: EstadoHerramienta; version: number } | null>;
  versiones(id: string): Promise<VersionHerramienta[]>;
  estadoDeVersion(id: string, version: number): Promise<EstadoHerramienta | null>;
  eliminar(id: string): Promise<void>;
}

/** Tamaño máximo del archivo HTML que se puede subir (las acciones del servidor aceptan hasta 1 MB por envío). */
export const MAX_HTML_BYTES = 950_000;
/** Tamaño máximo del estado que guarda una herramienta. */
export const MAX_ESTADO_BYTES = 900_000;

/** Revisa que el texto subido sea una página HTML. Devuelve el motivo si no sirve. */
export function revisarHtml(html: string): string | null {
  if (!html.trim()) return "El archivo está vacío.";
  if (new TextEncoder().encode(html).length > MAX_HTML_BYTES) return "El archivo pesa más de 950 KB.";
  if (!/<(!doctype\s+html|html|head|body|script)\b/i.test(html.slice(0, 200_000))) return "El archivo no parece una página HTML.";
  return null;
}

/** Valida un estado que llega del navegador: objeto plano de textos. */
export function normalizarEstado(valor: unknown): EstadoHerramienta | null {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return null;
  const salida: EstadoHerramienta = {};
  for (const [k, v] of Object.entries(valor)) {
    if (typeof v !== "string" || k.length === 0 || k.length > 200) return null;
    salida[k] = v;
  }
  if (Object.keys(salida).length > 50) return null;
  if (new TextEncoder().encode(JSON.stringify(salida)).length > MAX_ESTADO_BYTES) return null;
  return salida;
}

/** JSON que se puede poner dentro de un <script> sin cerrarlo. */
function jsonParaScript(valor: unknown): string {
  return JSON.stringify(valor)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/**
 * Script que reemplaza localStorage y sessionStorage dentro del marco. Las lecturas salen del estado guardado en el
 * ERP; cada escritura se junta un momento y se envía al ERP (la página que contiene el marco) por postMessage.
 */
export function scriptAlmacen(estado: EstadoHerramienta): string {
  return `<script>(function(){
var datos=${jsonParaScript(estado)};var pendiente={};var hay=false;var reloj=null;
function enviar(){if(reloj){clearTimeout(reloj);reloj=null;}if(!hay)return;var c=pendiente;pendiente={};hay=false;
try{parent.postMessage({arqHerramienta:1,tipo:"cambios",cambios:c},"*");}catch(e){}}
function anotar(k,v){pendiente[k]=v;hay=true;if(reloj)clearTimeout(reloj);reloj=setTimeout(enviar,1200);}
function tiene(k){return Object.prototype.hasOwnProperty.call(datos,k);}
var local={getItem:function(k){k=String(k);return tiene(k)?datos[k]:null;},
setItem:function(k,v){k=String(k);v=String(v);if(tiene(k)&&datos[k]===v)return;datos[k]=v;anotar(k,v);},
removeItem:function(k){k=String(k);if(!tiene(k))return;delete datos[k];anotar(k,null);},
clear:function(){for(var k in datos){if(tiene(k))anotar(k,null);}datos={};},
key:function(i){var l=Object.keys(datos);return i>=0&&i<l.length?l[i]:null;}};
Object.defineProperty(local,"length",{get:function(){return Object.keys(datos).length;}});
var sesionDatos={};var sesion={getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(sesionDatos,k)?sesionDatos[k]:null;},
setItem:function(k,v){sesionDatos[String(k)]=String(v);},removeItem:function(k){delete sesionDatos[String(k)];},
clear:function(){sesionDatos={};},key:function(i){var l=Object.keys(sesionDatos);return l[i]==null?null:l[i];}};
Object.defineProperty(sesion,"length",{get:function(){return Object.keys(sesionDatos).length;}});
try{Object.defineProperty(window,"localStorage",{value:local,configurable:true});}catch(e){}
try{Object.defineProperty(window,"sessionStorage",{value:sesion,configurable:true});}catch(e){}
window.addEventListener("message",function(ev){if(ev.source===parent&&ev.data&&ev.data.arqHerramienta&&ev.data.tipo==="enviar-ya")enviar();});
window.addEventListener("pagehide",enviar);
})();</script>`;
}

/** Arma el documento que se muestra en el marco: el HTML subido con el reemplazo de localStorage al principio. */
export function documentoHerramienta(html: string, estado: EstadoHerramienta): string {
  const script = scriptAlmacen(estado);
  const head = /<head\b[^>]*>/i.exec(html);
  if (head) return html.slice(0, head.index + head[0].length) + script + html.slice(head.index + head[0].length);
  const etiquetaHtml = /<html\b[^>]*>/i.exec(html);
  if (etiquetaHtml) {
    const fin = etiquetaHtml.index + etiquetaHtml[0].length;
    return html.slice(0, fin) + "<head>" + script + "</head>" + html.slice(fin);
  }
  const doctype = /<!doctype[^>]*>/i.exec(html);
  if (doctype) {
    const fin = doctype.index + doctype[0].length;
    return html.slice(0, fin) + script + html.slice(fin);
  }
  return script + html;
}

/** Aplica al estado los cambios que mandó el marco (null = clave borrada). */
/** true si aplicar `cambios` no cambiaría nada (por ejemplo, la herramienta vuelve a guardar lo mismo que cargó). */
export function sinCambios(estado: EstadoHerramienta, cambios: Record<string, string | null>): boolean {
  return Object.entries(cambios).every(([k, v]) => (v === null ? !(k in estado) : estado[k] === v));
}

export function aplicarCambios(estado: EstadoHerramienta, cambios: Record<string, string | null>): EstadoHerramienta {
  const nuevo = { ...estado };
  for (const [k, v] of Object.entries(cambios)) {
    if (v === null) delete nuevo[k];
    else nuevo[k] = v;
  }
  return nuevo;
}
