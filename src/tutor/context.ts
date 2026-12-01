import type { RunResult } from '../py/runtime';
import { LIMITS, type TutorContext, type TutorErrorCode, type TutorTurn } from './protocol';

const head = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);
/** Da saída, o fim é o que importa (o erro aparece por último). */
const tail = (s: string, max: number) => (s.length > max ? `…${s.slice(s.length - max + 1)}` : s);

/** O texto de uma execução como a pessoa vê: saída, depois o erro. */
export function outputText(r: RunResult): string {
  if (r.stopped) return '(parado antes de terminar)';
  const out = r.out.map((o) => o.text).join('\n');
  return [out, r.error ?? ''].filter((p) => p.trim() !== '').join('\n');
}

/** O que a pessoa está vendo agora, já dentro dos limites do servidor (FR-11). */
export function buildContext(v: {
  moduleTitle: string;
  lessonTitle: string;
  step: number;
  stepTitle: string;
  stepText: string;
  code: string;
  output: string;
}): TutorContext {
  return {
    module: head(v.moduleTitle, LIMITS.title),
    lesson: head(v.lessonTitle, LIMITS.title),
    step: Math.max(0, Math.trunc(v.step)),
    stepTitle: head(v.stepTitle, LIMITS.title),
    stepText: head(v.stepText.replace(/\s+\n/g, '\n').trim(), LIMITS.stepText),
    code: head(v.code, LIMITS.code),
    output: tail(v.output, LIMITS.output),
  };
}

/** As últimas trocas, cada uma dentro do limite (FR-19). */
export function trimHistory(turns: readonly TutorTurn[]): TutorTurn[] {
  const recent = turns
    .filter((t) => t.text.trim() !== '')
    .slice(-LIMITS.history)
    .map((t) => ({ role: t.role, text: head(t.text, LIMITS.historyText) }));
  // Das mais novas para as mais antigas, até o total caber.
  const out: TutorTurn[] = [];
  let size = 0;
  for (const t of recent.reverse()) {
    if (size + t.text.length > LIMITS.historyTotal) break;
    size += t.text.length;
    out.unshift(t);
  }
  return out;
}

/** A pergunta com o contexto, pronta para colar em qualquer chat (FR-18). */
export function copyPrompt(c: TutorContext, question: string): string {
  const parts = [
    'Estou fazendo um curso de machine learning (MLLab) e tenho uma dúvida.',
    `Módulo: ${c.module}\nAula: ${c.lesson}\nPasso ${String(c.step + 1)}: ${c.stepTitle}`,
    c.stepText ? `Texto do passo:\n${c.stepText}` : '',
    c.code.trim() ? `Meu código Python:\n\`\`\`python\n${c.code}\n\`\`\`` : '',
    c.output.trim() ? `Saída ao rodar:\n\`\`\`\n${c.output}\n\`\`\`` : '',
    `Minha dúvida: ${question.trim() || '(escreva aqui)'}`,
    'Responda em português, curto, com um exemplo concreto da vida real.',
  ];
  return parts.filter((p) => p !== '').join('\n\n');
}

/** Mensagens curtas para cada falha (FR-16). */
export function errorMessage(code: TutorErrorCode | 'server' | 'busy' | 'offline'): string {
  switch (code) {
    case 'auth':
      return 'O login não funcionou. Rode `claude` no terminal e faça login, ou confira a ANTHROPIC_API_KEY.';
    case 'rate_limit':
      return 'Limite de uso atingido. Espere um pouco e tente de novo.';
    case 'overloaded':
      return 'O Claude está sobrecarregado agora. Tente de novo em instantes.';
    case 'timeout':
      return 'A resposta demorou demais e foi cortada. Tente de novo.';
    case 'network':
      return 'Sem conexão com a Anthropic. Confira a internet.';
    case 'refusal':
      return 'O Claude não respondeu a essa pergunta. Tente perguntar de outro jeito.';
    case 'busy':
      return 'Já há uma resposta em andamento.';
    case 'offline':
      return 'O servidor local não respondeu. O app está rodando com pnpm dev?';
    case 'server':
    case 'unknown':
      return 'Algo deu errado na resposta. Tente de novo.';
  }
}
