import { useEffect, useRef } from 'react';
import { HL } from '../vendor/kernel.js';
import { mountBars, type BarsInstance, type BarsState } from './bars.figure.js';

export interface BarsProps extends BarsState {
  /** Nome acessível da figura. */
  label: string;
  caption?: string;
}

/**
 * A figura isométrica de cada passo. A grade (linhas × colunas) e a escala são
 * fixadas na montagem; alturas, destaques e o marcador animam a cada mudança.
 */
export function Bars({ label, caption, ...state }: BarsProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const readRef = useRef<HTMLSpanElement>(null);
  const inst = useRef<BarsInstance | null>(null);
  const latest = useRef(state);
  latest.current = state;
  const shape = `${state.rows}x${state.cols}x${state.maxH}x${state.scale ?? 2}`;

  useEffect(() => {
    const stage = stageRef.current;
    const svg = svgRef.current;
    const read = readRef.current;
    if (!stage || !svg || !read) return;
    HL.inject(document);
    inst.current = mountBars(
      { stage, svg, read },
      {
        ...latest.current,
        describe: (i) => latest.current.describe?.(i) ?? '',
        onHover: (i) => latest.current.onHover?.(i),
      },
    );
    return () => {
      inst.current?.destroy();
      inst.current = null;
    };
  }, [shape]);

  const key = JSON.stringify([state.heights, state.hi, state.lo, state.mark]);
  useEffect(() => {
    const { heights, hi, lo, mark } = latest.current;
    inst.current?.update({ heights, hi: hi ?? [], lo: lo ?? [], mark: mark ?? null });
  }, [key]);

  return (
    <figure className="figure">
      <div ref={stageRef} data-hairline="" role="img" aria-label={label}>
        <svg ref={svgRef} viewBox="0 0 400 320" aria-hidden="true" />
        <span ref={readRef} data-hairline-live="" aria-live="polite" />
      </div>
      {caption ? <figcaption>{caption}</figcaption> : null}
    </figure>
  );
}
