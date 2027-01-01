#!/usr/bin/env python3
"""No audio / no approval writes. Backtrack the saved 1,678-word audit list
against existing, versioned British and shared-English Wiktionary evidence.
Only explicit context or unambiguous references are offered as draft IPA."""
from pathlib import Path
import collections,json,re,subprocess,unicodedata
ROOT=Path(__file__).resolve().parents[1]
def read(path):return json.loads((ROOT/path).read_text())
revision='41fd4d7b'
path='reports/pronunciation-audit/wiktionary-rp-evidence.json'
evidence=json.loads(subprocess.check_output(['git','show',f'{revision}:{path}'],cwd=ROOT))
extras=json.loads(subprocess.check_output(['git','show',f'{revision}:reports/pronunciation-audit/wiktionary-rp-evidence-extras.json'],cwd=ROOT))
for word,entry in extras.items():evidence.setdefault(word,entry)
old=read('src/lib/tts/historicalDictionaryScan.json')
categories=read('src/lib/tts/auditCategories.json')
context=set(categories['heteronyms'])|{'chamois','excuse','torment','object','separate','increase','perfect','rebel','subject','produce','decrease','convert','record','present','read','lead','live','wind','wound','sow','bow','tear','blessed','learned','accursed','cursed'}
approvals=read('reports/pronunciation-audit/contextual-listener-approvals.json')['entries']
prior={r['word'] for r in approvals if r.get('status') in ('listener-approved','reading-approved')}
old_morph=read('reports/pronunciation-audit/rp-evidence-reconciliation-2026-12-18.json')
morph={r['word']:r['relations'] for r in old_morph['morphologyCandidates']}
arch={w:(ipa,rev) for w,ipa,rev in re.findall(r'^([a-z]+)\s+(\S+)\s+(\d+)$',(ROOT/'base44/shared/wiktionaryArchaic.ts').read_text(),flags=re.M)}
existing_derived={}
for filename in ('derived-archaic-rp-batch-2026-12-18.json','derived-archaic-rp-batch-2-2026-12-18.json','selected-rp-batch-3-2026-12-18.json'):
 for item in read('reports/pronunciation-audit/'+filename).get('entries',[]):
  if item.get('ipa'):existing_derived[item['word']]=item
# General English forms cannot be labelled RP. Only compatible phonemic
# transcriptions are included as common-English references, not dialect proof.
def clean(ipa, wrapped=True):
 if wrapped:
  if not (ipa.startswith('/') and ipa.endswith('/')):return None
  ipa=ipa[1:-1]
 ipa=unicodedata.normalize('NFC',ipa).replace('ɹ','r').replace('͡','').replace('͜','').replace('̯','').replace('.','').replace('g','ɡ')
 if not ipa or len(ipa)>100 or not re.fullmatch(r'[ptkbdɡfvθðszʃʒhmnŋlrwjɪiɛeæʌɒɔʊuəɜɑaːˈˌ]+',ipa):return None
 if re.search(r'(?<![ɑæ])a(?![ɪʊ])|oʊ|[ɚɝ]|ɑ(?!ː)|ɜ(?!ː)|ɔ(?![ːɪ])',ipa):return None
 # A rhotic post-vocalic r is not RP. r before a vowel is retained.
 if re.search(r'[ɪiɛeæʌɒɔʊuəɜɑː]r(?:$|[^ɪiɛeæʌɒɔʊuəɜɑaːˈˌ])',ipa):return None
 return ipa
def simple_key(ipa):return ipa.replace('ˈ','').replace('ˌ','').replace('ɛ','e')
def source_entries(word):
 return evidence.get(word,{}).get('entries',[])
def rank(label):
 if re.search(r'historical|obsolete|archaic|regional|dialect|Standard Southern British',label,re.I):return None
 if re.search(r'\b(?:Received Pronunciation|RP)\b',label,re.I):return 0
 if re.search(r'\b(?:UK|British)\b',label,re.I) and not re.search(r'Northern|Scottish|Irish|Welsh|dialect|obsolete|archaic|regional|historical',label,re.I):return 1
 return None
def per_entry(entry):
 preferred=[]
 for rec in entry.get('rp',[]):
  score=rank(rec.get('accent',''))
  if score is None:continue
  for raw in rec.get('ipa',[]):
   ipa=clean(raw)
   if ipa:preferred.append((score,ipa,rec['accent']))
 if preferred:
  preferred.sort(key=lambda v:v[0])
  return preferred[0][1], 'direct_rp',preferred[0][2],list(dict.fromkeys(x[1] for x in preferred if x[0]==preferred[0][0]))
 plain=[]
 for rec in entry.get('other',[]):
  label=rec.get('accent','').strip()
  if not re.match(r'^(?:IPA\(key\)|enPR:)',label,re.I):continue
  for raw in rec.get('ipa',[]):
   ipa=clean(raw)
   if ipa:plain.append(ipa)
 if plain:
  choices=list(dict.fromkeys(plain))
  return choices[0], 'common_reference','unlabelled English phonemic reference',choices
 return None
def lookup(word,pos=None):
 entries=source_entries(word)
 # A POS-labelled root entry is preferred. A shared pronunciation preceding
 # etymologies is valid where the requested POS is present somewhere on page.
 if pos:
  matching=[e for e in entries if any(s.get('pos')==pos for s in e.get('senses',[]))]
  pre=[e for e in entries if not e.get('senses') and (e.get('rp') or e.get('other'))]
  if matching:entries=matching+pre
 candidates=[per_entry(e) for e in entries];candidates=[x for x in candidates if x]
 if not candidates:return None
 distinct={simple_key(x[0]) for x in candidates}
 options=list(dict.fromkeys(v for x in candidates for v in x[3]))
 # Different etymologies with different phonemes always need context. Within
 # the same entry explicit UK/RP alternatives are kept as variants, first used.
 if len(distinct)>1 or (candidates[0][1]=='common_reference' and len({simple_key(x) for x in options})>1):
  return {'kind':'context','variants':options,'source':evidence.get(word,{}).get('url')}
 best=min(candidates,key=lambda x:0 if x[1]=='direct_rp' else 1)
 return {'kind':best[1],'ipa':best[0],'variants':options,'accent':best[2],'source':evidence.get(word,{}).get('url') or f'https://en.wiktionary.org/wiki/{word}'}
def existing_reference(word):
 if word in arch:
  raw,rev=arch[word];ipa=clean(raw,False)
  if ipa:return {'kind':'existing_uk_reference','ipa':ipa,'source':f'https://en.wiktionary.org/wiki/{word}?oldid={rev}','accent':'existing British-adapted Wiktionary table (not independently RP-labelled)'}
 return None
def relation_for(word):
 rs=morph.get(word,[])
 if len(rs)==1:return rs[0]
 if len(rs)>1:return None
 # Source gloss directly identifies regular archaic present form when the
 # earlier morphology export missed it, e.g. baptizeth.
 for entry in source_entries(word):
  for sense in entry.get('senses',[]):
   if sense.get('pos')!='Verb':continue
   match=re.search(r'(?:second-person|third-person) singular simple present indicative of ([a-z]+)\b',sense.get('gloss',''))
   if match and word.endswith(('eth','est')):return {'kind':'archaic-present','root':match[1],'partOfSpeech':'Verb'}
 return None
def derive(word):
 relation=relation_for(word)
 if not relation:return None
 root=relation['root'];kind=relation['kind']
 if root in context:return None
 candidate=lookup(root,relation.get('partOfSpeech')) or existing_reference(root)
 if not candidate or candidate.get('kind')=='context' or not candidate.get('ipa'):return None
 base=candidate['ipa']
 # Derive only regular suffixes; no guessing irregular past or vowel changes.
 if root in ('be','do','have','say','shall','will','may','can','must','go','lie','die','tie','see','fly','buy','bring','teach','catch','think','take','make','come','run','get','give','forbid','bear','wear','tear','swear','know','grow','draw') and kind in ('archaic-past','past-participle'):return None
 if base[-1] in 'ɪiɛeæʌɒɔʊuəɜɑaː':
  if re.search(r'r(?:e)?$',root):base+='r'
  elif kind in ('archaic-present','present-participle'):return None
 if kind=='archaic-present':
  suffix='ɪθ' if word.endswith('eth') else 'ɪst' if word.endswith('est') else ''
 elif kind=='present-participle' and word.endswith('ing'):suffix='ɪŋ'
 elif kind in ('plural','third-person') and word.endswith('s'):
  suffix='ɪz' if base.endswith(('s','z','ʃ','ʒ','tʃ','dʒ')) else 's' if base[-1] in 'ptkfθ' else 'z'
 elif kind=='past-participle' and word.endswith('ed'):
  suffix='ɪd' if base[-1] in 'td' else 't' if base[-1] in 'pkfθsʃ' else 'd'
 else:return None
 if not suffix:return None
 # Use stress on root when deriving a newly multisyllabic form.
 if 'ˈ' not in base and 'ˌ' not in base:base='ˈ'+base
 ipa=clean(base+suffix,False)
 if not ipa:return None
 return {'kind':'derived','ipa':ipa,'source':candidate['source'],'root':root,'rootIpa':candidate['ipa'],'suffix':suffix,'rootSourceKind':candidate['kind'],'accent':'regular inflection derived from root; not whole-form dictionary attestation'}
# The owner has already selected common short-i wind/winds, normal bow
# readings, saith, and the learned contrast. Corpus concordances of the
# remaining uniform forms have one grammatical/sense reading throughout.
uniform_context={
 'wind':('wɪnd',123), 'winds':('wɪndz',23), 'winding':('ˈwaɪndɪŋ',3),
 'bowed':('baʊd',78), 'bowing':('ˈbaʊɪŋ',4), 'boweth':('ˈbaʊɪθ',3), 'bows':('bəʊz',14),
 'leadeth':('ˈliːdɪθ',14),'leadest':('ˈliːdɪst',1), 'readeth':('ˈriːdɪθ',4),'readest':('ˈriːdɪst',2),
 'soweth':('ˈsəʊəθ',15),'sowest':('ˈsəʊɪst',3), 'woundeth':('ˈwuːndɪθ',1),'wounds':('wuːndz',15),
 'tears':('tɪəz',36),'tear':('teə',13),'reading':('ˈriːdɪŋ',6),'blessedness':('ˈblɛsɪdnɪs',3),
 'saith':('sɛθ',1262),
}
learned=read('docs/pronunciation-review/learned-context-approval.json')
out={};summary=collections.Counter()
for word,item in old['words'].items():
 row={'count':item['count'],'sectionCount':item['sectionCount'],'protectedApproval':word in prior}
 direct=lookup(word)
 if not row['count']:
  row['kind']='absent'
 elif item.get('targets'):
  row.update({'kind':'context_verified','targets':item['targets'],'source':f'https://en.wiktionary.org/wiki/{word}','accent':'existing context distinctions retained; standard British readings'})
 elif word in uniform_context:
  ipa,expected=uniform_context[word]
  assert row['count']==expected,(word,row['count'],expected)
  row.update({'kind':'context_verified','ipa':ipa,'source':f'https://en.wiktionary.org/wiki/{word}','accent':'common British contextual reading; corpus concordance checked; previous explicit choices retained'})
 elif word=='learned':
  targets={ref+'#'+str(i+1):group['ipa'] for group in learned['groups'] for ref,count in group['references'].items() for i in range(count)}
  assert len(targets)==row['count']==22
  row.update({'kind':'context_verified','targets':targets,'source':'https://en.wiktionary.org/wiki/learned','accent':'common British adjective/verb distinction; previously approved exact contexts'})
 elif word in context or (direct and direct.get('kind')=='context'):
  row.update({'kind':'context','source':f'https://en.wiktionary.org/wiki/{word}','variants':direct.get('variants',[]) if direct else []})
 else:
  # Explicit RP is stronger than an unlabelled reference. The app's existing
  # British-adapted dictionary entry is preferred over a fresh inferred form.
  record=direct or existing_reference(word)
  if record and record.get('kind')=='common_reference':
   record=existing_reference(word) or record
  if not record:
   old_d=existing_derived.get(word)
   if old_d:
    ipa=clean(old_d['ipa'],False)
    if ipa:record={'kind':'derived','ipa':ipa,'source':old_d.get('rootSource') or old_d.get('wordSource') or f'https://en.wiktionary.org/wiki/{word}','root':old_d.get('root'),'accent':'previously documented derived RP reference'}
  record=record or derive(word)
  row.update(record or {'kind':'retain_original','source':f'https://en.wiktionary.org/wiki/{word}','accent':'no safe single phonemic reference; retain existing British voice and review by listening'})
 summary[row['kind']]+=1
 out[word]=row
output={'date':'2027-01-01','scope':'KJB_Archaic_and_Heteronym_Non_Name_List.txt','sourceCommit':revision,'sourceBlob':'9cebee332bd10fe08a398c322fb3a90c3c31e558','policy':'Common standard British Received Pronunciation; no historical-only substitutions. References are not listening approvals. Prior approvals and saved recordings protected; no audio generation.','summary':dict(summary),'totalWords':len(out),'totalOccurrences':sum(r['count'] for r in out.values()),'words':out}
assert len(out)==1678 and output['totalOccurrences']==37543
(ROOT/'src/lib/tts/commonRpBacktrack.json').write_text(json.dumps(output,ensure_ascii=False,separators=(',',':'))+'\n')
print(json.dumps({'summary':output['summary'],'totalWords':output['totalWords'],'totalOccurrences':output['totalOccurrences'],'protected':sum(r['protectedApproval'] for r in out.values())}))
