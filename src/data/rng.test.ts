import { describe, expect, it } from 'vitest';
import { parkMiller, round } from './rng';

describe('parkMiller', () => {
  it('é determinístico para a mesma semente', () => {
    const a = parkMiller(42);
    const b = parkMiller(42);
    const xs = Array.from({ length: 5 }, () => a.next());
    expect(xs).toEqual(Array.from({ length: 5 }, () => b.next()));
  });

  it('segue a sequência Park–Miller conhecida', () => {
    // 1 · 48271 = 48271; 48271² mod (2³¹ − 1) = 182605794
    const r = parkMiller(1);
    expect(r.next()).toBe((48271 - 1) / 2147483646);
    expect(r.next()).toBe((182605794 - 1) / 2147483646);
  });

  it('fica em [0, 1)', () => {
    const r = parkMiller(7);
    for (let i = 0; i < 10_000; i++) {
      const x = r.next();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it('semente 0 ou negativa ainda gera números válidos', () => {
    expect(parkMiller(0).next()).toBeGreaterThanOrEqual(0);
    expect(parkMiller(-5).next()).toBeLessThan(1);
  });

  it('normal() tem média perto de 0 e desvio perto de 1', () => {
    const r = parkMiller(3);
    const xs = Array.from({ length: 10_000 }, () => r.normal());
    const m = xs.reduce((s, x) => s + x, 0) / xs.length;
    const sd = Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / xs.length);
    expect(Math.abs(m)).toBeLessThan(0.05);
    expect(Math.abs(sd - 1)).toBeLessThan(0.05);
  });
});

describe('round', () => {
  it('arredonda meio para cima, como o Python da aula', () => {
    expect(round(2.5)).toBe(3);
    expect(round(-2.5)).toBe(-2);
    expect(round(1.2345, 2)).toBe(1.23);
    expect(round(7)).toBe(7);
  });
});
