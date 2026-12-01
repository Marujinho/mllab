/** O mesmo sorteio de src/data/rng.ts, em Python: mesma semente, mesmos números do laboratório. */
export const PY_RNG = `import math

class Sorteio:
    """Park–Miller: o mesmo gerador do laboratório, então os dados são idênticos."""
    def __init__(self, semente):
        self.s = semente % 2147483647 or 2147483646
    def uniforme(self):
        self.s = self.s * 48271 % 2147483647
        return (self.s - 1) / 2147483646
    def normal(self):
        return sum(self.uniforme() for _ in range(12)) - 6

def arred(x, casas=0):
    f = 10 ** casas
    return math.floor(x * f + 0.5) / f`;
