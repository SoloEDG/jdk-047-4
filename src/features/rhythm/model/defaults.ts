import type { Rhythm } from '../../../shared/types';
export function defaultRhythm(): Rhythm {
  return {
    bpm: 108,
    gates: [
      Array.from({ length: 16 }, (_, i) => i % 2 === 0),
      Array.from({ length: 16 }, (_, i) => i % 4 !== 3),
      Array.from({ length: 16 }, (_, i) => i % 4 === 0),
      Array.from({ length: 16 }, (_, i) => i % 2 === 1),
      // 拓扑声部：洞口事件与细胞短音共用同一套节奏门控，但有独立的一行。
      Array.from({ length: 16 }, (_, i) => i % 4 === 0 || i % 4 === 2),
    ],
  };
}
