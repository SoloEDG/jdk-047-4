import type { Instrument, Note, TopoFrame, TopologyVoice } from '../../../shared/types';
import { instrumentNames } from '../../mapping/model/voices';
import { topoEventNames } from '../model/defaults';
import { holeOrdinal } from '../lib/mapTopo';
import type { HoleScan } from '../lib/holes';

interface Props {
  frame: TopoFrame | null;
  scan: HoleScan | null;
  voice: TopologyVoice;
  notes: Note[];
  selectedHole: string | null;
  selectedBand: string | null;
  selectMode: boolean;
  crossEdgeView: boolean;
  cellAudible: boolean;
  topoAudible: boolean;
  disabled: boolean;
  onVoice: (voice: TopologyVoice) => void;
  onSelect: (target: { kind: 'hole' | 'band'; id: string } | null) => void;
  onToggleSelectMode: () => void;
  onToggleCrossEdge: () => void;
  onToggleCellAudible: () => void;
  onToggleTopoAudible: () => void;
  onPreview: (holeId: string) => void;
}

export function TopologyPanel(props: Props) {
  const { frame, scan, voice, notes, disabled } = props;
  const eventOf = new Map(frame?.events.map(event => [event.holeId, event]));
  const noteOf = new Map(notes.map(note => [note.holeId, note]));
  return <section className="panel topology-panel" aria-label="拓扑声部">
    <div className="section-heading"><h2>拓扑声部 · 洞口</h2><span className="small-label">被围空区 / 环面闭合带</span></div>
    <div className="topo-mode-row">
      <button aria-pressed={props.selectMode} disabled={disabled} onClick={props.onToggleSelectMode}>{props.selectMode ? '退出点选模式' : '点选洞口边界'}</button>
      <button aria-pressed={props.crossEdgeView} disabled={disabled} onClick={props.onToggleCrossEdge}>{props.crossEdgeView ? '关闭跨边查看' : '跨边查看'}</button>
    </div>
    <div className="topo-audition">
      <button aria-pressed={props.cellAudible} disabled={disabled} onClick={props.onToggleCellAudible}>{props.cellAudible ? '细胞短音：开' : '细胞短音：关'}</button>
      <button aria-pressed={props.topoAudible} disabled={disabled} onClick={props.onToggleTopoAudible}>{props.topoAudible ? '洞口声部：开' : '洞口声部：关'}</button>
    </div>
    <div className="topo-summary">
      <span>洞口 <strong>{scan?.holes.length ?? 0}</strong></span>
      <span>跨边闭合带 <strong>{scan?.bands.length ?? 0}</strong></span>
      <span>边界证据哈希 <small className="mono">{frame?.hash.slice(0, 8) ?? '—'}</small></span>
    </div>
    <div className="hole-list">
      {(scan?.holes.length ?? 0) === 0 && <p className="empty-takes">当前网格没有被围住的空区。</p>}
      {scan?.holes.map(hole => {
        const event = eventOf.get(hole.id);
        const note = noteOf.get(hole.id);
        const selected = props.selectedHole === hole.id;
        return <div key={hole.id} className={`hole-row ${selected ? 'selected' : ''} ${hole.wrap ? 'wrap-hole' : ''}`}>
          <button className="hole-select" disabled={disabled} onClick={() => props.onSelect(selected ? null : { kind: 'hole', id: hole.id })}>
            <i className="hole-dot"/>
            <strong>洞口 {hole.id}</strong>
            {hole.wrap && <em className="wrap-badge">接缝相连</em>}
            <small className="mono">{hole.edges.length} 边 · {hole.cells.length} 格 · #{holeOrdinal(hole)}</small>
          </button>
          <div className="hole-meta">
            {event && <span className={`topo-event ev-${event.kind}`}>{topoEventNames[event.kind]}{event.predecessorId ? ` ← ${event.predecessorId}` : ''}{event.ambiguous ? ' · 新入口' : ''}</span>}
            {note && <button className="preview-btn" disabled={disabled} onClick={() => props.onPreview(hole.id)}>试听 {note.midi}</button>}
          </div>
          {event?.note && <p className="hole-note">{event.note}</p>}
        </div>;
      })}
      {scan?.bands.map(band => <div key={band.id} className={`hole-row band-row ${props.selectedBand === band.id ? 'selected' : ''}`}>
        <button className="hole-select" disabled={disabled} onClick={() => props.onSelect(props.selectedBand === band.id ? null : { kind: 'band', id: band.id })}>
          <i className="band-dot"/>
          <strong>跨边闭合带 {band.id}</strong>
          <small className="mono">{band.cells.length} 格{band.wrapX ? ' · 绕横向' : ''}{band.wrapY ? ' · 绕纵向' : ''}</small>
        </button>
        <p className="hole-note">环绕棋盘一周的非可收缩空区，不作为封闭洞发声。</p>
      </div>)}
    </div>
    {frame?.conflictNote && <div className="conflict-note" role="status"><strong>对应差别</strong><p>{frame.conflictNote}</p></div>}
    {frame && frame.alternatives.length > 1 && <details className="alternatives" open={frame.alternatives.length > 1}>
      <summary>并列解释（{frame.alternatives.length} 种最优，共 {frame.alternatives[0].total} 条延续边）</summary>
      {frame.alternatives.map((alt, i) => <div key={i} className="alt-row">
        <strong>{alt.label}</strong>
        <p className="mono">{alt.matched.length === 0 ? '无延续边' : alt.matched.map(([n, p, w]) => `${n}←${p}(${w})`).join('  ')}</p>
      </div>)}
      <p className="hole-note">无法唯一延续的洞口在事件列表以「新入口」标明，并从新 id 重新开始追踪。</p>
    </details>}
    <div className="topo-voice-edit">
      <div className="voice-name"><i className="voice-dot topo-dot"/><strong>洞口乐器</strong>
        <button className={voice.muted ? 'muted' : ''} disabled={disabled} onClick={() => props.onVoice({ ...voice, muted: !voice.muted })}>{voice.muted ? '静音' : '发声'}</button>
      </div>
      <div className="topo-instrument-grid">
        {(['form', 'vanish', 'merge', 'split'] as const).map(kind => <label key={kind}>
          {topoEventNames[kind]}
          <select aria-label={`洞口${topoEventNames[kind]}乐器`} disabled={disabled} value={voice[kind]} onChange={e => props.onVoice({ ...voice, [kind]: e.target.value as Instrument })}>
            {Object.entries(instrumentNames).filter(([value]) => value !== 'pad').map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>)}
        <label>延续<select aria-label="洞口延续乐器" disabled value="pad"><option value="pad">延音 pad</option></select></label>
        <label>根音<input aria-label="洞口声部根音" type="number" min="24" max="84" value={voice.root} disabled={disabled} onChange={e => props.onVoice({ ...voice, root: Math.min(84, Math.max(24, Number(e.target.value))) })}/></label>
        <label>音量<input aria-label="洞口声部音量" type="range" min="0" max="1" step="0.05" value={voice.gain} disabled={disabled} onChange={e => props.onVoice({ ...voice, gain: Number(e.target.value) })}/><span>{Math.round(voice.gain * 100)}</span></label>
      </div>
      <p className="hint">形成 {instrumentNames[voice.form]} · 消失 {instrumentNames[voice.vanish]} · 合并 {instrumentNames[voice.merge]} · 分裂 {instrumentNames[voice.split]} · 延续 延音 pad</p>
    </div>
  </section>;
}
