import type { BandDocument, PerformanceFrame } from './types';
export function copyDocument(document: BandDocument): BandDocument {
  return structuredClone(document);
}
export function frameDocument(frame: PerformanceFrame, size: number): BandDocument {
  return {
    size,
    seed: [...frame.input],
    rule: structuredClone(frame.rule),
    voices: structuredClone(frame.voices),
    topology: frame.topology ? structuredClone(frame.topology) : {
      form: 'bell', vanish: 'pluck', merge: 'bass', split: 'drum', root: 55, gain: 0.5, muted: false,
    },
    rhythm: structuredClone(frame.rhythm),
  };
}
