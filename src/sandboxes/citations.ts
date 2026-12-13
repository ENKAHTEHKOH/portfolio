export interface SourcePassage {
  id: string;
  sourceName: string;
  paragraph: number;
  text: string;
  tokens: string[];
}

export interface ClaimVerification {
  claim: string;
  status: 'VERIFIED' | 'CHECK PHRASING' | 'UNSUPPORTED';
  confidence: number;
  citationTag: string;
  matchedPassage: string;
  explanation: string;
}

export interface CitationAuditReport {
  indexedPassages: number;
  verifiedCount: number;
  flaggedCount: number;
  annotatedDraft: string;
  results: ClaimVerification[];
}

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'else', 'when',
  'at', 'by', 'for', 'with', 'about', 'against', 'between', 'into',
  'through', 'during', 'before', 'after', 'above', 'below', 'to', 'from',
  'up', 'down', 'in', 'out', 'on', 'off', 'over', 'under', 'again',
  'further', 'once', 'here', 'there', 'where', 'why', 'how', 'all', 'any',
  'both', 'each', 'few', 'more', 'most', 'other', 'some', 'such', 'no',
  'nor', 'not', 'only', 'own', 'same', 'so', 'than', 'too', 'very',
  'can', 'will', 'just', 'should', 'now', 'is', 'are', 'was', 'were',
  'be', 'been', 'being', 'have', 'has', 'had', 'having', 'do', 'does',
  'did', 'doing', 'of', 'that', 'this', 'these', 'those', 'it', 'its',
  'as', 'which', 'who', 'whom',
]);

const NEGATIONS = new Set(['not', 'no', 'never', 'neither', 'nor', 'without', 'cannot', 'lack', 'lacks']);

function tokenise(text: string, keepStopWords = false): string[] {
  const matches = text.toLowerCase().match(/[a-z0-9]+(?:[-'][a-z0-9]+)*/g) || [];
  if (keepStopWords) return matches;
  return matches.filter((w) => !STOP_WORDS.has(w) && w.length > 1);
}

function splitSentences(text: string): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  return cleaned
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 10);
}

function buildPassages(sourceText: string, sourceName = 'Research_Notes.md'): SourcePassage[] {
  const paragraphs = sourceText
    .split(/\n\s*\n/)
    .map((p) => p.replace(/^#+\s*/, '').trim())
    .filter(Boolean);

  const passages: SourcePassage[] = [];
  let counter = 0;

  paragraphs.forEach((para, idx) => {
    const sents = splitSentences(para);
    if (sents.length === 0) return;

    // Sliding window of 2 sentences with stride 1 to preserve local context
    for (let i = 0; i < Math.max(1, sents.length - 1); i++) {
      const snippet = sents.slice(i, i + 2).join(' ');
      counter++;
      passages.push({
        id: `${sourceName}:P${idx + 1}.${counter}`,
        sourceName,
        paragraph: idx + 1,
        text: snippet,
        tokens: tokenise(snippet),
      });
    }
  });

  return passages;
}

export function runCitationAudit(
  sourceText: string,
  draftText: string,
  sourceName = 'Research_Notes.md'
): CitationAuditReport {
  const passages = buildPassages(sourceText, sourceName);
  const numDocs = passages.length;

  // 1. Build Inverted Index & Document Frequency counts
  const docFreq = new Map<string, number>();
  const invertedIndex = new Map<string, Set<number>>();

  passages.forEach((p, docIdx) => {
    const uniqueTerms = new Set(p.tokens);
    uniqueTerms.forEach((term) => {
      docFreq.set(term, (docFreq.get(term) || 0) + 1);
      if (!invertedIndex.has(term)) invertedIndex.set(term, new Set());
      invertedIndex.get(term)!.add(docIdx);
    });
  });

  // 2. Compute IDF weights & normalised sparse TF-IDF passage vectors
  const idf = new Map<string, number>();
  docFreq.forEach((df, term) => {
    idf.set(term, Math.log((numDocs + 1) / (df + 1)) + 1);
  });

  const passageVectors: Map<string, number>[] = [];
  const passageNorms: number[] = [];

  passages.forEach((p) => {
    const tf = new Map<string, number>();
    p.tokens.forEach((t) => tf.set(t, (tf.get(t) || 0) + 1));

    const vec = new Map<string, number>();
    let sumSq = 0;
    const total = Math.max(1, p.tokens.length);

    tf.forEach((count, term) => {
      const weight = (count / total) * (idf.get(term) || 0);
      vec.set(term, weight);
      sumSq += weight * weight;
    });

    passageVectors.push(vec);
    passageNorms.push(Math.sqrt(sumSq));
  });

  // 3. Verify each sentence/claim in the draft
  const claims = splitSentences(draftText);
  const results: ClaimVerification[] = claims.map((claim) => {
    const qTokens = tokenise(claim);
    if (qTokens.length === 0 || numDocs === 0) {
      return {
        claim,
        status: 'UNSUPPORTED',
        confidence: 0,
        citationTag: '[Citation Needed]',
        matchedPassage: '',
        explanation: 'No matching terms found in your reference notes.',
      };
    }

    const qTf = new Map<string, number>();
    qTokens.forEach((t) => qTf.set(t, (qTf.get(t) || 0) + 1));

    const qVec = new Map<string, number>();
    let qSumSq = 0;
    qTf.forEach((count, term) => {
      const termIdf = idf.get(term);
      if (termIdf !== undefined) {
        const w = (count / qTokens.length) * termIdf;
        qVec.set(term, w);
        qSumSq += w * w;
      }
    });

    const qNorm = Math.sqrt(qSumSq);
    if (qNorm === 0) {
      return {
        claim,
        status: 'UNSUPPORTED',
        confidence: 0,
        citationTag: '[Citation Needed]',
        matchedPassage: '',
        explanation: 'None of the key words in this statement appear in the provided notes.',
      };
    }

    // Retrieve candidate passages via the inverted index
    const candidates = new Set<number>();
    qVec.forEach((_, term) => {
      invertedIndex.get(term)?.forEach((docIdx) => candidates.add(docIdx));
    });

    let bestIdx = -1;
    let bestCosine = 0;

    candidates.forEach((docIdx) => {
      const dVec = passageVectors[docIdx];
      const dNorm = passageNorms[docIdx];
      if (dNorm === 0) return;

      let dot = 0;
      qVec.forEach((qW, term) => {
        dot += qW * (dVec.get(term) || 0);
      });

      const cosine = dot / (qNorm * dNorm);
      if (cosine > bestCosine) {
        bestCosine = cosine;
        bestIdx = docIdx;
      }
    });

    if (bestIdx === -1) {
      return {
        claim,
        status: 'UNSUPPORTED',
        confidence: 0,
        citationTag: '[Citation Needed]',
        matchedPassage: '',
        explanation: 'No supporting passage found in your reference notes.',
      };
    }

    const bestPassage = passages[bestIdx];
    const claimSet = new Set(qTokens);
    const passageSet = new Set(bestPassage.tokens);
    let overlapCount = 0;
    claimSet.forEach((t) => {
      if (passageSet.has(t)) overlapCount++;
    });
    const coverage = overlapCount / Math.max(1, claimSet.size);

    // Check numbers & negation polarity
    const claimNums = claim.match(/\b\d+(?:\.\d+)?%?\b/g) || [];
    const passageNums = new Set(bestPassage.text.match(/\b\d+(?:\.\d+)?%?\b/g) || []);
    const missingNums = claimNums.filter((n) => !passageNums.has(n));

    const claimNeg = tokenise(claim, true).some((w) => NEGATIONS.has(w));
    const passageNeg = tokenise(bestPassage.text, true).some((w) => NEGATIONS.has(w));
    const polarityMismatch = claimNeg !== passageNeg;

    const combined = Number((0.6 * bestCosine + 0.4 * coverage).toFixed(2));
    const citeTag = `[${bestPassage.sourceName}, para ${bestPassage.paragraph}]`;

    if (polarityMismatch && combined >= 0.3) {
      return {
        claim,
        status: 'CHECK PHRASING',
        confidence: combined,
        citationTag: citeTag,
        matchedPassage: bestPassage.text,
        explanation: 'The topic matches, but negative wording ("not" / "never") differs from the source passage.',
      };
    }

    if (missingNums.length > 0 && combined >= 0.3) {
      return {
        claim,
        status: 'CHECK PHRASING',
        confidence: combined,
        citationTag: citeTag,
        matchedPassage: bestPassage.text,
        explanation: `Topic matches, but the figure(s) ${missingNums.join(', ')} do not appear in the source passage.`,
      };
    }

    if (combined >= 0.42 && coverage >= 0.45) {
      return {
        claim,
        status: 'VERIFIED',
        confidence: combined,
        citationTag: citeTag,
        matchedPassage: bestPassage.text,
        explanation: `Supported by source passage (${Math.round(coverage * 100)}% key-term alignment).`,
      };
    }

    if (combined >= 0.24) {
      return {
        claim,
        status: 'CHECK PHRASING',
        confidence: combined,
        citationTag: citeTag,
        matchedPassage: bestPassage.text,
        explanation: 'Partial overlap found—review wording to ensure accurate attribution.',
      };
    }

    return {
      claim,
      status: 'UNSUPPORTED',
      confidence: combined,
      citationTag: '[Citation Needed]',
      matchedPassage: '',
      explanation: 'Insufficient evidence in the reference notes to back up this statement.',
    };
  });

  const annotatedDraft = results.map((r) => `${r.claim} ${r.citationTag}`).join(' ');

  return {
    indexedPassages: numDocs,
    verifiedCount: results.filter((r) => r.status === 'VERIFIED').length,
    flaggedCount: results.filter((r) => r.status !== 'VERIFIED').length,
    annotatedDraft,
    results,
  };
}

export const DEFAULT_RESEARCH_SOURCE = `Structural metadata inside digital documents often preserves software provenance even after surface-level author tags are removed.

Incremental PDF revisions append new cross-reference tables after the original end-of-file marker, enabling investigators to trace editing histories across 3 distinct modification stages.`;

export const DEFAULT_DRAFT_TEXT = `Digital documents frequently retain structural metadata that reveals software provenance even when surface author tags are stripped. Incremental PDF revisions append new cross-reference tables after the original end-of-file marker across 7 modification stages. Recent surveys show that 88% of social media platforms delete all file headers automatically.`;