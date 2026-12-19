// Deterministic export of the shared web/SSML pronunciation inputs for native apps.
import { nativePronunciationTables } from '../base44/shared/nativePronunciation.ts';
process.stdout.write(JSON.stringify(nativePronunciationTables()) + '\n');
