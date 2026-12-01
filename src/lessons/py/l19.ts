import { PER_STYLE, SONG_COLS, SONG_SEED, STYLES } from '../../data/pca';
import type { Challenge } from '../types';
import { PY_RNG } from './rng';

const list = (xs: number[]) => `[${xs.join(', ')}]`;
const pad = Math.max(...STYLES.map((s) => s.name.length)) + 3;

/** O mesmo gerador de src/data/pca.ts, montado com as mesmas constantes: mesmas músicas do laboratório. */
export const PY_SONGS_GEN = `COLUNAS = [${SONG_COLS.map((c) => `"${c.key}"`).join(', ')}]
CASAS = ${list(SONG_COLS.map((c) => c.digits))}
LIMITES = [${SONG_COLS.map((c) => `(${c.lo}, ${c.hi})`).join(', ')}]
ESTILOS = {   # média e desvio de cada coluna, por estilo (só para simular a base)
${STYLES.map((s) => `    ${`"${s.name}":`.padEnd(pad)} (${list(s.mean)},\n${' '.repeat(pad + 5)} ${list(s.sd)}),`).join('\n')}
}

def gerar_musicas(por_estilo=${PER_STYLE}, semente=${SONG_SEED}):
    g = Sorteio(semente)
    linhas = []
    for estilo, (media, desvio) in ESTILOS.items():
        for _ in range(por_estilo):
            linha = [min(hi, max(lo, arred(m + d * g.normal(), c)))
                     for m, d, c, (lo, hi) in zip(media, desvio, CASAS, LIMITES)]
            linhas.append(linha + [estilo])
    return pd.DataFrame(linhas, columns=COLUNAS + ["estilo"])`;

const HEAD = `${PY_RNG}

${PY_SONGS_GEN}

df = gerar_musicas()
X = df[COLUNAS]   # o PCA só vê as 8 colunas; "estilo" fica de fora`;

const RATIO = `def variancia_explicada(variancias):
    total = sum(variancias)
    if total == 0:
        return [0.0 for _ in variancias]
    return [v / total for v in variancias]`;

export const python19: string[] = [
  `import pandas as pd
import matplotlib.pyplot as plt

${HEAD}

print(df.shape, "-> 8 colunas: 28 pares possíveis para um gráfico de 2 eixos")
print(df.head(3).to_string())
print(df.groupby("estilo")[COLUNAS].mean().round(2).T)

for estilo, grupo in df.groupby("estilo"):
    plt.scatter(grupo.energia, grupo.acustica, s=16, label=estilo)
plt.xlabel("energia")
plt.ylabel("acústica")
plt.legend()
`,
  `import numpy as np
import pandas as pd
from sklearn.decomposition import PCA
from sklearn.preprocessing import StandardScaler

${HEAD}

Z = StandardScaler().fit_transform(df[["energia", "acustica"]])

# Gire uma reta pela origem e meça o espalhamento dos pontos projetados nela:
for graus in range(0, 180, 15):
    u = np.array([np.cos(np.radians(graus)), np.sin(np.radians(graus))])
    print(f"{graus:>3}°  variância {np.var(Z @ u, ddof=1):.3f}")

pca = PCA(n_components=2).fit(Z)
d = pca.components_[0]
graus = np.degrees(np.arctan2(d[1], d[0])) % 180
print(f"\\nmaior espalhamento: {graus:.0f}°, direção {d.round(3)}, variância {pca.explained_variance_[0]:.3f}")
`,
  `import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
from sklearn.decomposition import PCA
from sklearn.preprocessing import StandardScaler

${HEAD}

pca = PCA().fit(StandardScaler().fit_transform(X))
razao = pca.explained_variance_ratio_
for i, (r, acc) in enumerate(zip(razao, np.cumsum(razao)), start=1):
    print(f"PC{i}: {r:6.1%}   acumulado {acc:6.1%}")

print("\\npesos da PC1 (quanto cada coluna entra nela):")
print(pd.Series(pca.components_[0], index=COLUNAS).round(2).to_string())

# Sem padronizar, BPM e popularidade (números grandes) ficam com quase toda a variância:
bruto = PCA().fit(X).explained_variance_ratio_
print("sem escala:", (bruto[:3] * 100).round(1), "%")

plt.bar(range(1, 9), razao)
plt.plot(range(1, 9), np.cumsum(razao), marker="o")
plt.xlabel("componente")
plt.ylabel("variância explicada")
`,
  `import pandas as pd
import matplotlib.pyplot as plt
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

${HEAD}

resumo = make_pipeline(StandardScaler(), PCA(n_components=2))
df[["pc1", "pc2"]] = resumo.fit_transform(X)   # 8 colunas viram 2
print(f"as 2 componentes guardam {resumo[-1].explained_variance_ratio_.sum():.0%} da variância")

# Aula 18: K-means nas 2 colunas novas. Ele também não viu o estilo.
df["grupo"] = KMeans(n_clusters=4, n_init=10, random_state=0).fit_predict(df[["pc1", "pc2"]])
print(pd.crosstab(df.grupo, df.estilo))

for estilo, grupo in df.groupby("estilo"):
    plt.scatter(grupo.pc1, grupo.pc2, s=16, label=estilo)
plt.xlabel("PC1")
plt.ylabel("PC2")
plt.legend()
`,
];

export const challenge19: Challenge = {
  prompt:
    'Complete variancia_explicada(variancias): recebe a variância de cada componente e devolve a fração de cada uma no total (somando 1). Se o total for 0 (todas as colunas constantes), devolva zeros em vez de dividir por zero.',
  starter: `def variancia_explicada(variancias):
    # fração de cada variância no total; total zero -> zeros
    ...

print(variancia_explicada([3, 1]))   # [0.75, 0.25]
print(variancia_explicada([0, 0]))   # [0.0, 0.0]
`,
  solution: RATIO,
  test: `import math
_r = variancia_explicada([3, 1])
assert _r is not None, "variancia_explicada ainda devolve None: falta o return."
assert len(_r) == 2 and abs(_r[0] - 0.75) < 1e-9 and abs(_r[1] - 0.25) < 1e-9, f"[3, 1] deveria dar [0.75, 0.25]; deu {_r}."
_s = variancia_explicada([4.0, 2.0, 1.5, 0.5])
assert abs(sum(_s) - 1) < 1e-9, f"as frações deveriam somar 1; somaram {sum(_s)}."
assert abs(_s[2] - 0.1875) < 1e-9, f"1.5 de 8 é 0.1875; deu {_s[2]}."
_z = variancia_explicada([0, 0, 0])
assert all(not math.isnan(x) for x in _z), "total zero virou NaN: devolva zeros nesse caso."
assert list(_z) == [0, 0, 0], f"total zero deveria dar [0, 0, 0]; deu {_z}."
print("✓ variancia_explicada correta: frações que somam 1, e zeros quando não há variância.")
`,
};
