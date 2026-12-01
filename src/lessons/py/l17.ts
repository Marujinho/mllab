import { MESSAGES, TRAIN_SIZE } from '../../data/bayes';
import type { Challenge } from '../types';

/** As 48 mensagens da aula, geradas a partir de src/data/bayes.ts. */
export const PY_MESSAGES = `# 1 = golpe, 0 = normal (mensagens inventadas)
mensagens = [
${MESSAGES.map((m) => `    (${JSON.stringify(m.text)}, ${m.scam ? 1 : 0}),`).join('\n')}
]
df = pd.DataFrame(mensagens, columns=["texto", "golpe"])
treino, teste = df.iloc[:${TRAIN_SIZE}], df.iloc[${TRAIN_SIZE}:]   # ${TRAIN_SIZE} para treinar, ${MESSAGES.length - TRAIN_SIZE} para testar`;

/** O mesmo tokenizador do laboratório e do CountVectorizer(strip_accents="unicode"). */
const PALAVRAS = `def palavras(texto):
    # minúsculas, sem acento, palavras de 2 letras ou mais
    texto = unicodedata.normalize("NFKD", texto[:200].lower())
    texto = "".join(c for c in texto if not unicodedata.combining(c))
    return re.findall(r"\\w\\w+", texto)`;

const CONTA = `conta = {1: Counter(), 0: Counter()}   # quantas vezes cada palavra aparece em cada classe
for texto, golpe in zip(treino.texto, treino.golpe):
    conta[golpe].update(palavras(texto))
total = {c: sum(conta[c].values()) for c in (0, 1)}`;

const LAPLACE = `def laplace(contagem, total_classe, tamanho_vocab, alfa=1):
    return (contagem + alfa) / (total_classe + alfa * tamanho_vocab)`;

export const python17: string[] = [
  `import re, unicodedata
from collections import Counter
import pandas as pd
import matplotlib.pyplot as plt

${PY_MESSAGES}

${PALAVRAS}

print(palavras("Oi MÃE, troquei de número!"))

${CONTA}

todas = conta[1] + conta[0]
top = sorted(todas, key=lambda p: (-todas[p], p))[:12]
print("\\npalavra      golpe  normal")
for p in top:
    print(f"{p:<12} {conta[1][p]:>5}  {conta[0][p]:>6}")
print(f"\\npalavras escritas: golpe {total[1]}, normal {total[0]}")

x = range(len(top))
plt.bar([i - 0.2 for i in x], [conta[1][p] for p in top], width=0.4, label="golpe")
plt.bar([i + 0.2 for i in x], [conta[0][p] for p in top], width=0.4, label="normal")
plt.xticks(list(x), top, rotation=45)
plt.ylabel("vezes no treino")
plt.legend()
`,
  `import re, unicodedata
from collections import Counter
import pandas as pd

${PY_MESSAGES}

${PALAVRAS}

${CONTA}

palavra = "link"   # mexa aqui: pix, mae, numero, reuniao...

p_golpe = (treino.golpe == 1).mean()                  # chance a priori
p_palavra_golpe = conta[1][palavra] / total[1]         # de cada palavra escrita em golpe, quantas são esta
p_palavra_normal = conta[0][palavra] / total[0]

topo = p_golpe * p_palavra_golpe
fundo = topo + (1 - p_golpe) * p_palavra_normal
print(f"P(golpe)              = {p_golpe:.3f}")
print(f"P({palavra} | golpe)  = {conta[1][palavra]}/{total[1]} = {p_palavra_golpe:.3f}")
print(f"P({palavra} | normal) = {conta[0][palavra]}/{total[0]} = {p_palavra_normal:.3f}")
if fundo > 0:
    print(f"P(golpe | {palavra})  = {topo:.4f} / {fundo:.4f} = {topo / fundo:.1%}")
else:
    print(f"'{palavra}' não aparece no treino: a regra de Bayes fica 0/0")
`,
  `import re, unicodedata, math
from collections import Counter
import pandas as pd
from sklearn.feature_extraction.text import CountVectorizer
from sklearn.naive_bayes import MultinomialNB

${PY_MESSAGES}

${PALAVRAS}

${CONTA}

${LAPLACE}

vocab = set(conta[0]) | set(conta[1])
msg = "oi mãe, meu número novo é este, me manda um pix"   # mexa aqui

log_golpe = math.log((treino.golpe == 1).mean())
log_normal = math.log((treino.golpe == 0).mean())
print("palavra     P(p|golpe)  P(p|normal)   pontos p/ golpe")
for p in palavras(msg):
    if p not in vocab:
        print(f"{p:<10}  nunca vista no treino: ignorada")
        continue
    pg = laplace(conta[1][p], total[1], len(vocab))
    pn = laplace(conta[0][p], total[0], len(vocab))
    log_golpe += math.log(pg)       # somar logs = multiplicar chances, sem virar 0,0000...
    log_normal += math.log(pn)
    print(f"{p:<10}  {pg:10.4f}  {pn:11.4f}   {math.log(pg / pn):+8.2f}")

p = 1 / (1 + math.exp(log_normal - log_golpe))
print(f"\\nna mão:        P(golpe) = {p:.4f}")

# O scikit-learn faz a mesma conta:
vetor = CountVectorizer(strip_accents="unicode")
nb = MultinomialNB(alpha=1).fit(vetor.fit_transform(treino.texto), treino.golpe)
print(f"MultinomialNB: P(golpe) = {nb.predict_proba(vetor.transform([msg]))[0, 1]:.4f}")
`,
  `import time
import pandas as pd
from sklearn.feature_extraction.text import CountVectorizer
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import make_pipeline

${PY_MESSAGES}

inicio = time.perf_counter()
modelo = make_pipeline(CountVectorizer(strip_accents="unicode"), MultinomialNB(alpha=1))
modelo.fit(treino.texto, treino.golpe)     # treinar = contar palavras
print(f"treino em {1000 * (time.perf_counter() - inicio):.1f} ms, vocabulário de {len(modelo[0].vocabulary_)} palavras")

probs = modelo.predict_proba(teste.texto)[:, 1]
for texto, real, p in zip(teste.texto, teste.golpe, probs):
    marca = "ok " if (p > 0.5) == real else "ERRO"
    print(f"{marca} {p:6.1%}  {texto}")
print(f"acerto no teste: {modelo.score(teste.texto, teste.golpe):.0%}")

# As palavras que mais puxam para golpe:
nb, vocab = modelo[1], modelo[0].get_feature_names_out()
pontos = nb.feature_log_prob_[1] - nb.feature_log_prob_[0]
print("\\nmais suspeitas:", ", ".join(vocab[pontos.argsort()[::-1][:8]]))
`,
];

export const challenge17: Challenge = {
  prompt:
    'Complete laplace(contagem, total_classe, tamanho_vocab, alfa=1): a chance de uma palavra numa classe com suavização de Laplace, (contagem + alfa) / (total_classe + alfa · tamanho_vocab). Uma palavra que nunca apareceu na classe não pode dar 0.',
  starter: `def laplace(contagem, total_classe, tamanho_vocab, alfa=1):
    # some alfa em cima e alfa vezes o vocabulário embaixo
    ...

print(laplace(3, 100, 50))   # "pix" 3 vezes em 100 palavras de golpe: 0.0267
print(laplace(0, 100, 50))   # nunca apareceu: pequeno, mas não zero
`,
  solution: LAPLACE,
  test: `_casos = [((3, 100, 50), 4 / 150), ((0, 100, 50), 1 / 150), ((0, 0, 10), 0.1), ((5, 20, 30), 6 / 50)]
for _args, _esperado in _casos:
    _p = laplace(*_args)
    assert _p is not None, "laplace ainda devolve None: falta o return."
    assert abs(_p - _esperado) < 1e-9, f"laplace{_args} deu {_p}, o esperado é {_esperado:.4f}."
assert laplace(0, 100, 50) > 0, "uma palavra nunca vista não pode zerar a chance."
assert abs(laplace(2, 10, 5, alfa=0) - 0.2) < 1e-9, "com alfa=0 é a conta crua: 2/10."
assert abs(sum(laplace(c, 10, 4) for c in [4, 3, 2, 1]) - 1) < 1e-9, "as chances das palavras de uma classe somam 1."
print("✓ laplace correto: nenhuma palavra zera a conta.")
`,
};
