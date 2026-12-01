import { ORDERS, OUTLIER_MIN, METERS_OVER, TRAIN_SIZE } from '../../data/delivery';
import type { Challenge } from '../types';

const py = (v: number | null) => (v === null ? 'np.nan' : String(v));

/** Os 24 pedidos da aula, sujos como vieram, gerados a partir de src/data/delivery.ts. */
export const PY_ORDERS = `pedidos = [
    # distancia_km, bairro, hora, chovendo, itens, tempo_preparo_min, minutos_entrega
${ORDERS.map(
  (o) =>
    `    (${o.distance}, ${JSON.stringify(o.district)}, ${o.hour}, "${o.rain ? 'sim' : 'não'}", ${o.items}, ${py(o.prep)}, ${o.minutes}),`,
).join('\n')}
]
df = pd.DataFrame(pedidos, columns=["distancia_km", "bairro", "hora", "chovendo", "itens",
                                    "tempo_preparo_min", "minutos_entrega"])`;

/** A limpeza dos passos 1 e 2, que não "aprende" nada dos dados (vale linha a linha). */
const BASIC_CLEAN = `df["chovendo"] = (df.chovendo == "sim").astype(int)
df.loc[df.distancia_km > ${METERS_OVER}, "distancia_km"] /= 1000   # veio em metros
df["bairro"] = df.bairro.str.strip().str.lower()`;

const SPLIT = `treino = df.iloc[:${TRAIN_SIZE}].copy()   # os ${TRAIN_SIZE} primeiros pedidos
teste = df.iloc[${TRAIN_SIZE}:].copy()    # os ${ORDERS.length - TRAIN_SIZE} mais recentes`;

export const python5: string[] = [
  `import numpy as np
import pandas as pd

${PY_ORDERS}

pd.set_option("display.width", 120, "display.max_columns", None)
print(df.head(8), "\\n")
print("Faltando em cada coluna:")
print(df.isna().sum(), "\\n")
print("Jeitos de escrever o bairro:", sorted(df.bairro.unique()))
print("Maiores distâncias:", df.distancia_km.nlargest(2).tolist())
print("Maiores tempos de entrega:", df.minutos_entrega.nlargest(2).tolist())
`,
  `import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error

${PY_ORDERS}
${BASIC_CLEAN}
${SPLIT}

colunas = ["distancia_km", "hora", "chovendo", "itens", "tempo_preparo_min"]

def erro(t):
    modelo = LinearRegression().fit(t[colunas], t.minutos_entrega)
    return mean_absolute_error(teste.minutos_entrega, modelo.predict(teste[colunas]))

sem_outlier = treino[treino.minutos_entrega <= ${OUTLIER_MIN}]   # tira o pedido esquecido
mediana = sem_outlier.tempo_preparo_min.median()                  # só do treino!

apagando = sem_outlier.dropna()
preenchendo = sem_outlier.fillna({"tempo_preparo_min": mediana})
com_outlier = treino.fillna({"tempo_preparo_min": treino.tempo_preparo_min.median()})

print(f"mediana do preparo no treino: {mediana:.0f} min\\n")
print(f"apagar linhas      ({len(apagando)} pedidos): erro médio {erro(apagando):.1f} min")
print(f"preencher mediana  ({len(preenchendo)} pedidos): erro médio {erro(preenchendo):.1f} min")
print(f"mediana + outlier  ({len(com_outlier)} pedidos): erro médio {erro(com_outlier):.1f} min")
`,
  `import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error

${PY_ORDERS}
${BASIC_CLEAN}

# Jeito errado: um número por bairro (insinua que tatuapé = 4 × moema)
codigos = {b: i + 1 for i, b in enumerate(sorted(df.bairro.unique()))}
df["codigo_bairro"] = df.bairro.map(codigos)
print("códigos:", codigos)

# One-hot: uma coluna 0/1 por bairro (drop_first tira uma, que vira a referência)
df = pd.get_dummies(df, columns=["bairro"], drop_first=True, dtype=int)
print(df.filter(like="bairro_").head(4), "\\n")

${SPLIT}
treino = treino[treino.minutos_entrega <= ${OUTLIER_MIN}]
treino = treino.fillna({"tempo_preparo_min": treino.tempo_preparo_min.median()})

numericas = ["distancia_km", "hora", "chovendo", "itens", "tempo_preparo_min"]
com_bairro = numericas + [c for c in df.columns if c.startswith("bairro_")]

variantes = [("sem o bairro", numericas), ("códigos 1-4", numericas + ["codigo_bairro"]),
             ("one-hot", com_bairro)]
for nome, colunas in variantes:
    modelo = LinearRegression().fit(treino[colunas], treino.minutos_entrega)
    e = mean_absolute_error(teste.minutos_entrega, modelo.predict(teste[colunas]))
    print(f"{nome:<13} erro médio {e:.1f} min")
`,
  `import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

${PY_ORDERS}
${BASIC_CLEAN}
df = pd.get_dummies(df, columns=["bairro"], drop_first=True, dtype=int)
${SPLIT}
treino = treino[treino.minutos_entrega <= ${OUTLIER_MIN}]
treino = treino.fillna({"tempo_preparo_min": treino.tempo_preparo_min.median()})
colunas = [c for c in df.columns if c != "minutos_entrega"]
X_treino, y_treino = treino[colunas].to_numpy(float), treino.minutos_entrega.to_numpy(float)
X_teste, y_teste = teste[colunas].to_numpy(float), teste.minutos_entrega.to_numpy(float)

# O Pipeline aprende média e desvio SÓ no fit (treino) e reaplica os mesmos no teste.
modelo = Pipeline([("escala", StandardScaler()), ("reg", LinearRegression())])
modelo.fit(X_treino, y_treino)
escala = modelo.named_steps["escala"]
print("médias do treino:", escala.mean_[:5].round(1))
print("desvios do treino:", escala.scale_[:5].round(1))
print(f"mínimos quadrados: {mean_absolute_error(y_teste, modelo.predict(X_teste)):.1f} min\\n")

def descida(X, y, eta, passos=100):
    X1 = np.column_stack([np.ones(len(X)), X])
    beta = np.zeros(X1.shape[1])
    for _ in range(passos):
        beta -= eta * 2 / len(y) * X1.T @ (X1 @ beta - y)
        if not np.all(np.abs(beta) < 1e9):
            return None   # divergiu
    return beta

def erro_descida(X_tr, X_te, eta):
    beta = descida(X_tr, y_treino, eta)
    if beta is None:
        return "divergiu"
    previsto = np.column_stack([np.ones(len(X_te)), X_te]) @ beta
    return f"{mean_absolute_error(y_teste, previsto):.1f} min"

Z_treino, Z_teste = escala.transform(X_treino), escala.transform(X_teste)
for eta in [0.001, 0.01, 0.1]:
    print(f"η = {eta:<5}  sem escala: {erro_descida(X_treino, X_teste, eta):<9}"
          f"  padronizado: {erro_descida(Z_treino, Z_teste, eta)}")
`,
];

export const challenge5: Challenge = {
  prompt:
    'Escreva limpar(df): devolva uma cópia com o bairro sem espaços e em minúsculas, a distância em km (valores acima de 100 vieram em metros), sem os pedidos acima de 180 min e com o tempo de preparo faltante preenchido pela mediana (calculada depois de tirar esses pedidos).',
  starter: `import numpy as np
import pandas as pd

${PY_ORDERS}

def limpar(df):
    df = df.copy()
    # 1. bairro: .str.strip().str.lower()
    # 2. distância acima de 100: dividir por 1000
    # 3. tirar minutos_entrega acima de 180
    # 4. tempo_preparo_min faltante: preencher com a mediana
    return df

limpo = limpar(df.iloc[:${TRAIN_SIZE}])   # só o treino!
print(sorted(limpo.bairro.unique()), len(limpo), "pedidos")
`,
  solution: `import numpy as np
import pandas as pd

${PY_ORDERS}

def limpar(df):
    df = df.copy()
    df["bairro"] = df.bairro.str.strip().str.lower()
    df.loc[df.distancia_km > 100, "distancia_km"] /= 1000
    df = df[df.minutos_entrega <= 180].copy()
    df["tempo_preparo_min"] = df.tempo_preparo_min.fillna(df.tempo_preparo_min.median())
    return df
`,
  test: `_cru = df.iloc[:${TRAIN_SIZE}].copy()
_antes = _cru.copy()
_r = limpar(_cru)
assert _r is not None, "limpar ainda devolve None: falta o return."
assert _cru.equals(_antes), "limpar mudou o df original: trabalhe numa cópia (df.copy())."
assert sorted(_r.bairro.unique()) == ["moema", "pinheiros", "santana", "tatuapé"], (
    f"Os bairros deveriam ser 4, limpos; vieram {sorted(_r.bairro.unique())}."
)
assert _r.distancia_km.max() < 100, "Ainda há distância em metros: divida por 1000 as maiores que 100."
assert _r.minutos_entrega.max() <= 180, "O pedido esquecido (600 min) ainda está aí."
assert len(_r) == ${TRAIN_SIZE - 1}, f"Deveriam sobrar ${TRAIN_SIZE - 1} pedidos (só o outlier sai); sobraram {len(_r)}."
assert _r.tempo_preparo_min.isna().sum() == 0, "Ainda há tempo de preparo faltando: use fillna com a mediana."
_med = _cru[_cru.minutos_entrega <= 180].tempo_preparo_min.median()
_preenchidos = _r.tempo_preparo_min[_cru.tempo_preparo_min.reindex(_r.index).isna()]
assert (_preenchidos == _med).all(), (
    f"Os faltantes deveriam virar {_med:.1f} (a mediana sem o outlier); viraram {_preenchidos.unique().tolist()}."
)
print(f"✓ Dados limpos: {len(_r)} pedidos, 4 bairros, preparo faltante = {_med:.0f} min.")
`,
};
