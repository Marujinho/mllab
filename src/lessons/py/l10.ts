import { EMAIL_X, neuronZ, stepFn } from '../../data/neural';
import type { Challenge } from '../types';
import { NP_ATTACH, NP_EMAILS } from './neural';

/** As decisões do neurônio de pesos (1, 3, −8) e viés −2,5, para o teste conferir o Python com o TS. */
const HAND = EMAIL_X.map((x) => stepFn(neuronZ(x, [1, 3, -8], -2.5)));

export const python10: string[] = [
  `import numpy as np

${NP_EMAILS}

# Um neurônio: soma ponderada + viés. Mexa nos pesos, como nos sliders.
w = np.array([0.5, 1.0, -1.0])  # links, isca, contato
b = -1.0

z = X @ w + b            # uma soma ponderada por e-mail, de uma vez
decide = (z >= 0).astype(int)  # degrau: z >= 0 -> spam

for assunto, zi, d, real in zip(assuntos, z, decide, spam):
    marca = "ok " if d == real else "ERRO"
    print(f"{marca} z = {zi:+5.1f}  {'spam ' if d else 'caixa'}  {assunto}")
print(f"\\nacertos: {(decide == spam).sum()} de {len(spam)}")
`,
  `import numpy as np
import matplotlib.pyplot as plt

def degrau(z):
    return np.where(z >= 0, 1.0, 0.0)

def sigmoide(z):
    return 1 / (1 + np.exp(-z))

def relu(z):
    return np.maximum(0, z)

print("    z   degrau  sigmoide  ReLU")
for z in [-4, -1, -0.1, 0, 0.1, 1, 4]:
    print(f"{z:5}   {degrau(z):4.0f}    {sigmoide(z):6.3f}  {relu(z):5.1f}")

# O degrau pula de 0 para 1: mexer um pouco no peso quase nunca muda nada.
# A sigmoide responde a qualquer mexida: dá para saber para que lado melhorar.
z = np.linspace(-6, 6, 200)
for f, nome in [(degrau, "degrau"), (sigmoide, "sigmoide"), (relu, "ReLU")]:
    plt.plot(z, f(z), label=nome)
plt.ylim(-0.2, 2)
plt.xlabel("z = soma ponderada + viés")
plt.legend()
`,
  `import numpy as np
from sklearn.linear_model import LogisticRegression

${NP_EMAILS}

def sigmoide(z):
    return 1 / (1 + np.exp(-z))

# Treinar um neurônio sigmoide = regressão logística (aula 6), com gradiente descendente (aula 3)
w, b, eta = np.zeros(3), 0.0, 0.1
for epoca in range(1, 301):
    p = sigmoide(X @ w + b)
    erro = p - spam                 # o gradiente do log-loss na soma z
    w -= eta * X.T @ erro / len(X)
    b -= eta * erro.mean()
    if epoca in (1, 10, 100, 300):
        perda = -np.mean(spam * np.log(p) + (1 - spam) * np.log(1 - p))
        print(f"época {epoca:3}: log-loss {perda:.3f}")

p = sigmoide(X @ w + b)
print(f"\\nna mão:       w = {np.round(w, 3)}  b = {b:.3f}  acertos {((p >= 0.5) == spam).sum()} de 16")

# O mesmo neurônio no scikit-learn (C = 10: ele freia um pouco os pesos, mas o sentido é o mesmo)
modelo = LogisticRegression(C=10).fit(X, spam)
print(f"scikit-learn: w = {np.round(modelo.coef_[0], 2)}  b = {modelo.intercept_[0]:.2f}  acertos {(modelo.predict(X) == spam).sum()} de 16")

novo = [[2, 1, 0]]  # 2 links, fala "pix", remetente desconhecido
print(f"\\ne-mail novo: P(spam) = {modelo.predict_proba(novo)[0, 1]:.0%}")
`,
  `import numpy as np
from itertools import product
from sklearn.linear_model import Perceptron

${NP_ATTACH}

# Um neurônio só: testa uma grade de pesos e viés e guarda o que mais acerta
grade = np.arange(-3, 3.01, 0.25)
melhor = max(
    (((X @ np.array([w1, w2]) + b >= 0) == spam).sum(), w1, w2, b)
    for w1, w2, b in product(grade, grade, grade)
)
print(f"melhor neurônio sozinho: {melhor[0]} de 8 (w = {melhor[1]}, {melhor[2]}; b = {melhor[3]})")

p = Perceptron(max_iter=100, random_state=0).fit(X, spam)
print(f"Perceptron do scikit-learn: {(p.predict(X) == spam).sum()} de 8")

# Dois neurônios escondidos e um em cima, com pesos à mão
degrau = lambda z: (z >= 0).astype(int)
h1 = degrau(X @ np.array([1, -1]) - 0.5)   # "anexo calado": tem anexo e não fala dele
h2 = degrau(X @ np.array([-1, 1]) - 0.5)   # "anexo prometido": fala e não tem
saida = degrau(h1 + h2 - 0.5)              # spam se h1 OU h2
print(f"\\ncom dois neurônios + um em cima: {(saida == spam).sum()} de 8")
for a, x, s in zip(assuntos, X, saida):
    print(f"  anexo {x[0]} · fala {x[1]} -> {'spam ' if s else 'caixa'} {a}")
`,
];

export const challenge10: Challenge = {
  prompt:
    'Complete neuronio(x, w, b): a soma ponderada z = w·x + b, e devolva 1 (spam) se z ≥ 0, senão 0. Depois complete relu(z) = max(0, z); ela tem de funcionar com um número e com um array do numpy.',
  starter: `import numpy as np

${NP_EMAILS}

def neuronio(x, w, b):
    # dica: np.dot(w, x) faz a soma ponderada
    ...

def relu(z):
    ...

print(neuronio(X[1], [1, 3, -8], -2.5))  # "PIX GRÁTIS": esperado 1
print(relu(np.array([-2.0, 0.0, 3.5])))  # esperado [0. 0. 3.5]
`,
  test: `_w, _b = [1, 3, -8], -2.5
_d = [neuronio(_x, _w, _b) for _x in X]
assert all(_v is not None for _v in _d), "neuronio ainda devolve None: falta o return."
assert [int(_v) for _v in _d] == ${JSON.stringify(HAND)}, f"Com w = [1, 3, -8] e b = -2,5 as decisões deram {[int(_v) for _v in _d]}; confira a soma e o viés."
assert all(int(_v) == _s for _v, _s in zip(_d, spam)), "Esses pesos acertam os 16 e-mails; algo na conta está trocado."
assert int(neuronio([0, 0, 0], [1, 1, 1], 0)) == 1, "Com z = 0 exatamente, o degrau dá 1 (z >= 0)."
assert int(neuronio([1, 0], [-1, 5], 0.5)) == 0, "z = -1·1 + 5·0 + 0,5 = -0,5 deveria dar 0."
_r = relu(np.array([-2.0, 0.0, 3.5]))
assert _r is not None, "relu ainda devolve None: falta o return."
assert np.allclose(_r, [0, 0, 3.5]), f"relu([-2, 0, 3,5]) deu {_r}; o esperado é [0, 0, 3,5]."
assert float(relu(-1.5)) == 0 and float(relu(2.0)) == 2, "relu tem de funcionar com um número também."
print("✓ neurônio e ReLU corretos: os 16 e-mails decididos certo")
`,
  solution: `import numpy as np

${NP_EMAILS}

def neuronio(x, w, b):
    z = np.dot(w, x) + b
    return 1 if z >= 0 else 0

def relu(z):
    return np.maximum(0, z)
`,
};
