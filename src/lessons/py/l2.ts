import type { Challenge } from '../types';
import { NP_DATA } from './data';

export const python2: string[] = [
  `import numpy as np

${NP_DATA}

w, b = 5.0, 150.0  # mexa aqui, como nos sliders

previsto = w * area + b  # ŷ = w·x + b, para todos os apês de uma vez

for x, real, y_hat in zip(area, preco, previsto):
    print(f"{x:>4} m²   real {real:>5}   previsto {y_hat:>7.1f}")
`,
  `import numpy as np
import matplotlib.pyplot as plt

${NP_DATA}

w, b = 5.0, 150.0
previsto = w * area + b
erro = previsto - preco
eqm = np.mean(erro ** 2)

print("erros:", erro.round().astype(int).tolist())
print(f"EQM = {eqm:.0f}")
print(f"erro típico = R$ {np.sqrt(eqm):.0f} mil")

plt.scatter(area, preco, s=14)
plt.plot(area, previsto)
plt.vlines(area, preco, previsto, linestyles="dotted", colors="#f59e0b")
plt.xlabel("área (m²)")
plt.ylabel("preço (R$ mil)")
`,
  `import numpy as np
from sklearn.linear_model import LinearRegression

${NP_DATA}

# Mínimos quadrados, na mão:
x_m, y_m = area.mean(), preco.mean()
w = np.sum((area - x_m) * (preco - y_m)) / np.sum((area - x_m) ** 2)
b = y_m - w * x_m
print(f"na mão:       w = {w:.2f}   b = {b:.1f}")

# O mesmo, com scikit-learn:
modelo = LinearRegression().fit(area.reshape(-1, 1), preco)
print(f"scikit-learn: w = {modelo.coef_[0]:.2f}   b = {modelo.intercept_:.1f}")

eqm = np.mean((w * area + b - preco) ** 2)
print(f"EQM mínimo = {eqm:.0f}")
`,
  `import numpy as np
from sklearn.linear_model import LinearRegression

${NP_DATA}

modelo = LinearRegression().fit(area.reshape(-1, 1), preco)

novos = np.array([[30], [75], [120]])  # apartamentos que o modelo nunca viu
for (a,), p in zip(novos, modelo.predict(novos)):
    print(f"{a:>4} m²  ->  R$ {p:.0f} mil")
`,
];

export const challenge2: Challenge = {
  prompt: 'Complete a função eqm(w, b) para que ela devolva o erro quadrático médio da reta w·x + b nos dez apartamentos.',
  starter: `import numpy as np

${NP_DATA}

def eqm(w, b):
    # devolva a média de (previsto - real) ao quadrado
    ...

print(eqm(9.06, 50.1))
`,
  test: `def _ref(w, b):
    return float(np.mean((w * area + b - preco) ** 2))

for _w, _b in [(5, 150), (9.06, 50.1), (0, 0)]:
    _r = eqm(_w, _b)
    assert _r is not None, "eqm ainda devolve None: falta o return."
    assert abs(_r - _ref(_w, _b)) <= 1e-6 * max(1.0, _ref(_w, _b)), (
        f"eqm({_w}, {_b}) deu {_r:.1f}, o esperado é {_ref(_w, _b):.1f}."
    )
print("✓ eqm correto. Com a melhor reta:", round(eqm(9.06, 50.1)))
`,
};
