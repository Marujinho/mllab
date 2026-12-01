import { HARD_C, KERNEL_C, OUTLIER, REVIEWS, SCHEDULED, type Review } from '../../data/svm';
import type { Challenge } from '../types';

const list = (rows: Review[], get: (p: Review) => number) => rows.map(get).join(', ');

/** As 30 avaliações da aula, geradas a partir de src/data/svm.ts. */
export const PY_REVIEWS = `# atraso em minutos, nota do entregador no app, avaliação do restaurante: 1 = positiva, 0 = negativa
df = pd.DataFrame({
    "atraso_min": [${list(REVIEWS, (p) => p.delay)}],
    "nota_entregador": [${list(REVIEWS, (p) => p.rating)}],
    "positiva": [${list(REVIEWS, (p) => (p.positive ? 1 : 0))}],
})
fora_da_curva = pd.DataFrame([{"atraso_min": ${OUTLIER.delay}, "nota_entregador": ${OUTLIER.rating}, "positiva": ${OUTLIER.positive ? 1 : 0}}])
colunas = ["atraso_min", "nota_entregador"]`;

/** Os 36 pedidos agendados: diferença em minutos do horário marcado (negativo = chegou antes). */
export const PY_SCHEDULED = `# pedidos agendados: diferença do horário marcado em minutos (negativo = chegou antes)
ag = pd.DataFrame({
    "diferenca_min": [${list(SCHEDULED, (p) => p.delay)}],
    "nota_entregador": [${list(SCHEDULED, (p) => p.rating)}],
    "positiva": [${list(SCHEDULED, (p) => (p.positive ? 1 : 0))}],
})`;

const FOLGA = `def folga(w, b, X, y):
    w = np.asarray(w, dtype=float)
    distancias = y * (X @ w + b) / np.linalg.norm(w)
    return distancias.min()`;

export const python16: string[] = [
  `import numpy as np
import pandas as pd
import matplotlib.pyplot as plt

${PY_REVIEWS}

# Padronizar (aula 05): minutos e nota viram a mesma régua, e a distância faz sentido.
Z = (df[colunas] - df[colunas].mean()) / df[colunas].std(ddof=0)
y = np.where(df.positiva == 1, 1, -1)

${FOLGA}

# Retas escritas como: nota = inclinação · atraso + altura (positiva acima da reta)
for inclinacao, altura in [(0.04, 3.25), (0.05, 2.95), (0.0529, 2.903)]:
    # a mesma reta nas colunas padronizadas
    w = np.array([-inclinacao * df.atraso_min.std(ddof=0), df.nota_entregador.std(ddof=0)])
    b = df.nota_entregador.mean() - inclinacao * df.atraso_min.mean() - altura
    erros = int((y * (Z.values @ w + b) < 0).sum())
    print(f"nota = {inclinacao:.4f}·atraso + {altura:.3f}   erros: {erros}   folga: {folga(w, b, Z.values, y):.3f}")

cores = np.where(df.positiva == 1, "#16a34a", "#dc2626")
plt.scatter(df.atraso_min, df.nota_entregador, c=cores, s=18)
x = np.array([0, 40])
plt.plot(x, 0.04 * x + 3.25, "--", label="separa, folga pequena")
plt.plot(x, 0.0529 * x + 2.903, label="maior folga")
plt.xlabel("atraso (min)")
plt.ylabel("nota do entregador")
plt.legend()
`,
  `import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

${PY_REVIEWS}

escala = StandardScaler().fit(df[colunas])
Z = escala.transform(df[colunas])
svm = SVC(kernel="linear", C=${HARD_C}).fit(Z, df.positiva)   # C enorme: margem dura

w, b = svm.coef_[0], svm.intercept_[0]
print(f"w = {w.round(3)}   b = {b:.3f}")
print(f"largura da faixa: 2/‖w‖ = {2 / np.linalg.norm(w):.3f} (padronizada)")
print(f"em minutos, com a nota fixa: {2 / abs(w[0]) * escala.scale_[0]:.1f} min\\n")
print("vetores de suporte (as únicas avaliações que definem a reta):")
print(df.iloc[svm.support_])

# A reta (f = 0) e as bordas da faixa (f = −1 e f = +1)
xx, yy = np.meshgrid(np.linspace(0, 40, 200), np.linspace(2.8, 5.2, 200))
f = svm.decision_function(escala.transform(pd.DataFrame({"atraso_min": xx.ravel(), "nota_entregador": yy.ravel()})))
plt.contour(xx, yy, f.reshape(xx.shape), levels=[-1, 0, 1], linestyles=["--", "-", "--"], colors="k")
plt.scatter(df.atraso_min, df.nota_entregador, c=np.where(df.positiva == 1, "#16a34a", "#dc2626"), s=18)
sv = df.iloc[svm.support_]
plt.scatter(sv.atraso_min, sv.nota_entregador, s=120, facecolors="none", edgecolors="k")
plt.xlabel("atraso (min)")
plt.ylabel("nota do entregador")
`,
  `import numpy as np
import pandas as pd
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

${PY_REVIEWS}

todas = pd.concat([df, fora_da_curva], ignore_index=True)   # 25 min de atraso, mas positiva
escala = StandardScaler().fit(todas[colunas])
Z = escala.transform(todas[colunas])

print("     C   faixa (min)   vetores de suporte   acerto no treino   a fora da curva")
for C in [0.03, 0.1, 0.3, 1, 3, 10, 100, ${HARD_C}]:
    svm = SVC(kernel="linear", C=C).fit(Z, todas.positiva)
    faixa = 2 / abs(svm.coef_[0][0]) * escala.scale_[0]
    fora = "acerta" if svm.predict(Z[-1:])[0] == 1 else "ignora"
    print(f"{C:>6}   {faixa:>11.1f}   {len(svm.support_):>18}   {svm.score(Z, todas.positiva):>16.0%}   {fora}")
`,
  `import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

${PY_SCHEDULED}

X, y = ag[["diferenca_min", "nota_entregador"]], ag.positiva

reta = make_pipeline(StandardScaler(), SVC(kernel="linear", C=${KERNEL_C})).fit(X, y)
print(f"linear:          acerto {reta.score(X, y):.0%}")
for gamma in [0.3, 1, 30]:
    rbf = make_pipeline(StandardScaler(), SVC(kernel="rbf", C=${KERNEL_C}, gamma=gamma)).fit(X, y)
    n_sv = len(rbf[-1].support_)
    print(f"rbf gamma={gamma:<4}  acerto {rbf.score(X, y):.0%}   vetores de suporte: {n_sv}")

# Fronteira curva com gamma = 1
rbf = make_pipeline(StandardScaler(), SVC(kernel="rbf", C=${KERNEL_C}, gamma=1)).fit(X, y)
novo = pd.DataFrame({"diferenca_min": [-20, 0, 25], "nota_entregador": [4.5, 4.5, 4.5]})
print("\\n20 min antes, na hora, 25 min depois:", rbf.predict(novo).tolist())

xx, yy = np.meshgrid(np.linspace(-30, 35, 200), np.linspace(2.8, 5.2, 200))
grade = pd.DataFrame({"diferenca_min": xx.ravel(), "nota_entregador": yy.ravel()})
plt.contour(xx, yy, rbf.decision_function(grade).reshape(xx.shape), levels=[0], colors="k")
plt.scatter(ag.diferenca_min, ag.nota_entregador, c=np.where(y == 1, "#16a34a", "#dc2626"), s=18)
plt.xlabel("diferença do horário marcado (min)")
plt.ylabel("nota do entregador")
`,
];

export const challenge16: Challenge = {
  prompt:
    'Complete folga(w, b, X, y): para cada avaliação, a distância com sinal até a reta é y·(w·x + b)/‖w‖ (y = +1 positiva, −1 negativa). Devolva a menor delas: é a folga da reta. Negativa quer dizer que alguma avaliação ficou do lado errado.',
  starter: `import numpy as np

def folga(w, b, X, y):
    # X: uma linha por avaliação (já padronizada); y: +1 ou −1
    ...

X = np.array([[0.0, 1.0], [0.0, -1.0]])
y = np.array([1, -1])
print(folga([0, 1], 0, X, y))   # a reta y = 0 fica a 1 de cada ponto: 1.0
`,
  solution: `import numpy as np

${FOLGA}`,
  test: `import numpy as np
_X = np.array([[0.0, 1.0], [0.0, -1.0], [2.0, 3.0]])
_y = np.array([1, -1, 1])
_f = folga([0, 1], 0, _X, _y)
assert _f is not None, "folga ainda devolve None: falta o return."
assert abs(_f - 1.0) < 1e-9, f"com w = [0, 1] e b = 0, a folga é 1.0; deu {_f}."
assert abs(folga([0, 2], 0, _X, _y) - 1.0) < 1e-9, "dobrar w não muda a reta: divida por ‖w‖."
assert abs(folga([0, 1], -0.5, _X, _y) - 0.5) < 1e-9, "com b = −0.5 a reta sobe e a folga cai para 0.5."
assert folga([0, -1], 0, _X, _y) < 0, "com w invertido as avaliações ficam do lado errado: a folga tem de ser negativa."
assert abs(folga([3, 4], 0, np.array([[3.0, 4.0]]), np.array([1])) - 5.0) < 1e-9, "‖[3, 4]‖ = 5: confira a divisão."
print("✓ folga correta: a menor distância com sinal até a reta.")
`,
};
