import { PAIRS } from '../../data/dating';
import type { Challenge } from '../types';
import { PD_DATING } from './dating';

const PARES = `# A volta: o que B fez quando viu A (troca "de" com "para")
volta = swipes.rename(columns={"de": "para", "para": "de", "like": "like_volta"})
pares = swipes.merge(volta[["de", "para", "like_volta"]], on=["de", "para"], how="left")

# O rótulo: deu match quando os DOIS curtiram (sem swipe de volta, não tem match)
pares["deu_match"] = pares["like"] & pares["like_volta"].eq(True)`;

const FEATURES = `def km_entre(lat1, lon1, lat2, lon2):
    """Distância em km pela fórmula de haversine."""
    lat1, lon1, lat2, lon2 = (np.radians(v) for v in (lat1, lon1, lat2, lon2))
    h = np.sin((lat2 - lat1) / 2) ** 2 + np.cos(lat1) * np.cos(lat2) * np.sin((lon2 - lon1) / 2) ** 2
    return 2 * 6371 * np.arcsin(np.sqrt(h))

# Junta o perfil de quem deu o swipe (_a) e de quem foi visto (_b)
pares = (pares.merge(perfis.add_suffix("_a"), left_on="de", right_on="id_a")
              .merge(perfis.add_suffix("_b"), left_on="para", right_on="id_b"))

pares["dif_idade"] = (pares["idade_a"] - pares["idade_b"]).abs()
pares["km"] = km_entre(pares["lat_a"], pares["lon_a"], pares["lat_b"], pares["lon_b"]).round(1)
pares["interesses_comum"] = [len(set(x) & set(y)) for x, y in zip(pares["interesses_a"], pares["interesses_b"])]`;

export const python4: string[] = [
  `import pandas as pd

${PD_DATING}

print(perfis[["id", "nome", "idade", "bairro", "interesses"]].to_string(index=False))
print()
print(swipes.head(8).to_string(index=False))
print(f"\\n{len(perfis)} perfis · {len(swipes)} swipes · {swipes['like'].sum()} likes")
print("Ainda não dá para treinar: falta uma linha por exemplo, com features e rótulo.")
`,
  `import pandas as pd

${PD_DATING}

${PARES}

nomes = perfis.set_index("id")["nome"]
pares["quem"] = pares["de"].map(nomes)
pares["viu"] = pares["para"].map(nomes)

# só quem curtiu: like_volta = NaN quer dizer que B ainda não viu A
print(pares[pares["like"]][["quem", "viu", "like_volta", "deu_match"]].to_string(index=False))
print(f"\\n{len(pares)} pares, {pares['deu_match'].sum()} com match ({pares['deu_match'].mean():.1%})")
`,
  `import numpy as np
import pandas as pd

${PD_DATING}

${PARES}

${FEATURES}

print(pares[["nome_a", "nome_b", "dif_idade", "km", "interesses_comum", "hora", "deu_match"]].head(6).to_string(index=False))

# Qual feature separa match de não-match? Taxa de match por faixa:
for coluna, cortes in [("dif_idade", [0, 3, 6, 10, 99]), ("km", [0, 3, 6, 10, 99]),
                       ("interesses_comum", [0, 1, 2, 3, 4]), ("hora", [0, 6, 12, 18, 24])]:
    faixa = pd.cut(pares[coluna], cortes, right=False)
    taxa = pares.groupby(faixa, observed=False)["deu_match"].agg(pares="count", taxa_match="mean")
    print(f"\\n{coluna}")
    print(taxa.round(2).to_string())
`,
  `import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

${PD_DATING}

${PARES}

${FEATURES}

# Vazamento: esta coluna só existe DEPOIS do match
conversaram = set(zip(conversas["a"], conversas["b"])) | set(zip(conversas["b"], conversas["a"]))
pares["trocaram_mensagens"] = [(a, b) in conversaram for a, b in zip(pares["de"], pares["para"])]

y = pares["deu_match"]
honestas = ["km", "interesses_comum", "dif_idade"]
for nome, colunas in [("sem vazamento", honestas),
                      ("com trocaram_mensagens", honestas + ["trocaram_mensagens"])]:
    modelo = make_pipeline(StandardScaler(), LogisticRegression())  # padroniza e treina
    acc = cross_val_score(modelo, pares[colunas], y, cv=4).mean()   # acerto em dados não vistos
    print(f"{nome:<24} acurácia {acc:.0%}")

# Desbalanceamento: quase todo par é "não"
print(f"{'chutar sempre não':<24} acurácia {1 - y.mean():.0%}   (e acha 0 de {y.sum()} matches)")
`,
];

const py = (v: boolean) => (v ? 'True' : 'False');

export const challenge4: Challenge = {
  prompt:
    'Complete marca_match(swipes): devolva a tabela de swipes, uma linha por swipe e na mesma ordem, com uma coluna nova deu_match, que é True só quando quem deu o swipe curtiu E a outra pessoa curtiu de volta.',
  starter: `import pandas as pd

${PD_DATING}

def marca_match(swipes):
    # 1. ache o swipe de volta (para -> de) de cada linha
    # 2. deu_match = like da ida E like da volta (sem volta: False)
    ...

print(marca_match(swipes))
`,
  test: `_r = marca_match(swipes.copy())
assert _r is not None, "marca_match ainda devolve None: falta o return."
assert "deu_match" in _r.columns, "Falta a coluna deu_match na tabela devolvida."
assert len(_r) == len(swipes), f"Era para ter {len(swipes)} linhas, uma por swipe; veio {len(_r)}."
_esperado = [${PAIRS.map((p) => py(p.match)).join(', ')}]
assert [bool(v) for v in _r["deu_match"]] == _esperado, (
    "deu_match não bate com o laboratório: só é True quando os DOIS curtiram."
)
_mini = pd.DataFrame([(1, 2, True, 10), (2, 1, True, 11), (1, 3, True, 12), (3, 1, False, 13), (4, 1, True, 14)],
                     columns=["de", "para", "like", "hora"])
_m = [bool(v) for v in marca_match(_mini)["deu_match"]]
assert _m == [True, True, False, False, False], (
    f"No caso pequeno deu {_m}. Like de um lado só, ou sem swipe de volta, não é match."
)
print("✓ deu_match correto:", int(_r["deu_match"].sum()), "linhas com match em", len(_r), "swipes")
`,
  solution: `import pandas as pd

${PD_DATING}

def marca_match(swipes):
    volta = swipes.rename(columns={"de": "para", "para": "de", "like": "like_volta"})
    t = swipes.merge(volta[["de", "para", "like_volta"]], on=["de", "para"], how="left")
    t["deu_match"] = t["like"] & t["like_volta"].eq(True)
    return t
`,
};
