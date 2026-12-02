import { useEffect, useRef, useState } from 'react';
import type { Performance, Grid, BandDocument, Note } from '../shared/types';
import { frameDocument } from '../shared/copy';
import { gridHash } from '../shared/grid';
import { RulesPanel } from '../features/rules';
import { GridPanel, evolve, makePattern, paintLine } from '../features/grid';
import type { PatternName } from '../features/grid';
import { MappingPanel, createAudioEngine, mapEvents } from '../features/mapping';
import { TopologyPanel } from '../features/topology';
import type { TopologyVoice } from '../shared/types';
import { RhythmPanel, gateNotes, stepDuration } from '../features/rhythm';
import { RecordingPanel, appendFrame, createTake, exportPerformance, MAX_FRAMES } from '../features/recording';
import { useBand } from './useBand';
import { useArchive } from './useArchive';
import { useTransport } from './useTransport';
import { useTopology } from './useTopology';
import { TransportBar } from './TransportBar';
export function App() {
  const band = useBand();
  const archive = useArchive();
  const topology = useTopology();
  const engine = useRef<ReturnType<typeof createAudioEngine> | null>(null);
  engine.current ??= createAudioEngine();
  const [sound, setSound] = useState(false);
  const audible = useRef(false);
  const [cellAudible, setCellAudible] = useState(true);
  const [topoAudible, setTopoAudible] = useState(true);
  const cellAudibleRef = useRef(true);
  const topoAudibleRef = useRef(true);
  cellAudibleRef.current = cellAudible;
  topoAudibleRef.current = topoAudible;
  const [busy, setBusy] = useState(false);
  const operation = useRef(0);
  const [recording, setRecording] = useState(false);
  const take = useRef<Performance | null>(null);
  const [frameCount, setFrameCount] = useState(0);
  const [replaying, setReplaying] = useState(false);
  const [replayIndex, setReplayIndex] = useState(0);
  const replay = useRef<{ take: Performance; index: number; saved: { document: BandDocument; grid: Grid; generation: number } } | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedHole, setSelectedHole] = useState<string | null>(null);
  const [selectedBand, setSelectedBand] = useState<string | null>(null);
  const [crossEdgeView, setCrossEdgeView] = useState(false);
  const randomSeed = useRef(47);
  const soundRef = useRef(sound);
  soundRef.current = sound;
  useEffect(() => () => { engine.current?.dispose(); }, []);
  // 挂载时展示性扫描种子网格的洞口（不建立血统，第一次演化才开始追踪身份）。
  useEffect(() => {
    const doc = band.current.current.document;
    topology.inspect(0, band.current.current.grid, doc.size, doc.rule.boundary, doc.topology);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function finishRecording() {
    if (take.current?.frames.length) archive.store(take.current);
    else archive.setStatus('录制尚未包含演化，可单步或开始演奏。');
    take.current = null;
    setRecording(false);
  }
  function endReplay() {
    const active = replay.current;
    if (active) band.restore(active.saved);
    replay.current = null;
    topology.reset();
    setReplaying(false);
    archive.setStatus('重放结束，已回到演出前的工作区。');
  }
  function playNotes(cellNotes: Note[], topoNotes: Note[]) {
    if (!audible.current) return;
    const notes: Note[] = [];
    if (cellAudibleRef.current) notes.push(...cellNotes);
    if (topoAudibleRef.current) notes.push(...topoNotes);
    engine.current?.play(notes);
  }
  function publish(document: BandDocument, input: Grid, generation: number) {
    const output = evolve(input, document.size, document.rule);
    const cellNotes = gateNotes(mapEvents(output.events, document.voices, document.size), document.rhythm, generation);
    const topoStep = topology.compute(generation + 1, output.grid, document.size, document.rule.boundary, document.topology);
    const topoNotes = gateNotes(topoStep.notes, document.rhythm, generation);
    band.updateGrid(output.grid, generation + 1);
    band.setEvents(output.events);
    band.setNotes(cellNotes);
    playNotes(cellNotes, topoNotes);
    return { output, topoFrame: topoStep.frame };
  }
  function tick(): number | null {
    const active = replay.current;
    if (active) {
      const frame = active.take.frames[active.index];
      if (!frame) { endReplay(); return null; }
      const document = frameDocument(frame, active.take.size);
      const verified = evolve(frame.input, document.size, document.rule);
      if (gridHash(verified.grid) !== frame.outputHash) {
        endReplay(); archive.setStatus('录制校验失败，已恢复工作区。'); return null;
      }
      // 旧演出没有录制拓扑帧时，退化为以重放自身的上一帧为血统（仍逐帧演化）。
      const previousRecorded = active.index > 0
        ? (active.take.frames[active.index - 1].topo ?? topology.step?.frame)
        : undefined;
      const check = topology.replay(frame.generation + 1, verified.grid, document.size, document.rule.boundary, document.topology, frame.topo, previousRecorded);
      if (frame.topo && !check.ok) {
        endReplay(); archive.setStatus('拓扑边界证据校验失败：重放孔洞与录制不一致。'); return null;
      }
      const cellNotes = gateNotes(mapEvents(verified.events, document.voices, document.size), document.rhythm, frame.generation);
      const topoNotes = gateNotes(check.result.notes, document.rhythm, frame.generation);
      band.updateDocument(document);
      band.updateGrid(verified.grid, frame.generation + 1);
      band.setEvents(verified.events);
      band.setNotes(cellNotes);
      playNotes(cellNotes, topoNotes);
      active.index++;
      setReplayIndex(active.index);
      return stepDuration(frame.rhythm);
    }
    const { document, grid, generation } = band.current.current;
    const { output, topoFrame } = publish(document, grid, generation);
    if (take.current) {
      take.current = appendFrame(take.current, document, grid, generation, output.grid, topoFrame);
      setFrameCount(take.current.frames.length);
      if (take.current.frames.length === MAX_FRAMES) finishRecording();
    }
    return stepDuration(document.rhythm);
  }
  const transport = useTransport(tick, () => engine.current?.stop());
  async function enableSound(): Promise<boolean> {
    try { await engine.current?.unlock(); return true; }
    catch { archive.setStatus('浏览器未能启动声音，可继续无声演化。'); return false; }
  }
  async function play() {
    if (transport.running) { transport.stop(); return; }
    const token = ++operation.current;
    setBusy(true);
    if (soundRef.current) audible.current = await enableSound();
    if (token === operation.current) transport.start();
    setBusy(false);
  }
  function reset() {
    operation.current++;
    transport.stop();
    if (replay.current) endReplay();
    else {
      topology.reset();
      setSelectedHole(null); setSelectedBand(null);
      band.updateGrid([...band.current.current.document.seed], 0); band.setEvents([]); band.setNotes([]);
    }
  }
  function pattern(name: PatternName) {
    transport.stop();
    const document = band.current.current.document;
    const grid = makePattern(name, document.size, randomSeed.current++);
    band.updateDocument({ ...document, seed: [...grid] });
    topology.reset();
    setSelectedHole(null); setSelectedBand(null);
    band.updateGrid(grid, 0); band.setEvents([]); band.setNotes([]);
  }
  function paint(from: number, to: number, value: number) {
    const document = band.current.current.document;
    const grid = paintLine(band.current.current.grid, document.size, from, to, value);
    band.updateGrid(grid);
    if (band.current.current.generation === 0) band.updateDocument({ ...document, seed: [...grid] });
    topology.inspect(band.current.current.generation, grid, document.size, document.rule.boundary, document.topology);
  }
  function beginReplay(selected: Performance) {
    transport.stop();
    topology.reset();
    replay.current = { take: selected, index: 0, saved: structuredClone(band.current.current) };
    setReplaying(true); setReplayIndex(0); transport.start();
  }
  function handleSelect(target: { kind: 'hole' | 'band'; id: string } | null) {
    setSelectedHole(target?.kind === 'hole' ? target.id : null);
    setSelectedBand(target?.kind === 'band' ? target.id : null);
  }
  function previewHole(holeId: string) {
    const note = topology.notes.find(value => value.holeId === holeId);
    if (!note) { archive.setStatus('该洞口本代没有发声事件（如消失事件只记录不发声）。'); return; }
    void enableSound().then(ok => { if (ok) { audible.current = true; engine.current?.play([note]); } });
  }
  function updateTopologyVoice(next: TopologyVoice) {
    band.updateDocument({ ...band.current.current.document, topology: next });
  }
  const scan = topology.step?.scan ?? null;
  const topoFrame = topology.step?.frame ?? null;
  return <main>
    <header className="page-header"><div className="brand-mark" aria-hidden="true"><span/><span/><span/><span/></div><div className="brand"><span className="eyebrow">CELLULAR BAND</span><h1>细胞自动机乐队</h1></div><p>让规则生长，让变化发声。</p><span className="studio-label">演奏工作台</span></header>
    <TransportBar running={transport.running} replaying={replaying} generation={band.generation} sound={sound} busy={busy} onPlay={() => { void play(); }} onStep={() => { tick(); }} onReset={reset} onSound={() => {
      const next = !sound;
      soundRef.current = next;
      setSound(next);
      if (!next) { audible.current = false; engine.current?.stop(); }
      else { void enableSound().then(ok => { if (soundRef.current) audible.current = ok; }); }
    }}/>
    <div className="workspace"><GridPanel grid={band.grid} size={band.document.size} generation={band.generation} events={band.events} disabled={replaying} onPaint={paint} onPattern={pattern}
      holes={scan?.holes ?? []} bands={scan?.bands ?? []} selectMode={selectMode} selectedHole={selectedHole} selectedBand={selectedBand} crossEdgeView={crossEdgeView} onSelect={handleSelect}/>
    <aside><RulesPanel rule={band.document.rule} disabled={replaying} onChange={rule => band.updateDocument({ ...band.current.current.document, rule })}/>
      <MappingPanel voices={band.document.voices} notes={band.notes} disabled={replaying} onChange={voices => band.updateDocument({ ...band.current.current.document, voices })}/>
      <TopologyPanel frame={topoFrame} scan={scan} voice={band.document.topology} notes={topology.notes} selectedHole={selectedHole} selectedBand={selectedBand}
        selectMode={selectMode} crossEdgeView={crossEdgeView} cellAudible={cellAudible} topoAudible={topoAudible} disabled={replaying}
        onVoice={updateTopologyVoice} onSelect={handleSelect} onToggleSelectMode={() => setSelectMode(value => !value)} onToggleCrossEdge={() => setCrossEdgeView(value => !value)}
        onToggleCellAudible={() => setCellAudible(value => !value)} onToggleTopoAudible={() => setTopoAudible(value => !value)} onPreview={previewHole}/></aside></div>
    <RhythmPanel rhythm={band.document.rhythm} voices={band.document.voices} generation={band.generation} disabled={replaying} onChange={rhythm => band.updateDocument({ ...band.current.current.document, rhythm })}/>
    <RecordingPanel takes={archive.takes} recording={recording} frameCount={frameCount} replaying={replaying} replayIndex={replayIndex} status={archive.status} onRecord={() => {
      if (take.current) finishRecording();
      else { take.current = createTake(band.document.size); setRecording(true); setFrameCount(0); archive.setStatus('录制中，演奏或单步以写入每一代。'); }
    }} onReplay={beginReplay} onExport={exportPerformance} onDelete={archive.remove} onImport={archive.importTake}/>
    <footer className="page-footer"><span>出生与消亡，都是一次演奏。</span><span className="mono">BAND / JDK–047 · TOPO VOICE</span></footer>
  </main>;
}
