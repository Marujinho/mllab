import { backward, RIDE_FOCUS, RIDE_KIND, RIDE_NET, RIDES, rideInput, rideTarget } from '../../data/neural';
import type { Challenge } from '../types';
import { NP_RIDE_NET, NP_RIDES } from './neural';

const HEAD = `import numpy as np

${NP_RIDES}

${NP_RIDE_NET}`;

const FWD = `def frente(x, W1, b1, w2, b2):
    z1 = W1 @ x + b1          # a soma de cada neurônio escondido
    h = np.maximum(0, z1)     # ReLU
    y_hat = w2 @ h + b2       # saída linear: o preço (em dezenas de R$)
    return z1, h, y_hat`;

const BACK = `def tras(x, y, W1, b1, w2, b2):
    z1, h, y_hat = frente(x, W1, b1, w2, b2)
    d_yhat = 2 * (y_hat - y)              # erro = (ŷ - y)²
    g_w2 = d_yhat * h                     # ŷ = w2·h + b2
    g_b2 = d_yhat
    d_h = d_yhat * w2                     # a culpa que volta para cada neurônio
    d_z1 = d_h * (z1 > 0)                 # a ReLU deixa passar só se estava ligada
    g_W1 = np.outer(d_z1, x)              # z1 = W1·x + b1
    g_b1 = d_z1
    return g_W1, g_b1, g_w2, g_b2`;

/** O gradiente de W1[0][0] em cada corrida, calculado no TS, para o teste do desafio. */
const G00 = RIDES.map((r) => backward(RIDE_NET, rideInput(r), rideTarget(r), RIDE_KIND).grad.W1[0]?.[0] ?? 0);

export const python11: string[] = [
  `${HEAD}

${FWD}

i = ${RIDE_FOCUS}  # a corrida da aula: 6 km no pico
z1, h, y_hat = frente(X[i], W1, b1, w2, b2)
print(f"corrida: {km[i]} km, pico = {pico[i]}, preço real R$ {preco[i]:.2f}")
print(f"entradas x = {X[i]}")
for k in range(2):
    print(f"neurônio {k + 1}: z = {W1[k, 0]}·{X[i, 0]} + {W1[k, 1]}·{X[i, 1]} {b1[k]:+} = {z1[k]:.2f}  ->  ReLU = {h[k]:.2f}")
print(f"saída: ŷ = {w2[0]}·{h[0]:.2f} + {w2[1]}·{h[1]:.2f} + {b2} = {y_hat:.2f}  ->  R$ {10 * y_hat:.2f}")

print("\\nas 12 corridas com os pesos de partida:")
for k in range(12):
    print(f"  {km[k]:>2} km {'pico ' if pico[k] else 'fora '} real R$ {preco[k]:5.2f}   rede R$ {10 * frente(X[k], W1, b1, w2, b2)[2]:5.2f}")
`,
  `${HEAD}

${FWD}

i = ${RIDE_FOCUS}
z1, h, y_hat = frente(X[i], W1, b1, w2, b2)
erro = (y_hat - y[i]) ** 2
print(f"ŷ = {y_hat:.2f}, y = {y[i]:.2f}, erro = (ŷ - y)² = {erro:.4f}")

# Regra da cadeia para w2[0] (neurônio 1 -> saída):
#   ∂erro/∂w2[0] = ∂erro/∂ŷ · ∂ŷ/∂w2[0] = 2(ŷ - y) · h[0]
d_yhat = 2 * (y_hat - y[i])
g = d_yhat * h[0]
print(f"∂erro/∂ŷ = 2(ŷ - y) = {d_yhat:.2f}")
print(f"∂ŷ/∂w2[0] = h[0] = {h[0]:.2f}")
print(f"∂erro/∂w2[0] = {d_yhat:.2f} · {h[0]:.2f} = {g:.4f}")

# Conferindo na prática: mexer w2[0] um pouquinho e ver o erro mudar
for delta in [0.1, 0.01, -0.01]:
    w2_novo = w2 + np.array([delta, 0])
    novo = (frente(X[i], W1, b1, w2_novo, b2)[2] - y[i]) ** 2
    print(f"w2[0] {delta:+}: erro muda {novo - erro:+.6f}   (a previsão do gradiente: {g * delta:+.6f})")
`,
  `${HEAD}

${FWD}

${BACK}

i = ${RIDE_FOCUS}
g_W1, g_b1, g_w2, g_b2 = tras(X[i], y[i], W1, b1, w2, b2)
print("gradientes, da saída para trás:")
print(f"  b2: {g_b2:+.4f}")
print(f"  w2: {np.round(g_w2, 4)}")
print(f"  b1: {np.round(g_b1, 4)}")
print(f"  W1: {np.round(g_W1, 4).tolist()}")

# Conferência: diferença finita, peso a peso (empurra +eps e -eps e mede o erro)
pesos = {"W1": W1, "b1": b1, "w2": w2, "b2": np.array(b2)}
grads = {"W1": g_W1, "b1": g_b1, "w2": g_w2, "b2": np.array(g_b2)}

def erro_com(p):
    return (frente(X[i], p["W1"], p["b1"], p["w2"], p["b2"])[2] - y[i]) ** 2

eps, pior = 1e-5, 0.0
print("\\npeso       backprop   diferença finita")
for nome, P in pesos.items():
    for idx in np.ndindex(P.shape):
        mais = {k: v.copy() for k, v in pesos.items()}
        menos = {k: v.copy() for k, v in pesos.items()}
        mais[nome][idx] += eps
        menos[nome][idx] -= eps
        numerico = (erro_com(mais) - erro_com(menos)) / (2 * eps)
        pior = max(pior, abs(numerico - grads[nome][idx]))
        print(f"{nome}{list(idx)!s:7} {grads[nome][idx]:+.6f}   {numerico:+.6f}")
print(f"maior diferença: {pior:.1e}")
`,
  `${HEAD}

${FWD}

${BACK}

def eqm(W1, b1, w2, b2):
    return np.mean([(frente(x, W1, b1, w2, b2)[2] - t) ** 2 for x, t in zip(X, y)])

eta = 0.05
print(f"passo   0: EQM {eqm(W1, b1, w2, b2):.4f}   erro típico R$ {10 * np.sqrt(eqm(W1, b1, w2, b2)):.2f}")
for passo in range(1, 501):
    grads = [tras(x, t, W1, b1, w2, b2) for x, t in zip(X, y)]  # backprop em cada corrida
    W1 = W1 - eta * np.mean([g[0] for g in grads], axis=0)        # e um passo de gradiente descendente
    b1 = b1 - eta * np.mean([g[1] for g in grads], axis=0)
    w2 = w2 - eta * np.mean([g[2] for g in grads], axis=0)
    b2 = b2 - eta * np.mean([g[3] for g in grads])
    if passo in (1, 10, 100, 500):
        e = eqm(W1, b1, w2, b2)
        print(f"passo {passo:3}: EQM {e:.4f}   erro típico R$ {10 * np.sqrt(e):.2f}")

print("\\ndepois do treino:")
for k in [0, 5, 6, 11]:
    print(f"  {km[k]:>2} km {'pico ' if pico[k] else 'fora '} real R$ {preco[k]:5.2f}   rede R$ {10 * frente(X[k], W1, b1, w2, b2)[2]:5.2f}")
`,
];

export const challenge11: Challenge = {
  prompt:
    'Complete grad_W1_00(x, y, W1, b1, w2, b2): o gradiente do erro (ŷ − y)² em relação a W1[0, 0], o peso da distância no neurônio 1. Pela regra da cadeia: 2(ŷ − y) · w2[0] · (1 se z1[0] > 0, senão 0) · x[0].',
  starter: `${HEAD}

${FWD}

def grad_W1_00(x, y, W1, b1, w2, b2):
    z1, h, y_hat = frente(x, W1, b1, w2, b2)
    # dica: siga a culpa da saída até o peso, multiplicando cada elo da cadeia
    ...

print(grad_W1_00(X[${RIDE_FOCUS}], y[${RIDE_FOCUS}], W1, b1, w2, b2))  # esperado: -0.216
`,
  test: `_esperado = ${JSON.stringify(G00)}
for _k in range(12):
    _g = grad_W1_00(X[_k], y[_k], W1, b1, w2, b2)
    assert _g is not None, "grad_W1_00 ainda devolve None: falta o return."
    assert abs(float(_g) - _esperado[_k]) < 1e-9, (
        f"Na corrida {_k} ({km[_k]} km) deu {float(_g):.4f}; o esperado é {_esperado[_k]:.4f}."
    )

def _erro(_W1, _k):
    return (frente(X[_k], _W1, b1, w2, b2)[2] - y[_k]) ** 2

_eps = 1e-6
for _k in [0, 3, 8]:
    _mais, _menos = W1.copy(), W1.copy()
    _mais[0, 0] += _eps
    _menos[0, 0] -= _eps
    _num = (_erro(_mais, _k) - _erro(_menos, _k)) / (2 * _eps)
    assert abs(float(grad_W1_00(X[_k], y[_k], W1, b1, w2, b2)) - _num) < 1e-6, "O valor não bate com a diferença finita."

_W1_off = np.array([[-1.0, 0.0], [0.4, 1.0]])  # neurônio 1 desligado (z1[0] < 0)
assert abs(float(grad_W1_00(X[${RIDE_FOCUS}], y[${RIDE_FOCUS}], _W1_off, b1, w2, b2))) < 1e-12, (
    "Com o neurônio 1 desligado pela ReLU, a culpa não passa: o gradiente tem de ser 0."
)
print(f"✓ gradiente de W1[0, 0] correto: {float(grad_W1_00(X[${RIDE_FOCUS}], y[${RIDE_FOCUS}], W1, b1, w2, b2)):.4f} na corrida de 6 km no pico")
`,
  solution: `${HEAD}

${FWD}

def grad_W1_00(x, y, W1, b1, w2, b2):
    z1, h, y_hat = frente(x, W1, b1, w2, b2)
    return 2 * (y_hat - y) * w2[0] * (1.0 if z1[0] > 0 else 0.0) * x[0]
`,
};
