"""Regenerate the audit-only archaic/rare vocabulary category from project sources."""
import json
import re
from pathlib import Path
root=Path(__file__).resolve().parents[1]
categories_file=root/'src/lib/tts/auditCategories.json'
categories=json.loads(categories_file.read_text())
source=(root/'base44/shared/verbEndings.ts').read_text()
dictionary=(root/'base44/shared/wiktionaryArchaic.ts').read_text()
pins=(root/'base44/shared/pinTargets.ts').read_text()
pce=(root/'public/pce-bible.txt').read_text(encoding='latin-1')
def key(w):
    return w.lower().replace('æ','ae').replace('-','')
words={key(w) for w in re.findall(r"[A-Za-zÆæ]+(?:[-'][A-Za-zÆæ]+)*",pce)}
names={key(w) for w in categories['names']}
non_verbs=set(re.search(r'const NON_VERBS = /\^\(\?:(.*?)\)\$/i',source).group(1).split('|'))
est_verbs=set(re.findall(r"'([a-z]+)':",source.split('export const EST_VERBS:')[1].split('};')[0]))
modern_est=set(re.search(r'const MODERN_EST = new Set\((.*?)\.split',source,re.S).group(1).strip(chr(96)).split())
archaic={key(line.split()[0]) for line in dictionary.split('const TABLE = '+chr(96))[1].split(chr(96))[0].splitlines() if line.strip()}
archaic.update(re.findall(r"'([a-z]+)'",pins.split('const ARCHAIC_RESPELLED = [')[1].split('];')[0]))
archaic.update('thou thee thy thine ye hath doth saith art wast wert shalt wilt canst mayst mightst didst hadst saidst wouldst couldst shouldst durst wist wot wotteth whence thence hither thither whither wherefore whithersoever whensoever whosoever whatsoever howbeit peradventure forasmuch forsooth prithee holpen sith behest yesternight yester yesterdays nay yea sware spake clave drave smote gat begat bade behove behooved trow erst anon betimes eftsoons'.split())
archaic.update(est_verbs)
for w in words:
    if re.fullmatch(r'[a-z]{2,}eth',w) and w not in non_verbs:
        archaic.add(w)
    if re.fullmatch(r'[a-z]{3,}est',w) and w not in modern_est:
        archaic.add(w)
    if re.fullmatch(r'[a-z]{3,}edst',w):
        archaic.add(w)
categories['archaic']=sorted((archaic&words)-names-non_verbs)
categories_file.write_text(json.dumps(categories,ensure_ascii=False,separators=(',',':'))+'\n')
print(f"{len(categories['archaic'])} archaic or obscure review words; verb endings included.")
