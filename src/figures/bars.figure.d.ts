export interface BarsState {
  rows: number;
  cols: number;
  maxH: number;
  heights: number[];
  scale?: number;
  hi?: number[];
  lo?: number[];
  mark?: number | null;
  stagger?: number;
  describe?: (i: number) => string;
  onHover?: (i: number) => void;
}
export interface BarsInstance {
  update(next: Partial<BarsState>): void;
  destroy(): void;
}
export declare function mountBars(
  el: { stage: HTMLElement; svg: SVGSVGElement; read: HTMLElement },
  init: BarsState,
): BarsInstance;
