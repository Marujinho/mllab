import type { Challenge } from '../types';
import { PY_RNG } from './rng';

/** O mesmo gerador de src/data/fraud.ts: mesmas 1000 transações do laboratório. */
const GEN = `def gerar_transacoes(n=1000, semente=37):
    """Transações de cartão simuladas: rótulo, nota do modelo do banco, valor, hora, online."""
    g = Sorteio(semente)
    linhas = []
    for _ in range(n):
        fraude = g.uniforme() < 0.015    # ~1,5% das compras são fraude
        estranha = g.uniforme() < 0.06   # compra honesta, mas fora do padrão (viagem, presente)
        z = g.normal()
        if fraude:
            score = 0.62 + 0.2 * z
        elif estranha:
            score = 0.4 + 0.15 * z
        else:
            score = 0.08 + 0.1 * z
        score = arred(min(0.999, max(0.001, score)), 3)
        u = g.uniforme()
        valor = arred(200 + 1600 * u, 2) if fraude else arred(10 + 390 * u, 2)
        hora = math.floor(g.uniforme() * 24)
        online = g.uniforme() < (0.8 if fraude else 0.35)
        linhas.append((int(fraude), score, valor, hora, online))
    return pd.DataFrame(linhas, columns=["fraude", "score", "valor", "hora", "online"])`;

const HEAD = `import numpy as np
import pandas as pd

${PY_RNG}

${GEN}

df = gerar_transacoes()
y = df["fraude"].to_numpy()  # 1 = fraude, 0 = compra honesta`;

export const python8: string[] = [
  `${HEAD}

print(df.head())
print(f"\\n{len(df)} transações, {y.sum()} fraudes ({y.mean():.1%})")

nunca = np.zeros_like(y)                            # modelo preguiçoso: "nunca é fraude"
banco = (df["score"] >= 0.5).astype(int).to_numpy()  # modelo do banco, limiar 0,5

for nome, pred in [("nunca é fraude", nunca), ("modelo do banco", banco)]:
    acc = (pred == y).mean()
    pegas = (pred & y).sum()
    print(f"{nome:16} acurácia {acc:.1%}   fraudes pegas: {pegas} de {y.sum()}")
`,
  `${HEAD}
from sklearn.metrics import confusion_matrix

pred = (df["score"] >= 0.5).astype(int).to_numpy()  # bloqueia se a nota >= 0,5

# Linhas = o que era de verdade; colunas = o que o modelo disse.
vn, fp, fn, vp = confusion_matrix(y, pred).ravel()
print(pd.crosstab(pd.Series(y, name="real"), pd.Series(pred, name="previsto")))
print()
print(f"VP (fraude bloqueada)        {vp:4}")
print(f"FP (cliente bloqueado à toa) {fp:4}")
print(f"FN (fraude que passou)       {fn:4}")
print(f"VN (cliente liberado)        {vn:4}")
`,
  `${HEAD}
from sklearn.metrics import classification_report, precision_score, recall_score

pred = (df["score"] >= 0.5).astype(int).to_numpy()

p = precision_score(y, pred)  # dos que bloqueei, quantos eram fraude?
r = recall_score(y, pred)     # das fraudes, quantas peguei?
print(f"precisão {p:.1%}   recall {r:.1%}\\n")

print(classification_report(y, pred, target_names=["honesta", "fraude"], digits=3))

nunca = np.zeros_like(y)
print("'nunca é fraude': precisão", precision_score(y, nunca, zero_division=0),
      " recall", recall_score(y, nunca))
`,
  `${HEAD}
import matplotlib.pyplot as plt
from sklearn.metrics import confusion_matrix

custo_fn = round(df.loc[df["fraude"] == 1, "valor"].mean())  # fraude que passa: o valor médio
custo_fp = 60  # cliente bloqueado à toa: ligação, cartão travado, risco de cancelar
reais = lambda v: f"R$ {v:,.0f}".replace(",", ".")  # R$ 1.234, como no Brasil
print(f"cada fraude que passa custa {reais(custo_fn)}; cada bloqueio à toa, {reais(custo_fp)}\\n")

limiares, custos = [], []
for i in range(101):
    t = i / 100
    pred = (df["score"] >= t).astype(int).to_numpy()
    vn, fp, fn, vp = confusion_matrix(y, pred, labels=[0, 1]).ravel()
    limiares.append(t)
    custos.append(fn * custo_fn + fp * custo_fp)
    if i % 10 == 0:
        print(f"limiar {t:.2f}: VP {vp:2}  FP {fp:4}  FN {fn:2}   custo {reais(custos[-1]):>9}")

k = int(np.argmin(custos))
print(f"\\nmais barato: limiar {limiares[k]:.2f}, custo {reais(custos[k])}")

plt.plot(limiares, custos)
plt.axvline(limiares[k], linestyle="dotted")
plt.xlabel("limiar")
plt.ylabel("prejuízo (R$)")
`,
];

export const challenge8: Challenge = {
  prompt:
    'Complete precisao_e_recall(y_true, y_pred): conte VP, FP e FN e devolva (precisão, recall). Se o modelo não bloqueou nada, a precisão é 0; se não há fraude, o recall é 0.',
  starter: `import numpy as np

def precisao_e_recall(y_true, y_pred):
    y_true = np.asarray(y_true)
    y_pred = np.asarray(y_pred)
    # vp = fraude e bloqueada; fp = honesta e bloqueada; fn = fraude e liberada
    ...
    return 0.0, 0.0

real     = [1, 0, 0, 1, 0, 0, 0, 1, 0, 0]
previsto = [1, 1, 0, 0, 0, 0, 0, 1, 0, 0]
print(precisao_e_recall(real, previsto))  # esperado: (0.666..., 0.666...)
`,
  test: `from sklearn.metrics import precision_score as _ps, recall_score as _rs

_casos = [
    ([1, 0, 0, 1, 0, 0, 0, 1, 0, 0], [1, 1, 0, 0, 0, 0, 0, 1, 0, 0]),
    ([1, 1, 0, 0], [1, 1, 1, 1]),
    ([1, 0, 1, 0], [0, 0, 0, 0]),
    ([0, 0, 0, 0], [0, 1, 0, 0]),
    ([1, 0, 0, 0, 0, 1], [0, 1, 1, 0, 0, 1]),
]
for _y, _p in _casos:
    _r = precisao_e_recall(_y, _p)
    assert _r is not None and len(_r) == 2, "devolva um par: (precisão, recall)."
    _pe, _re = _ps(_y, _p, zero_division=0), _rs(_y, _p, zero_division=0)
    assert abs(float(_r[0]) - _pe) < 1e-9, f"precisão errada para real={_y}, previsto={_p}: deu {_r[0]}, o esperado é {_pe}."
    assert abs(float(_r[1]) - _re) < 1e-9, f"recall errado para real={_y}, previsto={_p}: deu {_r[1]}, o esperado é {_re}."
print("✓ precisão e recall corretos, inclusive quando nada é bloqueado.")
`,
  solution: `import numpy as np

def precisao_e_recall(y_true, y_pred):
    y_true = np.asarray(y_true)
    y_pred = np.asarray(y_pred)
    vp = int(np.sum((y_true == 1) & (y_pred == 1)))
    fp = int(np.sum((y_true == 0) & (y_pred == 1)))
    fn = int(np.sum((y_true == 1) & (y_pred == 0)))
    precisao = vp / (vp + fp) if vp + fp > 0 else 0.0
    recall = vp / (vp + fn) if vp + fn > 0 else 0.0
    return precisao, recall
`,
};
