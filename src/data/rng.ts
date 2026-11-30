/**
 * Sorteio determinístico (Park–Miller, "minimal standard"). Toda conta cabe exata num double,
 * então o mesmo gerador escrito em Python (src/lessons/py/rng.ts) dá exatamente os mesmos
 * números: o laboratório e o código da aula mostram os mesmos dados.
 */
const M = 2147483647;
const A = 48271;

export interface Rng {
  /** Uniforme em [0, 1). */
  next(): number;
  /** Aproximadamente normal(0, 1): soma de 12 uniformes menos 6. */
  normal(): number;
}

export function parkMiller(seed: number): Rng {
  let s = Math.trunc(seed) % M;
  if (s <= 0) s += M - 1;
  const next = () => {
    s = (s * A) % M;
    return (s - 1) / (M - 1);
  };
  const normal = () => {
    let t = 0;
    for (let i = 0; i < 12; i++) t += next();
    return t - 6;
  };
  return { next, normal };
}

/** Arredonda como o Python da aula (math.floor(x·10^d + 0.5) / 10^d). */
export function round(x: number, digits = 0): number {
  const f = 10 ** digits;
  return Math.floor(x * f + 0.5) / f;
}
