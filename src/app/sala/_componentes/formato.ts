export function tamano(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export const esPdf = (v: { tipoMime: string; nombreArchivo: string }) =>
  v.tipoMime === "application/pdf" || /\.pdf$/i.test(v.nombreArchivo);

export const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString("es-CL", { dateStyle: "short", timeStyle: "short", timeZone: "America/Santiago" });

export function duracion(segundos: number): string {
  if (segundos < 60) return `${segundos} s`;
  const m = Math.floor(segundos / 60);
  return m < 60 ? `${m} min ${segundos % 60} s` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
