import type { Challenge } from '../types';
import { DF_DATA, NP_DATA } from './data';

export const python1: string[] = [
  `from sklearn.tree import DecisionTreeClassifier

# Programação tradicional: você escreve a regra.
def faixa_pela_regra(area):
    return "caro" if area > 80 else "barato"

# Machine learning: você dá exemplos com a resposta certa...
areas = [[35], [42], [50], [58], [65], [72], [80], [90], [100], [115]]
faixas = ["barato"] * 7 + ["caro"] * 3

# ...e o algoritmo descobre a regra sozinho.
modelo = DecisionTreeClassifier(max_depth=1).fit(areas, faixas)

print("regra escrita:   área > 80")
print("regra aprendida: área >", modelo.tree_.threshold[0])
print()
for a in [60, 85, 110]:
    print(f"{a} m²  escrita: {faixa_pela_regra(a):6}  aprendida: {modelo.predict([[a]])[0]}")
`,
  `import pandas as pd

${DF_DATA}

X = df[["area", "quartos", "metro"]]  # features: uma coluna por característica
y = df["preco"]                       # rótulo: o que queremos prever

print(df.head(3))
print()
print("X:", X.shape, " -> 10 exemplos, 3 features")
print("y:", y.shape)

a = X.iloc[4]
print(f"\\napê 5: área {a.area}, quartos {a.quartos}, metrô {a.metro} -> preço {y.iloc[4]}")
`,
  `import pandas as pd
from sklearn.model_selection import train_test_split

${DF_DATA}
X = df[["area", "quartos", "metro"]]
y = df["preco"]

X_treino, X_teste, y_treino, y_teste = train_test_split(
    X, y, test_size=0.2, random_state=0
)

print("treino:", len(X_treino), "exemplos")
print("teste: ", len(X_teste), "exemplos")
print("apartamentos no teste:", [i + 1 for i in X_teste.index])
`,
  `import numpy as np
from sklearn.cluster import KMeans
from sklearn.linear_model import LinearRegression, LogisticRegression

${NP_DATA}
X = area.reshape(-1, 1)  # o scikit-learn quer uma matriz: uma linha por exemplo

# Regressão: o rótulo é um número.
reg = LinearRegression().fit(X, preco)
print("regressão:     95 m² custa ~R$", round(reg.predict([[95]])[0]), "mil")

# Classificação: o rótulo é uma categoria.
caro = preco > 750
clf = LogisticRegression().fit(X, caro)
print("classificação: 95 m² é caro?", "sim" if clf.predict([[95]])[0] else "não")

# Agrupamento: não há rótulo; o algoritmo junta os parecidos.
grupos = KMeans(n_clusters=2, n_init=10, random_state=0).fit(X).labels_
print("agrupamento:   grupos =", grupos.tolist())
`,
];

export const challenge1: Challenge = {
  prompt:
    'Separe os dados em treino e teste, com 30% para teste e random_state=42. Guarde o resultado em X_treino, X_teste, y_treino e y_teste.',
  starter: `import pandas as pd
from sklearn.model_selection import train_test_split

${DF_DATA}
X = df[["area", "quartos", "metro"]]
y = df["preco"]

# Seu código aqui:
X_treino, X_teste, y_treino, y_teste = None, None, None, None
`,
  test: `assert X_teste is not None, "Você ainda não separou os dados."
assert len(X_teste) == 3, f"O teste deveria ter 3 exemplos (30% de 10), tem {len(X_teste)}."
assert len(X_treino) == 7, f"O treino deveria ter 7 exemplos, tem {len(X_treino)}."
assert list(X_teste.columns) == ["area", "quartos", "metro"], "X_teste deve ter só as 3 features."
_esperado = train_test_split(X, y, test_size=0.3, random_state=42)[1]
assert list(X_teste.index) == list(_esperado.index), "Use random_state=42 para o sorteio bater."
print("✓ Certo: 7 apartamentos para treino, 3 para teste.")
`,
};
