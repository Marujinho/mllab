import type { Challenge } from '../types';
import { SCALED_DATA } from './data';

const ERRO = `def erro(w):
    return np.mean((w * x + b - y) ** 2)`;
const GRAD = `def gradiente(w):
    return 2 * np.mean(x * (w * x + b - y))`;

export const python3: string[] = [
  `import numpy as np

${SCALED_DATA}

${ERRO}

ws = np.linspace(-0.3, 2.1, 13)  # 13 valores de w, como os blocos da figura
for w in ws:
    barra = "█" * int(erro(w) * 40)
    print(f"w = {w:5.2f}   erro {erro(w):.4f}  {barra}")

melhor = ws[np.argmin([erro(w) for w in ws])]
print(f"\\nmenor erro perto de w = {melhor:.2f}")
`,
  `import numpy as np

${SCALED_DATA}

${ERRO}

${GRAD}

for w in [0.1, 0.9, 1.8]:
    g = gradiente(w)
    lado = "diminua w" if g > 0 else "aumente w"
    print(f"w = {w}:  gradiente {g:+.3f}  ->  {lado}")

# Conferindo com a definição de derivada (diferença finita):
h = 1e-6
print(f"\\nnumérico em w = 0.1: {(erro(0.1 + h) - erro(0.1 - h)) / (2 * h):+.3f}")
`,
  `import numpy as np

${SCALED_DATA}

${ERRO}

${GRAD}

w, lr = 0.1, 0.5  # ponto de partida e taxa de aprendizado (η)

for passo in range(1, 21):
    w = w - lr * gradiente(w)  # o passo: contra o gradiente
    if passo <= 5 or passo % 5 == 0:
        print(f"passo {passo:2}:  w = {w:.4f}   erro = {erro(w):.5f}")
`,
  `import numpy as np

${SCALED_DATA}

${ERRO}

${GRAD}

def treinar(lr, passos=20, w=0.1):
    for _ in range(passos):
        w = w - lr * gradiente(w)
    return w

for lr in [0.1, 0.6, 1.9]:
    w = treinar(lr)
    print(f"η = {lr}:  w = {w:12.4f}   erro = {erro(w):.5f}")
`,
];

export const challenge3: Challenge = {
  prompt:
    'Complete descer(w, lr, passos): repita "passos" vezes o passo do gradiente descendente e devolva o w final.',
  starter: `import numpy as np

${SCALED_DATA}

${GRAD}

def descer(w, lr, passos):
    # repita: w = w - lr * gradiente(w)
    return w

print(descer(0.1, 0.6, 30))
`,
  test: `_um = descer(0.1, 0.6, 1)
assert abs(_um - (0.1 - 0.6 * gradiente(0.1))) < 1e-9, (
    f"Com 1 passo, w deveria ir de 0.1 para {0.1 - 0.6 * gradiente(0.1):.4f}, foi para {_um:.4f}."
)
_w = descer(0.1, 0.6, 30)
assert abs(_w - 0.9057) < 1e-3, f"Depois de 30 passos w deveria chegar perto de 0.906, chegou em {_w:.4f}."
print(f"✓ Convergiu: w = {_w:.4f}")
`,
};
