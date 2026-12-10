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
    headline: "Computer Science Masters Graduate",
    location: "Pretoria, South Africa",
    availability: "PhD Candidate (2027) · Open to Research & Engineering Collaborations",
    bio: 'Postgraduate Computer Science Student with Cybersecurity and Software Engineering aspirations. Passionate about research, software development, and contributing to the advancement of technology. Seeking opportunities to apply my skills in innovative projects and collaborative environments.',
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
      venue: 'IJBES',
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