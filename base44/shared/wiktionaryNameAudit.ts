// Read-only dictionary inspection. Never invent IPA or convert a different
// language's pronunciation. Missing / ambiguous entries stay explicitly open.
const englishSection = (text: string) => text.match(/(?:^|\n)==\s*English\s*==\s*\n([\s\S]*?)(?=\n==[^=]|$)/)?.[1] || '';
const engineIpa = (ipa: string) => ipa.replace(/\u0361/g, '').replace(/ɹ/g, 'r');

export function inspectWiktionaryPage(page: any) {
  const revision = page.revisions?.[0];
  const english = englishSection(revision?.slots?.main?.content || '');
  const base = { entry: page.title, properNoun: /={3,6}\s*Proper noun\s*={3,6}/.test(english), revision: revision?.revid || null, url: revision ? `https://en.wiktionary.org/w/index.php?title=${encodeURIComponent(page.title)}&oldid=${revision.revid}#English` : null };
  if (page.missing !== undefined) return { ...base, status: 'missing_entry' };
  if (!english) return { ...base, status: 'no_english_entry' };
  const sections = [...english.matchAll(/(={3,6})\s*Pronunciation\s*\1\s*\n([\s\S]*?)(?=\n={3,6}[^=]|$)/g)];
  const options: { sourceIpa: string; ipa: string; accent: string; evidence: string }[] = [];
  for (const section of sections) {
    for (const line of section[2].split('\n')) {
      for (const tag of line.matchAll(/\{\{IPA\|en\|([^{}]+)\}\}/g)) {
        const accent = /(?:\|a=|\{\{(?:a|accent)\|)([^}]+)/.exec(line)?.[1] || '';
        const british = /\b(?:RP|UK|British|Received Pronunciation|Southern England)\b/i.test(accent);
        if (accent && !british) continue;
        const sourceIpa = tag[1].split('|').find(part => /^\/[^/]+\/$/.test(part))?.slice(1, -1);
        if (!sourceIpa || /[{}<>?\[\]0-9]/.test(sourceIpa)) continue;
        options.push({ sourceIpa, ipa: engineIpa(sourceIpa), accent: british ? 'British/RP' : 'Unlabelled English', evidence: line.trim() });
      }
    }
  }
  if (!options.length) return { ...base, status: 'no_usable_english_ipa' };
  if (sections.length > 1) return { ...base, status: 'multiple_pronunciation_sections', options };
  const selected = options.find(option => option.accent === 'British/RP') || options[0];
  return { ...base, status: 'sourced_ipa', ...selected };
}

const DOCUMENTED_ENGLISH_ALIASES: Record<string, string> = {
  'beer-sheba': 'Beersheba',
  'melchisedec': 'Melchizedek',
};

// Only follow a spelling relationship explicitly declared by the English
// Wiktionary page. An appendix mention or a merely similar spelling is not
// sufficient evidence to borrow another entry's pronunciation.
export function englishAlternativeTarget(page: any): string | null {
  const content = page.revisions?.[0]?.slots?.main?.content || '';
  const english = englishSection(content);
  const match = english.match(/\{\{(?:alternative form of|alternative spelling of|alt form|alt sp)\|en\|([^|}]+)(?:\|[^}]*)?\}\}/i);
  return match?.[1]?.replace(/_/g, ' ').trim() || null;
}

async function fetchWiktionaryBatches(titles: string[]) {
  const pages = new Map<string, any>();
  const aliases = new Map<string, string>();
  const unique = [...new Set(titles.filter(Boolean))];
  for (let offset = 0; offset < unique.length; offset += 50) {
    const batch = unique.slice(offset, offset + 50);
    const url = new URL('https://en.wiktionary.org/w/api.php');
    url.search = new URLSearchParams({ action: 'query', prop: 'revisions', rvprop: 'ids|content', rvslots: 'main', titles: batch.join('|'), redirects: '1', format: 'json', formatversion: '2', maxlag: '5' }).toString();
    let response: Response | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      response = await fetch(url, { headers: { 'User-Agent': 'KJBReaderPronunciationAudit/1.0' }, signal: AbortSignal.timeout(25000) });
      if (response.ok) break;
      if (![429, 502, 503, 504].includes(response.status) || attempt === 4) {
        const error: any = new Error(`Wiktionary lookup failed (${response.status})`);
        error.status = response.status === 429 ? 429 : 502;
        throw error;
      }
      const retryAfter = Number(response.headers.get('Retry-After')) || 0;
      await new Promise(resolve => setTimeout(resolve, Math.max(retryAfter * 1000, 1000 * (attempt + 1))));
    }
    if (!response?.ok) throw new Error('Wiktionary lookup failed after retries');
    const data = await response.json();
    if (data.error) throw new Error(`Wiktionary lookup failed: ${data.error.code}`);
    for (const item of [...(data.query?.normalized || []), ...(data.query?.redirects || [])]) aliases.set(item.from, item.to);
    for (const page of data.query?.pages || []) pages.set(page.title, page);
  }
  return { pages, aliases };
}

const resolveAlias = (title: string, aliases: Map<string, string>) => {
  const visited = new Set<string>();
  while (aliases.has(title) && !visited.has(title)) {
    visited.add(title);
    title = aliases.get(title)!;
  }
  return title;
};

const appendixKey = (value: string) => value.toLowerCase().normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

async function fetchBiblicalAppendixNames() {
  const url = new URL('https://en.wiktionary.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'query', prop: 'revisions', rvprop: 'ids|content', rvslots: 'main',
    titles: 'Appendix:Biblical names', format: 'json', formatversion: '2', maxlag: '5',
  }).toString();
  const response = await fetch(url, { headers: { 'User-Agent': 'KJBReaderPronunciationAudit/1.0' }, signal: AbortSignal.timeout(25000) });
  if (!response.ok) throw new Error(\`Wiktionary biblical appendix lookup failed (\${response.status})\`);
  const data = await response.json();
  if (data.error) throw new Error(\`Wiktionary biblical appendix lookup failed: \${data.error.code}\`);
  const page = data.query?.pages?.[0];
  const content = page?.revisions?.[0]?.slots?.main?.content || '';
  const names = new Map<string, string>();
  for (const match of content.matchAll(/\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]/g)) {
    const target = match[1].replace(/_/g, ' ').trim();
    const label = (match[2] || target).replace(/<[^>]+>/g, '').trim();
    for (const candidate of [target, label]) {
      const key = appendixKey(candidate);
      if (key && !names.has(key)) names.set(key, target);
    }
  }
  return { names, revision: page?.revisions?.[0]?.revid || null };
}

export async function auditWiktionaryNames(names: { key: string; spelling: string }[]) {
  const requestedTitles = names.map(name => DOCUMENTED_ENGLISH_ALIASES[name.spelling.toLowerCase()] || name.spelling);
  const [initial, appendix] = await Promise.all([fetchWiktionaryBatches(requestedTitles), fetchBiblicalAppendixNames()]);
  const firstPass = names.map((name, index) => {
    const title = resolveAlias(requestedTitles[index], initial.aliases);
    const page = initial.pages.get(title);
    return { name, title, page, result: page ? inspectWiktionaryPage(page) : { entry: title, status: 'lookup_unresolved', revision: null, url: null } };
  });

  const alternativeTargets = new Map<string, string>();
  const appendixTargets = new Map<string, string>();
  for (const item of firstPass) {
    if (item.result.status === 'sourced_ipa') continue;
    if (item.page) {
      const target = englishAlternativeTarget(item.page);
      if (target) alternativeTargets.set(item.name.key, target);
    }
    // The appendix is an index, not pronunciation evidence. It can point us to
    // a differently punctuated entry title only when the normalized spelling
    // is identical; the target page must still independently supply English IPA.
    const appendixTarget = appendix.names.get(appendixKey(item.name.spelling));
    if (appendixTarget && appendixKey(appendixTarget) === appendixKey(item.name.spelling)) {
      appendixTargets.set(item.name.key, appendixTarget);
    }
  }

  const targetTitles = [...new Set([...alternativeTargets.values(), ...appendixTargets.values()])];
  const targetPages = await fetchWiktionaryBatches(targetTitles);
  return firstPass.map(item => {
    const appendixMention = appendix.names.get(appendixKey(item.name.spelling)) || null;
    const appendixFields = { appendixMention, appendixRevision: appendix.revision };
    const target = alternativeTargets.get(item.name.key);
    if (target) {
      const resolvedTarget = resolveAlias(target, targetPages.aliases);
      const targetPage = targetPages.pages.get(resolvedTarget);
      if (!targetPage) return { key: item.name.key, spelling: item.name.spelling, ...item.result, ...appendixFields, alternativeTarget: target, alternativeStatus: 'lookup_unresolved' };
      const targetResult = inspectWiktionaryPage(targetPage);
      if (targetResult.status === 'sourced_ipa') {
        return { key: item.name.key, spelling: item.name.spelling, ...targetResult, ...appendixFields, alternativeFormOf: targetPage.title };
      }
      return { key: item.name.key, spelling: item.name.spelling, ...item.result, ...appendixFields, alternativeTarget: target, alternativeStatus: targetResult.status };
    }

    const appendixTarget = appendixTargets.get(item.name.key);
    if (appendixTarget) {
      const resolvedTarget = resolveAlias(appendixTarget, targetPages.aliases);
      const targetPage = targetPages.pages.get(resolvedTarget);
      if (targetPage) {
        const targetResult = inspectWiktionaryPage(targetPage);
        if (targetResult.status === 'sourced_ipa') {
          return { key: item.name.key, spelling: item.name.spelling, ...targetResult, ...appendixFields, punctuationVariantOf: targetPage.title };
        }
      }
    }
    return { key: item.name.key, spelling: item.name.spelling, ...item.result, ...appendixFields };
  });
}
