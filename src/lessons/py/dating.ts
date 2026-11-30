import { CONVERSATIONS, PAIRS, PROFILES, SWIPES } from '../../data/dating';

/** Os dados do app de namoro, gerados dos mesmos arrays do laboratório: os números nunca divergem. */

const py = (v: boolean) => (v ? 'True' : 'False');
const str = (s: string) => JSON.stringify(s);

function chunk<T>(xs: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

const perfis = PROFILES.map(
  (p) =>
    `    (${p.id}, ${str(p.name)}, ${p.age}, ${str(p.district)}, ${p.lat}, ${p.lon}, [${p.interests.map(str).join(', ')}]),`,
).join('\n');

const swipes = chunk(SWIPES, 4)
  .map((row) => `    ${row.map((s) => `(${s.from}, ${s.to}, ${py(s.like)}, ${s.hour})`).join(', ')},`)
  .join('\n');

const conversas = CONVERSATIONS.map((c) => `(${c.a}, ${c.b}, ${c.messages})`).join(', ');

/** perfis, swipes e conversas como DataFrames (precisa de `import pandas as pd`). */
export const PD_DATING = `# Dados simulados, como os de um app de namoro tipo Tinder
perfis = pd.DataFrame([
${perfis}
], columns=["id", "nome", "idade", "bairro", "lat", "lon", "interesses"])

# o registro de swipes: quem viu quem, se curtiu e a que horas
swipes = pd.DataFrame([
${swipes}
], columns=["de", "para", "like", "hora"])

# conversas: só existem depois de um match
conversas = pd.DataFrame([${conversas}], columns=["a", "b", "mensagens"])`;

const list = (name: string, xs: number[]) => {
  const pad = ' '.repeat(name.length + 13);
  const body = chunk(xs, 12)
    .map((row) => row.join(', '))
    .join(`,\n${pad}`);
  return `${name} = np.array([${body}])`;
};

/** A tabela de pares da aula 4, já pronta, como arrays numpy (precisa de `import numpy as np`). */
export const NP_PAIRS = `# A tabela de pares da aula 4: uma linha por "A viu B" (48 pares)
${list('km', PAIRS.map((p) => p.km))}
${list('interesses', PAIRS.map((p) => p.common))}
${list('deu_match', PAIRS.map((p) => (p.match ? 1 : 0)))}`;
