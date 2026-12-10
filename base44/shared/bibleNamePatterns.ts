// Deterministic spelling-pattern analysis for unresolved Bible names.
// This module generates review leads only. It never transfers IPA or marks
// a name verified from a spelling pattern.
type AuditRow = {
  key: string;
  spelling: string;
  status: string;
  entry?: string;
  accent?: string;
  url?: string;
};

const fold = (value: string) => value.normalize('NFKD')
  .replace(/\p{Diacritic}/gu, '')
  .toLocaleLowerCase('en')
  .replace(/[^a-z]/g, '');

const suffixes = [ 'iah', 'iel', 'ael', 'im', 'oth', 'ah', 'am', 'on', 'an', 'el', 'ad', 'as', 'es', 'us', 'eth', 'ez', 'ai', 'oi' ];
const prefixes = [ 'abi', 'ado', 'aza', 'beth', 'el', 'jeho', 'jo', 'mal', 'me', 'ne', 'ob', 'penu', 'zera' ];

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}

function sharedFeature(a: string, b: string): string | null {
  const aa = fold(a), bb = fold(b);
  if (!aa || !bb || aa === bb) return null;
  if (aa.startsWith(bb) || bb.startsWith(aa)) return 'shared-root';
  if (aa.endsWith(bb) || bb.endsWith(aa)) return 'shared-ending';
  const at = a.toLocaleLowerCase('en').split(/[-\s]+/).filter(Boolean);
  const bt = b.toLocaleLowerCase('en').split(/[-\s]+/).filter(Boolean);
  if (at.some(token => token.length >= 3 && bt.includes(token))) return 'shared-name-element';
  if (aa.length >= 5 && bb.length >= 5 && editDistance(aa, bb) <= 2) return 'near-spelling';
  for (const suffix of suffixes) if (aa.endsWith(suffix) && bb.endsWith(suffix)) return `shared-suffix:-${suffix}`;
  for (const prefix of prefixes) if (aa.startsWith(prefix) && bb.startsWith(prefix)) return `shared-prefix:${prefix}-`;
  return null;
}

export function analyzeBibleNamePatterns(rows: AuditRow[]) {
  const unresolved = rows.filter(row => ['missing_entry', 'lookup_unresolved', 'no_english_entry', 'no_usable_english_ipa', 'multiple_pronunciation_sections'].includes(row.status));
  const usableEntries = rows.filter(row => row.status === 'sourced_ipa');
  const families = new Map<string, Set<string>>();
  for (const row of rows) {
    const value = fold(row.spelling);
    for (const suffix of suffixes) if (value.endsWith(suffix) && value.length > suffix.length + 1) {
      const key = `suffix:-${suffix}`;
      if (!families.has(key)) families.set(key, new Set());
      families.get(key)!.add(row.spelling);
    }
    for (const prefix of prefixes) if (value.startsWith(prefix) && value.length > prefix.length + 1) {
      const key = `prefix:${prefix}-`;
      if (!families.has(key)) families.set(key, new Set());
      families.get(key)!.add(row.spelling);
    }
  }
  const suggestions = unresolved.map(row => {
    const related = usableEntries
      .map(candidate => ({ candidate, feature: sharedFeature(row.spelling, candidate.spelling) }))
      .filter(item => item.feature)
      .sort((a, b) => {
        const rank = (feature: string) => feature === 'shared-name-element' ? 0 : feature === 'shared-root' ? 1 : feature === 'near-spelling' ? 2 : feature.startsWith('shared-suffix') ? 3 : 4;
        return rank(a.feature!) - rank(b.feature!) || a.candidate.spelling.localeCompare(b.candidate.spelling);
      })
      .slice(0, 5)
      .map(({ candidate, feature }) => ({
        spelling: candidate.spelling,
        wiktionaryEntry: candidate.entry || candidate.spelling,
        status: candidate.status,
        accentEvidence: candidate.accent || 'none',
        feature,
        sourceUrl: candidate.url || null,
      }));
    return {
      spelling: row.spelling,
      currentStatus: row.status,
      patternCandidateCount: related.length,
      patternCandidates: related,
      disposition: 'review_lead_only_no_ipa_inferred',
    };
  });
  const patternFamilies = [...families.entries()]
    .map(([pattern, names]) => ({ pattern, count: names.size, examples: [...names].sort().slice(0, 12) }))
    .filter(group => group.count >= 3)
    .sort((a, b) => b.count - a.count || a.pattern.localeCompare(b.pattern));
  return {
    method: 'orthographic-only: shared prefixes, suffixes, hyphenated name elements and edit-distance <= 2',
    unresolvedNamesAnalysed: unresolved.length,
    namesWithRelatedSourceLeads: suggestions.filter(item => item.patternCandidateCount > 0).length,
    totalCandidateLinks: suggestions.reduce((sum, item) => sum + item.patternCandidateCount, 0),
    patternFamilies,
    suggestions,
    safety: 'Patterns are not pronunciation evidence. Candidate IPA is never copied. A name remains unresolved until its own approved English entry supplies suitable evidence; British/RP remains separately required.',
  };
}
