/** Marcadores de grupo (forma + cor) para gráficos de agrupamento: aulas K-means e PCA. */

type Shape = 'circle' | 'square' | 'triangle' | 'diamond';
const GROUP_LOOK: { shape: Shape; cls: string; text: string; sym: string }[] = [
  { shape: 'circle', cls: 'pt hi tone-healthy', text: 'tone-text-healthy', sym: '●' },
  { shape: 'square', cls: 'pt hi tone-critical', text: 'tone-text-critical', sym: '■' },
  { shape: 'triangle', cls: 'pt hi', text: '', sym: '▲' },
  { shape: 'diamond', cls: 'pt', text: 'muted', sym: '◆' },
  { shape: 'square', cls: 'pt hi tone-healthy', text: 'tone-text-healthy', sym: '■' },
  { shape: 'triangle', cls: 'pt hi tone-critical', text: 'tone-text-critical', sym: '▲' },
];

/** Um ponto no gráfico com a forma e a cor do grupo g (g < 0: ainda sem grupo). */
export function GroupMark({ g, x, y, r = 3.6 }: { g: number; x: number; y: number; r?: number }) {
  const look = GROUP_LOOK[g % GROUP_LOOK.length];
  if (g < 0 || !look) return <circle className="pt dim" cx={x} cy={y} r={r} />;
  if (look.shape === 'square') return <rect className={look.cls} x={x - r * 0.85} y={y - r * 0.85} width={r * 1.7} height={r * 1.7} />;
  if (look.shape === 'triangle')
    return <path className={look.cls} d={`M${x} ${y - r * 1.1}L${x + r} ${y + r * 0.75}L${x - r} ${y + r * 0.75}Z`} />;
  if (look.shape === 'diamond') return <path className={look.cls} d={`M${x} ${y - r * 1.2}L${x + r} ${y}L${x} ${y + r * 1.2}L${x - r} ${y}Z`} />;
  return <circle className={look.cls} cx={x} cy={y} r={r} />;
}

/** O símbolo do grupo, na cor do gráfico, para tabelas e legendas. */
export function GroupSym({ g }: { g: number }) {
  const look = GROUP_LOOK[g % GROUP_LOOK.length];
  return <span className={look?.text || undefined}>{look?.sym ?? '○'}</span>;
}
