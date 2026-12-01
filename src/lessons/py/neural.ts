import {
  ATTACHMENT_EMAILS,
  CHURN_N,
  CHURN_NOISE,
  CHURN_SEED,
  CHURN_TRAIN_N,
  DIVERGED_LOSS,
  EMAILS,
  RIDE_NET,
  RIDES,
} from '../../data/neural';
import { PY_RNG } from './rng';

/** Os dados do módulo de redes neurais, gerados dos mesmos arrays do laboratório: os números nunca divergem. */

const str = (s: string) => JSON.stringify(s);
const num = (v: number) => (Number.isInteger(v) ? `${v}.0` : String(v));

/** Os 16 e-mails da aula 10 como arrays numpy (precisa de `import numpy as np`). */
export const NP_EMAILS = `# 16 e-mails de uma caixa de entrada simulada (como a de um Gmail)
assuntos = [
${EMAILS.map((e) => `    ${str(e.subject)},`).join('\n')}
]
# features: nº de links, tem "grátis"/"pix"/"urgente" (1/0), remetente nos contatos (1/0)
X = np.array([
${EMAILS.map((e) => `    [${e.links}, ${e.bait}, ${e.contact}],`).join('\n')}
])
spam = np.array([${EMAILS.map((e) => (e.spam ? 1 : 0)).join(', ')}])  # 1 = spam`;

/** Os 8 e-mails com (ou sem) anexo da aula 10, passo 4. */
export const NP_ATTACH = `# tem anexo (1/0), o texto fala de anexo (1/0)
assuntos = [${ATTACHMENT_EMAILS.map((e) => str(e.subject)).join(', ')}]
X = np.array([${ATTACHMENT_EMAILS.map((e) => `[${e.attached}, ${e.mentions}]`).join(', ')}])
spam = np.array([${ATTACHMENT_EMAILS.map((e) => (e.spam ? 1 : 0)).join(', ')}])`;

/** As 12 corridas e os pesos de partida da rede 2→2→1 da aula 11. */
export const NP_RIDES = `# 12 corridas simuladas, como as de um app tipo Uber ou 99
km    = np.array([${RIDES.map((r) => r.km).join(', ')}])
pico  = np.array([${RIDES.map((r) => r.peak).join(', ')}])  # 1 = horário de pico (tarifa dinâmica)
preco = np.array([${RIDES.map((r) => num(r.price)).join(', ')}])  # R$

# números amigáveis para a rede: dezenas de km e dezenas de reais
X = np.column_stack([km / 10, pico])
y = preco / 10`;

const row = (r: number[]) => `[${r.map(num).join(', ')}]`;

/** Os pesos de partida, iguais aos do laboratório. */
export const NP_RIDE_NET = `# pesos de partida (os mesmos do laboratório)
W1 = np.array([${RIDE_NET.W1.map(row).join(', ')}])  # W1[i, j]: entrada j -> neurônio i
b1 = np.array(${row(RIDE_NET.b1)})
w2 = np.array(${row(RIDE_NET.w2)})  # neurônio i -> saída
b2 = ${num(RIDE_NET.b2)}`;

/** O mesmo gerador de generateSubscribers (src/data/neural.ts), na mesma ordem de contas. */
export const PY_CHURN = `${PY_RNG}

def gerar_clientes(n=${CHURN_N}, semente=${CHURN_SEED}):
    """Clientes simulados de um streaming: horas por semana, meses de assinatura e se cancelou."""
    g = Sorteio(semente)
    linhas = []
    for _ in range(n):
        horas = arred(20 * g.uniforme(), 1)
        meses = 1 + math.floor(36 * g.uniforme())
        a, c = horas / 5, meses / 30         # quase não assiste: esqueceu que assinava
        d, e = (horas - 17) / 5, meses / 10  # novato que maratonou a série e foi embora
        cancelou = a * a + c * c < 1 or d * d + e * e < 1
        if g.uniforme() < ${CHURN_NOISE}:  # 10% fogem do padrão
            cancelou = not cancelou
        linhas.append((horas, meses, int(cancelou)))
    return linhas

clientes = gerar_clientes()
horas = np.array([c[0] for c in clientes])
meses = np.array([c[1] for c in clientes])
cancelou = np.array([c[2] for c in clientes])
X = np.column_stack([horas / 10 - 1, meses / 18 - 1])  # a mesma escala do laboratório: de -1 a 1
X_treino, y_treino = X[:${CHURN_TRAIN_N}], cancelou[:${CHURN_TRAIN_N}]  # os primeiros ${CHURN_TRAIN_N} treinam
X_val, y_val = X[${CHURN_TRAIN_N}:], cancelou[${CHURN_TRAIN_N}:]        # o resto valida`;

/** A rede 2→H→1 treinada em mini-lotes, com as contas na mesma ordem de createTrainer. */
export const PY_TRAIN = `def sigmoide(z):
    e = np.exp(-np.abs(z))
    return np.where(z >= 0, 1 / (1 + e), e / (1 + e))

def prever(rede, X):
    W1, b1, w2, b2 = rede
    h = np.maximum(0, X @ W1.T + b1)  # camada escondida com ReLU
    return sigmoide(h @ w2 + b2)      # P(cancela)

def perda(rede, X, y):
    p = np.clip(prever(rede, X), 1e-15, 1 - 1e-15)
    return float(np.mean(np.where(y == 1, -np.log(p), -np.log(1 - p))))  # log-loss

def acerto(rede, X, y):
    return float(np.mean((prever(rede, X) >= 0.5) == (y == 1)))

def treinar(neuronios, eta, lote, epocas, semente=1):
    """Devolve a rede final e o histórico [(perda treino, perda validação), ...], ou None se divergir."""
    g = Sorteio(semente)
    W1 = np.array([[g.normal() for _ in range(2)] for _ in range(neuronios)])
    w2 = np.array([g.normal() * (1 / math.sqrt(neuronios)) for _ in range(neuronios)])
    b1, b2 = np.zeros(neuronios), 0.0
    n = len(X_treino)
    ordem = list(range(n))
    historico = [(perda((W1, b1, w2, b2), X_treino, y_treino), perda((W1, b1, w2, b2), X_val, y_val))]
    for epoca in range(epocas):
        for i in range(n - 1, 0, -1):  # embaralha os clientes a cada época
            j = math.floor(g.uniforme() * (i + 1))
            ordem[i], ordem[j] = ordem[j], ordem[i]
        for s in range(0, n, lote):  # um passo de gradiente por mini-lote
            idx = ordem[s:s + lote]
            Xb, yb = X_treino[idx], y_treino[idx]
            z1 = Xb @ W1.T + b1
            h = np.maximum(0, z1)
            p = sigmoide(h @ w2 + b2)
            dz2 = (p - yb) / len(idx)            # sigmoide + log-loss: p - y
            dz1 = np.outer(dz2, w2) * (z1 > 0)   # a culpa volta pela ReLU
            W1 = W1 - eta * (dz1.T @ Xb)
            b1 = b1 - eta * dz1.sum(axis=0)
            w2 = w2 - eta * (h.T @ dz2)
            b2 = b2 - eta * dz2.sum()
            if not np.all(np.isfinite(W1)) or not np.all(np.isfinite(w2)):
                return None, historico  # divergiu
        rede = (W1, b1, w2, b2)
        historico.append((perda(rede, X_treino, y_treino), perda(rede, X_val, y_val)))
        if historico[-1][0] > ${DIVERGED_LOSS}:
            return None, historico[:-1]  # o erro explodiu: divergiu
    return (W1, b1, w2, b2), historico`;
