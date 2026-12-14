export interface ProjectArtifact {
  id: string;
  index: string;
  title: string;
  status: 'SHIPPED' | 'IN_PROGRESS' | 'PLANNED';
  summary: string;
  stack: string[];
  architectureNotes: string;
  csConcepts: string[];
  liveUrl?: string;
  repoUrl?: string;
}

export const PROJECTS: ProjectArtifact[] = [
  {
    id: 'obsidian-telemetry',
    index: '00',
    title: 'Interactive Curriculum Vitae & Visualisation Observatory',
    status: 'SHIPPED',
    summary:
      'A fast, accessible personal CV and interactive showcase designed to present academic research and software projects clearly for both general visitors and technical reviewers.',
    stack: ['TypeScript', 'HTML5 Canvas', 'Web Audio API', 'Tailwind CSS', 'Vite'],
    architectureNotes:
      'Built from scratch without heavy third-party animation libraries. Background particles respond gently to cursor movement (inspired by gravitational physics in Christopher Nolan’s Interstellar, advised by physicist Kip Thorne), the 4D rotating cube maps out my academic milestones from 2021 to 2027, and full reduced-motion controls ensure comfortable viewing for everyone.',
    csConcepts: ['Accessible Interface Design', 'Interactive Visualisation', 'Clean Data Separation', 'Browser Performance'],
    repoUrl: 'https://github.com/enkahtehkoh',
  },
  {
    id: 'provenance-forensics',
    index: '01',
    title: 'Provenance // Digital File & Metadata Authenticity Inspector',
    status: 'SHIPPED',
    summary:
      'A privacy-first inspection tool that checks images, PDF documents, and network captures for hidden edits, altered timestamps, or concealed data—running entirely inside your browser without uploading files.',
    stack: ['Python 3', 'TypeScript', 'Browser File API', 'SHA-256 Hashing'],
    architectureNotes:
      'Inspired by my published IJBES research on detecting online disinformation through structural file metadata. Instead of relying on surface-level file names, the tool inspects the internal building blocks of a file—flagging silent post-creation edits, mismatched file extensions, or hidden data appended past the end of a document.',
    csConcepts: ['Digital Forensics', 'Data Integrity & Verification', 'Privacy-First Local Processing', 'Network Packet Inspection'],
    liveUrl: '/artifacts/provenance.html',
    repoUrl: 'https://github.com/enkahtehkoh/provenance',
  },
  {
    id: 'veritas-citation-checker',
    index: '02',
    title: 'Veritas // Local-First Research & Citation Checker',
    status: 'SHIPPED',
    summary:
      'An offline-first research assistant that cross-checks draft paragraphs against local notes or PDFs, attaching inline citations to verified facts and flagging unsupported claims or altered figures.',
    stack: ['Python 3', 'TypeScript', 'Inverted Index', 'TF-IDF & Cosine Similarity'],
    architectureNotes:
      'Built from scratch without cloud AI APIs so unpublished academic manuscripts remain strictly private. Splits reference documents into overlapping passages, builds an in-memory inverted index for rapid lookup, and scores every draft sentence for lexical alignment, numeric accuracy, and negation consistency.',
    csConcepts: ['Information Retrieval', 'Inverted Indexing', 'Vector Space Models', 'Local-First Privacy'],
    liveUrl: '/artifacts/veritas.html',
    repoUrl: 'https://github.com/enkahtehkoh/veritas',
  },
  {
    id: 'pulsepoint-baseline',
    index: '03',
    title: 'PulsePoint // Personal Wellness & Relational Baseline Engine',
    status: 'SHIPPED',
    summary:
      'A re-engineered personal health and recovery tracker built around everyday metrics anyone can measure—resting pulse, sleep hours, daily steps, and energy level—using a normalised relational schema and a personal baseline engine.',
    stack: ['Python 3', 'SQLite (3NF)', 'TypeScript', 'Autoencoder & Z-Score Baselines'],
    architectureNotes:
      'Refactored from an Honours database prototype by replacing hard-to-measure clinical fields with intuitive daily check-ins, enforcing 3rd Normal Form (3NF) integrity via SQLite CHECK and foreign-key constraints, and pairing a compact Autoencoder with personal rolling baselines to explain recovery shifts in plain English.',
    csConcepts: ['Relational Database Design (3NF)', 'SQL Constraints & Indexing', 'Human-Centred Requirements', 'Anomaly & Baseline Modelling'],
    liveUrl: '/artifacts/pulsepoint.html',
    repoUrl: 'https://github.com/enkahtehkoh/pulsepoint',
  },
  {
    id: 'chronos-timeline-correlator',
    index: '04',
    title: 'Chronos // Multi-Source Forensic Timeline Correlator',
    status: 'SHIPPED',
    summary:
      'Normalises Windows Event Logs, browser history, and NTFS file-system records onto a single nanosecond timeline, applying causal and sequence rules to detect backdated files, system clock rollbacks, and cleared audit logs.',
    stack: ['Python 3', 'TypeScript (BigInt)', 'NTFS MFT / EVTX', 'Causal Graph Verification'],
    architectureNotes:
      'Converts heterogeneous epochs (Windows 100-nanosecond FILETIME, WebKit microseconds, and ISO-8601 strings) into exact 64-bit UTC nanoseconds without floating-point drift. Cross-checks NTFS $STANDARD_INFORMATION against protected $FILE_NAME kernel timestamps, enforces EventRecordID monotonicity, and flags out-of-order executions.',
    csConcepts: ['Distributed Time & Causality', 'Digital Forensics (NTFS/EVTX)', '64-Bit Epoch Normalisation', 'Anomaly & Invariant Checking'],
    liveUrl: '/artifacts/chronos.html',
    repoUrl: 'https://github.com/enkahtehkoh/chronos',
  },
];