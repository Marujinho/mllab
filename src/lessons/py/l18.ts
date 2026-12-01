import { SHOPPERS, START_SEEDS, pickIndices } from '../../data/clusters';
import type { Challenge } from '../types';

/** Os centros do começo no passo 2: os mesmos do primeiro começo do laboratório. */
export const START_IDX = pickIndices(SHOPPERS.length, 4, START_SEEDS[0] ?? 23);

function wrap(values: number[], per: number, indent: string): string {
  const lines: string[] = [];
  for (let i = 0; i < values.length; i += per) lines.push(values.slice(i, i + per).join(', '));
  return lines.join(`,\n${indent}`);
}

const col = (name: string, values: number[]) => {
  const head = `    "${name}": [`;
  return `${head}${wrap(values, 15, ' '.repeat(head.length))}],`;
};

/** Os 60 clientes da aula, gerados a partir de src/data/clusters.ts. */
export const PY_SHOPPERS = `# 60 clientes da loja: pedidos nos últimos 12 meses e ticket médio em R$. Sem rótulo!
df = pd.DataFrame({
${col('pedidos_ano', SHOPPERS.map((s) => s.orders))}
${col('ticket_medio', SHOPPERS.map((s) => s.ticket))}
})`;

const SCALE = `X = StandardScaler().fit_transform(df)   # aula 05: cada coluna com média 0 e desvio 1`;

const MOVE = `def mover_centros(pontos, grupos, centros):
    novos = []
    for k, centro in enumerate(centros):
        meus = [p for p, g in zip(pontos, grupos) if g == k]
        if not meus:                      # grupo vazio: o centro fica onde está
            novos.append(list(centro))
            continue
        novos.append([sum(p[j] for p in meus) / len(meus) for j in range(len(centro))])
    return novos`;

export const python18: string[] = [
  `import pandas as pd
import matplotlib.pyplot as plt

${PY_SHOPPERS}

print(df.head())
print("colunas:", df.columns.tolist())   # na aula 07 havia "pagou_em_dia"; aqui não há resposta
print(df.describe().round(1))

plt.scatter(df.pedidos_ano, df.ticket_medio, s=16)
plt.xlabel("pedidos por ano")
plt.ylabel("ticket médio (R$)")
`,
  `import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler

${PY_SHOPPERS}
${SCALE}

centros = X[[${START_IDX.join(', ')}]].copy()   # 4 clientes sorteados viram os centros do começo
inicio = centros.copy()
grupos = None
for rodada in range(1, 20):
    # atribuir: cada cliente vai para o centro mais perto
    dist = ((X[:, None, :] - centros[None, :, :]) ** 2).sum(axis=2)
    novos = dist.argmin(axis=1)
    inercia = dist[np.arange(len(X)), novos].sum()
    print(f"rodada {rodada}: atribuir -> inércia {inercia:.3f}")
    if grupos is not None and (novos == grupos).all():
        print("ninguém trocou de grupo: parou")
        break
    grupos = novos
    # mover: cada centro vai para a média dos seus clientes (grupo vazio fica parado)
    for k in range(4):
        if (grupos == k).any():
            centros[k] = X[grupos == k].mean(axis=0)
    inercia = ((X - centros[grupos]) ** 2).sum()
    print(f"rodada {rodada}: mover    -> inércia {inercia:.3f}")

# O scikit-learn faz o mesmo, partindo dos mesmos centros:
km = KMeans(n_clusters=4, init=inicio, n_init=1).fit(X)
print(f"\\nscikit-learn: inércia {km.inertia_:.3f} em {km.n_iter_} rodadas")
`,
  `import pandas as pd
import matplotlib.pyplot as plt
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler

${PY_SHOPPERS}
${SCALE}

inercias = []
for k in range(1, 7):
    km = KMeans(n_clusters=k, n_init=50, random_state=0).fit(X)   # 50 começos, fica com o melhor
    inercias.append(km.inertia_)
    print(f"k = {k}: inércia {km.inertia_:7.3f}")

plt.plot(range(1, 7), inercias, marker="o")
plt.xlabel("número de grupos (k)")
plt.ylabel("inércia")
`,
  `import pandas as pd
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler

${PY_SHOPPERS}
${SCALE}

df["grupo"] = KMeans(n_clusters=4, n_init=10, random_state=0).fit_predict(X)
resumo = df.groupby("grupo").agg(clientes=("pedidos_ano", "size"),
                                 pedidos=("pedidos_ano", "mean"),
                                 ticket=("ticket_medio", "mean")).round(1)

def nome(linha):
    muitos = linha.pedidos >= df.pedidos_ano.mean()
    caro = linha.ticket >= df.ticket_medio.mean()
    if muitos and caro:
        return "VIP: acesso antecipado e frete grátis"
    if muitos:
        return "Fiéis do dia a dia: combo leve 3"
    if caro:
        return "Compra grande, rara: lembrete de datas"
    return "Ocasionais: cupom de volta"

resumo["segmento e campanha"] = resumo.apply(nome, axis=1)
print(resumo.to_string(), "\\n")

# Sem escala, o ticket (centenas de R$) manda na distância e os pedidos quase não contam:
df["sem_escala"] = KMeans(n_clusters=4, n_init=10, random_state=0).fit_predict(df[["pedidos_ano", "ticket_medio"]])
print(pd.crosstab(df.grupo, df.sem_escala, rownames=["com escala"], colnames=["sem escala"]))
`,
];

export const challenge18: Challenge = {
  prompt:
    'Complete mover_centros(pontos, grupos, centros): cada centro vai para a média dos pontos do seu grupo (grupos[i] é o grupo do ponto i). Se um grupo ficou sem ninguém, o centro dele fica onde está, sem virar NaN. Devolva uma lista de centros.',
  starter: `def mover_centros(pontos, grupos, centros):
    novos = []
    for k, centro in enumerate(centros):
        # os pontos do grupo k; se não houver nenhum, mantenha o centro
        ...
    return novos

print(mover_centros([[0, 0], [2, 2], [10, 10]], [0, 0, 1], [[1, 5], [9, 9]]))   # [[1.0, 1.0], [10.0, 10.0]]
`,
  solution: MOVE,
  test: `import math
_r = mover_centros([[0, 0], [2, 2], [10, 10]], [0, 0, 1], [[1, 5], [9, 9]])
assert _r is not None, "mover_centros ainda devolve None: falta o return."
assert len(_r) == 2, f"deveriam sair 2 centros, saíram {len(_r)}."
assert all(len(c) == 2 for c in _r), f"cada centro tem 2 números (pedidos e ticket); deu {_r}."
assert all(abs(a - b) < 1e-9 for a, b in zip(_r[0], [1, 1])), f"o centro 0 deveria ir para [1, 1] (média de [0, 0] e [2, 2]); deu {_r[0]}."
assert all(abs(a - b) < 1e-9 for a, b in zip(_r[1], [10, 10])), f"o centro 1 deveria ir para [10, 10]; deu {_r[1]}."
_v = mover_centros([[1, 2], [3, 4]], [0, 0], [[0, 0], [7, 8]])
assert len(_v) == 2 and all(len(c) == 2 for c in _v), f"deveriam sair 2 centros de 2 números; deu {_v}."
assert all(not math.isnan(x) for c in _v for x in c), "grupo vazio virou NaN: quando não há pontos, mantenha o centro."
assert list(_v[1]) == [7, 8], f"o grupo 1 não tem ninguém: o centro deveria ficar em [7, 8]; deu {_v[1]}."
assert all(abs(a - b) < 1e-9 for a, b in zip(_v[0], [2, 3])), f"o centro 0 deveria ir para [2, 3]; deu {_v[0]}."
print("✓ mover_centros correto: média do grupo, e grupo vazio fica parado.")
`,
};
