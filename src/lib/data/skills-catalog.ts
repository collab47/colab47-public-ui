import type { SkillCategory } from '$lib/api/types';

export interface SkillCategoryGroup {
  readonly code: SkillCategory;
  readonly label: string;
  readonly skills: readonly string[];
}

/**
 * Exact 9-category, 90-skill checkbox taxonomy from
 * Dr. Mallik's `skills_options_multiple_selection-0.docx`.
 */
export const SKILL_CATEGORIES_CATALOG: readonly SkillCategoryGroup[] = [
  {
    code: 'research_scientific',
    label: 'Research and Scientific Skills',
    skills: [
      'Research Methodology',
      'Scientific Writing',
      'Experimental Design',
      'Literature Review',
      'Data Interpretation',
      'Statistical Analysis',
      'Research and Development (R&D)',
      'Technical Publications',
      'Patent Research',
      'Scientific Problem Solving',
    ],
  },
  {
    code: 'engineering_technical',
    label: 'Engineering and Technical Skills',
    skills: [
      'Mechanical Engineering',
      'Electrical Engineering',
      'Civil Engineering',
      'Electronics Engineering',
      'Computer Engineering',
      'Process Engineering',
      'Product Design',
      'System Design',
      'Quality Engineering',
      'Manufacturing Engineering',
    ],
  },
  {
    code: 'digital_analytical',
    label: 'Digital and Analytical Skills',
    skills: [
      'Data Analytics',
      'Statistical Analysis',
      'Artificial Intelligence (AI)',
      'Machine Learning (ML)',
      'Data Visualisation',
      'Computational Modelling',
      'Predictive Analytics',
      'Numerical Analysis',
      'Business Analytics',
      'Digital Transformation',
    ],
  },
  {
    code: 'business_innovation',
    label: 'Business and Innovation Skills',
    skills: [
      'Entrepreneurship',
      'Business Development',
      'Innovation Management',
      'Technology Commercialisation',
      'Strategic Planning',
      'Market Research',
      'Project Management',
      'Product Development',
      'Business Model Development',
      'Startup Management',
    ],
  },
  {
    code: 'leadership_collaboration',
    label: 'Leadership and Collaboration Skills',
    skills: [
      'Team Leadership',
      'Team Management',
      'Strategic Leadership',
      'Project Leadership',
      'Stakeholder Management',
      'Collaboration',
      'Conflict Resolution',
      'Decision Making',
      'Mentoring',
      'Resource Management',
    ],
  },
  {
    code: 'technical',
    label: 'Technical',
    skills: [
      'Design and Development',
      'Prototyping',
      'Testing and Validation',
      'Process Optimisation',
      'Troubleshooting',
      'Equipment Operation',
      'System Integration',
      'Technical Documentation',
      'Quality Control',
      'Maintenance Engineering',
    ],
  },
  {
    code: 'tool',
    label: 'Tools',
    skills: [
      'MATLAB',
      'AutoCAD',
      'SolidWorks',
      'ANSYS',
      'Microsoft Excel',
      'Python',
      'R Programming',
      'SPSS',
      'AI Tools (e.g., ChatGPT, Copilot, Gemini)',
      'Microsoft Project',
    ],
  },
  {
    code: 'language',
    label: 'Languages',
    skills: [
      'English',
      'Hindi',
      'Punjabi',
      'French',
      'German',
      'Spanish',
      'Chinese',
      'Japanese',
      'Arabic',
      'Russian',
    ],
  },
  {
    code: 'soft',
    label: 'Soft Skills',
    skills: [
      'Communication',
      'Critical Thinking',
      'Problem Solving',
      'Creativity',
      'Adaptability',
      'Time Management',
      'Teamwork',
      'Negotiation',
      'Presentation Skills',
      'Interpersonal Skills',
    ],
  },
] as const;

export function skillSelectionKey(category: SkillCategory, skillName: string): string {
  return `${category}::${skillName.trim().toLowerCase()}`;
}
