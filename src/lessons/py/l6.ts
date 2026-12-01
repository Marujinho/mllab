import { KM, logLoss, MATCH, predictProba } from '../../data/dating';
import type { Challenge } from '../types';
import { NP_PAIRS } from './dating';

const SIG = `def sigmoide(z):
    return 1 / (1 + np.exp(-z))`;

/** O log-loss do laboratório para w = −0,616 e b = 1,351, para o teste conferir o Python com o TS. */
const TS_LOSS = logLoss(MATCH, predictProba(-0.616, 1.351, KM));

export const python6: string[] = [
  `import numpy as np
from sklearn.linear_model import LinearRegression

${NP_PAIRS}

# Uma reta, como na aula 2, tentando prever 0 (não) ou 1 (match)
reta = LinearRegression().fit(km.reshape(-1, 1), deu_match)
print(f"reta: ŷ = {reta.coef_[0]:.3f} · km + {reta.intercept_:.3f}\\n")

for d in [0, 1.5, 6, 15, 25, 40]:
    y = reta.predict([[d]])[0]
    aviso = "   <- fora de 0 a 1: não é probabilidade!" if y < 0 or y > 1 else ""
    print(f"{d:>5} km  ->  {y:+.2f}{aviso}")
`,
  `import numpy as np

${NP_PAIRS}

${SIG}

# A sigmoide espreme qualquer número entre 0 e 1
for z in [-6, -2, 0, 2, 6]:
    print(f"σ({z:+}) = {sigmoide(z):.3f}")

w, b = -0.6, 1.3  # mexa aqui, como nos sliders
print("\\n   km   p(match)   matches reais nessa distância")
for d in [1.5, 3.2, 4.5, 6.3, 7.5, 14.7, 25.9]:
    p_d = sigmoide(w * d + b)
    aqui = deu_match[km == d]
    print(f"{d:>5}   {p_d:>7.0%}    {aqui.sum()} de {len(aqui)}")
`,
  `import numpy as np
from sklearn.linear_model import LogisticRegression

${NP_PAIRS}

${SIG}

def log_loss(y, p):
    p = np.clip(p, 1e-15, 1 - 1e-15)
    return -np.mean(y * np.log(p) + (1 - y) * np.log(1 - p))

# Errar com muita confiança custa caro no log-loss; no EQM, nem tanto
for p in [0.9, 0.5, 0.1, 0.01]:
    print(f"era match, o modelo disse {p:>4.0%}:  log-loss {-np.log(p):.2f}   EQM {(1 - p) ** 2:.2f}")

# Gradiente descendente no log-loss (km padronizado para convergir rápido)
m, s = km.mean(), km.std()
z = (km - m) / s
w, b = 0.0, 0.0
for passo in range(4000):
    erro = sigmoide(w * z + b) - deu_match
    w, b = w - 0.5 * np.mean(erro * z), b - 0.5 * np.mean(erro)
w, b = w / s, b - w * m / s  # de volta para km
print(f"\\nna mão:       w = {w:.3f}   b = {b:.3f}   log-loss {log_loss(deu_match, sigmoide(w * km + b)):.3f}")

# O mesmo com scikit-learn (C grande = sem regularização, assunto de outra aula)
modelo = LogisticRegression(C=1e6).fit(km.reshape(-1, 1), deu_match)
print(f"scikit-learn: w = {modelo.coef_[0][0]:.3f}   b = {modelo.intercept_[0]:.3f}")
`,
  `import numpy as np
from sklearn.linear_model import LogisticRegression

${NP_PAIRS}

# Agora com duas features: distância e interesses em comum
X = np.column_stack([km, interesses])
modelo = LogisticRegression().fit(X, deu_match)
p = modelo.predict_proba(X)[:, 1]  # coluna 1 = probabilidade de match

for limiar in [0.2, 0.5, 0.8]:
    sim = p >= limiar
    acertos = (sim == deu_match).sum()
    alarmes = (sim & (deu_match == 0)).sum()   # disse match, não era
    perdidos = (~sim & (deu_match == 1)).sum() # era match, disse não
    print(f"limiar {limiar:.0%}: {acertos}/{len(p)} acertos · {alarmes} alarmes falsos · {perdidos} matches perdidos")

novo = [[2.0, 2], [12.0, 0]]  # 2 km e 2 interesses; 12 km e nenhum
for (d, c), pi in zip(novo, modelo.predict_proba(novo)[:, 1]):
    print(f"\\npar novo a {d} km com {c} interesses em comum: {pi:.0%} de chance de match")
`,
];

export const challenge6: Challenge = {
  prompt:
    'Complete log_loss(y, p): y são os rótulos (1 = deu match, 0 = não) e p as probabilidades previstas. Devolva −média( y·log(p) + (1 − y)·log(1 − p) ).',
  starter: `import numpy as np

${NP_PAIRS}

${SIG}

def log_loss(y, p):
    # dica: np.log e np.mean funcionam no array inteiro de uma vez
    ...

print(log_loss(deu_match, sigmoide(-0.616 * km + 1.351)))
`,
  test: `_p = sigmoide(-0.616 * km + 1.351)
_r = log_loss(deu_match, _p)
assert _r is not None, "log_loss ainda devolve None: falta o return."
_ref = float(-np.mean(deu_match * np.log(_p) + (1 - deu_match) * np.log(1 - _p)))
assert abs(_r - _ref) < 1e-9, f"log_loss nos 48 pares deu {_r:.4f}; o esperado é {_ref:.4f}."
assert abs(_r - ${TS_LOSS}) < 1e-9, "O valor não bate com o do laboratório."
_dois = log_loss(np.array([1, 0]), np.array([0.9, 0.2]))
assert abs(_dois - (-(np.log(0.9) + np.log(0.8)) / 2)) < 1e-9, (
    f"Com y = [1, 0] e p = [0,9, 0,2] deu {_dois:.4f}; o esperado é 0,1643. O log-loss é positivo e é uma média."
)
assert abs(log_loss(np.array([1]), np.array([0.5])) - np.log(2)) < 1e-9, "Um chute de 50% custa log(2) ≈ 0,693."
print(f"✓ log_loss correto: {_r:.3f} nos 48 pares")
`,
  solution: `import numpy as np

${NP_PAIRS}

${SIG}

def log_loss(y, p):
    return -np.mean(y * np.log(p) + (1 - y) * np.log(1 - p))
`,
};
