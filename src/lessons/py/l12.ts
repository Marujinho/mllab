import type { Challenge } from '../types';
import { PY_CHURN, PY_TRAIN } from './neural';

const HEAD = `import numpy as np

${PY_CHURN}`;

export const python12: string[] = [
  `${HEAD}

${PY_TRAIN}

print(f"{len(clientes)} clientes, {cancelou.sum()} cancelaram; {len(X_treino)} para treinar, {len(X_val)} para validar")
print("primeiros:", clientes[:3])

# Época = passar uma vez por todos os clientes de treino; mini-lote = quantos por passo
for lote in [1, 10, 80]:
    rede, hist = treinar(neuronios=8, eta=0.3, lote=lote, epocas=50)
    passos = 50 * int(np.ceil(len(X_treino) / lote))
    print(f"lote {lote:2}: {passos:4} passos em 50 épocas   perda treino {hist[-1][0]:.3f}   validação {hist[-1][1]:.3f}")

rede, hist = treinar(neuronios=8, eta=0.3, lote=10, epocas=100)
print(f"\\n8 neurônios, η 0,3, lote 10, 100 épocas: perda {hist[100][0]:.4f} no treino, {hist[100][1]:.4f} na validação")
`,
  `${HEAD}

${PY_TRAIN}

for neuronios in [1, 2, 8]:
    rede, hist = treinar(neuronios, eta=0.3, lote=10, epocas=200)
    print(f"{neuronios} neurônio(s): acerto na validação {acerto(rede, X_val, y_val):.0%}")

print()
for eta in [0.01, 0.3, 30]:
    rede, hist = treinar(neuronios=8, eta=eta, lote=10, epocas=100)
    if rede is None:
        print(f"η = {eta:<5} divergiu na época {len(hist)}: os pesos explodiram")
    else:
        print(f"η = {eta:<5} perda de treino {hist[-1][0]:.3f} depois de {len(hist) - 1} épocas")
`,
  `${HEAD}

${PY_TRAIN}

import matplotlib.pyplot as plt

rede, hist = treinar(neuronios=32, eta=0.3, lote=10, epocas=600)
treino = [t for t, v in hist]
val = [v for t, v in hist]
melhor = int(np.argmin(val))
for e in sorted({0, 50, melhor, 300, 600}):
    print(f"época {e:3}: treino {treino[e]:.3f}   validação {val[e]:.3f}{'   <- melhor validação' if e == melhor else ''}")

plt.plot(treino, label="treino")
plt.plot(val, label="validação")
plt.axvline(melhor, linestyle="dotted")
plt.xlabel("época")
plt.ylabel("log-loss")
plt.legend()

# O mesmo no scikit-learn, treinando até o fim (lbfgs, sem freio): poucos vs. muitos neurônios
from sklearn.neural_network import MLPClassifier
for neuronios in [4, 200]:
    mlp = MLPClassifier(hidden_layer_sizes=(neuronios,), solver="lbfgs", alpha=0, max_iter=5000, random_state=0)
    mlp.fit(X_treino, y_treino)
    print(f"MLPClassifier {neuronios:3} neurônios: treino {mlp.score(X_treino, y_treino):.0%}   validação {mlp.score(X_val, y_val):.0%}")
`,
  `import numpy as np
from sklearn.datasets import load_digits
from sklearn.model_selection import train_test_split
from sklearn.neural_network import MLPClassifier
from sklearn.metrics import confusion_matrix

# 1797 dígitos escritos à mão, 8×8 pixels (vem junto com o scikit-learn, sem internet)
digitos = load_digits()
X = digitos.data / 16  # pixels de 0 a 1
y = digitos.target
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.25, random_state=0)
print(f"{len(X_tr)} para treinar, {len(X_te)} para testar; cada imagem vira 64 números")
print("um 3, como a rede vê:")
for linha in digitos.images[3]:
    print("   " + "".join("█" if p > 8 else "·" for p in linha))

# 64 entradas -> 32 neurônios escondidos (ReLU) -> 10 saídas; parada antecipada ligada
rede = MLPClassifier(hidden_layer_sizes=(32,), early_stopping=True, max_iter=300, random_state=0)
rede.fit(X_tr, y_tr)
print(f"\\nparou na época {rede.n_iter_}; acerto no teste: {rede.score(X_te, y_te):.1%}")

m = confusion_matrix(y_te, rede.predict(X_te))
print(f"acertos por dígito: {[int(m[d, d]) for d in range(10)]}")
erros = sorted(((m[a, b], a, b) for a in range(10) for b in range(10) if a != b), reverse=True)
print("as confusões mais comuns:")
for n, a, b in erros[:3]:
    print(f"  era {a}, a rede disse {b}: {n}x")

# O que vem depois (fora do navegador):
#  - imagens: redes convolucionais (CNN), que olham pedaços da imagem de cada vez;
#  - texto: transformers, a base dos modelos de linguagem;
#  - para treinar redes grandes, bibliotecas como PyTorch, com GPU.
# A ideia é a mesma desta aula: soma ponderada, ativação, backprop e gradiente descendente.
`,
];

export const challenge12: Challenge = {
  prompt:
    'Complete parada_antecipada(validacao, paciencia): validacao é a lista do erro de validação por época. Devolva a época com o menor erro, olhando só até onde o treino teria parado: pare na primeira época em que já se passaram `paciencia` épocas sem bater o melhor.',
  starter: `def parada_antecipada(validacao, paciencia):
    melhor = 0
    for epoca in range(1, len(validacao)):
        # se melhorou, guarde a época; se ficou paciencia épocas sem melhorar, pare
        ...
    return melhor

print(parada_antecipada([0.70, 0.52, 0.44, 0.46, 0.41, 0.43, 0.45, 0.47, 0.39], 3))  # esperado: 4
`,
  test: `_casos = [
    (([0.70, 0.52, 0.44, 0.46, 0.41, 0.43, 0.45, 0.47, 0.39], 3), 4),
    (([0.70, 0.52, 0.44, 0.46, 0.41, 0.43, 0.45, 0.47, 0.39], 5), 8),
    (([0.7, 0.5, 0.4, 0.3], 2), 3),
    (([0.5, 0.6, 0.7, 0.8], 1), 0),
    (([0.5], 3), 0),
    (([0.5, 0.5, 0.5, 0.4], 2), 0),
]
for (_v, _p), _esp in _casos:
    _r = parada_antecipada(list(_v), _p)
    assert _r is not None, "parada_antecipada ainda devolve None: falta o return."
    assert int(_r) == _esp, (
        f"Com validação {_v} e paciência {_p} deu {_r}; o esperado é {_esp}. "
        "Lembre: empate não é melhora, e depois de parar nenhuma época conta."
    )
print("✓ parada antecipada correta: guarda a melhor época e para na hora certa")
`,
  solution: `def parada_antecipada(validacao, paciencia):
    melhor = 0
    for epoca in range(1, len(validacao)):
        if validacao[epoca] < validacao[melhor]:
            melhor = epoca
        elif epoca - melhor >= paciencia:
            break
    return melhor
`,
};
