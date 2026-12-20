export type RefStatus = 'VERIFIED' | 'REVIEW' | 'NOT_FOUND';

export interface ParsedReference {
  raw: string;
  doi: string | null;
  year: number | null;
  searchQuery: string;
}

export interface CheckedReference {
  raw: string;
  status: RefStatus;
  headline: string;
  explanation: string;
  canonicalTitle?: string;
  authors?: string[];
  year?: number | null;
  venue?: string;
  doiUrl?: string | null;
  apaCitation?: string;
  bibtex?: string;
  similarity?: number;
  fromCache?: boolean;
}

const OPENALEX_URL = 'https://api.openalex.org/works';
const CACHE_KEY = 'veritas_ref_cache_v1';

// --- 1. Unstructured Citation Parser ---
export function parseReferenceLine(line: string): ParsedReference {
  const raw = line.trim();

  const doiMatch = raw.match(/(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)/i);
  const doi = doiMatch ? doiMatch[1].replace(/[.,;)\]]+$/, '') : null;

  const yearMatch = raw.match(/\b(19\d{2}|20[0-2]\d)\b/);
  const year = yearMatch ? Number(yearMatch[1]) : null;

  const searchQuery = raw
    .replace(/^(\[\d+\]|\d+[.)]|[-•*])\s*/, '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/doi:\s*\S+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  return { raw, doi, year, searchQuery };
}

// --- 2. Fuzzy Token Similarity (Jaccard) ---
function tokenJaccard(a: string, b: string): number {
  const stopWords = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'via', 'of', 'in', 'on', 'to', 'a', 'an']);
  const tokenize = (s: string) =>
    new Set(
      (s.toLowerCase().match(/[a-z0-9]{2,}/g) || []).filter((t) => !stopWords.has(t))
    );
  const setA = tokenize(a);
  const setB = tokenize(b);
  if (setA.size === 0 || setB.size === 0) return 0;

  let overlap = 0;
  setA.forEach((t) => {
    if (setB.has(t)) overlap++;
  });
  return overlap / (setA.size + setB.size - overlap);
}

// --- 3. Local Cache ---
function readCache(): Record<string, CheckedReference> {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
  } catch {
    return {};
  }
}

function writeCache(cache: Record<string, CheckedReference>): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}

// --- 4. Clean Citation Formatters (APA & BibTeX) ---
function formatApa(title: string, authors: string[], year: number | null, venue: string, doiUrl: string | null): string {
  const authorPart =
    authors.length === 0
      ? 'Unknown Author.'
      : authors.length <= 3
        ? authors.join(', ') + '.'
        : `${authors[0]}, et al.`;
  const yearPart = year ? `(${year}).` : '(n.d.).';
  const doiPart = doiUrl ? ` ${doiUrl}` : '';
  return `${authorPart} ${yearPart} ${title}. ${venue}.${doiPart}`;
}

function formatBibtex(title: string, authors: string[], year: number | null, venue: string, doiUrl: string | null): string {
  const firstSurname = (authors[0]?.split(/\s+/).pop() || 'ref').replace(/[^a-zA-Z]/g, '');
  const key = `${firstSurname}${year || 'nd'}`;
  const doiClean = doiUrl ? doiUrl.replace('https://doi.org/', '') : '';
  return [
    `@article{${key},`,
    `  title   = {${title}},`,
    `  author  = {${authors.join(' and ') || 'Unknown'}},`,
    `  journal = {${venue}},`,
    `  year    = {${year || 'n.d.'}},`,
    ...(doiClean ? [`  doi     = {${doiClean}},`] : []),
    `}`,
  ].join('\n');
}

// --- 5. Main Detective Function ---
export async function checkSingleReference(line: string): Promise<CheckedReference> {
  const parsed = parseReferenceLine(line);
  const cacheKey = (parsed.doi || parsed.searchQuery).toLowerCase();

  const cache = readCache();
  if (cache[cacheKey]) {
    return { ...cache[cacheKey], raw: parsed.raw, fromCache: true };
  }

  try {
    let bestWork: any = null;
    let exactDoiMatch = false;

    if (parsed.doi) {
      const resp = await fetch(`${OPENALEX_URL}/https://doi.org/${encodeURIComponent(parsed.doi)}`);
      if (resp.ok) {
        bestWork = await resp.json();
        exactDoiMatch = true;
      }
    }

    if (!bestWork && parsed.searchQuery.length >= 6) {
      const resp = await fetch(
        `${OPENALEX_URL}?search=${encodeURIComponent(parsed.searchQuery)}&per-page=3`
      );
      if (resp.ok) {
        const data = await resp.json();
        bestWork = data.results?.[0] || null;
      }
    }

    if (!bestWork) {
      return {
        raw: parsed.raw,
        status: 'NOT_FOUND',
        headline: 'Could not find this paper',
        explanation:
          'No matching publication was found in the scholarly registry. Double-check the spelling, title, or DOI—or be cautious if this came from an automated summary.',
      };
    }

    const canonicalTitle: string = bestWork.title || 'Untitled Work';
    const canonicalYear: number | null = bestWork.publication_year || null;
    const authors: string[] = (bestWork.authorships || [])
      .slice(0, 6)
      .map((a: any) => a.author?.display_name)
      .filter(Boolean);
    const venue: string =
      bestWork.primary_location?.source?.display_name || 'Preprint / Repository';
    const doiUrl: string | null = bestWork.doi || null;

    const similarity = exactDoiMatch
      ? 1.0
      : tokenJaccard(parsed.searchQuery, canonicalTitle);

    let status: RefStatus = 'VERIFIED';
    let headline = 'Verified publication';
    let explanation = 'Matches an official published record.';

    if (!exactDoiMatch && similarity < 0.35) {
      status = 'NOT_FOUND';
      headline = 'No reliable match found';
      explanation = `The closest paper we found ("${canonicalTitle}") does not look like what you pasted. Check for typos or an incorrect title.`;
    } else if (parsed.year && canonicalYear && parsed.year !== canonicalYear) {
      status = 'REVIEW';
      headline = 'Year mismatch';
      explanation = `This paper exists, but your list says ${parsed.year} while the official record says ${canonicalYear}.`;
    } else if (!exactDoiMatch && similarity < 0.55) {
      status = 'REVIEW';
      headline = 'Partial match — double-check';
      explanation = 'Found a likely match, though the wording in your citation differs from the official title.';
    }

    const result: CheckedReference = {
      raw: parsed.raw,
      status,
      headline,
      explanation,
      canonicalTitle,
      authors,
      year: canonicalYear,
      venue,
      doiUrl,
      similarity: Math.round(similarity * 100) / 100,
      apaCitation: formatApa(canonicalTitle, authors, canonicalYear, venue, doiUrl),
      bibtex: formatBibtex(canonicalTitle, authors, canonicalYear, venue, doiUrl),
      fromCache: false,
    };

    if (status !== 'NOT_FOUND') {
      cache[cacheKey] = result;
      writeCache(cache);
    }
    return result;
  } catch {
    return {
      raw: parsed.raw,
      status: 'REVIEW',
      headline: 'Could not reach the registry',
      explanation: 'There was a temporary network issue while checking this reference. Try again in a moment.',
    };
  }
}

export const SAMPLE_REFERENCE_LIST = [
  'Vaswani, A. et al. (2017). Attention Is All You Need.',
  '10.1038/s41586-020-2649-2',
  'Smith, J. (2021). Deep Learning for Array Programming with NumPy.',
  'Doe, J. (2025). Quantum Time Travel Using Excel Macros in Biology.',
].join('\n');