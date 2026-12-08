import type { AccountType } from '$lib/api/types';
import type { CardColor } from '$lib/components/ui/Card.svelte';
import type { IconName } from '$lib/components/ui/Icon.svelte';

/**
 * External user-facing account personas from `public.mst_roles`.
 * Internal staff/governance roles (`super_admin`, `admin`, `moderator`, `support_agent`,
 * `content_editor`, `compliance_reviewer`, `analyst_readonly`) and internal corporate ops
 * roles (`hr`, `finance`, `sales`, `marketing`) are intentionally excluded here.
 */
export const EXTERNAL_DASHBOARD_ROLES: readonly AccountType[] = [
  'student',
  'researcher',
  'scientist',
  'faculty',
  'industry',
  'startup',
  'government',
  'investor_vc',
  'incubator',
  'others',
] as const;

export type DashboardTranslationRoleKey =
  | 'student'
  | 'researcher'
  | 'faculty'
  | 'industry'
  | 'institution'
  | 'mentor';

export function resolveDashboardTranslationKey(
  role: string | null | undefined,
): DashboardTranslationRoleKey {
  switch (role) {
    case 'student':
      return 'student';
    case 'researcher':
    case 'scientist':
      return 'researcher';
    case 'faculty':
      return 'faculty';
    case 'industry':
    case 'startup':
    case 'investor_vc':
      return 'industry';
    case 'government':
    case 'incubator':
    case 'institution':
      return 'institution';
    case 'others':
    case 'mentor':
      return 'mentor';
    default:
      return 'student';
  }
}

export const INTERNAL_EXCLUDED_ROLES = [
  'super_admin',
  'admin',
  'moderator',
  'support_agent',
  'content_editor',
  'compliance_reviewer',
  'analyst_readonly',
  'hr',
  'finance',
  'sales',
  'marketing',
] as const;

export interface RoleStatDef {
  label: string;
  value: string | number;
  delta: string;
  icon: IconName;
  color: CardColor;
}

export interface RoleStatsContext {
  projectsCount: number;
  completedProjectsCount: number;
  postsCount: number;
  totalWallLikes: number;
  totalWallComments: number;
  opportunitiesCount: number;
  completeness: number;
  studentDoneMilestones: number;
  studentTotalMilestones: number;
  researchArtifactsCount: number;
  pendingAttestationsCount: number;
  shortlistedCandidatesCount: number;
  activeMissionsCount: number;
  pendingMentorshipsCount: number;
}

export interface RoleDashboardDefinition {
  role: AccountType;
  shortLabel: string;
  badgeLabel: string;
  title: string;
  subtitle: string;
  href: string;
  icon: IconName;
  primaryActionLabel: string;
  stats: (ctx: RoleStatsContext) => RoleStatDef[];
}

export const ROLE_DASHBOARD_MAP: Record<AccountType, RoleDashboardDefinition> = {
  student: {
    role: 'student',
    shortLabel: 'Student',
    badgeLabel: 'Student Workspace',
    title: 'Student Innovation Insights',
    subtitle:
      'Track your 5-step living workbench, share verified milestone proof, and land R&D opportunities.',
    href: '/insights',
    icon: 'graduation-cap',
    primaryActionLabel: 'New Project',
    stats: (c) => [
      {
        label: 'Projects Posted',
        value: c.projectsCount,
        delta: `${c.completedProjectsCount} completed · workbench`,
        icon: 'folder-open',
        color: 'blue',
      },
      {
        label: 'Posts Posted',
        value: c.postsCount,
        delta: `${c.totalWallLikes} likes · ${c.totalWallComments} comments`,
        icon: 'message-square',
        color: 'emerald',
      },
      {
        label: 'Milestones Cleared',
        value: `${c.studentDoneMilestones}/${c.studentTotalMilestones}`,
        delta: '5-step proof of work',
        icon: 'check-circle',
        color: 'amber',
      },
      {
        label: 'Profile Strength',
        value: `${c.completeness}%`,
        delta: `${c.opportunitiesCount} matched opportunities`,
        icon: 'award',
        color: 'violet',
      },
    ],
  },

  researcher: {
    role: 'researcher',
    shortLabel: 'Researcher',
    badgeLabel: 'Researcher Workspace',
    title: 'Research & Lab Collaboration Insights',
    subtitle:
      'Manage preprints, open datasets, and patent drafts while recruiting student co-researchers.',
    href: '/insights',
    icon: 'flask',
    primaryActionLabel: 'Publish Study',
    stats: (c) => [
      {
        label: 'Research Artifacts',
        value: c.researchArtifactsCount,
        delta: 'Papers & datasets',
        icon: 'flask',
        color: 'violet',
      },
      {
        label: 'Lab Projects',
        value: c.projectsCount,
        delta: 'Open collaborations',
        icon: 'layers',
        color: 'cyan',
      },
      {
        label: 'Grants & Calls',
        value: c.opportunitiesCount,
        delta: 'Funding tracks',
        icon: 'sparkles',
        color: 'emerald',
      },
      {
        label: 'STEM Profile',
        value: `${c.completeness}%`,
        delta: '25 domains · 86 fields',
        icon: 'shield-check',
        color: 'blue',
      },
    ],
  },

  faculty: {
    role: 'faculty',
    shortLabel: 'Faculty',
    badgeLabel: 'Faculty & PI Workspace',
    title: 'Faculty & Laboratory PI Insights',
    subtitle:
      'Attest student deliverables, supervise capstone labs, and coordinate sponsored industry R&D.',
    href: '/insights',
    icon: 'landmark',
    primaryActionLabel: 'New Lab Project',
    stats: (c) => [
      {
        label: 'Pending Attestations',
        value: c.pendingAttestationsCount,
        delta: 'Awaiting PI sign-off',
        icon: 'shield-check',
        color: 'amber',
      },
      {
        label: 'Supervised Builds',
        value: c.projectsCount,
        delta: 'Campus lab teams',
        icon: 'graduation-cap',
        color: 'indigo',
      },
      {
        label: 'Industry Grants',
        value: c.opportunitiesCount,
        delta: 'Partner R&D calls',
        icon: 'briefcase',
        color: 'emerald',
      },
      {
        label: 'Faculty Identity',
        value: `${c.completeness}%`,
        delta: 'Academic portfolio',
        icon: 'award',
        color: 'blue',
      },
    ],
  },

  industry: {
    role: 'industry',
    shortLabel: 'Industry',
    badgeLabel: 'Industry & Startup Workspace',
    title: 'Industry Innovation & Talent Insights',
    subtitle:
      'Post real-world R&D problem statements, inspect verified proof of work, and shortlist builders.',
    href: '/insights',
    icon: 'rocket',
    primaryActionLabel: 'New R&D Brief',
    stats: (c) => [
      {
        label: 'Shortlisted Builders',
        value: c.shortlistedCandidatesCount,
        delta: 'Verified proof of work',
        icon: 'users',
        color: 'emerald',
      },
      {
        label: 'Evaluated Prototypes',
        value: c.projectsCount,
        delta: 'Live workbenches',
        icon: 'rocket',
        color: 'blue',
      },
      {
        label: 'Open Requirements',
        value: c.opportunitiesCount,
        delta: 'Hiring & R&D briefs',
        icon: 'briefcase',
        color: 'rose',
      },
      {
        label: 'Org Completeness',
        value: `${c.completeness}%`,
        delta: 'Partner profile',
        icon: 'building',
        color: 'violet',
      },
    ],
  },

  institution: {
    role: 'institution',
    shortLabel: 'Institution',
    badgeLabel: 'Government & Institution Workspace',
    title: 'Institutional & National Mission Insights',
    subtitle:
      'Track campus & Viksit Bharat 2047 innovation missions, incubation cohorts, and grant pipelines.',
    href: '/insights',
    icon: 'building',
    primaryActionLabel: 'New Campus Build',
    stats: (c) => [
      {
        label: 'Active Missions',
        value: c.activeMissionsCount,
        delta: 'Viksit Bharat 2047',
        icon: 'landmark',
        color: 'amber',
      },
      {
        label: 'Campus Builds',
        value: c.projectsCount,
        delta: 'Cross-department',
        icon: 'layers',
        color: 'blue',
      },
      {
        label: 'Open Grants',
        value: c.opportunitiesCount,
        delta: 'National challenges',
        icon: 'sparkles',
        color: 'teal',
      },
      {
        label: 'Institution Profile',
        value: `${c.completeness}%`,
        delta: 'Verified directory',
        icon: 'shield-check',
        color: 'indigo',
      },
    ],
  },

  scientist: {
    role: 'scientist',
    shortLabel: 'Scientist',
    badgeLabel: 'Scientist Workspace',
    title: 'Applied Science & R&D Insights',
    subtitle:
      'Collaborate on experimental breakthroughs, open instrumentation, and translational R&D.',
    href: '/insights',
    icon: 'cpu',
    primaryActionLabel: 'Publish Study',
    stats: (c) => [
      {
        label: 'Research Artifacts',
        value: c.researchArtifactsCount,
        delta: 'Papers & datasets',
        icon: 'flask',
        color: 'violet',
      },
      {
        label: 'Lab Projects',
        value: c.projectsCount,
        delta: 'Open collaborations',
        icon: 'layers',
        color: 'cyan',
      },
      {
        label: 'Grants & Calls',
        value: c.opportunitiesCount,
        delta: 'Funding tracks',
        icon: 'sparkles',
        color: 'emerald',
      },
      {
        label: 'STEM Profile',
        value: `${c.completeness}%`,
        delta: '25 domains · 86 fields',
        icon: 'shield-check',
        color: 'blue',
      },
    ],
  },

  startup: {
    role: 'startup',
    shortLabel: 'Startup',
    badgeLabel: 'Startup Workspace',
    title: 'Startup & Deep-Tech Builder Insights',
    subtitle:
      'Recruit technical builders, post R&D challenges, and showcase product milestones.',
    href: '/insights',
    icon: 'rocket',
    primaryActionLabel: 'Post Challenge',
    stats: (c) => [
      {
        label: 'Active Projects',
        value: c.projectsCount,
        delta: 'Product builds',
        icon: 'rocket',
        color: 'blue',
      },
      {
        label: 'Shortlisted Talent',
        value: c.shortlistedCandidatesCount,
        delta: 'Verified builders',
        icon: 'users',
        color: 'emerald',
      },
      {
        label: 'Open Calls',
        value: c.opportunitiesCount,
        delta: 'Challenges & roles',
        icon: 'briefcase',
        color: 'amber',
      },
      {
        label: 'Startup Profile',
        value: `${c.completeness}%`,
        delta: 'Verified identity',
        icon: 'shield-check',
        color: 'violet',
      },
    ],
  },

  government: {
    role: 'government',
    shortLabel: 'Government',
    badgeLabel: 'Government Workspace',
    title: 'Government & National Missions Insights',
    subtitle:
      'Coordinate public R&D challenges, national innovation missions, and verified cohorts.',
    href: '/insights',
    icon: 'building',
    primaryActionLabel: 'Launch Mission',
    stats: (c) => [
      {
        label: 'Active Missions',
        value: c.activeMissionsCount,
        delta: 'Public programs',
        icon: 'building',
        color: 'emerald',
      },
      {
        label: 'Submitted Projects',
        value: c.projectsCount,
        delta: 'Verified proof of work',
        icon: 'folder-open',
        color: 'blue',
      },
      {
        label: 'Open Grants',
        value: c.opportunitiesCount,
        delta: 'Active calls',
        icon: 'sparkles',
        color: 'amber',
      },
      {
        label: 'Agency Profile',
        value: `${c.completeness}%`,
        delta: 'Public mission hub',
        icon: 'shield-check',
        color: 'violet',
      },
    ],
  },

  others: {
    role: 'others',
    shortLabel: 'Others',
    badgeLabel: 'Ecosystem Contributor Workspace',
    title: 'Collab47 Innovation Workspace',
    subtitle:
      'Explore verified builds, collaborate with STEM teams, and share your domain expertise.',
    href: '/insights',
    icon: 'sparkles',
    primaryActionLabel: 'Share Insight',
    stats: (c) => [
      {
        label: 'Active Projects',
        value: c.projectsCount,
        delta: 'Across domains',
        icon: 'compass',
        color: 'violet',
      },
      {
        label: 'Community Posts',
        value: c.postsCount,
        delta: `${c.totalWallLikes} likes`,
        icon: 'message-square',
        color: 'emerald',
      },
      {
        label: 'Open Opportunities',
        value: c.opportunitiesCount,
        delta: 'Live calls',
        icon: 'users',
        color: 'amber',
      },
      {
        label: 'Profile Strength',
        value: `${c.completeness}%`,
        delta: 'Ecosystem directory',
        icon: 'shield-check',
        color: 'blue',
      },
    ],
  },

  mentor: {
    role: 'mentor',
    shortLabel: 'Mentor',
    badgeLabel: 'Mentor & Advisor Workspace',
    title: 'Mentor & Technical Advisory Insights',
    subtitle:
      'Review student prototypes, accept mentorship requests, and guide high-potential innovation teams.',
    href: '/insights',
    icon: 'award',
    primaryActionLabel: 'Share Insight',
    stats: (c) => [
      {
        label: 'Pending Reviews',
        value: c.pendingMentorshipsCount,
        delta: 'Teams awaiting input',
        icon: 'award',
        color: 'rose',
      },
      {
        label: 'Active Prototypes',
        value: c.projectsCount,
        delta: 'In your domains',
        icon: 'compass',
        color: 'violet',
      },
      {
        label: 'Advisory Invites',
        value: c.opportunitiesCount,
        delta: 'Open mentorship calls',
        icon: 'users',
        color: 'emerald',
      },
      {
        label: 'Mentor Profile',
        value: `${c.completeness}%`,
        delta: 'Advisor directory',
        icon: 'shield-check',
        color: 'blue',
      },
    ],
  },

  investor_vc: {
    role: 'investor_vc',
    shortLabel: 'Investors / VC',
    badgeLabel: 'Investor & VC Workspace',
    title: 'Investors & Venture Capital Insights',
    subtitle:
      'Discover high-TRL prototypes, evaluate proof-of-work teams, and connect with deep-tech founders.',
    href: '/insights',
    icon: 'trending-up',
    primaryActionLabel: 'Post Funding Call',
    stats: (c) => [
      {
        label: 'Verified Prototypes',
        value: c.projectsCount,
        delta: `${c.completedProjectsCount} completed builds`,
        icon: 'rocket',
        color: 'violet',
      },
      {
        label: 'Shortlisted Teams',
        value: c.shortlistedCandidatesCount,
        delta: 'Deal pipeline',
        icon: 'users',
        color: 'emerald',
      },
      {
        label: 'Open Calls',
        value: c.opportunitiesCount,
        delta: 'Grants & funding',
        icon: 'briefcase',
        color: 'amber',
      },
      {
        label: 'Profile Strength',
        value: `${c.completeness}%`,
        delta: 'Investor directory',
        icon: 'shield-check',
        color: 'blue',
      },
    ],
  },

  incubator: {
    role: 'incubator',
    shortLabel: 'Incubators / Accelerator',
    badgeLabel: 'Incubator & Accelerator Workspace',
    title: 'Incubators & Accelerator Insights',
    subtitle:
      'Scout student and startup cohorts, mentor early-stage hardware builds, and track cohort progression.',
    href: '/insights',
    icon: 'building',
    primaryActionLabel: 'Launch Cohort Call',
    stats: (c) => [
      {
        label: 'Cohort Projects',
        value: c.projectsCount,
        delta: `${c.completedProjectsCount} ready to graduate`,
        icon: 'layers',
        color: 'violet',
      },
      {
        label: 'Active Programs',
        value: c.activeMissionsCount,
        delta: 'Incubation tracks',
        icon: 'rocket',
        color: 'emerald',
      },
      {
        label: 'Open Calls',
        value: c.opportunitiesCount,
        delta: 'Applications open',
        icon: 'users',
        color: 'amber',
      },
      {
        label: 'Hub Profile',
        value: `${c.completeness}%`,
        delta: 'Incubator directory',
        icon: 'shield-check',
        color: 'blue',
      },
    ],
  },
};

export function isExternalDashboardRole(role: string | null | undefined): role is AccountType {
  return Boolean(role && role in ROLE_DASHBOARD_MAP);
}

export function resolveExternalDashboardRole(role: string | null | undefined): AccountType {
  return isExternalDashboardRole(role) ? role : 'student';
}

export function getHomePath(): string {
  return '/home';
}

export function getInsightsPath(): string {
  return '/insights';
}

export function getDashboardPath(_role?: string | null): string {
  return '/home';
}
