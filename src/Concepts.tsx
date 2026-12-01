import { useState } from 'react';
import { lessonById } from './lessons/course';
import { hrefOf } from './routes';

interface Concept {
  term: string;
  def: string;
  formula?: string;
  lesson: string;
  step: number;
}

export const CONCEPTS: Concept[] = [
  { term: 'Modelo', def: 'A regra aprendida a partir dos dados: recebe uma entrada e devolve uma previsão.', lesson: 'o-que-e-ml', step: 0 },
  { term: 'Exemplo', def: 'Uma linha do conjunto de dados: um caso com suas features e, se houver, o rótulo.', lesson: 'o-que-e-ml', step: 1 },
  { term: 'Feature', def: 'Uma característica de entrada usada para prever (área, quartos, distância do metrô).', lesson: 'o-que-e-ml', step: 1 },
  { term: 'Rótulo', def: 'A resposta certa que o modelo deve aprender a prever. Também chamado de alvo ou target.', lesson: 'o-que-e-ml', step: 1 },
  { term: 'Treino e teste', def: 'Treino ajusta o modelo; teste fica escondido para medir o desempenho em dados novos.', lesson: 'o-que-e-ml', step: 2 },
  { term: 'Overfitting', def: 'O modelo decora o treino e vai mal em dados que não viu.', lesson: 'o-que-e-ml', step: 2 },
  { term: 'Regressão', def: 'Problema em que a resposta é um número contínuo.', lesson: 'o-que-e-ml', step: 3 },
  { term: 'Classificação', def: 'Problema em que a resposta é uma categoria.', lesson: 'o-que-e-ml', step: 3 },
  { term: 'Aprendizado supervisionado', def: 'Aprender a partir de exemplos com rótulo. Sem rótulo, é não supervisionado.', lesson: 'o-que-e-ml', step: 3 },
  { term: 'Regressão linear', def: 'Modelo que prevê com uma reta (ou um plano, com várias features).', formula: 'ŷ = w·x + b', lesson: 'regressao-linear', step: 0 },
  { term: 'Peso e viés', def: 'Os parâmetros da reta: o peso w dá a inclinação, o viés b desloca a reta.', lesson: 'regressao-linear', step: 0 },
  { term: 'Erro quadrático médio', def: 'A média dos erros ao quadrado. É a função de custo da regressão linear.', formula: 'EQM = média (ŷ − y)²', lesson: 'regressao-linear', step: 1 },
  { term: 'Função de custo', def: 'Um número que diz o quanto o modelo erra. Treinar é minimizá-lo.', lesson: 'regressao-linear', step: 1 },
  { term: 'Mínimos quadrados', def: 'Fórmula fechada que dá a reta de menor EQM.', lesson: 'regressao-linear', step: 2 },
  { term: 'Underfitting', def: 'O modelo é simples demais para o padrão dos dados e erra de forma sistemática.', lesson: 'regressao-linear', step: 3 },
  { term: 'Gradiente', def: 'A inclinação do custo em relação a um parâmetro: aponta para onde o erro sobe.', lesson: 'gradiente-descendente', step: 1 },
  { term: 'Gradiente descendente', def: 'Repetir passos contra o gradiente até chegar ao fundo do custo.', formula: 'w ← w − η · gradiente', lesson: 'gradiente-descendente', step: 2 },
  { term: 'Taxa de aprendizado', def: 'O tamanho de cada passo (η). Pequena demais é lenta; grande demais diverge.', lesson: 'gradiente-descendente', step: 3 },
  { term: 'Hiperparâmetro', def: 'Um valor escolhido por você antes do treino, como η. Não é aprendido.', lesson: 'gradiente-descendente', step: 3 },
  { term: 'Normalização', def: 'Colocar as features numa escala parecida para o treino ficar estável.', lesson: 'gradiente-descendente', step: 0 },
  { term: 'Registro de eventos', def: 'Tabela em que cada linha é algo que aconteceu (quem viu quem, curtiu ou não, a que horas), ainda não organizada em exemplos.', lesson: 'base-de-dados', step: 0 },
  { term: 'Unidade do exemplo', def: 'O que cada linha da tabela de treino representa; no app de namoro, um par “A viu B”.', lesson: 'base-de-dados', step: 1 },
  { term: 'Junção (join)', def: 'Combinar duas tabelas pelas colunas em comum, como ligar cada swipe ao swipe de volta.', lesson: 'base-de-dados', step: 1 },
  { term: 'Engenharia de features', def: 'Criar colunas úteis para o modelo a partir dos dados crus, como distância em km ou interesses em comum.', lesson: 'base-de-dados', step: 2 },
  { term: 'Vazamento de dados', def: 'Usar no treino uma informação que não existiria na hora de prever (o futuro, o próprio rótulo): o modelo parece perfeito e falha na prática.', lesson: 'base-de-dados', step: 3 },
  { term: 'Viés de amostra', def: 'Quando os dados coletados não representam todos os casos em que o modelo será usado.', lesson: 'base-de-dados', step: 3 },
  { term: 'Limpeza de dados', def: 'Corrigir texto inconsistente, unidades misturadas, faltantes e valores absurdos antes de treinar.', lesson: 'preparando-dados', step: 0 },
  { term: 'Valor faltante', def: 'Campo sem valor na tabela (NaN), como um tempo de preparo não informado.', lesson: 'preparando-dados', step: 0 },
  { term: 'Outlier', def: 'Valor muito fora do padrão, muitas vezes um erro, como uma entrega de 600 min.', lesson: 'preparando-dados', step: 0 },
  { term: 'Imputação pela mediana', def: 'Preencher faltantes com o valor do meio da coluna, calculado só no treino.', lesson: 'preparando-dados', step: 1 },
  { term: 'Erro absoluto médio (MAE)', def: 'Média de |previsto − real|; no delivery, em minutos.', formula: 'MAE = média |ŷ − y|', lesson: 'preparando-dados', step: 1 },
  { term: 'One-hot encoding', def: 'Transformar uma categoria em colunas 0/1, uma por valor (um 1 por linha).', lesson: 'preparando-dados', step: 2 },
  { term: 'Padronização', def: 'Deixar cada coluna com média 0 e desvio 1, usando a média e o desvio do treino.', formula: 'z = (x − média) / desvio', lesson: 'preparando-dados', step: 3 },
  { term: 'Pipeline', def: 'Sequência de preparação + modelo que aprende tudo só no treino e reaplica no teste.', lesson: 'preparando-dados', step: 3 },
  { term: 'Regressão logística', def: 'Modelo que calcula w·x + b e passa pela sigmoide para dar uma probabilidade entre 0 e 1.', formula: 'p = 1 / (1 + e^−(w·x + b))', lesson: 'regressao-logistica', step: 1 },
  { term: 'Sigmoide', def: 'Curva em S que transforma qualquer número em um valor entre 0 e 1.', formula: 'σ(z) = 1 / (1 + e^−z)', lesson: 'regressao-logistica', step: 1 },
  { term: 'Log-loss (entropia cruzada)', def: 'Função de custo da classificação que pune muito os erros cometidos com confiança.', lesson: 'regressao-logistica', step: 2 },
  { term: 'Limiar de decisão', def: 'Probabilidade (ou nota) a partir da qual o modelo responde “sim”: dá match, bloqueia a compra.', lesson: 'regressao-logistica', step: 3 },
  { term: 'Árvore de decisão', def: 'Modelo que decide por uma sequência de perguntas de sim ou não, como “atrasos > 1,5?”.', lesson: 'arvores-de-decisao', step: 0 },
  { term: 'Impureza de Gini', def: 'O quanto os rótulos de um grupo estão misturados: 0 num grupo puro, 0,5 no meio a meio.', formula: 'Gini = 1 − p² − (1 − p)²', lesson: 'arvores-de-decisao', step: 1 },
  { term: 'CART', def: 'Algoritmo que testa todos os cortes de todas as features e escolhe o de menor Gini ponderado.', lesson: 'arvores-de-decisao', step: 1 },
  { term: 'Profundidade', def: 'Quantas perguntas seguidas a árvore pode fazer.', lesson: 'arvores-de-decisao', step: 2 },
  { term: 'Folha', def: 'Ponta da árvore, onde sai a decisão (a maioria do grupo).', lesson: 'arvores-de-decisao', step: 2 },
  { term: 'Explicabilidade', def: 'Poder dizer, em palavras, por que o modelo tomou uma decisão.', lesson: 'arvores-de-decisao', step: 3 },
  { term: 'Proxy', def: 'Feature que carrega indiretamente uma informação sensível, como o CEP no lugar da raça.', lesson: 'arvores-de-decisao', step: 3 },
  { term: 'Acurácia', def: 'Fração das previsões certas. Engana quando uma classe é rara.', formula: '(VP + VN) / total', lesson: 'metricas', step: 0 },
  { term: 'Classes desbalanceadas', def: 'Quando um dos rótulos é raro (2% de fraude, 17% de match) e chutar sempre o comum já dá acurácia alta.', lesson: 'metricas', step: 0 },
  { term: 'Matriz de confusão', def: 'Tabela que conta acertos e erros por tipo: VP, FP, FN, VN.', lesson: 'metricas', step: 1 },
  { term: 'Falso positivo', def: 'O modelo disse “sim” e era “não”: bloqueou uma compra honesta.', lesson: 'metricas', step: 1 },
  { term: 'Falso negativo', def: 'Era “sim” e o modelo disse “não”: deixou a fraude passar.', lesson: 'metricas', step: 1 },
  { term: 'Precisão', def: 'Dos que o modelo marcou como positivo, quantos eram mesmo.', formula: 'VP / (VP + FP)', lesson: 'metricas', step: 2 },
  { term: 'Recall (sensibilidade)', def: 'Dos positivos reais, quantos o modelo pegou.', formula: 'VP / (VP + FN)', lesson: 'metricas', step: 2 },
  { term: 'Custo do erro', def: 'Quanto cada tipo de erro custa ao negócio, em R$, usado para escolher o limiar.', lesson: 'metricas', step: 3 },
  { term: 'Série temporal', def: 'Dados ordenados no tempo, como um fechamento por pregão.', lesson: 'prevendo-mercado', step: 0 },
  { term: 'Retorno', def: 'Variação percentual de um pregão para o outro.', formula: 'retorno = hoje / ontem − 1', lesson: 'prevendo-mercado', step: 0 },
  { term: 'Média móvel', def: 'Média dos últimos N fechamentos, recalculada a cada dia.', lesson: 'prevendo-mercado', step: 1 },
  { term: 'Volatilidade', def: 'Desvio padrão dos retornos recentes: quanto a ação chacoalha.', lesson: 'prevendo-mercado', step: 1 },
  { term: 'Feature defasada (lag)', def: 'Feature calculada só com dias anteriores ao que se quer prever.', lesson: 'prevendo-mercado', step: 1 },
  { term: 'Split temporal', def: 'Separar treino e teste no tempo, com o teste sempre depois do treino.', lesson: 'prevendo-mercado', step: 2 },
  { term: 'Baseline', def: 'Regra boba (“sempre sobe”, “nunca é fraude”) que o modelo precisa vencer.', lesson: 'prevendo-mercado', step: 3 },
  { term: 'Backtest', def: 'Testar uma estratégia em dados do passado. Bom demais costuma ser vazamento.', lesson: 'prevendo-mercado', step: 3 },
  { term: 'Neurônio artificial', def: 'Soma ponderada das features mais o viés, passada por uma ativação. Um neurônio sozinho é uma regressão logística.', formula: 'z = w·x + b', lesson: 'neuronio', step: 0 },
  { term: 'Função de ativação', def: 'O que o neurônio faz com a soma antes de responder: degrau, sigmoide, ReLU.', lesson: 'neuronio', step: 1 },
  { term: 'ReLU', def: 'Ativação que devolve zero para soma negativa e a própria soma para positiva.', formula: 'max(0, z)', lesson: 'neuronio', step: 1 },
  { term: 'Rede neural', def: 'Neurônios em camadas: a saída de uma camada é a entrada da próxima.', lesson: 'neuronio', step: 3 },
  { term: 'Camada escondida', def: 'Os neurônios entre a entrada e a saída; deixam a rede desenhar fronteiras curvas.', lesson: 'neuronio', step: 3 },
  { term: 'Passada para frente', def: 'Calcular a saída da rede camada a camada, da entrada até a previsão.', formula: 'h = ReLU(W1·x + b1); ŷ = w2·h + b2', lesson: 'backpropagation', step: 0 },
  { term: 'Regra da cadeia', def: 'O efeito de um peso no erro é o produto dos efeitos de cada elo do caminho.', formula: '∂erro/∂w = ∂erro/∂ŷ · ∂ŷ/∂w', lesson: 'backpropagation', step: 1 },
  { term: 'Backpropagation', def: 'Calcula o gradiente de todos os pesos numa só passada de trás para frente.', lesson: 'backpropagation', step: 2 },
  { term: 'Diferença finita', def: 'Conferir um gradiente empurrando o peso um pouquinho para os dois lados.', formula: '(f(w+ε) − f(w−ε)) / 2ε', lesson: 'backpropagation', step: 2 },
  { term: 'Época', def: 'Uma passada por todos os exemplos de treino.', lesson: 'treinando-rede', step: 0 },
  { term: 'Mini-lote', def: 'Grupo de exemplos usado em cada passo do gradiente.', lesson: 'treinando-rede', step: 0 },
  { term: 'Conjunto de validação', def: 'Exemplos separados do treino, usados para acompanhar o overfitting durante o treino.', lesson: 'treinando-rede', step: 2 },
  { term: 'Parada antecipada (early stopping)', def: 'Guardar a época de menor erro de validação e parar depois de N épocas sem melhora.', lesson: 'treinando-rede', step: 3 },
  { term: 'Random Forest', def: 'Muitas árvores de decisão, cada uma treinada numa amostra sorteada e olhando features sorteadas; a maioria dos votos decide.', lesson: 'random-forest', step: 1 },
  { term: 'Bootstrap', def: 'Sortear, com reposição, tantas linhas quanto o treino tem: uns exemplos vêm repetidos e cerca de 1/3 fica de fora.', formula: '(1 − 1/n)ⁿ ≈ 1/e ≈ 37% de fora', lesson: 'random-forest', step: 1 },
  { term: 'Sorteio de features (max_features)', def: 'Em cada pergunta, a árvore da floresta só pode escolher entre algumas colunas sorteadas, para as árvores ficarem diferentes.', lesson: 'random-forest', step: 1 },
  { term: 'Votação', def: 'Cada árvore dá a sua resposta e a floresta fica com a maioria; a fração de votos vira a probabilidade.', lesson: 'random-forest', step: 2 },
  { term: 'Importância das features', def: 'Quanto cada coluna reduziu a impureza, somando todas as perguntas de todas as árvores; soma 100%.', lesson: 'random-forest', step: 3 },
  { term: 'Gradient Boosting', def: 'Começa pela média e soma árvores rasas em sequência, cada uma treinada no que as anteriores ainda erram.', formula: 'F(x) = média + η·h₁(x) + … + η·h_R(x)', lesson: 'gradient-boosting', step: 2 },
  { term: 'Resíduo', def: 'O que falta ou sobra numa previsão: valor real menos previsto.', formula: 'resíduo = y − ŷ', lesson: 'gradient-boosting', step: 0 },
  { term: 'RMSE', def: 'Raiz do erro quadrático médio: o erro típico, na unidade do alvo (R$).', formula: 'RMSE = √(média de (y − ŷ)²)', lesson: 'gradient-boosting', step: 0 },
  { term: 'XGBoost, LightGBM e CatBoost', def: 'Bibliotecas de gradient boosting de árvores, otimizadas; a mesma ideia do HistGradientBoosting do scikit-learn.', lesson: 'gradient-boosting', step: 3 },
  { term: 'KNN (k vizinhos mais próximos)', def: 'Modelo que guarda os exemplos do treino e, para um caso novo, deixa os k mais parecidos votarem.', lesson: 'knn', step: 1 },
  { term: 'Distância euclidiana', def: 'A distância “em linha reta” entre dois pontos: soma dos quadrados das diferenças de cada coluna, e a raiz.', formula: 'd = √((x₁ − y₁)² + (x₂ − y₂)²)', lesson: 'knn', step: 0 },
  { term: 'Voto da maioria', def: 'A previsão do KNN: a classe que mais aparece entre os k vizinhos. A fração de votos é a chance.', lesson: 'knn', step: 1 },
  { term: 'k (número de vizinhos)', def: 'Quantos vizinhos votam. k = 1 decora o treino; k grande demais borra tudo na resposta da maioria. Escolhe-se em dados que o modelo não viu (validação).', lesson: 'knn', step: 2 },
  { term: 'Aprendizado preguiçoso', def: 'Modelo que não treina nada: só guarda os dados e faz todo o trabalho na hora de prever, como o KNN.', lesson: 'knn', step: 1 },
  { term: 'Sistema de recomendação', def: 'Sugere itens ou perfis parecidos com o que a pessoa já gosta; o KNN é a versão mais simples (“parecidos com você”).', lesson: 'knn', step: 3 },
  { term: 'Maldição da dimensionalidade', def: 'Com dezenas de colunas, todos os pontos ficam longe uns dos outros e “vizinho mais próximo” perde o sentido.', lesson: 'knn', step: 3 },
  { term: 'SVM', def: 'Máquina de vetores de suporte: classificador que escolhe a fronteira com a maior margem até os pontos mais perto de cada classe.', lesson: 'svm', step: 0 },
  { term: 'Margem', def: 'A faixa entre a fronteira e os pontos mais perto dela, dos dois lados. O SVM escolhe a reta que deixa essa faixa a mais larga possível.', formula: 'largura = 2 / ‖w‖', lesson: 'svm', step: 0 },
  { term: 'Vetores de suporte', def: 'Os pontos que encostam na borda da margem ou a invadem. Só eles definem a reta; tirar qualquer outro ponto não muda nada.', lesson: 'svm', step: 1 },
  { term: 'Hinge loss', def: 'O custo do SVM: zero para quem está fora da faixa e do lado certo, e cresce em linha reta para quem invade a faixa ou fica do lado errado.', formula: 'max(0, 1 − y·f(x))', lesson: 'svm', step: 2 },
  { term: 'C (SVM)', def: 'Quanto custa cada ponto dentro da faixa ou do lado errado. C pequeno: margem flexível e larga. C grande: margem dura e fina, que pode decorar exceções.', formula: 'custo = ½‖w‖² + C · Σ max(0, 1 − y·f(x))', lesson: 'svm', step: 2 },
  { term: 'Kernel', def: 'Uma medida de semelhança entre dois pontos que deixa o SVM traçar fronteiras curvas, como se tivesse colunas novas, sem calculá-las.', lesson: 'svm', step: 3 },
  { term: 'Kernel RBF', def: 'Kernel em que dois pontos são parecidos quando estão perto. O γ controla o alcance: alto demais, cada ponto vira uma ilha.', formula: 'K(a, b) = e^(−γ · distância²)', lesson: 'svm', step: 3 },
  { term: 'Tokenização', def: 'Quebrar o texto em palavras antes de contar: minúsculas, sem acento, sem pontuação. “Oi MÃE!” vira oi, mae.', lesson: 'naive-bayes', step: 0 },
  { term: 'Vocabulário', def: 'Todas as palavras diferentes vistas no treino; cada uma vira uma coluna de contagem. Palavra fora dele é ignorada.', lesson: 'naive-bayes', step: 0 },
  { term: 'Regra de Bayes', def: 'Atualiza uma chance com uma pista: junta a chance a priori com o quanto a pista é mais comum numa classe do que na outra.', formula: 'P(golpe | p) = P(golpe)·P(p | golpe) / P(p)', lesson: 'naive-bayes', step: 1 },
  { term: 'Chance a priori', def: 'A chance de cada classe antes de olhar a mensagem: a fração de golpes no treino.', lesson: 'naive-bayes', step: 1 },
  { term: 'Naive Bayes', def: 'Classificador que conta palavras por classe e multiplica as chances delas, fingindo que são independentes (a suposição “ingênua”).', lesson: 'naive-bayes', step: 2 },
  { term: 'Suavização de Laplace', def: 'Somar 1 a toda contagem para que uma palavra nunca vista numa classe não zere a conta inteira.', formula: 'P(p | c) = (contagem + 1) / (total da classe + V)', lesson: 'naive-bayes', step: 2 },
  { term: 'Soma de logs', def: 'Trocar o produto de muitas chances pequenas pela soma dos logs: a decisão é a mesma e o número não some no arredondamento.', formula: 'log(a·b) = log a + log b', lesson: 'naive-bayes', step: 2 },
  { term: 'Bag of words', def: 'Representar um texto só pela contagem de cada palavra, sem ordem. É o que o CountVectorizer faz.', lesson: 'naive-bayes', step: 3 },
  { term: 'Aprendizado não supervisionado', def: 'Achar padrões em dados sem rótulo: ninguém diz a resposta, o algoritmo agrupa ou resume pela semelhança.', lesson: 'k-means', step: 0 },
  { term: 'K-means', def: 'Algoritmo que divide os pontos em k grupos repetindo dois movimentos: atribuir cada ponto ao centro mais perto e mover cada centro para a média do seu grupo.', lesson: 'k-means', step: 1 },
  { term: 'Centroide', def: 'O centro de um grupo no K-means: a média dos pontos do grupo.', lesson: 'k-means', step: 1 },
  { term: 'Inércia', def: 'Soma das distâncias ao quadrado de cada ponto até o centro do seu grupo. Atribuir e mover nunca a aumentam.', formula: 'Σ distância(ponto, centro)²', lesson: 'k-means', step: 1 },
  { term: 'Método do cotovelo', def: 'Escolher o número de grupos onde a curva da inércia dobra: dali em diante, mais um grupo quase não ajuda.', lesson: 'k-means', step: 2 },
  { term: 'Segmentação de clientes', def: 'Dividir clientes em grupos parecidos (VIP, fiéis, ocasionais) para dar a cada um uma campanha.', lesson: 'k-means', step: 3 },
  { term: 'PCA', def: 'Análise de componentes principais: resume muitas colunas em poucas colunas novas, guardando o máximo da variância.', lesson: 'pca', step: 0 },
  { term: 'Componente principal', def: 'Uma direção nos dados, mistura das colunas originais. A primeira é a de maior espalhamento; cada próxima é perpendicular às anteriores.', lesson: 'pca', step: 1 },
  { term: 'Variância explicada', def: 'A fração do espalhamento total que uma componente guarda. Decrescente, e soma 100%.', formula: 'variância da PCk / variância total', lesson: 'pca', step: 2 },
];

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function Concepts() {
  const [q, setQ] = useState('');
  const list = CONCEPTS.filter((c) => norm(c.term + ' ' + c.def).includes(norm(q)));
  return (
    <section className="page concepts" aria-labelledby="concepts-title">
      <h2 id="concepts-title">Conceitos</h2>
      <p className="muted">Os termos das aulas em uma linha cada. Clique para ir ao passo onde aparecem.</p>
      <input
        className="search"
        type="search"
        placeholder="Buscar um conceito"
        aria-label="Buscar um conceito"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <ul className="concept-grid">
        {list.map((c) => {
          const l = lessonById(c.lesson);
          return (
            <li key={c.term}>
              <a className="concept-card" href={hrefOf({ screen: 'lesson', lessonId: c.lesson, step: c.step })}>
                <span className="concept-term">{c.term}</span>
                <span className="concept-def">{c.def}</span>
                {c.formula ? <span className="formula num">{c.formula}</span> : null}
                <span className="concept-from">{l?.title}</span>
              </a>
            </li>
          );
        })}
        {list.length === 0 ? <li className="muted">Nada encontrado.</li> : null}
      </ul>
    </section>
  );
}
