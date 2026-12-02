import type { Performance } from '../../../shared/types';
const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const integer = (value: unknown, low: number, high: number) => typeof value === 'number' && Number.isInteger(value) && value >= low && value <= high;
const finite = (value: unknown, low: number, high: number) => typeof value === 'number' && Number.isFinite(value) && value >= low && value <= high;
const instruments = ['bell', 'pluck', 'bass', 'drum', 'pad'];
function counts(value: unknown): boolean {
  return Array.isArray(value) && value.length <= 9 && value.every(n => integer(n, 0, 8)) && new Set(value).size === value.length;
}
function isInstrument(value: unknown): boolean {
  return typeof value === 'string' && instruments.includes(value);
}
function edge(value: unknown, size: number): boolean {
  const maxVertex = (size + 1) ** 2 - 1;
  return Array.isArray(value) && value.length === 2 && integer(value[0], 0, maxVertex) && integer(value[1], 0, maxVertex) && value[0] !== value[1];
}
function validateTopoFrame(value: unknown, size: number): boolean {
  if (!object(value) || !integer(value.generation, 0, Number.MAX_SAFE_INTEGER) || typeof value.hash !== 'string' || !/^[a-f0-9]{8}$/.test(value.hash)) return false;
  if (!Array.isArray(value.holes) || value.holes.length > size * size) return false;
  for (const hole of value.holes) {
    if (!object(hole) || typeof hole.id !== 'string' || hole.id.length > 24 || typeof hole.wrap !== 'boolean'
      || !finite(hole.cx, -size, size * 2) || !finite(hole.cy, -size, size * 2)
      || !Array.isArray(hole.cells) || !hole.cells.every(n => integer(n, 0, size * size - 1))
      || !Array.isArray(hole.edges) || hole.edges.length > size * size * 2 || !hole.edges.every(n => edge(n, size))) return false;
  }
  if (!Array.isArray(value.bands) || !value.bands.every((band: unknown) => object(band) && typeof band.id === 'string'
    && typeof band.wrapX === 'boolean' && typeof band.wrapY === 'boolean'
    && Array.isArray(band.cells) && band.cells.every((n: unknown) => integer(n, 0, size * size - 1)))) return false;
  if (!Array.isArray(value.events) || !value.events.every((event: unknown) => object(event)
    && ['form', 'vanish', 'merge', 'split', 'continue'].includes(String(event.kind))
    && typeof event.holeId === 'string' && integer(event.score, 0, size * size * 2)
    && typeof event.ambiguous === 'boolean')) return false;
  if (!Array.isArray(value.alternatives) || value.alternatives.length > 8) return false;
  return value.alternatives.every((alt: unknown) => object(alt) && typeof alt.label === 'string' && integer(alt.total, 0, size * size * 2)
    && Array.isArray(alt.matched) && alt.matched.every((m: unknown) => Array.isArray(m) && m.length === 3
      && typeof m[0] === 'string' && typeof m[1] === 'string' && integer(m[2], 0, size * size * 2)));
}
export function validatePerformance(value: unknown): asserts value is Performance {
  if (!object(value) || value.version !== 1 || value.size !== 24 || typeof value.id !== 'string' || value.id.length > 100 || !value.id || typeof value.name !== 'string' || value.name.length > 100 || typeof value.created !== 'string' || !Number.isFinite(Date.parse(value.created)) || !Array.isArray(value.frames) || value.frames.length < 1 || value.frames.length > 512) throw new Error('演出文件的版本、尺寸或帧数不受支持');
  for (const frame of value.frames) {
    if (!object(frame) || !integer(frame.generation, 0, Number.MAX_SAFE_INTEGER) || !Array.isArray(frame.input) || frame.input.length !== 576 || !frame.input.every(n => n === 0 || n === 1) || typeof frame.outputHash !== 'string' || !/^[a-f0-9]{8}$/.test(frame.outputHash)) throw new Error('演出包含损坏的网格或校验值');
    const rule = frame.rule;
    if (!object(rule) || !counts(rule.birth) || !counts(rule.survive) || !['wrap', 'wall'].includes(String(rule.boundary))) throw new Error('演出包含非法演化规则');
    if (!Array.isArray(frame.voices) || frame.voices.length !== 4) throw new Error('演出必须包含四个声部');
    for (const voice of frame.voices) {
      if (!object(voice) || typeof voice.name !== 'string' || voice.name.length > 20 || !isInstrument(voice.birth) || !isInstrument(voice.death) || !integer(voice.root, 24, 84) || !finite(voice.gain, 0, 1) || typeof voice.muted !== 'boolean') throw new Error('演出包含非法声部');
    }
    if (frame.topology !== undefined) {
      const topo = frame.topology;
      if (!object(topo) || !isInstrument(topo.form) || !isInstrument(topo.vanish) || !isInstrument(topo.merge) || !isInstrument(topo.split)
        || !integer(topo.root, 24, 84) || !finite(topo.gain, 0, 1) || typeof topo.muted !== 'boolean') throw new Error('演出包含非法拓扑声部');
    }
    const rhythm = frame.rhythm;
    if (!object(rhythm) || !finite(rhythm.bpm, 40, 200) || !Array.isArray(rhythm.gates) || rhythm.gates.length < 4 || rhythm.gates.length > 5 || !rhythm.gates.every(row => Array.isArray(row) && row.length === 16 && row.every(n => typeof n === 'boolean'))) throw new Error('演出包含非法节奏');
    if (frame.topo !== undefined && !validateTopoFrame(frame.topo, value.size)) throw new Error('演出包含损坏的拓扑边界证据');
  }
}
