import type { Note } from '../../../shared/types';
export interface AudioEngine {
  unlock: () => Promise<void>;
  play: (notes: Note[]) => void;
  stop: () => void;
  dispose: () => void;
}
export function createAudioEngine(): AudioEngine {
  let context: AudioContext | null = null;
  const sources = new Set<OscillatorNode>();
  function stop() {
    for (const source of sources) {
      try { source.stop(); } catch { /* 已结束的音源无需再次停止。 */ }
      source.disconnect();
    }
    sources.clear();
  }
  return {
    async unlock() {
      context ??= new AudioContext();
      if (context.state !== 'running') await context.resume();
    },
    play(notes) {
      if (!context || context.state !== 'running') return;
      const now = context.currentTime + 0.008;
      for (const note of notes) {
        const source = context.createOscillator();
        const gain = context.createGain();
        const pan = context.createStereoPanner();
        const hz = 440 * 2 ** ((note.midi - 69) / 12);
        source.type = note.instrument === 'bell' ? 'sine' : note.instrument === 'pluck' ? 'triangle' : note.instrument === 'bass' ? 'sawtooth' : note.instrument === 'pad' ? 'sine' : 'square';
        if (note.instrument === 'drum') {
          source.frequency.setValueAtTime(150, now);
          source.frequency.exponentialRampToValueAtTime(45, now + note.duration);
        } else if (note.instrument === 'pad') {
          // 延续音：轻微失谐的长 pad，缓慢起伏。
          source.frequency.setValueAtTime(hz, now);
          source.detune.setValueAtTime(-6, now);
          source.detune.linearRampToValueAtTime(6, now + note.duration);
        } else {
          source.frequency.setValueAtTime(hz, now);
        }
        gain.gain.setValueAtTime(0, now);
        const peak = note.gain * (note.instrument === 'pad' ? 0.045 : 0.055);
        const attack = note.instrument === 'pad' ? 0.09 : 0.006;
        gain.gain.linearRampToValueAtTime(peak, now + attack);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + note.duration);
        pan.pan.value = note.pan;
        source.connect(gain).connect(pan).connect(context.destination);
        sources.add(source);
        source.onended = () => { sources.delete(source); source.disconnect(); gain.disconnect(); pan.disconnect(); };
        source.start(now);
        source.stop(now + note.duration + 0.025);
      }
    },
    stop,
    dispose() { stop(); void context?.close(); context = null; },
  };
}
