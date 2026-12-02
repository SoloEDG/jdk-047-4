export type Grid = number[];
export type Boundary = 'wrap' | 'wall';
export interface Rule { birth: number[]; survive: number[]; boundary: Boundary }
export type Instrument = 'bell' | 'pluck' | 'bass' | 'drum' | 'pad';
export type EventKind = 'birth' | 'death';
export interface CellEvent { index: number; x: number; y: number; kind: EventKind }
export interface Voice {
  name: string;
  birth: Instrument;
  death: Instrument;
  root: number;
  gain: number;
  muted: boolean;
}
/** 拓扑事件：洞口的形成、消失、合并、分裂与延续。 */
export type TopoEventKind = 'form' | 'vanish' | 'merge' | 'split' | 'continue';
export interface TopologyVoice {
  form: Instrument;
  vanish: Instrument;
  merge: Instrument;
  split: Instrument;
  root: number;
  gain: number;
  muted: boolean;
}
export interface Rhythm { bpm: number; gates: boolean[][] }
export interface BandDocument {
  size: number;
  seed: Grid;
  rule: Rule;
  voices: Voice[];
  topology: TopologyVoice;
  rhythm: Rhythm;
}
export interface Note {
  index: number;
  region: number;
  kind: EventKind;
  instrument: Instrument;
  midi: number;
  pan: number;
  gain: number;
  duration: number;
  /** 拓扑声部的音符（region 为 4）时携带的事件类型与洞口编号。 */
  topoKind?: TopoEventKind;
  holeId?: string;
}

/** 一条洞边界边（细胞与空区之间的格边，以边两端格点的最小唯一编码表示）。 */
export type BoundaryEdge = [number, number];
/** 被围空区（洞口）。wrap=true 表示该洞在屏幕接缝处相连、视觉上被切成两段。 */
export interface HoleSnapshot {
  id: string;
  cells: number[];
  edges: BoundaryEdge[];
  cx: number;
  cy: number;
  wrap: boolean;
}
/** 跨边闭合带：环面上绕棋盘一周的非可收缩空区，不是封闭洞。 */
export interface BandSnapshot {
  id: string;
  cells: number[];
  wrapX: boolean;
  wrapY: boolean;
  cx: number;
  cy: number;
}
/** 前后两代洞口的一种身份对应解释。 */
export interface TopoAlternative {
  label: string;
  total: number;
  matched: [string, string, number][];
}
export interface TopoEvent {
  kind: TopoEventKind;
  holeId: string;
  predecessorId?: string;
  score: number;
  ambiguous: boolean;
  note?: string;
}
export interface TopoFrame {
  generation: number;
  holes: HoleSnapshot[];
  bands: BandSnapshot[];
  events: TopoEvent[];
  alternatives: TopoAlternative[];
  /** 被局部最大重叠抢走唯一前身时，全局最优与贪心对应的差别说明。 */
  conflictNote?: string;
  hash: string;
}
export interface PerformanceFrame {
  generation: number;
  input: Grid;
  rule: Rule;
  voices: Voice[];
  topology?: TopologyVoice;
  rhythm: Rhythm;
  outputHash: string;
  /** 边界证据与身份选择，录制保留，重放时重新计算并核对。 */
  topo?: TopoFrame;
}
export interface Performance {
  version: 1;
  id: string;
  name: string;
  created: string;
  size: number;
  frames: PerformanceFrame[];
}
export interface Evolution {
  grid: Grid;
  events: CellEvent[];
}
