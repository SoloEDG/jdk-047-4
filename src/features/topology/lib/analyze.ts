import type { Boundary, Grid, TopoFrame, TopologyVoice } from '../../../shared/types';
import { scanHoles, topologyHash, type HoleScan } from './holes';
import { trackHoles } from './tracking';
import { mapTopoEvents } from './mapTopo';

export interface TopologyStep {
  scan: HoleScan;
  frame: TopoFrame;
  notes: ReturnType<typeof mapTopoEvents>;
}

/**
 * 单代拓扑分析：从网格扫描洞口/闭合带，与上一代洞口做身份联合，
 * 再映射为拓扑音符。纯函数，录制与重放以相同输入调用必须得到相同结果。
 */
export function analyzeTopology(
  generation: number,
  grid: Grid,
  size: number,
  boundary: Boundary,
  voice: TopologyVoice,
  prevFrame: TopoFrame | undefined,
): TopologyStep {
  const scan = scanHoles(grid, size, boundary);
  const hash = topologyHash(scan.holes, scan.bands);
  const tracked = trackHoles(generation, prevFrame?.holes ?? [], scan.holes, hash);
  const frame: TopoFrame = { ...tracked.frame, bands: scan.bands, hash };
  const notes = mapTopoEvents(frame.events, scan.holes, voice, size, prevFrame?.holes ?? []);
  return { scan, frame, notes };
}
