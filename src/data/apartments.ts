/** Dez apartamentos fictícios: área (m²) e preço (R$ mil). Usado nas três aulas. */
export interface Apartment {
  area: number;
  rooms: number;
  metro: number;
  price: number;
}

export const APARTMENTS: Apartment[] = [
  { area: 35, rooms: 1, metro: 300, price: 387 },
  { area: 42, rooms: 1, metro: 900, price: 396 },
  { area: 50, rooms: 2, metro: 450, price: 518 },
  { area: 58, rooms: 2, metro: 1200, price: 562 },
  { area: 65, rooms: 2, metro: 200, price: 673 },
  { area: 72, rooms: 3, metro: 1500, price: 682 },
  { area: 80, rooms: 3, metro: 600, price: 786 },
  { area: 90, rooms: 3, metro: 2000, price: 828 },
  { area: 100, rooms: 3, metro: 350, price: 982 },
  { area: 115, rooms: 4, metro: 800, price: 1090 },
];

export const XS = APARTMENTS.map((a) => a.area);
export const YS = APARTMENTS.map((a) => a.price);

export const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;

/** Erro quadrático médio de ŷ = w·x + b. */
export function mse(w: number, b: number, xs = XS, ys = YS): number {
  let s = 0;
  xs.forEach((x, i) => {
    const e = w * x + b - (ys[i] ?? 0);
    s += e * e;
  });
  return s / xs.length;
}

/** Mínimos quadrados: a reta de menor erro, em forma fechada. */
export function leastSquares(xs = XS, ys = YS): { w: number; b: number } {
  const mx = mean(xs);
  const my = mean(ys);
  let num = 0;
  let den = 0;
  xs.forEach((x, i) => {
    num += (x - mx) * ((ys[i] ?? 0) - my);
    den += (x - mx) ** 2;
  });
  const w = num / den;
  return { w, b: my - w * mx };
}

/* Aula 3: área em centenas de m², preço em R$ milhões, para os números ficarem amigáveis. */
export const XS_SCALED = XS.map((x) => x / 100);
export const YS_SCALED = YS.map((y) => y / 1000);
export const BEST_SCALED = leastSquares(XS_SCALED, YS_SCALED);

/** Erro em função só de w, com b travado no melhor valor. */
export const lossW = (w: number) => mse(w, BEST_SCALED.b, XS_SCALED, YS_SCALED);

/** dL/dw = 2·média(x·(w·x + b − y)). */
export function gradW(w: number): number {
  let s = 0;
  XS_SCALED.forEach((x, i) => {
    s += x * (w * x + BEST_SCALED.b - (YS_SCALED[i] ?? 0));
  });
  return (2 * s) / XS_SCALED.length;
}

export const fmt = (v: number, d = 2) =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
