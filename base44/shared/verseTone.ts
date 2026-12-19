// Keep all offsets in the spoken source. A cue changes delivery only, never words.
// Apply pitch contours to long sentences. Short clauses use a small pitch/rate shift.
export const TONE_REVISION = 'p65';
export const TONE_VOICE = 'en-GB-RyanNeural';
type Role = 'divine' | 'woman' | 'dialogue' | '';
// Verses immediately following an explicit divine introduction ending in "saying,".
// The corpus audit checks these references against the bundled verse text.
export const DIVINE_OPENINGS = new Set(["GEN:8:16","GEN:9:9","EXO:6:11","EXO:7:9","EXO:12:2","EXO:13:2","EXO:14:2","EXO:16:12","EXO:20:2","EXO:25:2","EXO:30:12","EXO:30:18","EXO:31:2","EXO:31:13","EXO:40:2","LEV:1:2","LEV:4:2","LEV:5:15","LEV:6:2","LEV:6:9","LEV:6:20","LEV:6:25","LEV:7:23","LEV:7:29","LEV:8:2","LEV:10:9","LEV:12:2","LEV:13:2","LEV:14:2","LEV:14:34","LEV:15:2","LEV:17:2","LEV:18:2","LEV:19:2","LEV:20:2","LEV:21:17","LEV:22:2","LEV:22:18","LEV:22:27","LEV:23:2","LEV:23:10","LEV:23:24","LEV:23:27","LEV:23:34","LEV:24:2","LEV:24:14","LEV:25:2","LEV:27:2","NUM:1:2","NUM:2:2","NUM:3:6","NUM:3:12","NUM:3:15","NUM:3:45","NUM:4:2","NUM:4:18","NUM:4:22","NUM:5:2","NUM:5:6","NUM:5:12","NUM:6:2","NUM:6:23","NUM:7:5","NUM:8:2","NUM:8:6","NUM:8:24","NUM:9:2","NUM:9:10","NUM:10:2","NUM:13:2","NUM:14:27","NUM:15:2","NUM:15:18","NUM:15:38","NUM:16:21","NUM:16:24","NUM:16:37","NUM:16:45","NUM:17:2","NUM:18:26","NUM:19:2","NUM:20:8","NUM:20:24","NUM:25:11","NUM:25:17","NUM:26:53","NUM:27:7","NUM:28:2","NUM:31:2","NUM:31:26","NUM:33:51","NUM:34:2","NUM:34:17","NUM:35:2","NUM:35:10","DEU:2:3","DEU:32:49","JOS:4:16","2KI:21:11","1CH:21:10","ISA:8:6"]);
// Continuations with known boundaries. Never assume that the last speaker
// owns the next verse just because the preceding verse ended in a comma.
function continuation(ref: string): Role {
  const [book, chapter, verse] = ref.split(':');
  if (DIVINE_OPENINGS.has([book,chapter,verse].join(':'))) return 'divine';
  const v = Number(verse);
  const key = book + ':' + chapter;
  if ((key === 'EXO:20' && v >= 2 && v <= 17) ||
      (key === 'MAT:5' && v >= 3 && v <= 48) ||
      (key === 'MAT:6' && v >= 1 && v <= 34) ||
      (key === 'MAT:7' && v >= 1 && v <= 27) ||
      (key === 'JHN:4' && [14,18,22,23,24].includes(v))) return 'divine';
  if ((key === 'GEN:3' && v === 3) || (key === 'RUT:1' && v === 17) ||
      (key === 'LUK:1' && v >= 47 && v <= 55) ||
      (key === '1SA:2' && v >= 2 && v <= 10) ||
      (key === 'JHN:4' && [12,20].includes(v))) return 'woman';
  return '';
}

// Match the subject of the speech verb, never the addressee or a name
// mentioned in the quotation. Leave ambiguous speakers unclassified.
const verb = '(?:answered and )?(?:said|saith|spake|answered|cried)';
const divine = '(?:the Lord God|the Lord|God|Jesus)';
const woman = '(?:the woman(?: of Samaria)?|she|Mary(?: Magdalene)?|Martha|Ruth|Naomi|Hannah|Esther|Sarah|Rebekah|Rachel|Leah|Abigail|Elizabeth|Elisabeth|Deborah|Miriam|the damsel|his mother)';
const matches = (subject: string) => new RegExp('(?:^|[;:.]\\s+)(?:(?:and|then|but|so|now) )?(?:'+subject+' '+verb+'|'+verb+' '+subject+')(?: (?:unto|to|with|in|out of) [^,;:]{1,65})?[,;:]$','i');
const divineLead = matches(divine);
const womanLead = matches(woman);
function speaker(lead: string): Role {
  if (divineLead.test(lead) || /^(?:(?:for|and) )?thus saith the Lord(?: God)?(?: of hosts)?[,;:]$/i.test(lead)) return 'divine';
  if (womanLead.test(lead)) return 'woman';
  return /\b(?:said|saith|saying|answered|cried)[,:]$/i.test(lead) ? 'dialogue' : '';
}

export function verseTone(text: string, ref = '') {
  const spans: {start:number, end:number, cue:string, role:Role, attributes:string}[] = [];
  let prior: Role = '';
  for (const m of text.matchAll(/[^.!?]+[.!?]*|[.!?]+/g)) {
    const sentence = m[0].trim();
    if (!/[a-z]/i.test(sentence)) continue;
    const offset = m.index! + m[0].indexOf(sentence);
    // A speech introduction and its quotation can share one sentence.
    // Split before marking a question so the narrator does not ask it.
    const boundaries = new Map<number,Role>();
    // Carry a reply into a following first-person sentence or follow-up
    // question, but reset on narration and new speaker introductions.
    const followUp = /^(?:(?:and|but|for) )?(?:I |my |we |our |why |how |what |who |art thou |hast thou )/i.test(sentence);
    boundaries.set(0,continuation(ref) || (followUp ? prior : ''));
    for (const sep of sentence.matchAll(/[,;:]\s+/g)) {
      const next = sep.index! + sep[0].length;
      const lead = sentence.slice(0,next).trimEnd();
      const rest = sentence.slice(next);
      const role = speaker(lead);
      if (role) {
        // Quoting another person within a reply does not hand the floor back.
        if (role !== 'dialogue' || ![...boundaries.values()].at(-1)) boundaries.set(next,role);
      }
      else if (/^(?:and there was light|and it was so|and it came to pass|and the Lord said|and Jesus said)\b/i.test(rest))
        boundaries.set(next,'');
      else if (/^(?:but|yet|nevertheless|howbeit|therefore|behold|fear not|verily|woe|alas|hear ye|thus saith)\b/i.test(rest) ||
        (/^[;:]/.test(sep[0]) && /^(?:from whence|why|who|what|how|hast thou|art thou|is it)\b/i.test(rest)))
        boundaries.set(next,[...boundaries.values()].at(-1) || '');
    }
    prior = [...boundaries.values()].at(-1) || '';
    const starts = [...boundaries.keys()];
    for (let i=0; i<starts.length; i++) {
      const start = starts[i];
      const part = sentence.slice(start,starts[i+1]).trimEnd();
      const from = start + part.length;
      const role = boundaries.get(start) || '';
      const question = /\?[!?]*$/.test(part);
      const line = part.replace(/^[\s"'(]+/, '');
      const long = line.split(/\s+/).length >= 8;
      let cue = '', attributes = '';
      if (question) {
        const wh = /^(?:(?:and|but|then) )?(?:what|why|when|where|whence|how|who|whom|whose|which)\b/i.test(line);
        cue = wh ? 'open question' : 'question';
        attributes = long ? (wh
          ? 'contour="(0%,+1st) (60%,+0st) (88%,+1st) (100%,-1st)"'
          : 'contour="(0%,+0st) (65%,+0st) (85%,+1st) (100%,+3st)"')
          : 'pitch="+1st"';
      } else if (/^(?:(?:and|but) )?(?:woe\b|alas\b|ah,|how long, O Lord|O that\b)/i.test(line)) {
        cue = 'lament or warning';
        attributes = 'pitch="-1st" rate="-4%"';
      } else if (/^(?:fear not\b|be not afraid\b|peace be (?:unto|to)\b|be of good cheer\b|comfort ye\b)/i.test(line)) {
        cue = 'reassurance';
        attributes = 'rate="-4%"';
      } else if (part.endsWith('!')) {
        cue = 'exclamation';
        attributes = long ? 'contour="(0%,+0st) (65%,+2st) (100%,-1st)"' : 'pitch="+1st"';
      } else if (/^(?:but|yet|nevertheless|howbeit)\b/i.test(line)) {
        cue = 'contrast';
        attributes = 'pitch="+0.5st"';
      } else if (/^(?:behold\b|hear (?:ye|thou|me)\b|hearken\b|arise\b|take heed\b|repent ye\b|go ye\b|awake\b|give ear\b|look unto me\b)/i.test(line)) {
        cue = 'call or command';
        attributes = 'pitch="+1st"';
      } else if (/^(?:thus saith\b|verily\b|therefore\b)/i.test(line)) {
        cue = 'declaration';
        attributes = 'rate="-3%"';
      }
      // Preserve the question contour and add a small tempo distinction.
      // A neutral quoted reply gets a modest lift, with no voice switch.
      if (role) {
        if (!cue) cue = 'direct speech';
        if (!attributes) attributes = role === 'divine' ? 'pitch="-0.5st"' : 'pitch="+0.5st"';
        if (!attributes.includes('rate=') && role !== 'dialogue')
          attributes += role === 'divine' ? ' rate="-4%"' : ' rate="-2%"';
      }
      if (cue) spans.push({start:offset+start, end:offset+from, cue, role, attributes});
    }
  }
  return spans;
}
