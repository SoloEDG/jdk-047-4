import type { TopologyVoice } from '../../../shared/types';
export const defaultTopologyVoice: TopologyVoice = {
  form: 'bell',
  vanish: 'pluck',
  merge: 'bass',
  split: 'drum',
  root: 55,
  gain: 0.5,
  muted: false,
};
export const topoEventNames = {
  form: '形成',
  vanish: '消失',
  merge: '合并',
  split: '分裂',
  continue: '延续',
} as const;
