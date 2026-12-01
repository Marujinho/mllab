import type { ReactNode } from 'react';

export interface Scale {
  x: (v: number) => number;
  y: (v: number) => number;
  /** Inversa de x, para arrastar com o ponteiro. */
  ix: (px: number) => number;
}

export const PLOT_W = 360;
export const PLOT_H = 240;
const PAD = { l: 44, r: 12, t: 22, b: 30 };

export function makeScale(xd: [number, number], yd: [number, number]): Scale {
  const iw = PLOT_W - PAD.l - PAD.r;
  const ih = PLOT_H - PAD.t - PAD.b;
  return {
    x: (v) => PAD.l + ((v - xd[0]) / (xd[1] - xd[0])) * iw,
    y: (v) => PAD.t + ih - ((v - yd[0]) / (yd[1] - yd[0])) * ih,
    ix: (px) => xd[0] + ((px - PAD.l) / iw) * (xd[1] - xd[0]),
  };
}

interface PlotProps {
  s: Scale;
  xd: [number, number];
  yd: [number, number];
  xTicks: number[];
  yTicks: number[];
  xLabel: string;
  yLabel: string;
  fmtX?: (v: number) => string;
  fmtY?: (v: number) => string;
  label: string;
  children: ReactNode;
  onPointer?: (x: number) => void;
}

/** Um gráfico 2D no traço hairline: eixos finos, rótulos em mono, cor só para estado. */
export function Plot({ s, xd, yd, xTicks, yTicks, xLabel, yLabel, fmtX = String, fmtY = String, label, children, onPointer }: PlotProps) {
  const toLocal = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return ((e.clientX - r.left) / r.width) * PLOT_W;
  };
  return (
    <svg
      className="plot"
      viewBox={`0 0 ${PLOT_W} ${PLOT_H}`}
      role="img"
      aria-label={label}
      onPointerDown={
        onPointer
          ? (e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              onPointer(toLocal(e));
            }
          : undefined
      }
      onPointerMove={onPointer ? (e) => e.buttons === 1 && onPointer(toLocal(e)) : undefined}
      style={onPointer ? { cursor: 'ew-resize', touchAction: 'none' } : undefined}
    >
      {yTicks.map((t) => (
        <g key={`y${t}`}>
          <line className="grid" x1={s.x(xd[0])} x2={s.x(xd[1])} y1={s.y(t)} y2={s.y(t)} />
          <text className="tick" x={s.x(xd[0]) - 6} y={s.y(t) + 3} textAnchor="end">
            {fmtY(t)}
          </text>
        </g>
      ))}
      {xTicks.map((t) => (
        <text key={`x${t}`} className="tick" x={s.x(t)} y={s.y(yd[0]) + 14} textAnchor="middle">
          {fmtX(t)}
        </text>
      ))}
      <line className="axis" x1={s.x(xd[0])} x2={s.x(xd[1])} y1={s.y(yd[0])} y2={s.y(yd[0])} />
      <line className="axis" x1={s.x(xd[0])} x2={s.x(xd[0])} y1={s.y(yd[0])} y2={s.y(yd[1])} />
      <text className="axis-label" x={s.x(xd[1])} y={PLOT_H - 2} textAnchor="end">
        {xLabel}
      </text>
      <text className="axis-label" x={4} y={10}>
        {yLabel}
      </text>
      {children}
    </svg>
  );
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  display: string;
}

export function Slider({ label, value, min, max, step, onChange, display }: SliderProps) {
  return (
    <label className="slider">
      <span className="slider-label">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        // O leitor de tela lê o valor mostrado (ex.: "k = 31"), não o índice cru do slider.
        aria-valuetext={display}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="num slider-value">{display}</span>
    </label>
  );
}

export type Tone = 'healthy' | 'pressured' | 'critical' | 'ok';

export function Readout({ label, value, tone = 'ok', hint }: { label: string; value: string; tone?: Tone; hint?: string }) {
  return (
    <div className={`readout tone-${tone}`}>
      <span className="readout-label">{label}</span>
      <span className="num readout-value">{value}</span>
      {hint ? <span className="readout-hint">{hint}</span> : null}
    </div>
  );
}
