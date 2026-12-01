import { bestK, kCurve, K_VALUES, KNN_SEED, KNN_TEST, KNN_TRAIN } from '../../data/knn';
import type { Challenge } from '../types';
import { NP_PAIRS } from './dating';
import { PY_RNG } from './rng';

const BEST = bestK(kCurve(K_VALUES));

/** O mesmo gerador de src/data/knn.ts: mesmos swipes do laboratório. */
export const PY_GEN = `def gerar_swipes(n=${KNN_TRAIN + KNN_TEST}, semente=${KNN_SEED}):
    """Swipes simulados com as colunas da aula 4: km entre os dois, interesses em comum, deu match."""
    g = Sorteio(semente)
    linhas = []
    for _ in range(n):
        u = g.uniforme()
        km = arred(0.5 + 24.5 * u * u, 3)          # em metros; mais gente perto do que longe
        comum = math.floor(g.uniforme() * 4)       # 0 a 3 interesses em comum
        chance = min(0.95, max(0.03, 0.12 + 0.26 * comum - 0.015 * km))
        linhas.append((km, comum, int(g.uniforme() < chance)))
    return pd.DataFrame(linhas, columns=["km", "interesses", "deu_match"])`;

const HEAD = `import numpy as np
import pandas as pd

${PY_RNG}

${PY_GEN}

df = gerar_swipes()
colunas = ["km", "interesses"]
treino, teste = df.iloc[:${KNN_TRAIN}], df.iloc[${KNN_TRAIN}:]   # ${KNN_TRAIN} para treinar, ${KNN_TEST} para testar
novo = pd.DataFrame([{"km": 5, "interesses": 3}])   # mexa aqui: o swipe que queremos prever`;

const PREVER = `import numpy as np

def prever(X, y, novo, k):
    X = np.asarray(X, dtype=float)
    d = np.sqrt(((X - np.asarray(novo, dtype=float)) ** 2).sum(axis=1))
    perto = np.argsort(d, kind="stable")[:k]   # empate na distância: quem vem antes
    votos = int(np.sum(np.asarray(y)[perto]))
    return 1 if votos * 2 > len(perto) else 0`;

export const python15: string[] = [
  `import numpy as np

${NP_PAIRS}

X = np.column_stack([km, interesses])   # cada swipe vira um ponto: (km, interesses)

def distancia(a, b):
    return np.sqrt(((a - b) ** 2).sum())

a, b = 36, 0   # mexa aqui: dois swipes da tabela (36 é Ana vendo Bruno)
print(f"swipe {a}: {X[a][0]} km, {X[a][1]:.0f} interesses")
print(f"swipe {b}: {X[b][0]} km, {X[b][1]:.0f} interesses")
dif = np.abs(X[a] - X[b])
print(f"diferenças: {dif[0]:.1f} km e {dif[1]:.0f} interesses")
print(f"d = √({dif[0]:.1f}² + {dif[1]:.0f}²) = {distancia(X[a], X[b]):.2f}\\n")

# Os 5 swipes mais parecidos com o swipe a ("perfis parecidos com o seu")
d = np.sqrt(((X - X[a]) ** 2).sum(axis=1))
mais_perto = [i for i in np.argsort(d, kind="stable") if i != a][:5]
for i in mais_perto:
    print(f"  swipe {i:>2}: {km[i]:>4} km, {interesses[i]} interesses  d = {d[i]:.2f}  match? {'sim' if deu_match[i] else 'não'}")
`,
  `${HEAD}
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

k = 9   # mexa aqui
# padroniza (aula 5) e depois procura os k vizinhos
modelo = make_pipeline(StandardScaler(), KNeighborsClassifier(n_neighbors=k))
modelo.fit(treino[colunas], treino.deu_match)   # "treinar" é só guardar o treino

dist, idx = modelo[-1].kneighbors(modelo[:-1].transform(novo[colunas]))
print(f"os {k} swipes antigos mais parecidos com {novo.km[0]} km e {novo.interesses[0]} interesses:")
vizinhos = treino.iloc[idx[0]].assign(distancia=dist[0].round(2))
print(vizinhos.to_string())

votos = int(vizinhos.deu_match.sum())
print(f"\\nvotos: {votos} de {k} deram match")
print("previsão:", "match" if modelo.predict(novo[colunas])[0] == 1 else "sem match")
print(f"chance: {modelo.predict_proba(novo[colunas])[0][1]:.0%}")
`,
  `${HEAD}
import matplotlib.pyplot as plt
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

ks = [${K_VALUES.join(', ')}]
acc_treino, acc_teste = [], []
print("   k   treino   teste")
for k in ks:
    modelo = make_pipeline(StandardScaler(), KNeighborsClassifier(n_neighbors=k))
    modelo.fit(treino[colunas], treino.deu_match)
    acc_treino.append(modelo.score(treino[colunas], treino.deu_match))
    acc_teste.append(modelo.score(teste[colunas], teste.deu_match))
    print(f"{k:>4}   {acc_treino[-1]:>5.0%}   {acc_teste[-1]:>5.0%}")

melhor = ks[int(np.argmax(acc_teste))]
print(f"\\nmelhor no teste: k = {melhor}. k = 1 decora o treino; k = {ks[-1]} é só 'a maioria do app'.")

plt.plot(ks, acc_treino, marker="o", label="treino")
plt.plot(ks, acc_teste, marker="o", linestyle="dashed", label="teste")
plt.xscale("log")
plt.xlabel("k (vizinhos)")
plt.ylabel("acerto")
plt.legend()
`,
  `${HEAD}
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("desvio no treino:", treino[colunas].std(ddof=0).round(2).to_dict())
print("sem escala, 1 km pesa o mesmo que 1 interesse em comum.\\n")

k = ${BEST}
for nome, modelo in [("sem escala", KNeighborsClassifier(n_neighbors=k)),
                     ("padronizado", make_pipeline(StandardScaler(), KNeighborsClassifier(n_neighbors=k)))]:
    modelo.fit(treino[colunas], treino.deu_match)
    knn = modelo if nome == "sem escala" else modelo[-1]
    x = novo[colunas] if nome == "sem escala" else modelo[:-1].transform(novo[colunas])
    _, idx = knn.kneighbors(x)
    viz = treino.iloc[idx[0]]
    print(f"{nome}: acerto no teste {modelo.score(teste[colunas], teste.deu_match):.0%}")
    print(f"  vizinhos por interesses em comum: {viz.interesses.value_counts().sort_index().to_dict()}")
    print(f"  km dos vizinhos: de {viz.km.min():.1f} a {viz.km.max():.1f}")
    print(f"  previsão para o swipe novo: {'match' if modelo.predict(novo[colunas])[0] == 1 else 'sem match'}\\n")
`,
];

export const challenge15: Challenge = {
  prompt:
    'Complete prever(X, y, novo, k): calcule a distância de novo até cada linha de X, pegue os k mais próximos (empate na distância: quem vem antes na lista) e devolva 1 se mais da metade deles tem y = 1; senão, 0 (empate no voto dá 0).',
  starter: `import numpy as np

def prever(X, y, novo, k):
    X = np.asarray(X, dtype=float)
    # 1. d = distância de novo até cada linha de X
    # 2. os índices dos k menores d
    # 3. maioria dos votos (empate: 0)
    ...

X = [[1.0, 3], [2.0, 2], [9.0, 0], [12.0, 1], [1.5, 3]]   # km, interesses
y = [1, 1, 0, 0, 1]                                       # deu match?
print(prever(X, y, [2.0, 3], k=3))   # esperado: 1
print(prever(X, y, [10.0, 1], k=1))  # esperado: 0
`,
  solution: PREVER,
  test: `_X = [[1.0, 3], [2.0, 2], [9.0, 0], [12.0, 1], [1.5, 3]]
_y = [1, 1, 0, 0, 1]
_casos = [([2.0, 3], 3, 1), ([10.0, 1], 1, 0), ([10.0, 1], 2, 0), ([1.0, 3], 1, 1), ([5.0, 1], 5, 1)]
for _novo, _k, _esperado in _casos:
    _r = prever(_X, _y, _novo, _k)
    assert _r is not None, "prever ainda devolve None: falta o return."
    assert int(_r) == _esperado, f"prever(novo={_novo}, k={_k}) deu {_r}, o esperado é {_esperado}."
assert int(prever([[0, 0], [0, 2]], [1, 0], [0, 1], 2)) == 0, "um voto para cada lado é empate: devolva 0."
assert int(prever([[0, 0], [0, 2], [5, 5]], [1, 0, 0], [0, 1], 1)) == 1, "empate na distância: vale quem vem antes na lista."
print("✓ prever correto: k vizinhos, maioria, empate dá 0.")
`,
};
