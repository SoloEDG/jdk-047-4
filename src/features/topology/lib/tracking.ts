import type { HoleSnapshot, TopoAlternative, TopoEvent, TopoFrame } from '../../../shared/types';

interface Matrix {
  rows: number;
  cols: number;
  weight: (r: number, c: number) => number;
}

/**
 * 矩形二分图最大权匹配（匈牙利算法，1:1 指派）。
 * 底层 e-maxx 实现要求方阵，因此用零权虚拟行/列补齐到方阵；
 * 虚拟匹配对应"不指派"，不计权重。返回行对应的列索引（未匹配为 -1）与总权重。
 */
export function hungarian(matrix: Matrix): { assignment: number[]; total: number } {
  const { rows, cols, weight } = matrix;
  if (rows === 0) return { assignment: [], total: 0 };
  if (cols === 0) return { assignment: new Array(rows).fill(-1), total: 0 };
  const n = Math.max(rows, cols);
  const square = (r: number, c: number) => (r < rows && c < cols ? weight(r, c) : 0);
  const u = new Array(n + 1).fill(0);
  const v = new Array(n + 1).fill(0);
  const p = new Array(n + 1).fill(0); // 列 j 匹配的行（1-based），0 表示未匹配
  const way = new Array(n + 1).fill(0);
  const cost = (r: number, c: number) => -square(r, c); // 最大化 -> 最小化负权
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minV = new Array(n + 1).fill(Infinity);
    const used = new Array(n + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= n; j++) {
        if (used[j]) continue;
        const cur = cost(i0 - 1, j - 1) - u[i0] - v[j];
        if (cur < minV[j]) { minV[j] = cur; way[j] = j0; }
        if (minV[j] < delta) { delta = minV[j]; j1 = j; }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) { u[p[j]] += delta; v[j] -= delta; }
        else minV[j] -= delta;
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0 !== 0);
  }
  const assignment = new Array(rows).fill(-1);
  let total = 0;
  for (let j = 1; j <= n; j++) {
    const r = p[j] - 1;
    // 只接受真实行、真实列且权重为正的指派。
    if (r >= 0 && r < rows && j - 1 < cols && weight(r, j - 1) > 0) {
      assignment[r] = j - 1;
      total += weight(r, j - 1);
    }
  }
  return { assignment, total };
}

/** 局部最大重叠贪心：每个新洞按其最大重叠挑前身，先到先得，可能抢走别的洞唯一的前身。 */
function greedyMatch(matrix: Matrix): { assignment: number[]; total: number } {
  const taken = new Set<number>();
  const assignment = new Array(matrix.rows).fill(-1);
  let total = 0;
  const order = Array.from({ length: matrix.rows }, (_, r) => r).sort((a, b) => {
    const wa = Math.max(...Array.from({ length: matrix.cols }, (_, c) => matrix.weight(a, c)));
    const wb = Math.max(...Array.from({ length: matrix.cols }, (_, c) => matrix.weight(b, c)));
    return wb - wa;
  });
  for (const r of order) {
    let best = -1;
    let bestW = 0;
    for (let c = 0; c < matrix.cols; c++) {
      const w = matrix.weight(r, c);
      if (w > bestW && !taken.has(c)) { bestW = w; best = c; }
    }
    if (best >= 0) { taken.add(best); assignment[r] = best; total += bestW; }
  }
  return { assignment, total };
}

function keyOf(assignment: number[]): string {
  return assignment.join('|');
}

/**
 * 枚举达到最优总权重的并列对应（上限 8 种）。
 * 以最优指派为种子，反复做 2-opt 交换：交换两个已匹配行的列，若总权不变则得到另一种最优解；
 * 也尝试把行改指到未占用列。每次只沿等权变换扩展，因而全部结果都是最优，且多项式有界。
 */
function enumerateAlternatives(matrix: Matrix, optimum: number, primary: number[]): { assignment: number[]; total: number }[] {
  const results = new Map<string, { assignment: number[]; total: number }>();
  results.set(keyOf(primary), { assignment: [...primary], total: optimum });
  const queue: number[][] = [[...primary]];
  const seen = new Set<string>([keyOf(primary)]);
  let iterations = 0;
  const maxIterations = 200;
  while (queue.length && results.size < 8 && iterations++ < maxIterations) {
    const current = queue.shift()!;
    const matchedRows = current.map((c, r) => [r, c] as const).filter(([, c]) => c >= 0);
    // 两两交换已匹配行的列。
    for (let i = 0; i < matchedRows.length; i++) {
      for (let j = i + 1; j < matchedRows.length; j++) {
        const [r1, c1] = matchedRows[i];
        const [r2, c2] = matchedRows[j];
        const delta = matrix.weight(r1, c2) + matrix.weight(r2, c1) - matrix.weight(r1, c1) - matrix.weight(r2, c2);
        if (delta !== 0) continue;
        const candidate = [...current];
        candidate[r1] = c2;
        candidate[r2] = c1;
        const key = keyOf(candidate);
        if (!seen.has(key)) {
          seen.add(key);
          results.set(key, { assignment: candidate, total: optimum });
          queue.push(candidate);
          if (results.size >= 8) break;
        }
      }
      if (results.size >= 8) break;
    }
    // 行改指到当前未占用、且等权的列。
    const used = new Set(current.filter(c => c >= 0));
    const freeCols = Array.from({ length: matrix.cols }, (_, c) => c).filter(c => !used.has(c));
    for (const [r, c] of matchedRows) {
      for (const fc of freeCols) {
        if (matrix.weight(r, fc) !== matrix.weight(r, c)) continue;
        const candidate = [...current];
        candidate[r] = fc;
        const key = keyOf(candidate);
        if (!seen.has(key)) {
          seen.add(key);
          results.set(key, { assignment: candidate, total: optimum });
          queue.push(candidate);
          if (results.size >= 8) break;
        }
      }
      if (results.size >= 8) break;
    }
  }
  return [...results.values()].sort((a, b) => keyOf(a.assignment).localeCompare(keyOf(b.assignment)));
}

export interface TrackingResult {
  frame: TopoFrame;
  /** 当前代洞 id -> 前身洞 id（可能为空）。 */
  lineage: Map<string, string | undefined>;
}

/**
 * 联合两代洞口：按实际保留下来的共有边界边计算重叠，做总延续最大的 1:1 匹配。
 * 输出每个洞口的事件、可查看的并列解释，以及贪心抢占造成的差别说明。
 */
export function trackHoles(
  generation: number,
  prev: HoleSnapshot[],
  next: HoleSnapshot[],
  hash: string,
): TrackingResult {
  const edgeSets = next.map(hole => new Set(hole.edges.map(([a, b]) => `${a}:${b}`)));
  const matrix: Matrix = {
    rows: next.length,
    cols: prev.length,
    weight: (r, c) => {
      let shared = 0;
      for (const [a, b] of prev[c].edges) if (edgeSets[r].has(`${a}:${b}`)) shared++;
      return shared;
    },
  };
  const best = hungarian(matrix);
  const greedy = greedyMatch(matrix);
  const alternatives: TopoAlternative[] = enumerateAlternatives(matrix, best.total, best.assignment).map((alt, index) => ({
    label: index === 0 ? '最优对应（总边界延续最大）' : `并列解释 ${index}`,
    total: alt.total,
    matched: alt.assignment
      .map((c, r) => (c >= 0 && matrix.weight(r, c) > 0 ? [next[r].id, prev[c].id, matrix.weight(r, c)] as [string, string, number] : null))
      .filter((value): value is [string, string, number] => value !== null),
  }));

  const events: TopoEvent[] = [];
  const lineage = new Map<string, string | undefined>();
  const ambiguous = alternatives.length > 1;
  next.forEach((hole, r) => {
    const c = best.assignment[r];
    const score = c >= 0 ? matrix.weight(r, c) : 0;
    const predId = score > 0 && c >= 0 ? prev[c].id : undefined;
    lineage.set(hole.id, predId);
    // 该新洞是否存在两个同分前身（无法唯一延续）。
    const weights = prev.map((_, pc) => matrix.weight(r, pc));
    const topScore = Math.max(0, ...weights);
    const tied = topScore > 0 && weights.filter(w => w === topScore).length > 1;
    const noteParts: string[] = [];
    if (tied) noteParts.push('存在同分前身，身份无法唯一确定');
    if (ambiguous) noteParts.push('全局存在并列最优对应');
    events.push({
      // 初始分类，merge/split/continue 由 refineMergeSplit 按邻接关系最终确定。
      kind: predId ? 'continue' : 'form',
      holeId: hole.id,
      predecessorId: predId,
      score,
      ambiguous: ambiguous || tied,
      note: noteParts.length ? noteParts.join('；') : undefined,
    });
  });
  // 消失：上一代有、这一代没有任何新洞对应的洞。
  const matchedPreds = new Set(best.assignment.filter(c => c >= 0).map(c => prev[c].id));
  for (const hole of prev) {
    if (!matchedPreds.has(hole.id)) {
      events.push({ kind: 'vanish', holeId: hole.id, score: 0, ambiguous: alternatives.length > 1, note: '本代无对应洞口' });
    }
  }
  // 修正合并/分裂语义：按共有边邻接关系（而非 1:1 主匹配）判断。
  refineMergeSplit(events, matrix, prev, next, lineage);

  let conflictNote: string | undefined;
  if (greedy.total !== best.total || keyOf(greedy.assignment) !== keyOf(best.assignment)) {
    const stolen: string[] = [];
    best.assignment.forEach((c, r) => {
      const gc = greedy.assignment[r];
      if (gc !== c) {
        const target = c >= 0 ? prev[c].id : '无';
        const got = gc >= 0 ? prev[gc].id : '无';
        stolen.push(`${next[r].id}：最优延续 ${target}（${c >= 0 ? matrix.weight(r, c) : 0} 边），局部贪心取 ${got}`);
      }
    });
    conflictNote = `局部最大重叠总延续 ${greedy.total} 边，全局最优 ${best.total} 边。${stolen.join('；')}`;
  }
  return {
    frame: { generation, holes: next, events, alternatives, conflictNote, hash, bands: [] },
    lineage,
  };
}

/** 用正权邻接修正事件：一个前身邻接多个新洞为分裂，多个前身汇入一个新洞为合并。 */
function refineMergeSplit(
  events: TopoEvent[],
  matrix: Matrix,
  prev: HoleSnapshot[],
  next: HoleSnapshot[],
  lineage: Map<string, string | undefined>,
) {
  const incoming = new Map<string, string[]>(); // 新洞 -> 正重叠前身
  const outgoing = new Map<string, string[]>(); // 前身 -> 正重叠新洞
  for (let r = 0; r < matrix.rows; r++) {
    for (let c = 0; c < matrix.cols; c++) {
      if (matrix.weight(r, c) > 0) {
        incoming.set(next[r].id, [...(incoming.get(next[r].id) ?? []), prev[c].id]);
        outgoing.set(prev[c].id, [...(outgoing.get(prev[c].id) ?? []), next[r].id]);
      }
    }
  }
  for (const event of events) {
    if (event.kind === 'form' || event.kind === 'vanish') continue;
    const ins = incoming.get(event.holeId) ?? [];
    const pred = lineage.get(event.holeId);
    const outs = pred ? outgoing.get(pred) ?? [] : [];
    if (ins.length > 1) event.kind = 'merge';
    else if (outs.length > 1) event.kind = 'split';
    else event.kind = 'continue';
  }
}
