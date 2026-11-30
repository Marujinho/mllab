import { CUSTOMERS, TRAIN_SIZE, type Customer } from '../../data/credit';
import type { Challenge } from '../types';

const COLS: { name: string; get: (c: Customer) => number }[] = [
  { name: 'renda_mensal', get: (c) => c.income },
  { name: 'comprometimento', get: (c) => c.debt },
  { name: 'atrasos', get: (c) => c.late },
  { name: 'idade', get: (c) => c.age },
  { name: 'pagou_em_dia', get: (c) => (c.paid ? 1 : 0) },
];

/** Quebra uma lista longa em linhas de `per` valores, alinhadas para o editor. */
function wrap(values: number[], per: number, indent: string): string {
  const lines: string[] = [];
  for (let i = 0; i < values.length; i += per) lines.push(values.slice(i, i + per).join(', '));
  return lines.join(`,\n${indent}`);
}

/** Os 36 clientes da aula, gerados a partir de src/data/credit.ts. */
export const PY_CUSTOMERS = `# renda em R$, comprometimento da renda com dívidas em %, atrasos nos últimos 12 meses
df = pd.DataFrame({
${COLS.map((c) => {
  const head = `    "${c.name}": [`;
  return `${head}${wrap(CUSTOMERS.map(c.get), 12, ' '.repeat(head.length))}],`;
}).join('\n')}
})
features = ["renda_mensal", "comprometimento", "atrasos", "idade"]
treino, teste = df.iloc[:${TRAIN_SIZE}], df.iloc[${TRAIN_SIZE}:]   # ${TRAIN_SIZE} para treinar, ${CUSTOMERS.length - TRAIN_SIZE} para testar`;

const GINI = `def gini(rotulos):
    if len(rotulos) == 0:
        return 0.0
    p = sum(rotulos) / len(rotulos)   # fração que pagou
    return 1 - p ** 2 - (1 - p) ** 2`;

export const python7: string[] = [
  `import pandas as pd

${PY_CUSTOMERS}

coluna, corte = "renda_mensal", 3000   # mexa aqui: a pergunta é "coluna > corte?"

acertos = 0
for nome, lado in [("sim", treino[treino[coluna] > corte]), ("não", treino[treino[coluna] <= corte])]:
    pagaram = int(lado.pagou_em_dia.sum())
    decisao = "aprova" if pagaram * 2 > len(lado) else "nega"
    acertos += pagaram if decisao == "aprova" else len(lado) - pagaram
    print(f"{coluna} > {corte}? {nome}: {len(lado):>2} clientes, {pagaram:>2} pagaram  ->  {decisao}")
print(f"acertos: {acertos} de {len(treino)}")
`,
  `import pandas as pd
from sklearn.tree import DecisionTreeClassifier, export_text

${PY_CUSTOMERS}

${GINI}

def gini_ponderado(coluna, corte):
    sim = treino[treino[coluna] > corte].pagou_em_dia.tolist()
    nao = treino[treino[coluna] <= corte].pagou_em_dia.tolist()
    return (len(sim) * gini(sim) + len(nao) * gini(nao)) / len(treino)

print(f"Gini sem pergunta nenhuma: {gini(treino.pagou_em_dia.tolist()):.3f}")
melhor = None
for coluna in features:
    valores = sorted(treino[coluna].unique())
    cortes = [(a + b) / 2 for a, b in zip(valores, valores[1:])]   # o meio entre vizinhos
    g, corte = min((gini_ponderado(coluna, c), c) for c in cortes)
    print(f"{coluna:<16} melhor corte {corte:>7.1f}   Gini {g:.3f}")
    if melhor is None or g < melhor[0]:
        melhor = (g, coluna, corte)
print(f"\\nvencedor: {melhor[1]} > {melhor[2]:.1f}\\n")

# O scikit-learn faz a mesma busca:
raiz = DecisionTreeClassifier(max_depth=1, random_state=0).fit(treino[features], treino.pagou_em_dia)
print(export_text(raiz, feature_names=features))
`,
  `import pandas as pd
from sklearn.tree import DecisionTreeClassifier

${PY_CUSTOMERS}

print("profundidade   treino   teste   folhas")
for prof in range(1, 8):
    arvore = DecisionTreeClassifier(max_depth=prof, random_state=0)
    arvore.fit(treino[features], treino.pagou_em_dia)
    acc_treino = arvore.score(treino[features], treino.pagou_em_dia)
    acc_teste = arvore.score(teste[features], teste.pagou_em_dia)
    print(f"{prof:>12}   {acc_treino:>5.0%}   {acc_teste:>5.0%}   {arvore.get_n_leaves():>6}")
`,
  `import pandas as pd
from sklearn.tree import DecisionTreeClassifier, export_text

${PY_CUSTOMERS}

arvore = DecisionTreeClassifier(max_depth=2, random_state=0).fit(treino[features], treino.pagou_em_dia)
print(export_text(arvore, feature_names=features))

# Um pedido novo de cartão (mexa nos números):
novo = pd.DataFrame([{"renda_mensal": 4500, "comprometimento": 45, "atrasos": 0, "idade": 31}])
decisao = arvore.predict(novo[features])[0]
print("decisão:", "aprovado" if decisao == 1 else "negado")

# O caminho que ele percorreu na árvore:
t = arvore.tree_
for no in arvore.decision_path(novo[features]).indices:
    if t.children_left[no] == -1:
        break
    coluna, corte = features[t.feature[no]], t.threshold[no]
    valor = novo[coluna].iloc[0]
    print(f"  {coluna} = {valor}: {'>' if valor > corte else '<='} {corte:.1f}")
`,
];

export const challenge7: Challenge = {
  prompt:
    'Complete gini(rotulos): recebe uma lista de 0 e 1 (1 = pagou em dia) e devolve 1 − p² − (1 − p)², em que p é a fração de 1. Uma lista vazia tem Gini 0.',
  starter: `def gini(rotulos):
    # p = fração de rótulos iguais a 1
    ...

print(gini([1, 1, 0, 0]))   # meio a meio: 0.5
print(gini([1, 1, 1]))      # todos iguais: 0.0
`,
  solution: GINI,
  test: `_casos = [([], 0.0), ([1, 1, 1], 0.0), ([0, 0], 0.0), ([1, 0], 0.5), ([1, 1, 0, 0, 0], 0.48), ([1, 1, 1, 0], 0.375)]
for _r, _esperado in _casos:
    _g = gini(_r)
    assert _g is not None, "gini ainda devolve None: falta o return."
    assert abs(_g - _esperado) < 1e-9, f"gini({_r}) deu {_g}, o esperado é {_esperado}."
assert abs(gini([True, False, False]) - 4 / 9) < 1e-9, "gini deveria aceitar True/False também (True conta como 1)."
print("✓ gini correto: 0 para um grupo puro, 0.5 no meio a meio.")
`,
};
