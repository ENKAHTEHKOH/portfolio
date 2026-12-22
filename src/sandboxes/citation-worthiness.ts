export type RhetoricalSection =
  | 'ABSTRACT'
  | 'INTRODUCTION'
  | 'RELATED_WORK'
  | 'METHODOLOGY'
  | 'RESULTS'
  | 'DISCUSSION'
  | 'CONCLUSION'
  | 'UNKNOWN';

export type PriorityLevel = 'HIGH' | 'MEDIUM' | 'SUPPRESSED' | 'ALREADY_CITED';

export interface AnalyzedSentence {
  id: number;
  section: RhetoricalSection;
  rawHeading: string;
  text: string;
  hasCitation: boolean;
  sentenceOnlyScore: number; // Baseline C(s) ignoring section context
  sectionWeight: number;     // W(section)
  finalRiskScore: number;    // min(1, C(s) + paragraphGapBoost) * W(section)
  priority: PriorityLevel;
  reasonCode: string;
  searchQuery: string;       // Clean query sent to OpenAlex if user wants candidates
}

// FR3: Rhetorical Section Weights (Tightened for better recall in real papers)
const SECTION_WEIGHTS: Record<RhetoricalSection, number> = {
  RELATED_WORK: 1.45,
  INTRODUCTION: 1.3,
  METHODOLOGY: 1.15,
  UNKNOWN: 1.0,
  DISCUSSION: 0.9,
  RESULTS: 0.35,
  CONCLUSION: 0.25,
  ABSTRACT: 0.2,
};

// FR1: Canonical Heading Classifier (supports Markdown #, LaTeX \section{}, and plain headings)
export function classifyHeading(line: string): RhetoricalSection | null {
  const trimmed = line.trim();
  const mdMatch = trimmed.match(/^#{1,3}\s+(.+)/);
  const texMatch = trimmed.match(/^\\(?:sub)?section\*?\{([^}]+)\}/i);
  const plainMatch = trimmed.match(
    /^(?:[0-9.]+\s+)?(Abstract|Introduction|Background|Related Work|Literature Review|Methodology|Methods|Materials and Methods|Results|Findings|Discussion|Conclusion|Conclusions)$/i
  );

  const headingText = (mdMatch?.[1] || texMatch?.[1] || plainMatch?.[1] || '').toLowerCase().trim();
  if (!headingText) return null;

  if (/abstract/.test(headingText)) return 'ABSTRACT';
  if (/intro|background/.test(headingText)) return 'INTRODUCTION';
  if (/related|literature|prior/.test(headingText)) return 'RELATED_WORK';
  if (/method|material|approach|implementation|design/.test(headingText)) return 'METHODOLOGY';
  if (/result|finding|evaluation|experiment/.test(headingText)) return 'RESULTS';
  if (/discussion|interpretation/.test(headingText)) return 'DISCUSSION';
  if (/conclusion|summary|future work/.test(headingText)) return 'CONCLUSION';
  return null;
}

// FR2: Existing Citation Marker Detector ([1], (Smith, 2023), \cite{...})
export function hasExistingCitation(sentence: string): boolean {
  const numericBracket = /\[\s*\d+(?:\s*[-,]\s*\d+)*\s*\]/;
  const authorYear = /\([A-Z][a-zA-Z\-]+(?:\s+et\s+al\.)?(?:,\s*|\s+)\d{4}[a-z]?\)/;
  const latexCite = /\\(?:cite|citep|citet)\{[^}]+\}/;
  return numericBracket.test(sentence) || authorYear.test(sentence) || latexCite.test(sentence);
}

// FR2: Intrinsic Sentence-Level Citation-Worthiness C(s)
function scoreSentenceWorthiness(sentence: string): { score: number; reason: string } {
  const lower = sentence.toLowerCase();
  let score = 0.0;
  const reasons: string[] = [];

  // 1. Quantitative / Statistical claims (%, counts, p-values, units/measurements)
  if (
    /\b\d+(?:\.\d+)?%\b|\bp\s*[<>=]\s*0\.\d+\b|\b\d{1,3}(?:,\d{3})+\b|\b\d+(?:\.\d+)?\s*(?:mg|kg|ml|hz|ms|km|million|billion|fold)\b/i.test(
      sentence
    )
  ) {
    score += 0.65;
    reasons.push('Uncited quantitative or statistical claim');
  }

  // 2. External attribution / Prior literature cues
  if (
    /\b(studies show|research indicates|has been shown|have been shown|prior work|previous studies|widely adopted|literature suggests|benchmark|state-of-the-art|historically|established by|proposed by|reported that|documented|demonstrated that|known to|increasingly)\b/.test(
      lower
    )
  ) {
    score += 0.6;
    reasons.push('External literature or prior finding without source');
  }

  // 3. Causal, comparative, or mechanistic claims (common in biology/CS/medicine)
  if (
    /\b(causes|leads to|associated with|correlated with|plays a role in|results in|reduces|increases|improves|outperforms|higher than|lower than|more effective|less effective|compared to|responsible for|induces|inhibits|regulates|enables|prevents)\b/.test(
      lower
    )
  ) {
    score += 0.4;
    reasons.push('Factual, causal, or comparative claim may need backing');
  }

  // 4. Passive / Declarative academic assertions (catches domain facts without magic keywords)
  if (
    /\b(is|are|was|were)\s+(?:commonly|widely|frequently|typically|primarily|largely|often|directly)?\s*(?:mediated|driven|caused|characterized|defined|synthesized|expressed|classified|derived|observed|linked|used)\s+(?:by|in|as|from|to|with)\b/.test(
      lower
    )
  ) {
    score += 0.35;
    reasons.push('Declarative/passive domain claim may require a source');
  }

  // 5. External methods, tools, or named definitions
  if (
    /\b(using the|based on the|adapted from|algorithm|framework|dataset|protocol|standard|guideline|model|method|technique|defined as|typically|commonly used)\b/.test(
      lower
    )
  ) {
    score += 0.3;
    reasons.push('Method, tool, or definition referenced without citation');
  }

  // 6. Gentler first-person discount (so "we used X protocol" still gets flagged)
  if (
    /\b(we propose|we introduce|our results|our model|our findings|in this paper|in this study|we observed|our experiment|our analysis)\b/.test(
      lower
    )
  ) {
    score -= 0.25;
  }

  const clamped = Math.max(0, Math.min(1, score));
  return {
    score: Math.round(clamped * 100) / 100,
    reason: reasons[0] || 'General factual assertion',
  };
}

// Main Pipeline: FR1 -> FR2 -> FR3
export function analyzeDraftSections(
  draftText: string,
  forcedSection: RhetoricalSection | 'AUTO' = 'AUTO'
): AnalyzedSentence[] {
  const lines = draftText.split(/\r?\n/);
  let currentSection: RhetoricalSection = forcedSection === 'AUTO' ? 'UNKNOWN' : forcedSection;
  let currentHeading =
    forcedSection === 'AUTO' ? 'Unsectioned Text' : forcedSection.replace('_', ' ');
  const results: AnalyzedSentence[] = [];
  let idCounter = 1;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (forcedSection === 'AUTO') {
      const detectedSection = classifyHeading(trimmed);
      if (detectedSection) {
        currentSection = detectedSection;
        currentHeading = trimmed
          .replace(/^#+\s*/, '')
          .replace(/^\\(?:sub)?section\*?\{|\}$/g, '');
        continue;
      }
    }

    // Split paragraph line into individual sentences
    const sentences = trimmed
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 20);

    // Paragraph-level context: boost sentences slightly if the entire paragraph has 0 citations
    const paragraphHasAnyCitation = sentences.some((s) => hasExistingCitation(s));
    const isLiteratureHeavySection =
      currentSection === 'INTRODUCTION' ||
      currentSection === 'RELATED_WORK' ||
      currentSection === 'METHODOLOGY';
    const paragraphGapBoost =
      !paragraphHasAnyCitation && sentences.length >= 2 && isLiteratureHeavySection ? 0.12 : 0;

    for (const sentence of sentences) {
      const cited = hasExistingCitation(sentence);
      const { score: baseScore, reason } = scoreSentenceWorthiness(sentence);
      const weight = SECTION_WEIGHTS[currentSection];
      const finalRisk =
        Math.round(Math.min(1, baseScore + paragraphGapBoost) * weight * 100) / 100;

      let priority: PriorityLevel = 'SUPPRESSED';
      let reasonCode = reason;

      if (cited) {
        priority = 'ALREADY_CITED';
        reasonCode = 'Contains existing citation marker';
      } else if (finalRisk >= 0.58) {
        priority = 'HIGH';
      } else if (finalRisk >= 0.32) {
        priority = 'MEDIUM';
      } else if (baseScore >= 0.4 && weight <= 0.35) {
        priority = 'SUPPRESSED';
        reasonCode = `Suppressed in ${currentSection} (likely author's own finding or summary)`;
      } else {
        priority = 'SUPPRESSED';
        reasonCode = 'No citation required';
      }

      results.push({
        id: idCounter++,
        section: currentSection,
        rawHeading: currentHeading,
        text: sentence,
        hasCitation: cited,
        sentenceOnlyScore: baseScore,
        sectionWeight: weight,
        finalRiskScore: finalRisk,
        priority,
        reasonCode,
        searchQuery: sentence
          .replace(/[^\w\s-]/g, '')
          .split(/\s+/)
          .slice(0, 10)
          .join(' '),
      });
    }
  }

  return results;
}

// Non-Functional Evaluation: Built-In Benchmark (Sentence-Only vs. Section-Aware)
export interface BenchmarkMetrics {
  sentenceOnly: {
    tp: number;
    fp: number;
    fn: number;
    precision: number;
    recall: number;
    f1: number;
  };
  sectionAware: {
    tp: number;
    fp: number;
    fn: number;
    precision: number;
    recall: number;
    f1: number;
  };
}

function calcMetrics(tp: number, fp: number, fn: number) {
  const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  return {
    tp,
    fp,
    fn,
    precision: Math.round(precision * 1000) / 1000,
    recall: Math.round(recall * 1000) / 1000,
    f1: Math.round(f1 * 1000) / 1000,
  };
}

export function runSectionAwareBenchmark(
  labeled: Array<{ text: string; section: RhetoricalSection; needsCitation: boolean }>
): BenchmarkMetrics {
  let soTp = 0,
    soFp = 0,
    soFn = 0;
  let saTp = 0,
    saFp = 0,
    saFn = 0;

  for (const item of labeled) {
    const { score: base } = scoreSentenceWorthiness(item.text);
    const soPred = base >= 0.32;
    const saPred = base * SECTION_WEIGHTS[item.section] >= 0.32;

    if (soPred && item.needsCitation) soTp++;
    else if (soPred && !item.needsCitation) soFp++;
    else if (!soPred && item.needsCitation) soFn++;

    if (saPred && item.needsCitation) saTp++;
    else if (saPred && !item.needsCitation) saFp++;
    else if (!saPred && item.needsCitation) saFn++;
  }

  return {
    sentenceOnly: calcMetrics(soTp, soFp, soFn),
    sectionAware: calcMetrics(saTp, saFp, saFn),
  };
}