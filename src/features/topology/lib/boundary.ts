import type { BandSnapshot, BoundaryEdge, HoleSnapshot } from '../../../shared/types';

/** 把归一化格点编号还原为格点坐标。 */
export function vertexXY(vertex: number, size: number): [number, number] {
  return [vertex % (size + 1), Math.floor(vertex / (size + 1))];
}

/** 边界边转画布线段坐标（格点单位）。墙模式外缘边也能直接绘制。 */
export function edgeSegment(edge: BoundaryEdge, size: number): [number, number, number, number] {
  const [ax, ay] = vertexXY(edge[0], size);
  const [bx, by] = vertexXY(edge[1], size);
  return [ax, ay, bx, by];
}

/** 点选：返回包含该细胞的洞口（优先）或跨边带。 */
export function holeAtCell(holes: HoleSnapshot[], bands: BandSnapshot[], cell: number): { kind: 'hole' | 'band'; id: string } | null {
  for (const hole of holes) {
    if (hole.cells.includes(cell)) return { kind: 'hole', id: hole.id };
  }
  for (const band of bands) {
    if (band.cells.includes(cell)) return { kind: 'band', id: band.id };
  }
  return null;
}

export function eventColor(kind?: string): string {
  switch (kind) {
    case 'form': return '#2f9e6e';
    case 'vanish': return '#c05a4a';
    case 'merge': return '#6a5acd';
    case 'split': return '#d18a26';
    case 'continue': return '#3f7fbf';
    default: return '#3f7fbf';
  }
}
