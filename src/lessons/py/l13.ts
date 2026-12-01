import { FOREST_MAX_FEATURES, FOREST_SEED, GYM_FEATURES, GYM_N, GYM_SEED, GYM_TRAIN_SIZE, PLANS } from '../../data/forest';
import type { Challenge } from '../types';
import { PY_RNG } from './rng';

const COLS = [...GYM_FEATURES.map((f) => `"${f.py}"`), '"cancelou"'].join(', ');

/** O mesmo gerador de src/data/forest.ts: os mesmos 200 clientes do laboratório. */
export const PY_GYM = `${PY_RNG}

def gerar_clientes(n=${GYM_N}, semente=${GYM_SEED}):
    """Clientes simulados de uma academia: uso, plano e se cancelaram no mês seguinte."""
    g = Sorteio(semente)
    linhas = []
    for _ in range(n):
        meses = 1 + math.floor(g.uniforme() * 36)
        visitas = int(min(20, max(0, arred(9 + 4.5 * g.normal()))))
        mensalidade = [${PLANS.join(', ')}][math.floor(g.uniforme() * 4)]
        aulas = 0 if g.uniforme() < 0.45 else 1 + math.floor(g.uniforme() * 12)
        idade = 18 + math.floor(g.uniforme() * 48)
        risco = 1.1 - 0.09 * visitas + 0.005 * (mensalidade - 99) - 0.05 * aulas
        if meses <= 4:
            risco += 0.25   # recém-matriculado
        if visitas <= 4 and meses <= 12:
            risco += 0.2    # novo e sumido
        cancelou = int(g.uniforme() < min(0.95, max(0.03, risco)))
        linhas.append((visitas, meses, mensalidade, aulas, idade, cancelou))
    return pd.DataFrame(linhas, columns=[${COLS}])

df = gerar_clientes()
features = [${GYM_FEATURES.map((f) => `"${f.py}"`).join(', ')}]
treino, teste = df.iloc[:${GYM_TRAIN_SIZE}], df.iloc[${GYM_TRAIN_SIZE}:]   # ${GYM_TRAIN_SIZE} para treinar, ${GYM_N - GYM_TRAIN_SIZE} para testar
X, y = treino[features].to_numpy(), treino["cancelou"].to_numpy()
Xt, yt = teste[features].to_numpy(), teste["cancelou"].to_numpy()`;

const HEAD = `import pandas as pd

${PY_GYM}`;

const VOTAR = `def votar(votos):
    # cancela (1) se mais da metade das árvores votou 1; empate fica (0)
    return 1 if sum(votos) * 2 > len(votos) else 0`;

export const python13: string[] = [
  `${HEAD}
from sklearn.tree import DecisionTreeClassifier

print(df.head())
print(f"\\n{len(df)} clientes, {df.cancelou.sum()} cancelaram ({df.cancelou.mean():.0%})\\n")

# A mesma árvore, sem limite de profundidade, treinada sem 15 clientes diferentes a cada vez:
for bloco in range(5):
    fora = range(15 * bloco, 15 * bloco + 15)
    parte = treino.drop(index=fora)
    arvore = DecisionTreeClassifier(random_state=0).fit(parte[features].to_numpy(), parte.cancelou)
    t = arvore.tree_
    raiz = f"{features[t.feature[0]]} > {t.threshold[0]:.1f}"
    acerto = arvore.score(Xt, yt)
    print(f"sem os clientes {fora[0] + 1:>3}-{fora[-1] + 1:<3}  raiz: {raiz:<20}  folhas: {arvore.get_n_leaves():>2}  teste: {acerto:.0%}")
`,
  `${HEAD}

n = len(treino)
g = Sorteio(${FOREST_SEED} + 1)   # o mesmo sorteio da árvore 1 do laboratório

# Bootstrap: n sorteios COM reposição. Uns clientes vêm repetidos, outros ficam de fora.
sacola = [math.floor(g.uniforme() * n) for _ in range(n)]
vezes = pd.Series(sacola).value_counts()
print(f"{n} sorteios: {vezes.size} clientes diferentes")
print(f"fora da sacola: {n - vezes.size} ({(n - vezes.size) / n:.0%}); em média, 1/e ≈ 37%")
print("os mais sorteados (cliente: vezes):", vezes.head(3).to_dict())

# Sorteio de features: em cada nó a árvore só pode olhar ${FOREST_MAX_FEATURES} das ${GYM_FEATURES.length} colunas.
colunas = list(range(len(features)))
for i in range(${FOREST_MAX_FEATURES}):
    j = i + math.floor(g.uniforme() * (len(features) - i))
    colunas[i], colunas[j] = colunas[j], colunas[i]
print("\\na raiz da árvore 1 só pode perguntar sobre:", [features[c] for c in sorted(colunas[:${FOREST_MAX_FEATURES}])])
`,
  `${HEAD}
import matplotlib.pyplot as plt
from sklearn.ensemble import RandomForestClassifier
from sklearn.tree import DecisionTreeClassifier

arvore = DecisionTreeClassifier(random_state=0).fit(X, y)
print(f"uma árvore: {arvore.score(Xt, yt):.0%} no teste\\n")

quantas = [1, 3, 5, 10, 20, 40, 60, 100]
acertos = []
for k in quantas:
    floresta = RandomForestClassifier(n_estimators=k, max_features=${FOREST_MAX_FEATURES}, random_state=0).fit(X, y)
    acertos.append(floresta.score(Xt, yt))
    print(f"floresta com {k:>3} árvores: {acertos[-1]:.0%}")

# Os votos de cada árvore para o primeiro cliente do teste (a floresta de 100):
votos = [int(t.predict(Xt[:1])[0]) for t in floresta.estimators_]
print(f"\\ncliente 1 do teste: {sum(votos)} de {len(votos)} árvores dizem que cancela")

plt.plot(quantas, acertos, marker="o", label="floresta")
plt.axhline(arvore.score(Xt, yt), linestyle="dotted", label="uma árvore")
plt.xlabel("número de árvores")
plt.ylabel("acerto no teste")
plt.legend()
`,
  `${HEAD}
import matplotlib.pyplot as plt
from sklearn.ensemble import RandomForestClassifier

floresta = RandomForestClassifier(n_estimators=100, max_features=${FOREST_MAX_FEATURES}, random_state=0).fit(X, y)
print(f"floresta: {floresta.score(Xt, yt):.0%} no teste\\n")

importancia = pd.Series(floresta.feature_importances_, index=features).sort_values()
print(importancia.round(3))   # soma 1

# Um cliente novo (mexa nos números):
novo = [[3, 2, 199, 0, 30]]   # visitas, meses de casa, mensalidade, aulas em grupo, idade
chance = floresta.predict_proba(novo)[0, 1]   # fração das árvores que dizem "cancela"
print(f"\\nchance de cancelar: {chance:.0%}")

plt.barh(importancia.index, importancia.values)
plt.xlabel("importância (redução média do Gini)")
`,
];

export const challenge13: Challenge = {
  prompt:
    'Complete votar(votos): recebe a lista de votos das árvores (1 = cancela, 0 = fica) e devolve 1 se mais da metade votou 1, senão 0. Empate fica (0), e uma lista vazia também dá 0.',
  starter: `def votar(votos):
    # conte os votos 1 e compare com a metade
    ...

print(votar([1, 1, 0]))      # 1
print(votar([1, 0, 0, 1]))   # empate: 0
`,
  solution: VOTAR,
  test: `_casos = [([1, 1, 0], 1), ([1, 0, 0], 0), ([1, 0, 0, 1], 0), ([1], 1), ([0], 0), ([], 0), ([1] * 51 + [0] * 49, 1)]
for _v, _esperado in _casos:
    _r = votar(_v)
    assert _r is not None, "votar ainda devolve None: falta o return."
    assert _r == _esperado, f"votar({_v if len(_v) < 10 else 'lista de ' + str(len(_v))}) deu {_r}, o esperado é {_esperado}."
assert votar([True, True, False]) == 1, "votar deveria aceitar True/False também (True conta como 1)."
print("✓ votação correta: a maioria decide e o empate fica.")
`,
};
