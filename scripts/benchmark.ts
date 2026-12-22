import { analyzeDraftSections, type RhetoricalSection } from '../src/sandboxes/citation-worthiness.ts';

interface LabeledSample {
  section: RhetoricalSection;
  text: string;
  needsCitation: boolean;
}

// Ground-truth sample set across academic sections.
// Expand this with real sentences from papers you test!
const DATASET: LabeledSample[] = [
  // Should be FLAGGED (needsCitation: true)
  { section: 'INTRODUCTION', text: 'Prior work indicates that 42.3% of automated bibliographies contain errors.', needsCitation: true },
  { section: 'INTRODUCTION', text: 'CRISPR-Cas9 induces double-strand breaks at target genomic loci.', needsCitation: true },
  { section: 'RELATED_WORK', text: 'Antibiotic resistance is largely driven by horizontal gene transfer in bacterial populations.', needsCitation: true },
  { section: 'METHODOLOGY', text: 'Samples were normalized using the standard Z-score protocol.', needsCitation: true },
  { section: 'DISCUSSION', text: 'These dynamics are associated with reduced metabolic efficiency compared to baseline models.', needsCitation: true },

  // Should NOT be flagged (needsCitation: false)
  { section: 'RESULTS', text: 'In our experiment, accuracy improved by 14.2% across 500 trials.', needsCitation: false },
  { section: 'RESULTS', text: 'We observed a 38.4% reduction in false-positive alerts.', needsCitation: false },
  { section: 'CONCLUSION', text: 'In this study, incorporating rhetorical context improved citation-gap precision.', needsCitation: false },
  { section: 'ABSTRACT', text: 'Our pipeline processes a 10-page draft in under 20 seconds.', needsCitation: false },
  { section: 'INTRODUCTION', text: 'The remainder of this paper is organized as follows.', needsCitation: false },
];

function computeMetrics(tp: number, fp: number, fn: number) {
  const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  const f2 = 4 * precision + recall === 0 ? 0 : (5 * precision * recall) / (4 * precision + recall);
  return {
    tp,
    fp,
    fn,
    precision: (precision * 100).toFixed(1) + '%',
    recall: (recall * 100).toFixed(1) + '%',
    f1: (f1 * 100).toFixed(1) + '%',
    f2: (f2 * 100).toFixed(1) + '%',
  };
}

let soTp = 0, soFp = 0, soFn = 0;
let saTp = 0, saFp = 0, saFn = 0;

for (const sample of DATASET) {
  // Section-Aware prediction (uses the real section)
  const [saRes] = analyzeDraftSections(sample.text, sample.section);
  const saPred = saRes.priority === 'HIGH' || saRes.priority === 'MEDIUM';

  // Sentence-Only baseline (ignores section -> passes 'AUTO' with no headings -> weight 1.0)
  const [soRes] = analyzeDraftSections(sample.text, 'AUTO');
  const soPred = soRes.priority === 'HIGH' || soRes.priority === 'MEDIUM';

  if (soPred && sample.needsCitation) soTp++;
  else if (soPred && !sample.needsCitation) soFp++;
  else if (!soPred && sample.needsCitation) soFn++;

  if (saPred && sample.needsCitation) saTp++;
  else if (saPred && !sample.needsCitation) saFp++;
  else if (!saPred && sample.needsCitation) saFn++;
}

console.log('=== VERITAS ABLATION BENCHMARK ===');
console.log('Sentence-Only Baseline :', computeMetrics(soTp, soFp, soFn));
console.log('Section-Aware (Veritas):', computeMetrics(saTp, saFp, saFn));