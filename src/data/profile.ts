export interface EducationEntry {
    degree: string;
    institution: string;
    period: string;
    status: string;
    focus: string;
}

export interface ExperienceEntry {
    role: string;
    organisation: string;
    period: string;
    location: string;
    highlights: string[];
}

export interface PublicationEntry {
  venue: string;
  type: string;
  title: string;
  year: string;
  summary: string;
  url?: string;
}

export interface SkillCategory {
    category: string;
    items: string[];
}

export const PROFILE = {
    handle: "CANDIDATE // CS",
    fullName: "Blessing Mongwe",
    headline: 'Computer Science Researcher (MSc / Incoming PhD) · Systems & Security Focus',
    location: 'Pretoria, South Africa',
    availability: 'PhD Candidate (2027) · Computer Science Foundations, Digital Forensics & Resilient Systems',
    bio: 'Postgraduate Computer Science researcher building a broad, first-principles command of how computing systems operate, from digital file structures, network protocols, and operating systems to artificial intelligence. My published research investigates how structural metadata reveals hidden edits and provenance in online disinformation, while my software work focuses on building transparent, reliable systems from the ground up.',
    contact: {
        email: 'enkahtehkoh@gmail.com',
        github: 'https://www.github.com/enkahtehkoh',
        linkedin: 'https://www.linkedin.com/in/enkahtehkoh',
        x: 'https://x.com/enkahtehkoh',
        cvPdfPath: './public/cv.pdf',
    },

    education: [
        {
            degree: 'Doctor of Philosophy in Computer Science',
            institution: 'University of Pretoria',
            period: '2027',
            status: 'CONDITIONALLY ACCEPTED CANDIDATE',
            focus: 'Digital Forensics, AI, and Cybersecurity',
        },
        {
            degree: 'Master of Science in Computer Science',
            institution: 'Sefako Makgatho Health Sciences University',
            period: '2025 - 2026',
            status: '2027 EXPECTED GRADUATION',
            focus: 'Digital Forensics',
        },
        {
            degree: 'Bachelor of Science Honours in Computer Science',
            institution: 'Sefako Makgatho Health Sciences University',
            period: '2024',
            status: 'COMPLETED',
            focus: 'Computer Science and NLP Research',
        },
        {
            degree: 'Bachelor of Science in Mathematical Sciences',
            institution: 'Sefako Makgatho Health Sciences University',
            period: '2021 - 2023',
            status: 'COMPLETED',
            focus: 'Mathematics and Computer Science',
        },
    ] as EducationEntry[],

    experience: [
        {
            role: 'ICT Student Assistant',
            organisation: 'Sefako Makgatho Health Sciences University',
            period: '2026',
            location: 'Ga-Rankuwa, Pretoria, South Africa',
            highlights: [
                'Provide frontline technical diagnostics, workstation hardware/software maintenance, and network connectivity support across campus labs.',
                'Assist students and faculty with system troubleshooting, operating system environments, and academic software tooling.',
                'Directory management, user account provisioning, and access control for university systems.',
            ],
        }, 
    ] as ExperienceEntry[],

    publications: [
    {
      venue: 'International Journal of Business and Economic Studies (IJBES)',
      type: 'RESEARCH ARTICLE',
      title: 'Ghost Authors and Hidden Sources: Structural Metadata as a Forensic Indicator of Global Online Disinformation',
      year: '2026',
      summary:
        'Investigates structural document and network metadata anomalies as deterministic forensic signals for attributing provenance and detecting coordinated online disinformation.',
      url: 'https://bussecon.com/ojs/index.php/ijbes/article/view/1505', // Replace with DOI or article URL when ready
    },
  ] as PublicationEntry[],

  skills: [
    {
      category: 'LANGUAGES & CORE',
      items: ['TypeScript', 'JavaScript', 'Python', 'C++', 'Java', 'SQL', 'HTML5 / CSS3'],
    },
    {
      category: 'NETWORKING & INFRASTRUCTURE',
      items: [
        'Linux',
        'CCNA: Introduction to Networking',
        'CCNAv7: Switching & Routing',
        'IT Essentials: PC Hardware & Software',
        'Introduction to Cybersecurity',
      ],
    },
    {
      category: 'AI, DATA & CLOUD',
      items: [
        'HCIA-AI',
        'AWS Cloud Foundations',
        'WeThinkCode: GenAI for Software Engineers',
        'Introduction to Data Science',
      ],
    },
  ] as SkillCategory[],

  certifications: [
    'CCNA: Introduction to Networking',
    'CCNAv7: Switching & Routing',
    'HCIA-AI (Huawei Certified ICT Associate – AI)',
    'AWS Academy Cloud Foundations',
    'Linux Essentials',
    'WeThinkCode: GenAI for Software Engineers',
    'Introduction to Cybersecurity',
    'Introduction to Data Science',
    'IT Essentials: PC Hardware & Software',
  ],
};