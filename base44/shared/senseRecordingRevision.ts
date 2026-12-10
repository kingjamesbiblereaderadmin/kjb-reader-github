import { applyHeteronyms } from './heteronyms.ts';
import { normalizeSpeechText } from './normalizeSpeechText.ts';

// h37 identifies the published sense corrections, but the active library serves
// pN takes ahead of every hN take. Bridge that SAME decision into the active
// queue, above p15, rather than maintaining a second word list that can drift.
export const SENSE_RECORDING_REVISION = 'p16';
export function needsSenseRecording(text: string) {
  return applyHeteronyms(normalizeSpeechText(text)).revision === 'h37';
}