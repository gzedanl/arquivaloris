/** Colores fijos por soporte, iguales en todas las vistas y en el informe. */
export const COLOR_SOPORTE: Record<string, string> = {
  portal: "#257de0",
  radio: "#f47230",
  tv_cable: "#2a9d8f",
  otro: "#9aa5b1",
  "(sin soporte)": "#c9ced6",
};
export const colorSoporte = (s: string) => COLOR_SOPORTE[s] ?? "#c9ced6";
