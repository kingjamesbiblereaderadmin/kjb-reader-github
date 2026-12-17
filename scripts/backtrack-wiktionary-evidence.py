#!/usr/bin/env python3
"""Evidence-only, resumable backtrack. No runtime or approval writes."""
import argparse
import collections
import datetime
import hashlib
import html.parser
import json
import os
import pathlib
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import unicodedata

DIR = pathlib.Path("reports/pronunciation-audit")
API = "https://api.enterprise.wikimedia.com/v2/articles/"
RP = re.compile(r"\b(?:received pronunciation|rp)\b", re.I)
UK = re.compile(r"\b(?:uk|united kingdom|british(?: english)?|standard southern british|southern england)\b", re.I)
OTHER_ACCENT = re.compile(r"\b(?:us|american|canad\w*|austral\w*|new zealand|ireland|irish|scotland|scottish|wales|welsh|england|english|india|indian|africa\w*|singapore|philippin\w*|dialect\w*|london|liverpool|manchester|midlands|northumbria|rhotic|merger|regional|historical|obsolete|archaic|early modern|middle english)\b", re.I)
WORD = re.compile(r"^[^\W\d_]+(?:[-'’ ][^\W\d_]+)*['’]?$", re.UNICODE)
# Explicit, conservative candidate pairs, not pronunciation derivations.
IRREGULAR = {}
for root, forms in {
    "be":"am is are was were been being art wast wert beest", "have":"had hast hath having",
    "do":"did done doth doeth dost didst", "go":"went gone goeth", "say":"said saith saidst",
    "see":"saw seen seest sawest", "eat":"ate eaten eatest", "drink":"drank drunk drunken",
    "bear":"bare bore borne born", "bind":"bound", "bite":"bit bitten", "blow":"blew blown",
    "break":"brake broke broken", "bring":"brought broughtest", "buy":"bought",
    "catch":"caught", "choose":"chose chosen", "come":"came camest", "deal":"dealt",
    "dig":"dug", "draw":"drew drawn", "drive":"drave drove driven", "fall":"fell fallen",
    "fight":"fought", "find":"found", "flee":"fled", "fly":"flew flown", "forget":"forgot forgotten forgat",
    "forsake":"forsook forsaken", "freeze":"froze frozen", "get":"got gotten gat",
    "give":"gave given gavest", "grow":"grew grown", "hang":"hung hanged", "hear":"heard",
    "hide":"hid hidden", "hold":"held", "keep":"kept", "know":"knew known knewest",
    "lay":"laid laidst", "lead":"led", "leave":"left", "lend":"lent", "lie":"lay lain",
    "lose":"lost", "make":"made madest", "meet":"met", "pay":"paid", "read":"read",
    "ride":"rode ridden", "rise":"rose risen", "run":"ran", "seek":"sought",
    "sell":"sold", "send":"sent", "shake":"shook shaken", "shine":"shone", "shoot":"shot",
    "sing":"sang sung", "sink":"sank sunk", "sit":"sat", "slay":"slew slain", "sleep":"slept",
    "smite":"smote smitten", "speak":"spake spoke spoken spakest", "spend":"spent",
    "spring":"sprang sprung", "stand":"stood", "steal":"stole stolen", "swear":"sware swore sworn",
    "swim":"swam swum", "take":"took taken tookest", "teach":"taught", "tear":"tore torn",
    "tell":"told", "think":"thought", "throw":"threw thrown", "tread":"trod trodden",
    "understand":"understood", "wear":"wore worn", "weep":"wept", "win":"won",
    "wind":"wound", "write":"wrote written", "man":"men", "woman":"women",
    "child":"children", "foot":"feet", "tooth":"teeth", "mouse":"mice", "goose":"geese",
    "ox":"oxen", "brother":"brethren", "die":"dice", "good":"better best",
    "bad":"worse worst", "little":"less least", "much":"more most", "many":"more most",
}.items():
    for form in forms.split(): IRREGULAR.setdefault(form, []).append(root)

SUFFIX = [("eth", ("", "e")), ("est", ("", "e")), ("edst", ("", "e")),
          ("dst", ("", "e")), ("th", ("", "e")), ("ied", ("y",)), ("ies", ("y",)),
          ("ed", ("", "e")), ("ing", ("", "e")), ("es", ("", "e")), ("s", ("",)),
          ("d", ("",)), ("ly", ("",)), ("ness", ("",)), ("er", ("", "e")),
          ("ers", ("", "er")), ("st", ("", "e"))]

def valid_ipa(value):
    # Keep raw legacy records; do not count HTML, footnotes, URLs, citations as IPA.
    if not isinstance(value, str) or len(value) < 3 or len(value) > 160:
        return False
    if (value[0], value[-1]) not in (("/", "/"), ("[", "]")):
        return False
    inner = value[1:-1]
    if re.search(r"\.(?:org|com|net|edu|gov)\b|^edit$|^citation needed$",inner,re.I): return False
    return (any(c.isalpha() for c in inner) and
            all(c.isalpha() or c.isspace() or unicodedata.category(c).startswith("M")
                or c in "ˈˌːˑ.·‿͜͡ʼʰʷʲ˞ⁿˡˀˤˠ˥˦˧˨˩↗↘-()" for c in inner))

def classify(label):
    # Mixed explicitly named accents retain BOTH labels; generic UK is never RP.
    label = label or ""
    if re.search(r'["{}<>]|https?://', label): return ["unlabelled"]
    tags = []
    if RP.search(label) and not re.search(r"\b(?:non[- ]|not |except )\s*(?:RP|received pronunciation)",label,re.I): tags.append("explicit_rp")
    if UK.search(label): tags.append("british_uk")
    if tags: return tags
    if OTHER_ACCENT.search(label): return ["other_labelled"]
    # Non-accent qualifiers (strong/weak form etc.) are unlabelled by accent.
    if not label.strip() or re.search(r"^(?:\(?IPA|enPR|phoneme|strong|weak|stressed|unstressed|prevocalic|postvocalic|form|\(?before|\(?after|\(?with|\(?without)",label,re.I):
        return ["unlabelled"]
    return ["other_labelled"]

def records(article):
    for entry in article.get("entries", []):
        for bucket in ("rp", "other", "pronunciations"):
            for rec in entry.get(bucket, []):
                ipa = [i for i in rec.get("ipa", []) if valid_ipa(i)]
                if ipa:
                    yield {"entry": entry.get("etymology"), "source_bucket": bucket,
                           "accent": rec.get("accent", ""), "categories": classify(rec.get("accent")),
                           "ipa": ipa, "raw_ipa": rec.get("ipa", []),
                           "senses": entry.get("senses", [])}

def enrich(article, source, title):
    return {"source": source, "title": title, "url": article.get("url"),
            "fetched": article.get("fetched"), "revision_date": article.get("revision_date"),
            "status": article.get("status"), "entries": article.get("entries", []),
            "records": list(records(article))}

def flags(article):
    return {category for record in article.get("records", []) for category in record["categories"]}

# Structural HTML parser: only pronunciation-list IPA spans count, not bracketed citation numbers
# or raw HTML attributes. Keep etymology and position/sense provenance.
class WiktionaryParser(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack=[]; self.heading=None; self.english=False; self.pron=False
        self.etym="Etymology"; self.pos=None; self.entries={}; self.li=[]; self.ipa=[]

    def entry(self):
        return self.entries.setdefault(self.etym, {"etymology":self.etym,"pronunciations":[],"senses":[]})

    def handle_starttag(self, tag, attrs):
        a=dict(attrs); cls=(a.get("class") or "").split()
        if tag in ("h2","h3","h4","h5","h6"): self.heading=[tag, ""]
        if tag=="li" and self.english:
            self.li.append({"text":"","ipas":[],"label":None,"pron":self.pron,"pos":self.pos,"etym":self.etym})
        if "IPA" in cls and self.english and self.pron and self.li:
            li=self.li[-1]
            if li["label"] is None: li["label"]=li["text"].strip()
            self.ipa.append([tag,"",li,len(self.stack)+1])
        if tag not in ("area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr"):
            self.stack.append(tag)

    def handle_data(self, data):
        if self.heading: self.heading[1]+=data
        if self.li:
            self.li[-1]["text"]+=data
        if self.ipa: self.ipa[-1][1]+=data

    def handle_endtag(self, tag):
        if self.ipa and tag==self.ipa[-1][0] and len(self.stack)==self.ipa[-1][3]:
            _, data, li,_=self.ipa.pop()
            data=data.strip()
            if valid_ipa(data):
                prefix=li["text"][:-len(data)].strip()
                # For subsequent accents in the same list item, use only the text
                # since the preceding IPA rather than incorrectly inheriting RP.
                if li["ipas"]:
                    previous=li["ipas"][-1]["ipa"][0]
                    segment=prefix.rsplit(previous,1)[-1].strip(" ,;:()")
                    label=segment if segment else li["ipas"][-1]["accent"]
                else: label=li["label"] or ""
                label=re.sub(r"\b(?:IPA|enPR)\s*(?:\(key\))?\s*:?\s*$","",label,flags=re.I).strip(" ():,")
                li["ipas"].append({"accent":label,"ipa":[data]})
        if self.heading and tag==self.heading[0]:
            level=int(tag[1]); title=re.sub(r"\[edit\]","",self.heading[1],flags=re.I).strip(); self.heading=None
            if level==2:
                self.english=title=="English"; self.etym="Etymology"; self.pron=False; self.pos=None
            elif self.english:
                self.pron=title.startswith("Pronunciation")
                self.pos=None
                if title.startswith("Etymology"): self.etym=title
                elif re.match(r"^(Noun|Verb|Adjective|Adverb|Proper noun|Pronoun|Preposition|Conjunction|Interjection|Determiner|Particle|Numeral|Article|Contraction|Prefix|Suffix)\b",title): self.pos=title
        if tag=="li" and self.li:
            li=self.li.pop()
            e=self.entries.setdefault(li["etym"],{"etymology":li["etym"],"pronunciations":[],"senses":[]})
            if li["pron"] and li["ipas"]:
                e["pronunciations"].extend(li["ipas"])
            elif li["pos"] and li["text"].strip():
                e["senses"].append({"pos":li["pos"],"gloss":li["text"].strip()[:500]})
        if tag in self.stack:
            while self.stack.pop()!=tag: pass

def parse_html(body):
    p=WiktionaryParser(); p.feed(body); p.close()
    return [e for e in p.entries.values() if e["pronunciations"] or e["senses"]]

def forms(word):
    cap=lambda x:x[:1].upper()+x[1:]
    variants={word," ".join(cap(p) for p in word.split(" ")),cap(word)}
    if "-" in word: variants.add("-".join(cap(p) for p in word.split("-")))
    return sorted(variants, key=lambda v:(v!=word,v))

def gloss_links(article):
    for entry in article.get("entries", []):
        for sense in entry.get("senses", []):
            gloss=sense.get("gloss","").strip()
            m=re.search(r"\b(form|plural|participle|person|tense|comparative|superlative|spelling|variant|alternative|inflection|possessive)\b[^.;:]*?\bof\s+([^.;:,()\[\]]+)",gloss,re.I)
            if m:
                value=m.group(2).strip().strip("'‘’\"")
                if WORD.fullmatch(value) and len(value)<=80:
                    yield value, ("gloss_variant" if re.search(r"\b(?:spelling|variant|alternative)\b",gloss[:m.start(2)],re.I) else "gloss_root"),gloss

def plan(word, article, inventory):
    candidates={}
    def add(title, relation, via):
        if not title or not WORD.fullmatch(title) or len(title)>80: return
        if title.casefold()==word.casefold(): relation="same_spelling"
        candidates.setdefault(title,set()).add((relation,via))
    def add_forms(title, relation, via):
        for v in forms(title): add(v,relation,via)
    add_forms(word,"same_spelling","capitalization")
    if article.get("title"):
        add(article["title"], "same_spelling" if article["title"].casefold()==word.casefold() else "spelling_variant","first_pass_title")
    simplified=word.replace("æ","ae").replace("œ","oe")
    if simplified!=word: add_forms(simplified,"spelling_variant","ligature_expansion")
    if "ae" in word: add_forms(word.replace("ae","æ"),"spelling_variant","ligature_contraction")
    if "oe" in word: add_forms(word.replace("oe","œ"),"spelling_variant","ligature_contraction")
    if "'" in word or "’" in word:
        add_forms(word.replace("’","'"),"spelling_variant","apostrophe_variant")
        add_forms(word.replace("'","’"),"spelling_variant","apostrophe_variant")
        base=re.sub(r"['’]s$|['’]$","",word)
        if base!=word: add_forms(base,"root","possessive")
    for r in IRREGULAR.get(word,[]):
        if r!=word: add_forms(r,"root","irregular")
    for r,relation,via in gloss_links(article):
        if r.casefold()!=word.casefold():
            add_forms(r, "spelling_variant" if relation=="gloss_variant" else "root", via)
    for suffix,repls in SUFFIX:
        if word.endswith(suffix) and len(word)-len(suffix)>=2:
            stem=word[:-len(suffix)]
            stems={stem}
            if len(stem)>2 and stem[-1]==stem[-2]: stems.add(stem[:-1])
            for s in stems:
                for repl in repls:
                    root=s+repl
                    if root in inventory and root!=word: add_forms(root,"root",f"suffix:{suffix}")
    parts=re.split(r"[- ]",word)
    if len(parts)>1:
        for p in parts: add_forms(p,"component","explicit_separator")
        for sep in ("","-"," "): add_forms(sep.join(parts),"spelling_variant","compound_spelling")
    elif word.isalpha() and len(word)>=6:
        # Conservative closed-compound candidates: both parts attested inventory words.
        for i in range(3,len(word)-2):
            a,b=word[:i],word[i:]
            if a in inventory and b in inventory:
                for sep in ("-"," "): add_forms(a+sep+b,"spelling_variant",f"compound:{a}+{b}")
                for p in (a,b): add_forms(p,"component",f"compound:{a}+{b}")
    return {t:[{"relation":r,"via":v} for r,v in sorted(rs)] for t,rs in sorted(candidates.items())}

def atomic(path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    tmp=path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
    tmp.replace(path)

def lookup(title,token):
    req=urllib.request.Request(API+urllib.parse.quote(title.replace(" ","_"),safe=""),
        json.dumps({"filters":[{"field":"is_part_of.identifier","value":"enwiktionary"}],
        "fields":["name","url","date_modified","article_body"],"limit":1}).encode(),
        {"Authorization":f"Bearer {token}","Content-Type":"application/json","Accept":"application/json",
         "User-Agent":"KJBReader-pronunciation-evidence/2 (Wikimedia Enterprise)"},method="POST")
    try:
        with urllib.request.urlopen(req,timeout=45) as res: data=json.load(res)
    except urllib.error.HTTPError as e:
        if e.code==404: data=[]
        else: raise RuntimeError(f"HTTP {e.code}; checkpoint retained; retry only when service permits") from None
    art=data[0] if isinstance(data,list) and data else (data if isinstance(data,dict) else {})
    entries=parse_html((art.get("article_body") or {}).get("html",""))
    return enrich({"url":art.get("url"),"fetched":datetime.date.today().isoformat(),"revision_date":art.get("date_modified"),
                   "status":"article" if art else "no-entry","entries":entries},"enterprise_backtrack",title)

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--first",type=pathlib.Path,default=DIR/"wiktionary-rp-evidence.json")
    p.add_argument("--extras",type=pathlib.Path,default=DIR/"wiktionary-rp-evidence-extras.json")
    p.add_argument("--out",type=pathlib.Path,default=DIR/"wiktionary-rp-backtrack")
    p.add_argument("--source-commit", required=True)
    p.add_argument("--max-requests",type=int,default=0,help="0 = no local cap; server failures stop safely")
    p.add_argument("--delay",type=float,default=.25)
    p.add_argument("--offline",action="store_true",help="consolidate cached evidence without network")
    a=p.parse_args()
    raw=a.first.read_bytes(); first=json.loads(raw)
    inventory=set()
    for file in ("unique-words.txt","extra-words.txt"):
        inventory.update(w.strip() for w in (DIR/file).read_text().splitlines() if w.strip())
    if inventory!=set(first):
        raise SystemExit(f"Inventory mismatch: missing={sorted(inventory-set(first))}, extra={sorted(set(first)-inventory)}")
    extras_raw=a.extras.read_bytes() if a.extras.exists() else b"{}"
    extras=json.loads(extras_raw)
    if not set(extras)<=inventory: raise SystemExit("Extra evidence has out-of-inventory entries")
    source={"commit":a.source_commit,"sha256":hashlib.sha256(raw).hexdigest(),"extra_sha256":hashlib.sha256(extras_raw).hexdigest(),"inventory":len(inventory)}
    cachefile=a.out/"articles.json"; summaryfile=a.out/"summary.json"; linksfile=a.out/"words.json"
    cache={}
    if cachefile.exists():
        old=json.loads(cachefile.read_text())
        if old["source"]!=source: raise SystemExit("Checkpoint source differs; refusing overwrite")
        cache=old["articles"]
    # Seed only actually inspected source titles (null title = all old lookup variants returned no article).
    for w,article in first.items():
        t=article.get("title")
        if t: cache.setdefault(t,enrich(article,"first_pass",t))
    for w,article in extras.items():
        t=article.get("title")
        if t: cache.setdefault(t,enrich(article,"prior_extra_pass",t))
    for w,article in first.items():
        cap=w[:1].upper()+w[1:]
        titles=[w,cap]
        if re.search("[æœ]",w): titles += [w.replace("æ","ae").replace("œ","oe"),cap.replace("æ","ae").replace("œ","oe")]
        for t in dict.fromkeys(titles):
            if t==article.get("title"): break
            if article.get("title") in titles or article.get("status")=="no-entry":
                cache.setdefault(t,enrich({"status":"no-entry","fetched":article.get("fetched"),"entries":[]},"inferred_from_first_pass_lookup_order",t))
    # Keep source rows by word; source-title collision cannot erase evidence.
    direct={w:enrich(v,"first_pass",v.get("title")) for w,v in first.items()}
    base_plans={w:plan(w,first[w],inventory) for w in sorted(inventory)}
    extra_direct={w:enrich(v,"prior_extra_pass",v.get("title")) for w,v in extras.items()}
    for w,v in extras.items():
        for t,rels in plan(w,v,inventory).items():
            dest=base_plans[w].setdefault(t,[])
            for rel in rels:
                if rel not in dest: dest.append(rel)
    # Remove redundant case variants for root/component where existing source is usable? No:
    # inspect all planned titles, including cases with valid evidence on another title.
    # Rank exact/form and spelling candidates before heuristic roots/components.
    rank={"same_spelling":0,"spelling_variant":1,"root":2,"component":3}
    def expanded():
        plans={w:{t:list(rels) for t,rels in links.items()} for w,links in base_plans.items()}
        # Follow explicit form-of / alternative-spelling references, even when
        # the first article had no usable IPA. Two bounded waves prevent cycles.
        for depth in range(2):
            for w,links in plans.items():
                for title,rels in list(links.items()):
                    article=cache.get(title)
                    if not article: continue
                    for value,kind,gloss in gloss_links(article):
                        for variant in forms(value):
                            if variant==title or not WORD.fullmatch(variant): continue
                            for rel in rels:
                                parent=rel["relation"]
                                relation=parent if parent in ("root","component") else ("spelling_variant" if kind=="gloss_variant" else "root")
                                child={"relation":relation,"via":f"gloss at {title}: {gloss}"}
                                dest=links.setdefault(variant,[])
                                if child not in dest: dest.append(child)
        ordered={}
        for links in plans.values():
            for t,rels in links.items():
                priority=min(rank[r["relation"]] for r in rels)
                ordered[t]=min(priority,ordered.get(t,priority))
        return plans,ordered
    plans,ordered=expanded()
    def save():
        atomic(cachefile,{"schema":2,"source":source,"articles":cache})
    def consolidate(blocker, requests):
        plans,ordered=expanded()
        rows={}; counts=collections.Counter(); pending=0
        for word,links in plans.items():
            own=direct[word]; same=own["title"] and own["title"].casefold()==word.casefold()
            direct_flags=flags(own) if same else set()
            for tag in direct_flags: counts["first_pass_direct_"+tag]+=1
            candidate_flags=set(); relation_flags=collections.defaultdict(set)
            prev=extra_direct.get(word)
            if prev and prev["title"]:
                if prev["title"].casefold()==word.casefold(): direct_flags|=flags(prev)
                else: candidate_flags|=flags(prev); relation_flags["spelling_variant"]|=flags(prev)
            refs=[]
            if own["title"] and not same: candidate_flags|=flags(own); relation_flags["spelling_variant"]|=flags(own)
            for t,rels in links.items():
                hit=cache.get(t)
                tags=flags(hit) if hit else set()
                for r in rels:
                    relation=r["relation"]
                    if relation=="same_spelling" and t.casefold()==word.casefold(): direct_flags|=tags
                    else: candidate_flags|=tags; relation_flags[relation]|=tags
                refs.append({"title":t,"relations":rels,"looked_up":hit is not None,"categories":sorted(tags)})
                pending+=hit is None
            all_flags=direct_flags|candidate_flags
            for tag in ("explicit_rp","british_uk","unlabelled","other_labelled"):
                counts["direct_"+tag]+=tag in direct_flags
                counts["candidate_"+tag]+=tag in candidate_flags
                counts["any_"+tag]+=tag in all_flags
            counts["direct_both_rp_uk"]+= {"explicit_rp","british_uk"}<=direct_flags
            counts["any_both_rp_uk"]+= {"explicit_rp","british_uk"}<=all_flags
            counts["uk_backup_no_direct_rp"]+= "explicit_rp" not in direct_flags and "british_uk" in all_flags
            unresolved=not ({"explicit_rp","british_uk"}&direct_flags)
            counts["unresolved_direct"]+=unresolved
            counts["unresolved_even_with_candidates"]+=not ({"explicit_rp","british_uk"}&all_flags)
            counts["words_with_pending_candidates"]+=any(not ref["looked_up"] for ref in refs)
            for relation,tags in relation_flags.items():
                for tag in tags: counts[f"{relation}_{tag}"]+=1
            rows[word]={"first_pass_status":first[word]["status"],"first_pass_title":own["title"],
                        "direct_categories":sorted(direct_flags),"candidate_categories":sorted(candidate_flags),
                        "unresolved_direct":unresolved,"approval_action":"none","candidates":refs}
        summary={"schema":2,"source":source,"complete":pending==0,"blocker":blocker,
                 "counts":dict(counts),"lookup_titles":len(ordered),"pending_titles":len(set(ordered)-set(cache)),
                 "pending_candidate_links":pending,"new_requests_this_run":requests,
                 "note":"Counts overlap. Same-spelling case variants are direct spelling evidence, not contextual or pronunciation approval. Roots, components and alternate spellings are candidates only. Raw original preserved at source commit."}
        save(); atomic(linksfile,rows); atomic(summaryfile,summary)
        print(json.dumps(summary,ensure_ascii=False,indent=2),flush=True)
        return summary
    # Save baseline before the first request; periodic atomic checkpoints on every 25 requests.
    requests=0; blocker=None
    token=os.environ.get("WIKIMEDIA_TOKEN")
    consolidate("offline" if a.offline else "lookup in progress",requests)
    if a.offline: return 0
    try:
        if not token: raise RuntimeError("WIKIMEDIA_TOKEN missing")
        for wave in range(3):
            plans,ordered=expanded()
            for title in sorted(ordered,key=lambda t:(ordered[t],t.casefold(),t)):
                if title in cache: continue
                if a.max_requests and requests>=a.max_requests: raise RuntimeError("configured request budget reached")
                cache[title]=lookup(title,token); requests+=1
                if requests%25==0: save(); print(f"Fetched {requests}; pending {len(set(ordered)-set(cache))}",flush=True)
                time.sleep(a.delay)
            if set(expanded()[1])<=set(cache): break
        if not set(expanded()[1])<=set(cache): blocker="additional linked titles discovered; resume required"
    except (RuntimeError,TimeoutError,urllib.error.URLError,KeyboardInterrupt) as e: blocker=str(e)
    finally: summary=consolidate(blocker,requests)
    return 0 if summary["complete"] else 2

if __name__=="__main__": sys.exit(main())
