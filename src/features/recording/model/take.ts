import type { BandDocument, Grid, Performance, TopoFrame } from '../../../shared/types';
import { gridHash } from '../../../shared/grid';
export const MAX_FRAMES = 512;
export function createTake(size: number): Performance {
  return { version: 1, id: crypto.randomUUID(), name: `演出 ${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`, created: new Date().toISOString(), size, frames: [] };
}
export function appendFrame(take: Performance, document: BandDocument, input: Grid, generation: number, output: Grid, topo?: TopoFrame): Performance {
  if (take.frames.length >= MAX_FRAMES) return take;
  return { ...take, frames: [...take.frames, {
    generation, input: [...input], rule: structuredClone(document.rule), voices: structuredClone(document.voices),
    topology: structuredClone(document.topology), rhythm: structuredClone(document.rhythm), outputHash: gridHash(output),
    // 边界证据（边、细胞）与身份选择（事件、并列解释）随帧落盘。
    topo: topo ? structuredClone(topo) : undefined,
  }] };
}
