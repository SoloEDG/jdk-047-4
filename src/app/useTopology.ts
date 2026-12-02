import { useRef, useState } from 'react';
import type { Boundary, Grid, Note, TopoFrame, TopologyVoice } from '../shared/types';
import { analyzeTopology, type TopologyStep } from '../features/topology';

/**
 * 拓扑分析状态。prevRef 保留上一代已确认的帧，跨代身份联合只依赖它；
 * 手动改网格、换图案或重置时血统断开，新洞以「形成/新入口」开始。
 */
export function useTopology() {
  const [step, setStep] = useState<TopologyStep | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const prev = useRef<TopoFrame | undefined>(undefined);
  const dirty = useRef(false);
  function analyze(generation: number, grid: Grid, size: number, boundary: Boundary, voice: TopologyVoice, lineageBase: TopoFrame | undefined): TopologyStep {
    const result = analyzeTopology(generation, grid, size, boundary, voice, lineageBase);
    setStep(result);
    setNotes(result.notes);
    return result;
  }
  /** 演化一步：若中途手动编辑过网格，则不沿用上一代血统。 */
  function compute(generation: number, grid: Grid, size: number, boundary: Boundary, voice: TopologyVoice): TopologyStep {
    const base = dirty.current ? undefined : prev.current;
    const result = analyze(generation, grid, size, boundary, voice, base);
    prev.current = result.frame;
    dirty.current = false;
    return result;
  }
  /** 只重算当前网格展示（不推进血统），用于手动绘制后的即时反馈。 */
  function inspect(generation: number, grid: Grid, size: number, boundary: Boundary, voice: TopologyVoice): TopologyStep {
    dirty.current = true;
    return analyze(generation, grid, size, boundary, voice, undefined);
  }
  function reset() {
    prev.current = undefined;
    dirty.current = false;
    setStep(null);
    setNotes([]);
  }
  /** 重放：以录制的上一帧证据为血统，返回哈希核对结果。 */
  function replay(generation: number, grid: Grid, size: number, boundary: Boundary, voice: TopologyVoice, recorded: TopoFrame | undefined, previousRecorded: TopoFrame | undefined): { ok: boolean; result: TopologyStep } {
    const result = analyze(generation, grid, size, boundary, voice, previousRecorded);
    prev.current = result.frame;
    dirty.current = false;
    return { ok: !recorded || result.frame.hash === recorded.hash, result };
  }
  return { step, notes, compute, inspect, reset, replay };
}
