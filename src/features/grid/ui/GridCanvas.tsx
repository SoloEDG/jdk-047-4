import { useEffect, useRef } from 'react';
import type { BandSnapshot, CellEvent, Grid, HoleSnapshot } from '../../../shared/types';
import { regionAt } from '../../../shared/grid';
import { edgeSegment, holeAtCell } from '../../topology/lib/boundary';
interface Props {
  grid: Grid;
  size: number;
  events: CellEvent[];
  disabled: boolean;
  onPaint: (from: number, to: number, value: number) => void;
  holes: HoleSnapshot[];
  bands: BandSnapshot[];
  selectMode: boolean;
  selectedHole: string | null;
  selectedBand: string | null;
  crossEdgeView: boolean;
  onSelect: (target: { kind: 'hole' | 'band'; id: string } | null) => void;
}
const colors = ['#367e89', '#d77b60', '#7472a3', '#af8d4e'];
export function GridCanvas({ grid, size, events, disabled, onPaint, holes, bands, selectMode, selectedHole, selectedBand, crossEdgeView, onSelect }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stroke = useRef<{ last: number; value: number } | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!context || !canvas) return;
    const step = canvas.width / size;
    context.clearRect(0, 0, canvas.width, canvas.height);
    const changed = new Map(events.map(event => [event.index, event.kind]));
    const bandCells = new Map<number, string>();
    for (const band of bands) for (const cell of band.cells) bandCells.set(cell, band.id);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const index = y * size + x;
        const region = regionAt(x, y, size);
        const bandId = bandCells.get(index);
        context.fillStyle = grid[index] ? colors[region] : changed.get(index) === 'death' ? '#dfbfb4' : bandId ? '#dfe6ec' : '#e7e9eb';
        const inset = grid[index] ? 2.4 : 1.8;
        context.beginPath();
        context.roundRect(x * step + inset, y * step + inset, step - inset * 2, step - inset * 2, grid[index] ? 4 : 2);
        context.fill();
        if (bandId) {
          // 跨边闭合带用斜纹标记，区别于普通空区。
          context.strokeStyle = (selectedBand === bandId || crossEdgeView) ? '#8a6fb0' : '#aab6c2';
          context.lineWidth = 1;
          context.beginPath();
          context.moveTo(x * step + 3, y * step + step - 3);
          context.lineTo(x * step + step - 3, y * step + 3);
          context.stroke();
        }
        if (changed.get(index) === 'birth') {
          context.fillStyle = '#fff6df';
          context.beginPath();
          context.arc(x * step + step / 2, y * step + step / 2, 2.3, 0, Math.PI * 2);
          context.fill();
        }
      }
    }
    // 洞口边界：未选中时统一半透明蓝，选中洞高亮；接缝洞（wrap）加金色外圈提示。
    for (const hole of holes) {
      const selected = selectedHole === hole.id;
      const dim = selectedHole !== null && !selected;
      context.lineWidth = selected ? 3.2 : 1.8;
      context.strokeStyle = selected ? '#e07b2c' : hole.wrap ? '#b9892f' : '#2f6f9f';
      context.globalAlpha = dim ? 0.18 : selected ? 1 : 0.85;
      context.setLineDash(hole.wrap && !selected ? [7, 4] : []);
      context.beginPath();
      for (const edge of hole.edges) {
        const [ax, ay, bx, by] = edgeSegment(edge, size);
        context.moveTo(ax * step, ay * step);
        context.lineTo(bx * step, by * step);
      }
      context.stroke();
      context.globalAlpha = 1;
      context.setLineDash([]);
      if (hole.wrap && (crossEdgeView || selected)) {
        // 接缝标记：洞心来自覆盖空间坐标，归一化回棋盘后标注同一洞在接缝处相连。
        context.fillStyle = '#b9892f';
        context.font = '9px IBM Plex Mono, monospace';
        const labelX = ((hole.cx % size) + size) % size;
        const labelY = Math.min(size - 1, Math.max(1, ((hole.cy % size) + size) % size));
        context.fillText('⇄ 接缝相连', labelX * step, labelY * step - 4);
      }
    }
    context.strokeStyle = '#bcc4ce';
    context.setLineDash([4, 6]);
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(canvas.width / 2, 0); context.lineTo(canvas.width / 2, canvas.height);
    context.moveTo(0, canvas.height / 2); context.lineTo(canvas.width, canvas.height / 2);
    context.stroke();
    context.setLineDash([]);
  }, [grid, size, events, holes, bands, selectedHole, selectedBand, crossEdgeView]);
  function locate(event: React.PointerEvent<HTMLCanvasElement>): number {
    const box = event.currentTarget.getBoundingClientRect();
    const x = Math.min(size - 1, Math.max(0, Math.floor((event.clientX - box.left) / box.width * size)));
    const y = Math.min(size - 1, Math.max(0, Math.floor((event.clientY - box.top) / box.height * size)));
    return y * size + x;
  }
  function apply(index: number) {
    const current = stroke.current;
    if (!current) return;
    onPaint(current.last, index, current.value);
    current.last = index;
  }
  return <canvas ref={canvasRef} width={624} height={624} aria-label="24乘24演化网格，可绘制细胞或点选洞口边界" role="img"
    style={{ cursor: selectMode ? 'pointer' : 'crosshair' }}
    onPointerDown={event => {
      if (event.button !== 0) return;
      const index = locate(event);
      if (selectMode) {
        onSelect(holeAtCell(holes, bands, index));
        return;
      }
      if (disabled) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      stroke.current = { last: index, value: grid[index] ? 0 : 1 };
      apply(index);
    }}
    onPointerMove={event => { if (!selectMode && !disabled && stroke.current) apply(locate(event)); }}
    onPointerUp={() => { stroke.current = null; }} onPointerCancel={() => { stroke.current = null; }} onLostPointerCapture={() => { stroke.current = null; }} />;
}
