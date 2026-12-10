// Read-only dictionary inspection. Never invent IPA or convert a different
// language's pronunciation. Missing / ambiguous entries stay explicitly open.
const englishSection = (text: string) => text.match(/(?:^|\n)==\s*English\s*==\s*\n([\s\S]*?)(?=\n==[^=]|$)/)?.[1] || '';
const engineIpa = (ipa: string) => ipa.replace(/\u0361/g, '').replace(/ɹ/g, 'r');

function inspectPage(page: any) {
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
        if (!sourceIpa || /[{}<>?\[\]()0-9]/.test(sourceIpa)) continue;
        options.push({ sourceIpa, ipa: engineIpa(sourceIpa), accent: british ? 'British/RP' : 'Unlabelled English', evidence: line.trim() });
      }
    }
  }
  if (!options.length) return { ...base, status: 'no_usable_english_ipa' };
  if (sections.length > 1) return { ...base, status: 'multiple_pronunciation_sections', options };
  const selected = options.find(option => option.accent === 'British/RP') || options[0];
  return { ...base, status: 'sourced_ipa', ...selected };
}

export async function auditWiktionaryNames(names: { key: string; spelling: string }[]) {
  const titles = [...new Set(names.map(name => name.spelling))];
  const url = new URL('https://en.wiktionary.org/w/api.php');
  url.search = new URLSearchParams({ action: 'query', prop: 'revisions', rvprop: 'ids|content', rvslots: 'main', titles: titles.join('|'), redirects: '1', format: 'json', formatversion: '2', maxlag: '5' }).toString();
  // Wikimedia may temporarily throttle automated clients. Retry rather than
  // treating a rate-limit response as a missing dictionary entry.
  let data: any;
  for (let attempt = 0; attempt < 7; attempt++) {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'KJBReaderPronunciationAudit/1.1 (read-only Bible pronunciation source audit)' },
      signal: AbortSignal.timeout(30000),
    });
    if (response.ok) {
      data = await response.json();
      if (!data.error) break;
      if (data.error.code !== 'maxlag' && data.error.code !== 'ratelimited') {
        throw new Error(`Wiktionary lookup failed: ${data.error.code}`);
      }
    } else if (![429, 502, 503, 504].includes(response.status)) {
      throw new Error(`Wiktionary lookup failed (${response.status})`);
    }

    if (attempt === 6) {
      throw new Error('Wiktionary remained rate-limited after 7 attempts; no results from this batch were recorded.');
    }
    const retryAfter = response.headers.get('retry-after');
    const retrySeconds = retryAfter
      ? (Number(retryAfter) || Math.max(0, (Date.parse(retryAfter) - Date.now()) / 1000))
      : 30 * 2 ** attempt;
    const delayMs = Math.min(Math.max(retrySeconds * 1000, 5000), 300000);
    console.warn(`Wiktionary throttled the audit (HTTP ${response.status || data?.error?.code}); retrying in ${Math.ceil(delayMs / 1000)}s (attempt ${attempt + 1}/7).`);
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  const aliases = new Map<string, string>();
  for (const item of [...(data.query?.normalized || []), ...(data.query?.redirects || [])]) aliases.set(item.from, item.to);
  const pages = new Map((data.query?.pages || []).map((page: any) => [page.title, page]));
  return names.map(name => {
    let title = name.spelling;
    const visited = new Set<string>();
    while (aliases.has(title) && !visited.has(title)) { visited.add(title); title = aliases.get(title)!; }
    const page = pages.get(title);
    return { key: name.key, spelling: name.spelling, ...(page ? inspectPage(page) : { entry: title, status: 'lookup_unresolved', revision: null, url: null }) };
  });
}