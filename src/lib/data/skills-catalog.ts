import type { SkillCategory } from '$lib/api/types';

export interface SkillCategoryGroup {
  readonly code: SkillCategory;
  readonly label: string;
  readonly skills: readonly string[];
}

/**
 * Canonical 9-category, 90-skill checkbox taxonomy (alphabetically sorted A–Z within each category).
 */
export const SKILL_CATEGORIES_CATALOG: readonly SkillCategoryGroup[] = [
  {
    code: 'research_scientific',
    label: 'Research and Scientific Skills',
    skills: [
      'Data Interpretation',
      'Experimental Design',
      'Literature Review',
      'Modeling and Simulation',
      'Patent Application',
      'Problem Identification',
      'Research Methodology',
      'Result Analysis',
      'Scientific Writing',
      'Testing',
    ],
  },
  {
    code: 'engineering_technical',
    label: 'Engineering and Technical Skills',
    skills: [
      'Biotechnology',
      'Chemical Engineering',
      'Chemistry and Biochemistry',
      'Civil Engineering',
      'Computer Engineering',
      'Electrical Engineering',
      'Electronics Engineering',
      'Mathematics',
      'Mechanical Engineering',
      'Physics and Material Science',
    ],
  },
  {
    code: 'digital_analytical',
    label: 'Digital and Analytical Skills',
    skills: [
      'Artificial Intelligence (AI)',
      'Business Analytics',
      'Computational Modelling',
      'Data Analytics',
      'Data Visualisation',
      'Digital Transformation',
      'Machine Learning (ML)',
      'Numerical Analysis',
      'Predictive Analytics',
      'Statistical Analysis',
    ],
  },
  {
    code: 'business_innovation',
    label: 'Business and Innovation Skills',
    skills: [
      'Business Development',
      'Business Model Development',
      'Entrepreneurship',
      'Innovation Management',
      'Market Research',
      'Product Development',
      'Project Management',
      'Startup Management',
      'Strategic Planning',
      'Technology Commercialisation',
    ],
  },
  {
    code: 'leadership_collaboration',
    label: 'Leadership and Collaboration Skills',
    skills: [
      'Collaboration',
      'Conflict Resolution',
      'Decision Making',
      'Mentoring',
      'Project Leadership',
      'Resource Management',
      'Stakeholder Management',
      'Strategic Leadership',
      'Team Leadership',
      'Team Management',
    ],
  },
  {
    code: 'technical',
    label: 'Technical',
    skills: [
      'Design and Development',
      'Equipment Operation',
      'Maintenance Engineering',
      'Process Optimisation',
      'Prototyping',
      'Quality Control',
      'System Integration',
      'Technical Documentation',
      'Testing and Validation',
      'Troubleshooting',
    ],
  },
  {
    code: 'tool',
    label: 'Tools',
    skills: [
      'AI Tools (e.g., ChatGPT, Copilot, Gemini)',
      'ANSYS',
      'AutoCAD',
      'MATLAB',
      'Microsoft Excel',
      'Microsoft Project',
      'Python',
      'R Programming',
      'SolidWorks',
      'SPSS',
    ],
  },
  {
    code: 'language',
    label: 'Languages',
    skills: [
      'Arabic',
      'Chinese',
      'English',
      'French',
      'German',
      'Hindi',
      'Japanese',
      'Punjabi',
      'Russian',
      'Spanish',
    ],
  },
  {
    code: 'soft',
    label: 'Soft Skills',
    skills: [
      'Adaptability',
      'Communication',
      'Creativity',
      'Critical Thinking',
      'Interpersonal Skills',
      'Negotiation',
      'Presentation Skills',
      'Problem Solving',
      'Teamwork',
      'Time Management',
    ],
  },
] as const;

export function skillSelectionKey(category: SkillCategory, skillName: string): string {
  return `${category}::${skillName.trim().toLowerCase()}`;
}
