export interface ProjectArtifact {
  id: string;
  index: string;
  title: string;
  status: 'IN PROGRESS' | 'PLANNED' | 'SHIPPED';
  summary: string;
  stack: string[];
  architectureNotes: string;
  csConcepts: string[];
  repoUrl?: string;
}

export const SKILLS = [
  'Systems Architecture',
  'TypeScript',
  'Python',
  'Networking & Sockets',
  'Data Structures',
  'Storage Engines',
  'Creative UI',
];

export const PROJECTS: ProjectArtifact[] = [
  {
    id: 'obsidian-telemetry',
    index: '00',
    title: 'Obsidian Telemetry Portfolio',
    status: 'SHIPPED',
    summary:
      'Zero-framework interactive profile featuring a 60fps Hookean spring-gravity canvas, Web Audio synthesizer, and live DOM X-Ray telemetry.',
    stack: ['TypeScript', 'HTML5 Canvas', 'Web Audio API', 'Tailwind CSS'],
    architectureNotes:
      'Decoupled physics loop running via requestAnimationFrame with devicePixelRatio scaling and procedural oscillator synthesis to eliminate external asset latency.',
    csConcepts: ['Hooke’s Law Simulation', 'Procedural Audio DSP', '60fps Frame Budgeting'],
  },
  {
    id: 'provenance-forensics',
    index: '01',
    title: 'Provenance // Structural Metadata Forensics Engine',
    status: 'SHIPPED',
    summary:
      'Zero-dependency binary & metadata forensic analyzer that inspects PNG TLV chunks, JPEG segments, and multi-revision PDF %%EOF tables via memory-mapped I/O.',
    stack: ['Python 3', 'mmap', 'struct (Binary I/O)', 'CRC32', 'Shannon Entropy'],
    architectureNotes:
      'Maps target files directly into virtual memory via mmap for O(1) heap footprint, unpacks Big-Endian headers, verifies chunk CRC32 checksums, and computes Shannon entropy over post-EOF trailing payloads.',
    csConcepts: ['Memory-Mapped I/O', 'Binary Framing & Endianness', 'Shannon Information Entropy', 'Digital Forensics'],
  },
];