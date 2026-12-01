/**
 * O código e a última saída de cada editor, por passo (`<aula>/<passo>`), para o tutor ler na
 * hora da pergunta. Só leitura para o tutor; quem escreve é o CodeEditor.
 */
export interface LiveCode {
  code: string;
  output: string;
}

const live = new Map<string, LiveCode>();

export function setLiveCode(key: string, code: string): void {
  live.set(key, { code, output: live.get(key)?.output ?? '' });
}

export function setLiveOutput(key: string, code: string, output: string): void {
  live.set(key, { code, output });
}

export function getLive(key: string): LiveCode | undefined {
  return live.get(key);
}
