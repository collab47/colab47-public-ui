<script lang="ts">
  import { Icon, Wordmark, type IconName } from '$ui';

  interface Props {
    onContinue: () => void;
    dashboardHref?: string;
    isEditMode?: boolean;
  }

  let { onContinue, dashboardHref = '/dashboard', isEditMode = false }: Props = $props();

  interface GuidelineStage {
    num: number;
    shortTag: string;
    title: string;
    headline: string;
    intro: string;
    bullets: string[];
    callout: string;
    keyOutput: string;
    accent: 'primary' | 'secondary';
    icon: IconName;
  }

  const stages: ReadonlyArray<GuidelineStage> = [
    {
      num: 1,
      shortTag: '1 NEED',
      title: 'NEED IDENTIFICATION & REQUIREMENTS',
      headline: 'Start with a genuine problem—not a product idea looking for a problem.',
      intro:
        'Identify the customer or stakeholder: user, operator, maintainer, purchaser or community member. Listen through interviews, site visits, observation, email or surveys. Ask what they are trying to do, what is difficult, what happens when it goes wrong and how they manage it today.',
      bullets: [
        'Record evidence: interview notes, survey summaries, observations and relevant data (with permission).',
        'Write a neutral problem statement: user + context + difficulty + consequence. Do not include the proposed solution.',
        'Translate needs into clear requirements; record their source and make them measurable wherever possible.',
      ],
      callout: 'MUST HAVE = essential for solving the core need. MAY HAVE = desirable; adds value but is not essential.',
      keyOutput: 'Validated problem statement and prioritised requirements list.',
      accent: 'primary',
      icon: 'target',
    },
    {
      num: 2,
      shortTag: '2 CONCEPT',
      title: 'CONCEPTUAL DESIGN',
      headline: 'Explore more than one way to meet the agreed requirements.',
      intro:
        'Develop two or three genuinely different concepts. Use simple sketches, block diagrams or schematics to show the operating principle, major components, broad arrangement and user interaction. Conceptual designs are not detailed engineering drawings.',
      bullets: [
        'Prepare a weighted decision matrix: agree criteria and assign weights based on importance.',
        'Score each concept consistently (e.g. 1 = poor to 5 = excellent); multiply scores by weights and compare totals.',
        'Consider performance, safety, cost, usability, manufacturability, maintenance, reliability, space, sustainability, aesthetics and technical risk.',
        'Record the rationale. A concept failing a critical Must-Have or safety requirement should not win merely on total score.',
      ],
      callout: 'Two or three alternatives → weighted comparison → reasoned concept selection.',
      keyOutput: 'Selected concept, sketches and completed decision matrix.',
      accent: 'secondary',
      icon: 'lightbulb',
    },
    {
      num: 3,
      shortTag: '3 DETAILED DESIGN',
      title: 'DETAILED ENGINEERING DESIGN',
      headline: 'Turn the selected concept into a complete engineering definition.',
      intro:
        'Specify every component and subsystem so another competent person can procure, manufacture, assemble, inspect and maintain it. Support the design with appropriate calculations, analysis and engineering judgement.',
      bullets: [
        'Define function/interfaces, geometry, dimensions, material, performance/capacity, operating limits, tolerances and fits.',
        'Specify joining/surface requirements, safety provisions, maintenance needs and inspection/acceptance criteria.',
        'Complete calculations as relevant: strength, stiffness, fatigue, thermal, fluid, electrical, power, control or tolerance analysis. State assumptions and safety factors.',
        'Prepare detailed CAD part and assembly drawings with views, sections, dimensions, tolerances and notes, plus Bill of Materials (BOM) and make-or-buy list.',
      ],
      callout:
        'MAKE: custom frame, bracket, shaft, housing, enclosure or mechanism. BUY: motor, gearbox, bearing, sensor, pump, valve, fastener, controller, cable, etc.',
      keyOutput: 'Calculations, component specifications, CAD drawings, BOM, make-or-buy list and applicable standards.',
      accent: 'primary',
      icon: 'cog',
    },
    {
      num: 4,
      shortTag: '4 MANUFACTURING',
      title: 'MANUFACTURING',
      headline: 'Translate the engineering design into clear production information and make the custom components.',
      intro:
        'Prepare manufacturing/production drawings so the workshop can manufacture without guessing the designer’s intent. Drawings should be consistent with the BOM and latest approved design revision.',
      bullets: [
        'Show cut lengths, profiles, holes, bends, machining features and final dimensions.',
        'Specify welding/joint details, fasteners, joining methods, fits and alignment where relevant.',
        'Specify coating, painting, heat treatment and finishing; identify critical dimensions and inspection points.',
        'Plan procurement, workshop capability, tools, fixtures, skilled labour and safe working arrangements.',
      ],
      callout:
        'Relevant standards may include BIS/IS, ISO, ASTM, API, ASME, IEC, IEEE or BS, depending on discipline and application.',
      keyOutput: 'Released manufacturing drawings, manufactured custom parts and procurement/manufacturing record.',
      accent: 'secondary',
      icon: 'factory',
    },
    {
      num: 5,
      shortTag: '5 TESTING',
      title: 'ASSEMBLY & TESTING',
      headline: 'Assembly and testing go hand in hand. Verify components, integrate in stages and test the complete system.',
      intro:
        'Before assembly, test individual bought-out and manufactured components wherever practical. Assemble fabricated parts and bought-out items using assembly drawings and check alignment, clearances, fits, fastening, wiring and guarding.',
      bullets: [
        'Test in stages: (1) individual components, (2) subsystems, (3) complete system.',
        'Start safely under controlled conditions; begin with no-load or low-load where appropriate, then gradually increase load, speed, pressure, throughput or duty.',
        'Measure performance against requirements and record setup, instruments, conditions, observations, data, failures and results.',
        'If problems appear, identify causes, update revisions and retest.',
      ],
      callout:
        'DESIGN → BUILD → TEST → LEARN → MODIFY → TEST AGAIN. Testing must remain within a safe, justified plan; record remaining limitations.',
      keyOutput: 'Integrated system, component/subsystem/full-system test records, documented changes and readiness statement.',
      accent: 'primary',
      icon: 'wrench-screwdriver',
    },
    {
      num: 6,
      shortTag: '6 SHOWCASE',
      title: 'FULL SHOWCASE & LAUNCH',
      headline: 'Demonstrate the complete working solution and show how it addresses the original need.',
      intro:
        'After repeated assembly, debugging and sufficient testing, conduct a full-run demonstration. Show the actual use case—not only an isolated feature. Where safe and appropriate, invite customers or representative users to observe or try the solution.',
      bullets: [
        'Restate the customer need and show how the solution addresses it.',
        'Report measured performance against requirements; explain design choices, engineering features and safety provisions.',
        'Summarise testing, changes, lessons learned and remaining limitations; present final drawings, BOM and operating info.',
        'Discuss next steps: user feedback, field trials, refinement, scale-up, cost reduction, certification, commercialisation or IP assessment.',
      ],
      callout: 'A showcase is a demonstration of evidence-backed performance—not simply a presentation of a prototype.',
      keyOutput: 'Documented full-system demonstration, performance summary, limitations and future development plan.',
      accent: 'secondary',
      icon: 'rocket',
    },
  ];
</script>

<div class="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <a
      href={dashboardHref}
      class="inline-flex items-center gap-1.5 text-xs font-bold text-[#5B3DF5] no-underline hover:underline"
    >
      <Icon name="arrow-left" size={14} />
      <span>Back to Dashboard</span>
    </a>
    <span class="rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1 text-[11px] font-bold text-[#5B3DF5]">
      Advanced Project · Six-Stage Product Development Workflow
    </span>
  </div>

  <div class="overflow-hidden rounded-3xl border border-[#DDD6FE] bg-white shadow-[0_14px_45px_rgba(91,61,245,0.08)]">
    <!-- Collab47 Violet Header Banner -->
    <div class="bg-gradient-to-r from-[#1E1B4B] via-[#4C1D95] to-[#6D28D9] px-6 py-6 text-white sm:px-8">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div class="mb-2">
            <Wordmark size="sm" tone="light" href={dashboardHref} />
          </div>
          <h1 class="text-xl font-extrabold tracking-tight sm:text-2xl">
            PRODUCT DEVELOPMENT GUIDELINE
          </h1>
          <p class="mt-1 text-sm font-medium text-slate-200">
            From a genuine need to a tested solution — a practical workflow for student engineering projects and product development.
          </p>
        </div>
        <button
          type="button"
          onclick={onContinue}
          class="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#5B3DF5] via-[#7C3AED] to-[#8B5CF6] px-6 py-2.5 text-xs font-extrabold text-white shadow-md transition hover:brightness-110"
        >
          <span>{isEditMode ? 'Continue Editing' : 'Start Step 1'}</span>
          <Icon name="arrow-right" size={14} />
        </button>
      </div>
    </div>

    <div class="flex flex-col gap-5 p-5 sm:p-7">
      <!-- Core Principle Banner -->
      <div class="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-3">
        <span class="block text-[10px] font-extrabold tracking-wider text-[#5B3DF5] uppercase">
          Core Principle
        </span>
        <p class="mt-0.5 text-xs font-extrabold text-[#1E1B4B] sm:text-sm">
          Start with a verified need. Keep the customer at the centre. Design, build, test and improve.
        </p>
      </div>

      <!-- The Six-Stage Workflow Strip -->
      <div>
        <span class="block text-[11px] font-extrabold tracking-wider text-[#4C1D95] uppercase">
          The Six-Stage Workflow
        </span>
        <div class="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
          {#each stages as st (st.num)}
            <div
              class="rounded-lg px-2.5 py-2 text-center text-[11px] font-extrabold text-white {st.accent === 'primary'
                ? 'bg-[#5B3DF5]'
                : 'bg-[#7C3AED]'}"
            >
              {st.shortTag}
            </div>
          {/each}
        </div>
      </div>

      <!-- 6 Detailed Stage Cards -->
      <div class="flex flex-col gap-4">
        {#each stages as stage (stage.num)}
          <div class="overflow-hidden rounded-2xl border border-[#E8EAF6] bg-white shadow-2xs">
            <div
              class="flex items-center gap-2.5 px-4 py-2.5 text-white {stage.accent === 'primary'
                ? 'bg-gradient-to-r from-[#4F46E5] to-[#6D4AFF]'
                : 'bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6]'}"
            >
              <Icon name={stage.icon} size={16} />
              <h2 class="text-xs font-extrabold tracking-wide uppercase sm:text-sm">
                {stage.num}. {stage.title}
              </h2>
            </div>

            <div class="flex flex-col gap-2.5 p-4 sm:p-5">
              <p class="text-sm font-extrabold text-[#1E1B4B]">{stage.headline}</p>
              <p class="text-xs leading-relaxed text-slate-600">{stage.intro}</p>

              <ul class="space-y-1 text-xs leading-relaxed text-slate-700">
                {#each stage.bullets as bullet, idx (idx)}
                  <li class="flex items-start gap-2">
                    <span
                      class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full {stage.accent === 'primary'
                        ? 'bg-[#5B3DF5]'
                        : 'bg-[#8B5CF6]'}"
                    ></span>
                    <span>{bullet}</span>
                  </li>
                {/each}
              </ul>

              <p class="text-xs font-bold text-[#1E1B4B]">{stage.callout}</p>

              <div class="rounded-xl border border-[#DDD6FE] bg-[#FAF9FF] px-3.5 py-2">
                <span class="block text-[10px] font-extrabold tracking-wider text-[#5B3DF5] uppercase">
                  Key Output
                </span>
                <p class="text-xs font-bold text-[#1E1B4B]">{stage.keyOutput}</p>
              </div>
            </div>
          </div>
        {/each}
      </div>

      <!-- Media Limits & Form Mapping Summary -->
      <div class="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div class="rounded-2xl border border-[#E8EAF6] bg-[#FAF9FF] p-4">
          <div class="flex items-center gap-2 text-xs font-extrabold text-[#1E1B4B]">
            <Icon name="image" size={16} class="text-[#5B3DF5]" />
            <span>Fixed Media Slots &amp; Limits</span>
          </div>
          <ul class="mt-2 space-y-1 text-xs text-slate-600">
            <li>• <strong>Cover Photo:</strong> JPG/PNG/WebP · max <strong>5 MB</strong>.</li>
            <li>• <strong>Need / Preliminary / Testing / Showcase:</strong> 1 Picture (5 MB) + 1 Video (50 MB).</li>
            <li>• <strong>Detail Design &amp; Manufacturing:</strong> 2 Pictures (5 MB) + 2 Videos (50 MB).</li>
          </ul>
        </div>

        <div class="rounded-2xl border border-[#E8EAF6] bg-[#FAF9FF] p-4">
          <div class="flex items-center gap-2 text-xs font-extrabold text-[#1E1B4B]">
            <Icon name="shield-check" size={16} class="text-[#5B3DF5]" />
            <span>Integrity &amp; Verification</span>
          </div>
          <ul class="mt-2 space-y-1 text-xs text-slate-600">
            <li>• Scroll through the full Integrity Declaration in Step 1 to enable agreement.</li>
            <li>• Published projects are visible to all investors by default.</li>
            <li>• Optional academic/industry supervisor verification earns a Verified badge.</li>
          </ul>
        </div>

        <div class="rounded-2xl border border-[#E8EAF6] bg-[#FAF9FF] p-4">
          <div class="flex items-center gap-2 text-xs font-extrabold text-[#1E1B4B]">
            <Icon name="award" size={16} class="text-[#5B3DF5]" />
            <span>IP, TRL &amp; Portfolio</span>
          </div>
          <ul class="mt-2 space-y-1 text-xs text-slate-600">
            <li>• <strong>Step 3: Design</strong> &amp; <strong>Step 4: Manufacturing</strong> are the core focus.</li>
            <li>• <strong>Step 7: IP and TRL</strong> captures Publications, Patents, Awards &amp; TRL 1–9.</li>
            <li>• <strong>Step 8: Portfolio</strong> saves a separate Public or Private project portfolio.</li>
          </ul>
        </div>
      </div>

      <!-- OBE, NBA & International Methodologies Footer Block -->
      <div class="rounded-2xl bg-gradient-to-r from-[#1E1B4B] via-[#3B0764] to-[#4C1D95] p-5 text-white">
        <h3 class="text-xs font-extrabold tracking-wider text-[#DDD6FE] uppercase">
          Outcome-Based Education (OBE), NBA &amp; International Methodologies
        </h3>
        <p class="mt-2 text-xs leading-relaxed text-purple-100/90">
          This workflow supports the broad intent of Outcome-Based Education (OBE): students demonstrate the ability to apply knowledge and professional skills to a meaningful engineering task. The approach aligns with the outcome-based accreditation philosophy of the National Board of Accreditation (NBA), India, and international engineering methodologies.
        </p>
        <div class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div>
            <span class="block text-[10px] font-extrabold tracking-wider text-[#C4B5FD] uppercase">
              Project Evidence to Retain
            </span>
            <ul class="mt-1 space-y-0.5 text-[11px] text-purple-100/90">
              <li>• Customer interviews/surveys &amp; problem statement</li>
              <li>• Must-Have/May-Have requirements &amp; weighted decision matrix</li>
              <li>• Calculations, CAD drawings, BOM &amp; applicable standards</li>
              <li>• Manufacturing records, test results &amp; final demonstration</li>
            </ul>
          </div>
          <div class="flex flex-col justify-end text-[11px] text-purple-200">
            <span class="font-bold text-white">NBA Reference</span>
            <span>National Board of Accreditation (NBA), India — Accreditation Information</span>
            <a
              href="https://www.nbaind.org/accreditation/"
              target="_blank"
              rel="noopener noreferrer"
              class="mt-0.5 font-semibold text-[#DDD6FE] underline hover:text-white"
            >
              https://www.nbaind.org/accreditation/
            </a>
          </div>
        </div>
      </div>

      <!-- Start CTA Footer -->
      <div class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <p class="text-xs font-medium text-slate-500">
          You can revisit this Product Development Guideline anytime from the submission header.
        </p>
        <button
          type="button"
          onclick={onContinue}
          class="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#5B3DF5] via-[#7C3AED] to-[#8B5CF6] px-7 py-3 text-sm font-extrabold text-white shadow-[0_8px_22px_rgba(91,61,245,0.32)] transition hover:brightness-105"
        >
          <span>{isEditMode ? 'Continue Editing Project' : 'Proceed to Step 1: Project Identity'}</span>
          <Icon name="arrow-right" size={16} />
        </button>
      </div>
    </div>
  </div>
</div>
