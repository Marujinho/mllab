/**
 * Bars: a grid of hairline prisms on a base plate. Heights, the bright cells
 * and the marker dot are driven from outside (the lesson step); the cell under
 * the pointer lifts. Built on the vendored hairline kernel, same rules as the
 * ArchSim figures: paint far to near, colour only through the kernel classes.
 */
import { HL } from '../vendor/kernel.js';

const { Cam, fit, place, proj, prism, rings, tween, tset, tval, tdone, disposer, mk, solid, put, pointer, register, reflect, unproj } = HL;

const CW = 12, CD = 12, GAP = 4, M = 6, BH = 4, LIFT = 10;

export function mountBars({ stage, svg, read }, init) {
  const bag = disposer();
  const { rows, cols, maxH } = init;
  const n = rows * cols;
  const W = cols * CW + (cols - 1) * GAP, D = rows * CD + (rows - 1) * GAP;
  const at = (i) => [(i % cols) * (CW + GAP), Math.floor(i / cols) * (CD + GAP)];

  const C = Cam(45, 0.5, init.scale ?? 2);
  const top = BH + maxH + LIFT;
  fit(C, [[-M, -M, 0], [W + M, D + M, 0], [W + M, -M, 0], [-M, D + M, 0], [0, 0, top], [W, 0, top], [0, D, top]], 200, 166);
  const P = proj(C), front = HL.facing(C);

  const g = mk('g', {}, svg);
  const [br, bi] = rings(-M, -M, W + M, D + M, 6, 1.4);
  reflect(svg, g, P, front, br, 0, 12);
  put(solid(g), prism(P, front, br, bi, 0, BH));

  const order = [...Array(n).keys()].sort((a, b) => at(a)[0] + at(a)[1] - (at(b)[0] + at(b)[1]));
  const cells = [];
  for (const i of order) cells[i] = { s: solid(g), z: tween(0), h: tween(init.heights[i] ?? 1, 520) };
  const dot = mk('ellipse', { rx: 2.2, ry: 2.2, class: 'dot' }, g);

  let state = { ...init };
  const topOf = (i, z, h) => { const [x, y] = at(i); return P(x + CW / 2, y + CD / 2, BH + z + h); };
  function draw(i, z, h) {
    const [x, y] = at(i);
    const [ring, inner] = rings(x, y, x + CW, y + CD, 3, 1);
    put(cells[i].s, prism(P, front, ring, inner, BH + z, BH + z + Math.max(0.6, h)));
  }

  const last = new Array(n).fill(NaN);
  const B = register(stage, (_dt, now) => {
    let moving = false;
    for (let i = 0; i < n; i++) {
      const z = tval(cells[i].z, now), h = tval(cells[i].h, now);
      const key = z * 1000 + h;
      if (key !== last[i]) { draw(i, z, h); last[i] = key; }
      if (!tdone(cells[i].z, now) || !tdone(cells[i].h, now)) moving = true;
    }
    const m = state.mark;
    if (m != null && m >= 0 && m < n) {
      dot.style.display = '';
      cells[m].s.g.append(dot);
      place(dot, topOf(m, tval(cells[m].z, now), tval(cells[m].h, now)));
    } else dot.style.display = 'none';
    return moving;
  });
  bag.add(B.unregister);

  function paint() {
    const hi = new Set(state.hi ?? []);
    const lo = new Set(state.lo ?? []);
    for (let i = 0; i < n; i++) {
      cells[i].s.sil.classList.toggle('hi', hi.has(i) || i === act);
      cells[i].s.sil.classList.toggle('lo', lo.has(i) && !hi.has(i) && i !== act);
    }
  }

  function hit([sx, sy]) {
    let best = -1, rank = -Infinity;
    const now = performance.now();
    for (let i = 0; i < n; i++) {
      const [x, y] = at(i);
      const [wx, wy] = unproj(C, sx, sy, BH + tval(cells[i].h, now));
      const inside = wx >= x - GAP / 2 && wx <= x + CW + GAP / 2 && wy >= y - GAP / 2 && wy <= y + CD + GAP / 2;
      if (inside && x + y > rank) { rank = x + y; best = i; }
    }
    return best;
  }

  let act = -1;
  function setActive(a) {
    if (a === act) return;
    act = a;
    const now = performance.now();
    for (let i = 0; i < n; i++) tset(cells[i].z, i === a ? LIFT : 0, now, 0);
    paint();
    read.textContent = a < 0 ? '' : (state.describe ? state.describe(a) : 'célula ' + (a + 1));
    state.onHover?.(a);
    B.wake();
  }

  bag.add(pointer(stage, { move: (p) => setActive(hit(p)), leave: () => setActive(-1) }));
  bag.add(() => svg.replaceChildren());
  paint();

  return {
    update(next) {
      state = { ...state, ...next };
      const now = performance.now();
      if (next.heights) next.heights.forEach((h, i) => { if (cells[i]) tset(cells[i].h, h, now, (state.stagger ?? 30) * (i % cols)); });
      paint();
      B.wake();
    },
    destroy: bag.dispose,
  };
}
