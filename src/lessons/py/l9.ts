import type { Challenge } from '../types';
import { PY_RNG } from './rng';

/** O mesmo gerador de src/data/market.ts: mesmos 250 pregões do laboratório. */
const GEN = `def gerar_precos(n=250, semente=277, inicio=36.0):
    """Um ano de fechamentos simulados, no formato de uma ação tipo PETR4."""
    fases = [0.003, -0.003, 0.003, -0.003, 0.003, -0.003]  # leve tendência: alta, queda, ...
    g = Sorteio(semente)
    p, precos = inicio, []
    for i in range(n):
        fase = fases[i * len(fases) // n]
        p = arred(p * (1 + fase + 0.02 * g.normal()), 2)  # ~2% de sobe e desce por dia
        precos.append(p)
    return pd.Series(precos, index=pd.bdate_range("2025-01-02", periods=n), name="fechamento")`;

const HEAD = `import numpy as np
import pandas as pd

${PY_RNG}

${GEN}

precos = gerar_precos()`;

const FEATURES = `df = pd.DataFrame({"fechamento": precos})
df["ret"] = df["fechamento"].pct_change()                                # retorno do último pregão
df["mm5"] = df["fechamento"] / df["fechamento"].rolling(5).mean() - 1    # preço contra a média de 5 dias
df["mm20"] = df["fechamento"] / df["fechamento"].rolling(20).mean() - 1  # ... e de 20 dias
df["vol"] = df["ret"].rolling(20).std()                                  # volatilidade de 20 dias
df["amanha"] = df["ret"].shift(-1)                                       # o futuro: só para o rótulo
df["subiu"] = (df["amanha"] > 0).astype(int)                             # rótulo: subiu amanhã?
dados = df.dropna()  # tira os primeiros dias (sem histórico) e o último (sem amanhã)`;

const MODEL = `from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

COLUNAS = ["ret", "mm5", "mm20", "vol"]

def treinar_e_medir(treino, teste, colunas=COLUNAS):
    """Treina nas linhas 'treino' e devolve o acerto no treino e no teste."""
    modelo = make_pipeline(StandardScaler(), LogisticRegression())
    X, y = dados[colunas], dados["subiu"]
    modelo.fit(X.iloc[treino], y.iloc[treino])
    return modelo.score(X.iloc[treino], y.iloc[treino]), modelo.score(X.iloc[teste], y.iloc[teste])

n = len(dados)
no_tempo_treino, no_tempo_teste = list(range(n - 60)), list(range(n - 60, n))  # teste = últimos 60 pregões`;

export const python9: string[] = [
  `${HEAD}
import matplotlib.pyplot as plt

# Com dados reais seria assim (não roda aqui: precisa do arquivo ou de internet):
#   precos = pd.read_csv("PETR4.csv", index_col="Data", parse_dates=True)["Fechamento"]  # CSV da B3
#   precos = yfinance.download("PETR4.SA", period="1y")["Close"]

retornos = precos.pct_change()       # variação de um pregão para o outro
subiu_amanha = retornos.shift(-1) > 0  # o rótulo: amanhã fechou acima de hoje?

print(pd.DataFrame({"fechamento": precos, "retorno": retornos.round(4), "subiu amanhã?": subiu_amanha}).head())
print(f"\\n{len(precos)} pregões; último: {precos.index[-1].date()} a R$ {precos.iloc[-1]:.2f}")
print(f"retorno diário: média {retornos.mean():+.2%}, desvio {retornos.std():.2%}")
print(f"dias de alta: {(retornos > 0).mean():.0%}")

plt.plot(precos.index, precos)
plt.ylabel("fechamento (R$)")
`,
  `${HEAD}

${FEATURES}

print(dados[["fechamento", "ret", "mm5", "mm20", "vol", "subiu"]].round(4).head())
print(f"\\n{len(df)} pregões -> {len(dados)} linhas com histórico completo e com amanhã")
print("primeiro dia com média de 20:", df["mm20"].first_valid_index().date())
`,
  `${HEAD}

${FEATURES}

${MODEL}

def embaralhar(n, semente=278):
    """O que train_test_split(shuffle=True) faz, com o sorteio da aula (mesmo do laboratório)."""
    g = Sorteio(semente)
    idx = list(range(n))
    for i in range(n - 1, 0, -1):
        j = math.floor(g.uniforme() * (i + 1))
        idx[i], idx[j] = idx[j], idx[i]
    return sorted(idx[60:]), sorted(idx[:60])

tr, te = treinar_e_medir(no_tempo_treino, no_tempo_teste)
print(f"no tempo:    treino {tr:.1%}   teste {te:.1%}")

tr, te = treinar_e_medir(*embaralhar(n))
print(f"embaralhado: treino {tr:.1%}   teste {te:.1%}   <- parece melhor, mas espiou o futuro")
`,
  `${HEAD}

${FEATURES}

${MODEL}

teste = dados.iloc[no_tempo_teste]
sempre_sobe = (teste["subiu"] == 1).mean()
repete_ontem = ((teste["ret"] > 0).astype(int) == teste["subiu"]).mean()
_, modelo = treinar_e_medir(no_tempo_treino, no_tempo_teste)
_, com_bug = treinar_e_medir(no_tempo_treino, no_tempo_teste, COLUNAS + ["amanha"])

print(f"baseline 'sempre sobe':  {sempre_sobe:.1%}")
print(f"baseline 'repete ontem': {repete_ontem:.1%}")
print(f"modelo:                  {modelo:.1%}")
print(f"modelo com o bug:        {com_bug:.1%}   <- bom demais para ser verdade")
`,
];

export const challenge9: Challenge = {
  prompt:
    'Complete features(precos): devolva um DataFrame com as colunas ret, mm5 e mm20 calculadas só com o passado de cada dia (sem shift(-1) nem janela centrada). O teste corta a série e confere se as features de um dia mudam quando chegam dias futuros.',
  starter: `import numpy as np
import pandas as pd

${PY_RNG}

${GEN}

def features(precos):
    f = pd.DataFrame(index=precos.index)
    # f["ret"]  = retorno do último pregão
    # f["mm5"]  = preço / média dos últimos 5 dias - 1
    # f["mm20"] = preço / média dos últimos 20 dias - 1
    ...
    return f

print(features(gerar_precos()).tail())
`,
  test: `_p = gerar_precos()
_f = features(_p)
assert isinstance(_f, pd.DataFrame), "features deve devolver um DataFrame."
for _c in ["ret", "mm5", "mm20"]:
    assert _c in _f.columns, f"falta a coluna {_c}."
assert len(_f) == len(_p), "devolva uma linha por pregão (com NaN onde não há histórico)."
for _k in [25, 120, 249]:
    _corte = features(_p.iloc[:_k])
    _dia = _p.index[_k - 1].date()
    for _c in ["ret", "mm5", "mm20"]:
        _a, _b = _corte[_c].iloc[-1], _f[_c].iloc[_k - 1]
        assert (np.isnan(_a) and np.isnan(_b)) or abs(_a - _b) < 1e-12, (
            f"vazamento: a feature {_c} de {_dia} muda quando chegam dias depois dele. Ela está usando o futuro."
        )
_ref = pd.DataFrame({
    "ret": _p.pct_change(),
    "mm5": _p / _p.rolling(5).mean() - 1,
    "mm20": _p / _p.rolling(20).mean() - 1,
})
for _c in ["ret", "mm5", "mm20"]:
    assert np.allclose(_f[_c].to_numpy(dtype=float), _ref[_c].to_numpy(), equal_nan=True), (
        f"a coluna {_c} não bate com o esperado. Ex.: no último pregão deu {_f[_c].iloc[-1]}, o esperado é {_ref[_c].iloc[-1]:.6f}."
    )
print("✓ features sem vazamento: cada dia só usa o próprio passado.")
`,
  solution: `import numpy as np
import pandas as pd

${PY_RNG}

${GEN}

def features(precos):
    f = pd.DataFrame(index=precos.index)
    f["ret"] = precos.pct_change()
    f["mm5"] = precos / precos.rolling(5).mean() - 1
    f["mm20"] = precos / precos.rolling(20).mean() - 1
    return f
`,
};
