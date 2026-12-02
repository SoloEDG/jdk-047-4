import { gridHash } from '../../../shared/grid';
import type { BandSnapshot, BoundaryEdge, Boundary, Grid, HoleSnapshot } from '../../../shared/types';

export interface HoleScan {
  holes: HoleSnapshot[];
  bands: BandSnapshot[];
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** 格点编号：(size+1)×(size+1) 的格点平面。 */
function vertex(x: number, y: number, size: number): number {
  return y * (size + 1) + x;
}

/**
 * 收集一个空区组件的边界边：死细胞与活细胞（或墙模式的棋盘外）相邻的格边。
 * 边以两端格点编号的二元组表示，天然按格点归一化，跨接缝的同一条边不会重复。
 */
function boundaryEdges(cells: number[], grid: Grid, size: number, boundary: Boundary): BoundaryEdge[] {
  const edges: BoundaryEdge[] = [];
  for (const cell of cells) {
    const x = cell % size;
    const y = Math.floor(cell / size);
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      let alive: boolean;
      if (nx < 0 || nx >= size || ny < 0 || ny >= size) {
        if (boundary === 'wrap') {
          const wx = (nx + size) % size;
          const wy = (ny + size) % size;
          alive = grid[wy * size + wx] === 1;
        } else {
          alive = true; // 棋盘外墙视同封闭面
        }
      } else {
        alive = grid[ny * size + nx] === 1;
      }
      if (!alive) continue;
      let a: number;
      let b: number;
      if (dy === -1) { a = vertex(x, y, size); b = vertex(x + 1, y, size); }
      else if (dy === 1) { a = vertex(x, y + 1, size); b = vertex(x + 1, y + 1, size); }
      else if (dx === -1) { a = vertex(x, y, size); b = vertex(x, y + 1, size); }
      else { a = vertex(x + 1, y, size); b = vertex(x + 1, y + 1, size); }
      edges.push([Math.min(a, b), Math.max(a, b)]);
    }
  }
  edges.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  // 同一格边在环面接缝两侧可能被两个成员细胞各记录一次，按编号去重。
  const unique: BoundaryEdge[] = [];
  for (const edge of edges) {
    const last = unique[unique.length - 1];
    if (!last || last[0] !== edge[0] || last[1] !== edge[1]) unique.push(edge);
  }
  return unique;
}

interface Component {
  cells: number[];
  lifts: Map<number, [number, number]>;
  nonContractible: boolean;
  wrapX: boolean;
  wrapY: boolean;
  crossesSeam: boolean;
  touchesBorder: boolean;
  cx: number;
  cy: number;
}

function flood(start: number, grid: Grid, size: number, boundary: Boundary, seen: Uint8Array): Component {
  const cells: number[] = [];
  const lifts = new Map<number, [number, number]>();
  const sx = start % size;
  const sy = Math.floor(start / size);
  lifts.set(start, [sx, sy]);
  const queue = [start];
  let nonContractible = false;
  let wrapX = false;
  let wrapY = false;
  let seamX = false;
  let seamY = false;
  let sumLx = 0;
  let sumLy = 0;
  let touchesBorder = false;
  while (queue.length) {
    const cell = queue.pop()!;
    if (seen[cell]) continue;
    seen[cell] = 1;
    cells.push(cell);
    const [lx, ly] = lifts.get(cell)!;
    const x = ((lx % size) + size) % size;
    const y = ((ly % size) + size) % size;
    sumLx += lx;
    sumLy += ly;
    if (x === 0 || x === size - 1 || y === 0 || y === size - 1) touchesBorder = true;
    for (const [dx, dy] of DIRS) {
      const nlx = lx + dx;
      const nly = ly + dy;
      let bx = nlx;
      let by = nly;
      if (boundary === 'wrap') {
        bx = ((nlx % size) + size) % size;
        by = ((nly % size) + size) % size;
        // 覆盖空间中跨过了模边界：组件在屏幕接缝处被切成两段。
        if (nlx < 0 || nlx >= size) seamX = true;
        if (nly < 0 || nly >= size) seamY = true;
      } else if (nlx < 0 || nlx >= size || nly < 0 || nly >= size) {
        continue;
      }
      const next = by * size + bx;
      if (grid[next] === 1) continue;
      const known = lifts.get(next);
      if (known) {
        // 同一基底细胞在覆盖空间中以不同平移再次到达：绕棋盘一周的非可收缩回路。
        if (known[0] !== nlx || known[1] !== nly) {
          nonContractible = true;
          if (known[0] !== nlx) wrapX = true;
          if (known[1] !== nly) wrapY = true;
        }
        continue;
      }
      // lifts 以基底细胞为键，先登记再入队，避免同一细胞被邻居重复入队。
      lifts.set(next, [nlx, nly]);
      if (!seen[next]) queue.push(next);
    }
  }
  return {
    cells,
    lifts,
    nonContractible,
    wrapX,
    wrapY,
    crossesSeam: seamX || seamY,
    touchesBorder,
    cx: sumLx / cells.length,
    cy: sumLy / cells.length,
  };
}

/**
 * 扫描网格，区分被围空区（洞）与跨边闭合带（环面上绕棋盘一周的非可收缩空区）。
 * 环面模式下，只有在覆盖空间中闭合出非平凡平移的组件才算闭合带；
 * 仅在屏幕接缝处被切成两段、但仍可收缩的空区保留为同一个洞（wrap 标记）。
 */
export function scanHoles(grid: Grid, size: number, boundary: Boundary): HoleScan {
  const seen = new Uint8Array(size * size);
  const holes: HoleSnapshot[] = [];
  const bands: BandSnapshot[] = [];
  const raw: { kind: 'hole' | 'band'; comp: Component }[] = [];
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] === 1 || seen[i]) continue;
    const comp = flood(i, grid, size, boundary, seen);
    if (boundary === 'wrap') {
      raw.push({ kind: comp.nonContractible ? 'band' : 'hole', comp });
    } else {
      // 平面棋盘：接触棋盘外缘的空区是外部背景，不是洞。
      if (comp.touchesBorder) continue;
      raw.push({ kind: 'hole', comp });
    }
  }
  // 按最小细胞编号排序，保证同一帧内编号稳定、可核对。
  raw.sort((a, b) => Math.min(...a.comp.cells) - Math.min(...b.comp.cells));
  let holeRank = 0;
  let bandRank = 0;
  for (const item of raw) {
    const { comp } = item;
    if (item.kind === 'band') {
      bands.push({
        id: `b${bandRank++}`,
        cells: [...comp.cells].sort((a, b) => a - b),
        wrapX: comp.wrapX,
        wrapY: comp.wrapY,
        cx: comp.cx,
        cy: comp.cy,
      });
    } else {
      const cells = [...comp.cells].sort((a, b) => a - b);
      const edges = boundaryEdges(cells, grid, size, boundary);
      holes.push({
        id: `h${holeRank++}`,
        cells,
        edges,
        cx: comp.cx,
        cy: comp.cy,
        wrap: boundary === 'wrap' && comp.crossesSeam,
      });
    }
  }
  return { holes, bands };
}

/** 边界证据哈希：只依赖归一化后的边界边与洞细胞，录制与重放必须一致。 */
export function topologyHash(holes: HoleSnapshot[], bands: BandSnapshot[]): string {
  const words: number[] = [];
  for (const hole of holes) {
    words.push(hole.cells.length, hole.edges.length);
    for (const [a, b] of hole.edges) words.push(a, b);
  }
  for (const band of bands) words.push(band.cells.length, band.wrapX ? 1 : 0, band.wrapY ? 1 : 0);
  return gridHash(words);
}
