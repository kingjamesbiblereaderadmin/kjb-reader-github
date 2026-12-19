// Keep all offsets in the spoken source. A cue changes delivery only, never words.
// Apply pitch contours to long sentences. Short clauses use a small pitch/rate shift.
export const TONE_REVISION = 'p65';
export const WOMAN_VOICE = 'en-GB-SoniaNeural';
export const WOMAN_REVISION = 'p66';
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
// Identify the immediate speaker separately from the source of a message.
// A prophet quoting a formula or a participant retelling an encounter keeps
// the floor. A human master in a parable is not a divine introduction.
export function lordSpeechKind(lead: string, ref = ''): 'reported' | 'human' | 'direct' | '' {
  const key = ref.split(':').slice(0,3).join(':');
  if (/\bthus saith the Lord\b[^,;:]*[,;:]$/i.test(lead)) return 'reported';
  if (/\b(?:the lord (?:answered|said|saith|spake|cried)|(?:answered|said|saith|spake|cried) the lord)\b/.test(lead)
      || (['LUK:14:23','LUK:20:13'].includes(key) && /\bthe lord\b/i.test(lead))) return 'human';
  if (/\bthe Lord said (?:unto|to) (?:me|us)[,;:]$/i.test(lead)
      || (key === 'GEN:31:29' && /\bsaying,$/i.test(lead))
      || (key === 'GEN:32:9' && /\bsaidst unto me,$/i.test(lead))
      || (key === 'GEN:32:12' && /\bthou saidst,$/i.test(lead))) return 'reported';
  return divineLead.test(lead) ? 'direct' : '';
}
function speaker(lead: string, ref: string): Role {
  const kind = lordSpeechKind(lead, ref);
  if (kind === 'direct') return 'divine';
  if (kind === 'reported' || kind === 'human') return 'dialogue';
  if (womanLead.test(lead) || /^and Hannah prayed, and said,$/i.test(lead)) return 'woman';
  return /\b(?:said|saith|saying|answered|cried)[,:]$/i.test(lead) ? 'dialogue' : '';
}

// Contextual readings from the bundled KJB. Verse numbers may span a whole
// reply. After "=" are zero-based, half-open word ranges (omitted end =
// through the last word). Word offsets survive the spoken respellings.
// Song 2:10 and 5:2 switch to the quoted beloved. The daughters' replies
// in 5:9 and 6:1 are included. In 6:13 only the middle question switches voices.
const contextual = new Map<string, number[][]>();
for (const line of `
SNG:1 2-7 12-14 16-17
SNG:2 3-9 10=0-7 16-17
SNG:3 1-11
SNG:4 16
SNG:5 2=0-16 3-16
SNG:6 1-3 13=12-19
SNG:7 10-13
SNG:8 1-4 6-7 10-12 14
GEN:4 1=14 25=16-18,20
GEN:16 2=5-32 5=5 13=12-16,19
GEN:18 12=6 15=4-7
GEN:19 31=7 32 34=15
GEN:21 7=3 10=5
GEN:24 19=10 25=5 65=7-19
GEN:27 8-10 42=25 43-45
GEN:29 32=16 33=10-27 34=10-27
GEN:30 15=5-25,28 16=19-35 23=9 24=8
GEN:31 14=9 15-16
GEN:35 17=17
GEN:38 25=13-23,26
GEN:39 12=8-11 14=14 15 18
EXO:1 19=6
EXO:2 6=23 7=7 8=6-7 9=6-22
EXO:4 25=22
EXO:15 21=4
NUM:27 3-4
JOS:2 4=13 5 10-13
JDG:4 18=11-21 22=16-27
JDG:5 28=14 30
JDG:13 6=9 7=0-5 23=6
JDG:14 16=8-35
JDG:16 6=5 10=5 12=13-19 13=5-21 15=5
JDG:17 3=17
RUT:1 9=0-18 10=5 12-13 21
RUT:2 2=7-28,33 10=16 19=8-27,41 21=5-10
RUT:3 1=9 2-4 16=11-16 17=3-16
RUT:4 14=6 15 17=10-17
1SA:1 11=7 16 22=11 27 28=0-21
1SA:4 20=16-24 21=7-13
1SA:18 7=11
1SA:19 11=24 14=10 17=24-28
1SA:25 24=7 25-31 41=14
1SA:28 21=17 22
2SA:6 20=20
2SA:13 12=4 13
2SA:14 4=23 6 7=0-13,40 9=9 14-17 20
2SA:20 16=9 17=11-14,25-31 19
1KI:1 18-21 31=17
1KI:3 17=5 18-21 22=5-18,21-34 26=22-36,40
1KI:10 7-9
1KI:17 18=5
1KI:21 5=11 7=7 9=7 10=0-15,22 15=20
2KI:4 1=18 6=16-21 10 22=8 24=10 28=3 30=7-21
2KI:6 26=19 29
2KI:9 31=10
2KI:11 14=43
2KI:22 15=5 16-19 20=0-35
2CH:9 6-8
2CH:23 13=57
2CH:34 23=4 24-27 28=0-40
EST:4 11 16
EST:5 8
EST:7 3=7 4
EST:8 5=2 6
JOB:2 9=6
PRO:31 2-9
MAT:9 21=5
MAT:15 22=17 25=7
MAT:25 8=7 9=5 11=7
MAT:26 69=14 71=20
MAT:27 19=15
MRK:5 28=3
MRK:6 24=9-13,16 25=13
MRK:14 67=13 69=15
MRK:16 3=5
LUK:1 25 42=10 43-45
LUK:2 48=14
LUK:11 27=24
LUK:18 3=14
LUK:22 56=19
JHN:2 3=12
JHN:4 29
JHN:11 22 28=17 32=20 39=18
JHN:18 17=10-19
JHN:20 2=20 15=21 16=12-13
ACT:16 15=12-30 17=9
`.trim().split('\n')) {
  const [chapter,...entries] = line.split(' ');
  for (const entry of entries) {
    const [verses,words='0'] = entry.split('=');
    const [first,last=first] = verses.split('-').map(Number);
    const ranges = words.split(',').map(pair=>pair.split('-').map(Number));
    for (let v=first; v<=last; v++) contextual.set(chapter+':'+v,ranges);
  }
}

function contextualRanges(text: string, ref: string) {
  const entry = contextual.get(ref.split(':').slice(0,3).join(':'));
  if (!entry) return;
  const words = [...text.matchAll(/[^\s¶]+/g)];
  return entry.map(([from,to=words.length])=>[words[from]?.index ?? text.length,words[to]?.index ?? text.length]);
}

// Zero-based starts in the complete verse, excluding pilcrows. The first
// number is the expected word count. Never apply verse offsets to fragments.
// JesusQuoted identifies Jesus as the source while Paul is recounting events.
type SpeakerName = 'narrator' | 'God' | 'Jesus' | 'JesusQuoted' | 'Paul' | 'Saul' | 'Ananias' | 'Moses' | 'Jethro' | 'Zipporah' | 'Pharaoh' | 'Taskmasters' | 'Officers' | 'Magicians';
const reviewed: Record<string, [number, ...[number, SpeakerName][]]> = {
  'EXO:9:1': [30,[0,"narrator"],[6,"God"]],
  'EXO:9:2': [13,[0,"God"]],
  'EXO:9:3': [38,[0,"God"]],
  'EXO:9:4': [28,[0,"God"]],
  'EXO:9:5': [19,[0,"narrator"],[8,"God"]],
  'EXO:9:6': [28,[0,"narrator"]],
  'EXO:9:7': [31,[0,"narrator"]],
  'EXO:9:8': [31,[0,"narrator"],[9,"God"]],
  'EXO:9:9': [32,[0,"God"]],
  'EXO:9:10': [32,[0,"narrator"]],
  'EXO:9:11': [24,[0,"narrator"]],
  'EXO:9:12': [21,[0,"narrator"]],
  'EXO:9:13': [37,[0,"narrator"],[6,"God"]],
  'EXO:9:14': [35,[0,"God"]],
  'EXO:9:15': [27,[0,"God"]],
  'EXO:9:16': [30,[0,"God"]],
  'EXO:9:17': [15,[0,"God"]],
  'EXO:9:18': [30,[0,"God"]],
  'EXO:9:19': [45,[0,"God"]],
  'EXO:9:20': [23,[0,"narrator"]],
  'EXO:9:21': [19,[0,"narrator"]],
  'EXO:9:22': [40,[0,"narrator"],[6,"God"]],
  'EXO:9:23': [33,[0,"narrator"]],
  'EXO:9:24': [30,[0,"narrator"]],
  'EXO:9:25': [36,[0,"narrator"]],
  'EXO:9:26': [16,[0,"narrator"]],
  'EXO:9:27': [29,[0,"narrator"],[13,"Pharaoh"]],
  'EXO:9:28': [28,[0,"Pharaoh"]],
  'EXO:9:29': [47,[0,"narrator"],[5,"Moses"]],
  'EXO:9:30': [18,[0,"Moses"]],
  'EXO:9:31': [20,[0,"narrator"]],
  'EXO:9:32': [15,[0,"narrator"]],
  'EXO:9:33': [32,[0,"narrator"]],
  'EXO:9:34': [27,[0,"narrator"]],
  'EXO:9:35': [23,[0,"narrator"]],
  'EXO:8:1': [26,[0,"narrator"],[6,"God"]],
  'EXO:8:2': [17,[0,"God"]],
  'EXO:8:3': [44,[0,"God"]],
  'EXO:8:4': [18,[0,"God"]],
  'EXO:8:5': [37,[0,"narrator"],[6,"God"]],
  'EXO:8:6': [22,[0,"narrator"]],
  'EXO:8:7': [17,[0,"narrator"]],
  'EXO:8:8': [40,[0,"narrator"],[9,"Pharaoh"]],
  'EXO:8:9': [39,[0,"narrator"],[5,"Moses"]],
  'EXO:8:10': [28,[0,"narrator"],[3,"Pharaoh"],[5,"narrator"],[8,"Moses"]],
  'EXO:8:11': [26,[0,"Moses"]],
  'EXO:8:12': [24,[0,"narrator"]],
  'EXO:8:13': [27,[0,"narrator"]],
  'EXO:8:14': [11,[0,"narrator"]],
  'EXO:8:15': [22,[0,"narrator"]],
  'EXO:8:16': [31,[0,"narrator"],[6,"God"]],
  'EXO:8:17': [43,[0,"narrator"]],
  'EXO:8:18': [25,[0,"narrator"]],
  'EXO:8:19': [28,[0,"narrator"],[6,"Magicians"],[12,"narrator"]],
  'EXO:8:20': [40,[0,"narrator"],[6,"God"]],
  'EXO:8:21': [50,[0,"God"]],
  'EXO:8:22': [41,[0,"God"]],
  'EXO:8:23': [18,[0,"God"]],
  'EXO:8:24': [41,[0,"narrator"]],
  'EXO:8:25': [19,[0,"narrator"],[10,"Pharaoh"]],
  'EXO:8:26': [42,[0,"narrator"],[3,"Moses"]],
  'EXO:8:27': [21,[0,"Moses"]],
  'EXO:8:28': [31,[0,"narrator"],[3,"Pharaoh"]],
  'EXO:8:29': [52,[0,"narrator"],[3,"Moses"]],
  'EXO:8:30': [10,[0,"narrator"]],
  'EXO:8:31': [30,[0,"narrator"]],
  'EXO:8:32': [16,[0,"narrator"]],
  'EXO:7:1': [23,[0,"narrator"],[6,"God"]],
  'EXO:7:2': [27,[0,"God"]],
  'EXO:7:3': [18,[0,"God"]],
  'EXO:7:4': [36,[0,"God"]],
  'EXO:7:5': [28,[0,"God"]],
  'EXO:7:6': [13,[0,"narrator"]],
  'EXO:7:7': [18,[0,"narrator"]],
  'EXO:7:8': [10,[0,"narrator"]],
  'EXO:7:9': [32,[0,"God"]],
  'EXO:7:10': [34,[0,"narrator"]],
  'EXO:7:11': [24,[0,"narrator"]],
  'EXO:7:12': [19,[0,"narrator"]],
  'EXO:7:13': [16,[0,"narrator"]],
  'EXO:7:14': [17,[0,"narrator"],[6,"God"]],
  'EXO:7:15': [40,[0,"God"]],
  'EXO:7:16': [37,[0,"God"]],
  'EXO:7:17': [41,[0,"God"]],
  'EXO:7:18': [28,[0,"God"]],
  'EXO:7:19': [66,[0,"narrator"],[6,"God"]],
  'EXO:7:20': [50,[0,"narrator"]],
  'EXO:7:21': [35,[0,"narrator"]],
  'EXO:7:22': [26,[0,"narrator"]],
  'EXO:7:23': [17,[0,"narrator"]],
  'EXO:7:24': [24,[0,"narrator"]],
  'EXO:7:25': [13,[0,"narrator"]],
  'EXO:4:1': [28,[0,"narrator"],[5,"Moses"]],
  'EXO:4:2': [17,[0,"narrator"],[6,"God"],[12,"narrator"],[15,"Moses"]],
  'EXO:4:3': [26,[0,"narrator"],[3,"God"],[8,"narrator"]],
  'EXO:4:4': [33,[0,"narrator"],[6,"God"],[16,"narrator"]],
  'EXO:4:5': [28,[0,"God"]],
  'EXO:4:6': [35,[0,"narrator"],[7,"God"],[14,"narrator"]],
  'EXO:4:7': [36,[0,"narrator"],[3,"God"],[10,"narrator"]],
  'EXO:4:8': [31,[0,"God"]],
  'EXO:4:9': [54,[0,"God"]],
  'EXO:4:10': [34,[0,"narrator"],[6,"Moses"]],
  'EXO:4:11': [29,[0,"narrator"],[6,"God"]],
  'EXO:4:12': [17,[0,"God"]],
  'EXO:4:13': [19,[0,"narrator"],[3,"Moses"]],
  'EXO:4:14': [48,[0,"narrator"],[13,"God"]],
  'EXO:4:15': [31,[0,"God"]],
  'EXO:4:16': [32,[0,"God"]],
  'EXO:4:17': [14,[0,"God"]],
  'EXO:4:18': [45,[0,"narrator"],[15,"Moses"],[37,"narrator"],[42,"Jethro"]],
  'EXO:4:19': [22,[0,"narrator"],[8,"God"]],
  'EXO:4:20': [32,[0,"narrator"]],
  'EXO:4:21': [43,[0,"narrator"],[6,"God"]],
  'EXO:4:22': [17,[0,"God"]],
  'EXO:4:23': [31,[0,"God"]],
  'EXO:4:24': [21,[0,"narrator"]],
  'EXO:4:25': [30,[0,"narrator"],[22,"Zipporah"]],
  'EXO:4:26': [17,[0,"narrator"],[8,"Zipporah"]],
  'EXO:4:27': [27,[0,"narrator"],[6,"God"],[13,"narrator"]],
  'EXO:4:28': [23,[0,"narrator"]],
  'EXO:4:29': [16,[0,"narrator"]],
  'EXO:4:30': [23,[0,"narrator"]],
  'EXO:4:31': [32,[0,"narrator"]],
  'EXO:5:1': [32,[0,"narrator"],[10,"Moses"]],
  'EXO:5:2': [28,[0,"narrator"],[3,"Pharaoh"]],
  'EXO:5:3': [42,[0,"narrator"],[3,"Moses"]],
  'EXO:5:4': [25,[0,"narrator"],[8,"Pharaoh"]],
  'EXO:5:5': [20,[0,"narrator"],[3,"Pharaoh"]],
  'EXO:5:6': [15,[0,"narrator"]],
  'EXO:5:7': [21,[0,"Pharaoh"]],
  'EXO:5:8': [38,[0,"Pharaoh"]],
  'EXO:5:9': [21,[0,"Pharaoh"]],
  'EXO:5:10': [27,[0,"narrator"],[18,"Taskmasters"]],
  'EXO:5:11': [19,[0,"Taskmasters"]],
  'EXO:5:12': [18,[0,"narrator"]],
  'EXO:5:13': [17,[0,"narrator"],[6,"Taskmasters"]],
  'EXO:5:14': [36,[0,"narrator"],[19,"Taskmasters"]],
  'EXO:5:15': [21,[0,"narrator"],[14,"Officers"]],
  'EXO:5:16': [29,[0,"Officers"]],
  'EXO:5:17': [21,[0,"narrator"],[3,"Pharaoh"]],
  'EXO:5:18': [21,[0,"Pharaoh"]],
  'EXO:5:19': [32,[0,"narrator"],[20,"Taskmasters"]],
  'EXO:5:20': [17,[0,"narrator"]],
  'EXO:5:21': [43,[0,"narrator"],[5,"Officers"]],
  'EXO:5:22': [25,[0,"narrator"],[8,"Moses"]],
  'EXO:5:23': [26,[0,"Moses"]],
  'EXO:6:1': [39,[0,"narrator"],[6,"God"]],
  'EXO:6:2': [13,[0,"narrator"],[9,"God"]],
  'EXO:6:3': [27,[0,"God"]],
  'EXO:6:4': [25,[0,"God"]],
  'EXO:6:5': [24,[0,"God"]],
  'EXO:6:6': [47,[0,"God"]],
  'EXO:6:7': [40,[0,"God"]],
  'EXO:6:8': [38,[0,"God"]],
  'EXO:6:9': [23,[0,"narrator"]],
  'EXO:6:10': [7,[0,"narrator"]],
  'EXO:6:11': [20,[0,"God"]],
  'EXO:6:12': [28,[0,"narrator"],[7,"Moses"]],
  'EXO:6:13': [37,[0,"narrator"]],
  'EXO:6:14': [28,[0,"narrator"]],
  'EXO:6:15': [28,[0,"narrator"]],
  'EXO:6:16': [34,[0,"narrator"]],
  'EXO:6:17': [11,[0,"narrator"]],
  'EXO:6:18': [27,[0,"narrator"]],
  'EXO:6:19': [18,[0,"narrator"]],
  'EXO:6:20': [33,[0,"narrator"]],
  'EXO:6:21': [10,[0,"narrator"]],
  'EXO:6:22': [10,[0,"narrator"]],
  'EXO:6:23': [23,[0,"narrator"]],
  'EXO:6:24': [17,[0,"narrator"]],
  'EXO:6:25': [33,[0,"narrator"]],
  'EXO:6:26': [26,[0,"narrator"],[11,"God"]],
  'EXO:6:27': [25,[0,"narrator"]],
  'EXO:6:28': [19,[0,"narrator"]],
  'EXO:6:29': [24,[0,"narrator"],[7,"God"]],
  'EXO:6:30': [19,[0,"narrator"],[6,"Moses"]],
  'ACT:9:4': [19, [0, 'narrator'], [13, 'Jesus']],
  'ACT:9:5': [27, [0, 'narrator'], [3, 'Saul'], [7, 'narrator'], [11, 'Jesus']],
  'ACT:9:6': [36, [0, 'narrator'], [6, 'Saul'], [14, 'narrator'], [20, 'Jesus']],
  'ACT:9:10': [28, [0, 'narrator'], [19, 'Jesus'], [20, 'narrator'], [23, 'Ananias']],
  'ACT:9:11': [33, [0, 'narrator'], [6, 'Jesus']],
  'ACT:9:12': [24, [0, 'Jesus']],
  'ACT:9:13': [23, [0, 'narrator'], [3, 'Ananias']],
  'ACT:9:14': [17, [0, 'Ananias']],
  'ACT:9:15': [31, [0, 'narrator'], [6, 'Jesus']],
  'ACT:9:16': [15, [0, 'Jesus']],
  'ACT:22:7': [19, [0, 'Paul'], [13, 'JesusQuoted']],
  'ACT:22:8': [20, [0, 'Paul'], [12, 'JesusQuoted']],
  'ACT:22:10': [36, [0, 'Paul'], [14, 'JesusQuoted']],
  'ACT:22:18': [24, [0, 'Paul'], [6, 'JesusQuoted']],
  'ACT:22:21': [16, [0, 'Paul'], [5, 'JesusQuoted']],
  'ACT:26:14': [38, [0, 'Paul'], [22, 'JesusQuoted']],
  'ACT:26:15': [16, [0, 'Paul'], [10, 'JesusQuoted']],
  'ACT:26:16': [44, [0, 'JesusQuoted']],
  'ACT:26:17': [15, [0, 'JesusQuoted']],
  'ACT:26:18': [40, [0, 'JesusQuoted']],
  'GEN:2:16': [18, [0, 'narrator'], [8, 'God']],
  'GEN:3:9': [14, [0, 'narrator'], [11, 'God']],
  'GEN:12:1': [30, [0, 'narrator'], [7, 'God']],
  'GEN:12:7': [29, [0, 'narrator'], [8, 'God'], [16, 'narrator']],
  'GEN:13:14': [33, [0, 'narrator'], [13, 'God']],
  'GEN:15:1': [27, [0, 'narrator'], [15, 'God']],
  'GEN:15:4': [32, [0, 'narrator'], [11, 'God']],
  'GEN:15:18': [32, [0, 'narrator'], [12, 'God']],
  'GEN:17:1': [30, [0, 'narrator'], [18, 'God']],
  'GEN:26:2': [23, [0, 'narrator'], [8, 'God']],
  'GEN:26:24': [39, [0, 'narrator'], [11, 'God']],
  'GEN:28:13': [38, [0, 'narrator'], [9, 'God']],
  'GEN:31:24': [28, [0, 'narrator'], [16, 'God']],
};
export function reviewedSpeech(text: string, ref: string) {
  const record = reviewed[ref.split(':').slice(0,3).join(':')];
  if (!record) return [];
  const [count,...starts] = record;
  const words = [...text.matchAll(/[^\s¶]+/g)];
  if (words.length !== count) return [];
  return starts.map(([index, name], i) => ({
    start: words[index].index!,
    end: words[starts[i+1]?.[0]]?.index ?? text.length,
    speaker: name === 'JesusQuoted' ? 'Jesus' : name,
    delivery: name === 'JesusQuoted' ? 'Paul' : name,
  }));
}

export function verseTone(text: string, ref = '') {
  const spans: {start:number, end:number, cue:string, role:Role, attributes:string}[] = [];
  const speakers = reviewedSpeech(text, ref);
  const assigned = contextualRanges(text,ref);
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
    const followUp = (prior === 'woman' && /^(?:are there yet|for thou art Saul|for he would recover|for the king doth speak|this breach be upon thee)\b/i.test(sentence)) || /^(?:(?:and|but|for) )?(?:I |my |we |our |why |how |what |who |art thou |hast thou )/i.test(sentence);
    boundaries.set(0,continuation(ref) || (followUp ? prior : ''));
    for (const sep of sentence.matchAll(/[,;:]\s+/g)) {
      const next = sep.index! + sep[0].length;
      const lead = sentence.slice(0,next).trimEnd();
      const rest = sentence.slice(next);
      const role = speaker(lead, ref);
      if (role === 'woman' && /^(?:saying|and said), /i.test(rest)) {
        boundaries.set(next + rest.indexOf(',') + 2, role);
        continue;
      }
      if (role) {
        // Quoting another person within a reply does not hand the floor back.
        if (role !== 'dialogue' || ![...boundaries.values()].at(-1)) boundaries.set(next,role);
      }
      else if (/^(?:and she (?:hasted|called his name)|therefore (?:she called|called she|his name was called)|so she came|and I put the earring|and there was light|and it was so|and it came to pass|and the Lord said|and Jesus said)\b/i.test(rest))
        boundaries.set(next,'');
      else if (/^(?:but|yet|nevertheless|howbeit|therefore|behold|fear not|verily|woe|alas|hear ye|thus saith)\b/i.test(rest) ||
        (/^[;:]/.test(sep[0]) && /^(?:from whence|why|who|what|how|hast thou|art thou|is it)\b/i.test(rest)))
        boundaries.set(next,[...boundaries.values()].at(-1) || '');
    }
    prior = [...boundaries.values()].at(-1) || '';
    for (const span of speakers) {
      const cut = span.start - offset;
      if (cut > 0 && cut < sentence.length) boundaries.set(cut, '');
    }
    for (const pair of assigned ?? []) {
      for (const cut of pair) {
        const index = cut - offset;
        if (index > 0 && index < sentence.length && !boundaries.has(index)) boundaries.set(index,'');
      }
    }
    const starts = [...boundaries.keys()].sort((a,b)=>a-b);
    for (let i=0; i<starts.length; i++) {
      const start = starts[i];
      const part = sentence.slice(start,starts[i+1]).trimEnd();
      const from = start + part.length;
      let role = boundaries.get(start) || '';
      if (assigned) {
        if (assigned.some(([a,b])=>offset+start>=a && offset+start<b)) role = 'woman';
        else if (role === 'woman') role = '';
      }
      const speakerSpan = speakers.find(s => s.start <= offset+start && offset+start < s.end);
      if (speakerSpan) {
        const by = speakerSpan.delivery;
        role = by === 'narrator' ? '' : by === 'Zipporah' ? 'woman' : by === 'Jesus' || by === 'God' ? 'divine' : 'dialogue';
      }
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
      if (role === 'woman') {
        // Sonia already has the desired pitch. Retain emphasis, not Ryan's simulation.
        if (question && long) attributes = 'contour="(0%,+0st) (70%,+0st) (90%,+1st) (100%,+2st)"';
        else if (cue === 'direct speech' || cue === 'contrast' || cue === 'call or command') attributes = '';
        else attributes = attributes.replace(' rate="-2%"', '');
      }
      if (cue) spans.push({start:offset+start, end:offset+from, cue, role, attributes});
    }
  }
  return spans;
}

