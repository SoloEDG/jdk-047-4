import type { HoleSnapshot, Note, TopoEvent, TopoEventKind, TopologyVoice } from '../../../shared/types';

export const topoInstrumentNames: Record<TopoEventKind, string> = {
  form: '形成',
  vanish: '消失',
  merge: '合并',
  split: '分裂',
  continue: '延续',
};

const scale = [0, 3, 5, 7, 10];

/** 稳定的洞口序号：取洞细胞最小编号，保证录制与重放得到相同音高。 */
export function holeOrdinal(hole: HoleSnapshot): number {
  return Math.min(...hole.cells);
}

/**
 * 将一代拓扑事件映射为音符。延续事件使用长持续的 pad 音色，
 * 形成/消失/合并/分裂为短音，声像按洞心位置分布。
 * 消失事件的洞不在当前快照中，改用上一代洞口（prevHoles）定位。
 */
export function mapTopoEvents(
  events: TopoEvent[],
  holes: HoleSnapshot[],
  voice: TopologyVoice,
  size: number,
  prevHoles: HoleSnapshot[] = [],
): Note[] {
  if (voice.muted) return [];
  const byId = new Map(holes.map(hole => [hole.id, hole]));
  const prevById = new Map(prevHoles.map(hole => [hole.id, hole]));
  const notes: Note[] = [];
  for (const event of events) {
    const hole = byId.get(event.holeId) ?? prevById.get(event.holeId);
    if (!hole) continue;
    const ordinal = holeOrdinal(hole);
    const rank = size - 1 - Math.floor(ordinal / size);
    const midi = Math.min(108, voice.root + Math.floor(rank / scale.length) * 12 + scale[rank % scale.length]);
    const instrument = event.kind === 'continue' ? 'pad' : voice[event.kind];
    const duration = event.kind === 'continue' ? 0.9 : event.kind === 'form' ? 0.34 : event.kind === 'vanish' ? 0.28 : 0.2;
    notes.push({
      index: ordinal,
      region: 4,
      kind: 'birth',
      instrument,
      midi,
      pan: Math.max(-1, Math.min(1, (hole.cx / Math.max(1, size - 1)) * 2 - 1)),
      gain: voice.gain * (event.kind === 'continue' ? 0.5 : event.kind === 'form' ? 1 : 0.8),
      duration,
      topoKind: event.kind,
      holeId: event.holeId,
    });
  }
  return notes;
}
