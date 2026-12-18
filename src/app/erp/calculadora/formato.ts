export const formatoUf = (n: number) => `${n.toLocaleString("es-CL", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} UF`;
export const formatoClp = (n: number) => `$${Math.round(n).toLocaleString("es-CL")}`;
