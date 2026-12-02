import type { Note, Rhythm } from '../../../shared/types';
export function stepDuration(rhythm: Rhythm): number {
  return 60000 / rhythm.bpm / 2;
}
export function gateNotes(notes: Note[], rhythm: Rhythm, generation: number): Note[] {
  const step = generation % 16;
  return notes.filter(note => {
    const row = rhythm.gates[note.region];
    if (!row) return true; // 兼容旧存档中缺少的门控行。
    return row[step];
  });
}
export function toggleGate(rhythm: Rhythm, region: number, step: number): Rhythm {
  return {
    ...rhythm,
    gates: rhythm.gates.map((row, index) => index === region ? row.map((on, column) => column === step ? !on : on) : row),
  };
}
