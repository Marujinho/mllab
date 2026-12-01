import { BOOST_DEPTH, FLAT_FEATURES, FLAT_N, FLAT_SEED, FLAT_TRAIN_SIZE, MAX_ROUNDS } from '../../data/boosting';
import type { Challenge } from '../types';
import { PY_RNG } from './rng';

const FEATS = FLAT_FEATURES.map((f) => `"${f.py}"`).join(', ');

/** O mesmo gerador de src/data/boosting.ts: os mesmos 200 apartamentos do laboratório. */
export const PY_FLATS = `${PY_RNG}

def gerar_apartamentos(n=${FLAT_N}, semente=${FLAT_SEED}):
    """Apartamentos para alugar (simulados): área, quartos, metrô, andar e o aluguel em R$."""
    g = Sorteio(semente)
    linhas = []
    for _ in range(n):
        area = 25 + math.floor(g.uniforme() * 96)
        quartos = 1 if area < 45 else 2 if area < 75 else 3
        metro = 100 + 50 * math.floor(g.uniforme() * 59)   # metros até a estação
        andar = math.floor(g.uniforme() * 21)
        perto = 700 if metro <= 500 else 300 if metro <= 1200 else 0
        bruto = 500 + 30 * area + 200 * (quartos - 1) + perto + 15 * andar + 300 * g.normal()
        aluguel = int(10 * arred(bruto / 10))
        linhas.append((area, quartos, metro, andar, aluguel))
    return pd.DataFrame(linhas, columns=[${FEATS}, "aluguel"])

df = gerar_apartamentos()
features = [${FEATS}]
treino, teste = df.iloc[:${FLAT_TRAIN_SIZE}], df.iloc[${FLAT_TRAIN_SIZE}:]   # ${FLAT_TRAIN_SIZE} para treinar, ${FLAT_N - FLAT_TRAIN_SIZE} para testar
X, y = treino[features].to_numpy(), treino["aluguel"].to_numpy()
Xt, yt = teste[features].to_numpy(), teste["aluguel"].to_numpy()

def rmse(real, previsto):
    return np.sqrt(np.mean((real - previsto) ** 2))`;

const HEAD = `import numpy as np
import pandas as pd

${PY_FLATS}`;

const SOLUTION = `def residuos(reais, previstos):
    return [r - p for r, p in zip(reais, previstos)]

def atualizar(previstos, correcoes, taxa):
    return [p + taxa * c for p, c in zip(previstos, correcoes)]`;

export const python14: string[] = [
  `${HEAD}
import matplotlib.pyplot as plt

print(df.head())

# Rodada 0: o palpite mais simples é a média do treino, igual para todo apartamento.
media = y.mean()
previsto = np.full(len(y), media)
residuo = y - previsto   # quanto falta (+) ou sobra (−) em cada um
print(f"\\nmédia do aluguel: R$ {media:.0f}")
print(f"erro típico (RMSE) chutando a média: R$ {rmse(y, previsto):.0f}")
print(treino.assign(residuo=residuo.round()).head()[["area_m2", "aluguel", "residuo"]])

plt.scatter(treino.area_m2, y, s=12)
plt.axhline(media, color="#f59e0b")
plt.vlines(treino.area_m2, previsto, y, linestyles="dotted", colors="#94a3b8")
plt.xlabel("área (m²)")
plt.ylabel("aluguel (R$)")
`,
  `${HEAD}
from sklearn.tree import DecisionTreeRegressor, export_text

taxa = 0.3   # mexa aqui: quanto da correção da árvore aceitar
previsto = np.full(len(y), y.mean())
residuo = y - previsto

# Uma árvore rasa aprende os RESÍDUOS, não o aluguel:
arvore = DecisionTreeRegressor(max_depth=${BOOST_DEPTH}, random_state=0).fit(X, residuo)
print(export_text(arvore, feature_names=features, decimals=1))

novo = previsto + taxa * arvore.predict(X)
print(f"RMSE antes: R$ {rmse(y, previsto):.0f}")
print(f"RMSE depois de 1 rodada (taxa {taxa}): R$ {rmse(y, novo):.0f}")
`,
  `${HEAD}
import matplotlib.pyplot as plt
from sklearn.tree import DecisionTreeRegressor

taxa, rodadas = 0.1, ${MAX_ROUNDS}   # mexa aqui
previsto = np.full(len(y), y.mean())
previsto_t = np.full(len(yt), y.mean())
erro_treino, erro_teste = [rmse(y, previsto)], [rmse(yt, previsto_t)]

for r in range(rodadas):
    arvore = DecisionTreeRegressor(max_depth=${BOOST_DEPTH}, random_state=0).fit(X, y - previsto)
    previsto = previsto + taxa * arvore.predict(X)
    previsto_t = previsto_t + taxa * arvore.predict(Xt)
    erro_treino.append(rmse(y, previsto))
    erro_teste.append(rmse(yt, previsto_t))

melhor = int(np.argmin(erro_teste))
print(f"melhor rodada no teste: {melhor} (RMSE R$ {erro_teste[melhor]:.0f})")
print(f"depois de {rodadas}: treino R$ {erro_treino[-1]:.0f}, teste R$ {erro_teste[-1]:.0f}")

plt.plot(erro_treino, label="treino")
plt.plot(erro_teste, label="teste")
plt.axvline(melhor, linestyle="dotted")
plt.xlabel("rodada")
plt.ylabel("RMSE (R$)")
plt.legend()
`,
  `${HEAD}
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestRegressor

# O boosting pronto do scikit-learn. Separa 20% do treino e para quando não melhora mais.
gb = HistGradientBoostingRegressor(learning_rate=0.1, max_iter=500, max_depth=${BOOST_DEPTH},
                                   early_stopping=True, validation_fraction=0.2, random_state=0)
gb.fit(X, y)
print(f"boosting: {gb.n_iter_} rodadas, RMSE no teste R$ {rmse(yt, gb.predict(Xt)):.0f}")

rf = RandomForestRegressor(n_estimators=200, random_state=0).fit(X, y)
print(f"floresta (aula 13): RMSE no teste R$ {rmse(yt, rf.predict(Xt)):.0f}")

# XGBoost, LightGBM e CatBoost fazem a mesma coisa, mais rápido e com mais truques
# (são pacotes à parte do scikit-learn). Com o XGBoost seria, por exemplo:
#   from xgboost import XGBRegressor
#   XGBRegressor(n_estimators=500, learning_rate=0.1, max_depth=${BOOST_DEPTH}).fit(X, y)

novo = [[60, 2, 400, 8]]   # área, quartos, metros até o metrô, andar (mexa aqui)
print(f"\\naluguel previsto: R$ {gb.predict(novo)[0]:.0f}")
`,
];

export const challenge14: Challenge = {
  prompt:
    'Complete as duas peças de uma rodada de boosting. residuos(reais, previstos) devolve real − previsto de cada apartamento. atualizar(previstos, correcoes, taxa) devolve previsto + taxa × correção de cada um.',
  starter: `def residuos(reais, previstos):
    ...

def atualizar(previstos, correcoes, taxa):
    ...

print(residuos([3000, 2000], [2500, 2500]))       # [500, -500]
print(atualizar([2500, 2500], [500, -500], 0.1))  # [2550.0, 2450.0]
`,
  solution: SOLUTION,
  test: `_r = residuos([3000, 2000, 2500], [2500, 2500, 2500])
assert _r is not None, "residuos ainda devolve None: falta o return."
assert list(_r) == [500, -500, 0], f"residuos deu {_r}; é real − previsto: [500, -500, 0]."
assert list(residuos([], [])) == [], "sem apartamentos, a lista de resíduos é vazia."
_a = atualizar([2500, 2500], [500, -500], 0.1)
assert _a is not None, "atualizar ainda devolve None: falta o return."
assert all(abs(x - e) < 1e-9 for x, e in zip(_a, [2550, 2450])) and len(_a) == 2, f"atualizar deu {_a}; o esperado é [2550, 2450]."
assert list(atualizar([2500], [500], 0)) == [2500], "com taxa 0 a previsão não muda."
assert list(atualizar([2500], [500], 1)) == [3000], "com taxa 1 a previsão anda a correção inteira."
print("✓ resíduos e atualização corretos: é assim que cada rodada do boosting anda.")
`,
};
