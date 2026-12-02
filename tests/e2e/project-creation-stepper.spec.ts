import { expect, test, type Page } from '@playwright/test';
import { installMockCollab47Api } from './helpers/api-mocker';
import { attachBrowserErrorMonitor } from './helpers/error-monitor';

const MOCK_MEDIA_IMAGE = 'static/images/carasoul-bg.png';

async function loginAsMockStudent(page: Page): Promise<void> {
  await page.goto('/login', { waitUntil: 'networkidle' });
  await page.locator('#login-email').fill('ananya.sharma@iitb.ac.in');
  await page.locator('#login-password').fill('MockUser@2026!');

  const [loginRes] = await Promise.all([
    page.waitForResponse((res) => res.url().includes('/auth/login')),
    page.locator('form button[type="submit"]').click(),
  ]);

  expect(loginRes.status()).toBe(200);
  await expect(page).toHaveURL(/\/dashboard\/student/, { timeout: 15_000 });
  await page.waitForLoadState('networkidle');
}

test.describe('Collab47 7-Step Project Creation Stepper (Steps 1–7) & Public Portfolio', () => {
  test('1. Allows free navigation across all 7 steps and validates all mandatory steps on Step 7', async ({
    page,
  }) => {
    await installMockCollab47Api(page);
    const monitor = attachBrowserErrorMonitor(page);

    await loginAsMockStudent(page);
    await page.locator('a[href="/projects/new"]').first().click();
    await expect(page).toHaveURL(/\/projects\/new/);

    // Verify Step 1 header ribbon, collaboration illustration SVG, and 7-step nav
    await expect(page.getByRole('heading', { name: 'Step 1: Project Identity' })).toBeVisible();
    await expect(page.getByText('Collaborate. Create. Deliver.')).toBeVisible();
    await expect(page.locator('nav[aria-label="Project creation steps 1 to 7"] button')).toHaveCount(7);

    // Verify Dashboard violet palette is applied (e.g., numbered step badge bg is #5B3DF5 -> rgb(91, 61, 245), not blue)
    const firstBadgeBg = await page
      .locator('section span')
      .filter({ hasText: /^1$/ })
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(firstBadgeBg).toBe('rgb(91, 61, 245)');

    // Users can freely navigate to Steps 2–7 without filling Step 1 first
    await page.getByRole('button', { name: /Step 2\s+Team/i }).click();
    await expect(page.getByRole('heading', { name: 'Step 2: Project Team' })).toBeVisible();

    await page.getByRole('button', { name: /Step 5\s+Prototype/i }).click();
    await expect(
      page.getByRole('heading', { name: 'Step 5: Prototype Assembly & Testing' }),
    ).toBeVisible();

    await page.getByRole('button', { name: /Step 7\s+Portfolio/i }).click();
    await expect(page.getByRole('heading', { name: 'Step 7: Portfolio' })).toBeVisible();
    await expect(page.getByText('0 / 6 steps ready')).toBeVisible();

    // Clicking Generate Portfolio on Step 7 validates ALL mandatory steps (Steps 1–6)
    await page.getByRole('button', { name: /Generate Portfolio/i }).click();
    const alert = page.getByRole('alert');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/Step 1/i);
    await expect(alert).toContainText(/Step 2/i);
    await expect(alert).toContainText(/Step 3/i);
    await expect(alert).toContainText(/Step 4/i);
    await expect(alert).toContainText(/Step 5/i);
    await expect(alert).toContainText(/Step 6/i);

    // Quick-jump button in validation alert navigates directly to Step 1
    await page.getByRole('button', { name: 'Go to Step 1', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Step 1: Project Identity' })).toBeVisible();

    monitor.assertClean();
  });

  test('2. Completes all 7 steps (1–7), generates portfolio, views public portfolio, and reloads in Edit mode', async ({
    page,
  }) => {
    await installMockCollab47Api(page);
    const monitor = attachBrowserErrorMonitor(page);

    await loginAsMockStudent(page);
    await page.goto('/projects/new', { waitUntil: 'networkidle' });

    // ==================== STEP 1: PROJECT IDENTITY ====================
    await expect(page.getByRole('heading', { name: 'Step 1: Project Identity' })).toBeVisible();

    const projectTitle = 'Modular Solar Cold-Storage Unit for Rural Farms';
    await page.getByPlaceholder('Enter project title').fill(projectTitle);
    await page
      .getByPlaceholder('Describe the problem (key challenge or need)')
      .fill('Grid outages spoil perishable produce before farmers reach regional cold-chain hubs.');
    await page
      .getByPlaceholder('Describe the solution')
      .fill('Phase-change thermal battery coupled with DC brushless compressor powered by 2kW solar PV.');

    // Add Keywords (chips)
    const keywordInput = page.getByPlaceholder(/Enter keywords \(max 5\)/i);
    await keywordInput.fill('Thermal Battery');
    await keywordInput.press('Enter');
    await keywordInput.fill('Cold Chain');
    await page.getByRole('button', { name: /^Add$/ }).click();
    await expect(page.getByText('Thermal Battery')).toBeVisible();
    await expect(page.getByText('Cold Chain')).toBeVisible();

    // Select Domains (Multi-select)
    await page.getByRole('button', { name: /Select domain\(s\)/i }).click();
    await page.getByLabel('Mechanical').check();
    await page.getByLabel('Thermal & Fluid').check();
    await page.getByRole('button', { name: /2 domains selected/i }).click();

    // Add Project Sponsor (In-kind)
    await page.getByPlaceholder('Enter sponsor name').first().fill('DST Rural Innovation Grant');
    await page.getByRole('radio', { name: 'In-kind' }).first().check();

    // Project Status
    await page.getByRole('radio', { name: 'Ongoing' }).check();

    // Upload optional Cover Photo
    const coverInput = page.locator('input[type="file"]').first();
    const [coverPresignRes] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/uploads/presign-post')),
      coverInput.setInputFiles(MOCK_MEDIA_IMAGE),
    ]);
    expect([200, 201]).toContain(coverPresignRes.status());
    await expect(page.getByText('Cover photo attached')).toBeVisible();

    // Accept Declaration & Save Step 1, then click Next to proceed to Step 2
    await page.getByLabel('I/We agree to the declaration.').check();

    const [createRes] = await Promise.all([
      page.waitForResponse(
        (res) => res.request().method() === 'POST' && res.url().endsWith('/api/v1/projects'),
      ),
      page.getByRole('button', { name: /^Save$/ }).click(),
    ]);
    expect(createRes.status()).toBe(201);
    const createdProject = (await createRes.json()) as { id: string; shortId: string };
    expect(createdProject.shortId).toBeTruthy();

    await page.getByRole('button', { name: /Next: Step 2: Team/i }).click();

    // ==================== STEP 2: PROJECT TEAM ====================
    await expect(page.getByRole('heading', { name: 'Step 2: Project Team' })).toBeVisible();
    await expect(page.getByText(/Ananya Sharma/i).first()).toBeVisible();

    await page.getByPlaceholder('Team Member Name').first().fill('Rohan Kulkarni');
    await page.getByPlaceholder('Select / Enter Affiliation').first().fill('Panjab University');
    await page.getByPlaceholder('Email to notify').first().fill('rohan.kulkarni@example.com');

    // Collaborator Search (Yes is default — select domain & skill)
    await expect(page.getByText(/AI Matchmaking:/i)).toBeVisible();
    await page.getByRole('button', { name: /Select domain\(s\)/i }).click();
    await page.getByLabel('Mechatronics & Robotics').check();
    await page.getByRole('button', { name: /1 domain selected/i }).click();

    await page.getByRole('button', { name: /Select skill\(s\)/i }).click();
    await page.getByLabel('SolidWorks').check();
    await page.getByLabel('ANSYS').check();
    await page.getByRole('button', { name: /2 skills selected/i }).click();

    const [saveBRes, inviteRes] = await Promise.all([
      page.waitForResponse(
        (res) => res.request().method() === 'PATCH' && res.url().includes(`/projects/${createdProject.id}`),
      ),
      page.waitForResponse(
        (res) => res.request().method() === 'POST' && res.url().includes(`/projects/${createdProject.id}/invitations`),
      ),
      page.getByRole('button', { name: /^Save$/ }).click(),
    ]);
    expect(saveBRes.status()).toBe(200);
    expect(inviteRes.status()).toBe(201);

    await page.getByRole('button', { name: /Next: Step 3: Details/i }).click();

    // ==================== STEP 3: PROJECT DETAILS ====================
    await expect(page.getByRole('heading', { name: 'Step 3: Project Details' })).toBeVisible();

    // Upload 1 image in Project Need + caption + description
    const step3FileInputs = page.locator('input[type="file"]');
    const [needUploadRes] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/uploads/presign-post')),
      step3FileInputs.nth(0).setInputFiles(MOCK_MEDIA_IMAGE),
    ]);
    expect([200, 201]).toContain(needUploadRes.status());
    await page.getByPlaceholder('Add caption (max 50 chars)').first().fill('Village produce spoilage survey');
    await page
      .locator('#c-need-desc')
      .fill('Field study across 12 farms showed 6-hour daily power cuts during summer harvest.');

    // Preliminary Design description
    await page
      .locator('#c-prelim-desc')
      .fill('Initial 3D CAD concept and thermal heat-load calculations in ANSYS Fluent.');

    // Detailed Design: Design Standard / Code + Bill of Materials + Description
    await page.getByPlaceholder(/Standard \/ Code Number/i).first().fill('IS 1475');
    await page.getByPlaceholder('Standard / Code Name').first().fill('Self-Contained Cooling Units');
    await page.getByPlaceholder('Enter item / component').first().fill('PCM Thermal Plates');
    await page
      .getByPlaceholder('Enter specification / description')
      .first()
      .fill('Paraffin wax encapsulated SS304 panels, -2°C melt point');
    await page.getByPlaceholder('Enter quantity').first().fill('16 units');
    await page
      .locator('#c-detailed-desc')
      .fill('Full CFD thermal stratification model validated against 48-hour autonomy chamber test.');

    const [saveCRes] = await Promise.all([
      page.waitForResponse(
        (res) => res.request().method() === 'PATCH' && res.url().includes(`/projects/${createdProject.id}`),
      ),
      page.getByRole('button', { name: /^Save$/ }).click(),
    ]);
    expect(saveCRes.status()).toBe(200);

    await page.getByRole('button', { name: /Next: Step 4: Manufacturing/i }).click();

    // ==================== STEP 4: MANUFACTURING ====================
    await expect(page.getByRole('heading', { name: 'Step 4: Manufacturing' })).toBeVisible();
    await page
      .locator('#d-mfg-desc')
      .fill('Laser-cut galvanized steel cabinet with 80mm polyurethane foam insulation injected in-house.');

    const [saveDRes] = await Promise.all([
      page.waitForResponse(
        (res) => res.request().method() === 'PATCH' && res.url().includes(`/projects/${createdProject.id}`),
      ),
      page.getByRole('button', { name: /^Save$/ }).click(),
    ]);
    expect(saveDRes.status()).toBe(200);

    await page.getByRole('button', { name: /Next: Step 5: Prototype/i }).click();

    // ==================== STEP 5: PROTOTYPE ASSEMBLY & TESTING ====================
    await expect(
      page.getByRole('heading', { name: 'Step 5: Prototype Assembly & Testing' }),
    ).toBeVisible();
    await page
      .locator('#e-proto-desc')
      .fill('Assembled 500L cold-room prototype; maintained 4°C for 34 hours with zero grid input.');

    const [saveERes] = await Promise.all([
      page.waitForResponse(
        (res) => res.request().method() === 'PATCH' && res.url().includes(`/projects/${createdProject.id}`),
      ),
      page.getByRole('button', { name: /^Save$/ }).click(),
    ]);
    expect(saveERes.status()).toBe(200);

    await page.getByRole('button', { name: /Next: Step 6: Additional/i }).click();

    // ==================== STEP 6: ADDITIONAL INFORMATION ====================
    await expect(
      page.getByRole('heading', { name: 'Step 6: Additional Information' }),
    ).toBeVisible();
    await page
      .getByPlaceholder('Enter publication details...')
      .first()
      .fill('Solar Thermal Cold Storage for Small Farms, ASME IMECE 2026');
    await page
      .getByPlaceholder('Enter patent details...')
      .first()
      .fill('Indian Patent App. 202611045210 — Phase-Change Thermal Cassette');
    await page
      .getByPlaceholder('Enter award details...')
      .first()
      .fill('Smart India Hardware Challenge — First Prize 2026');
    await page
      .locator('#f-remarks')
      .fill('Open for pilot deployment partnerships with FPOs across Punjab and Maharashtra.');

    const [saveFRes] = await Promise.all([
      page.waitForResponse(
        (res) => res.request().method() === 'PATCH' && res.url().includes(`/projects/${createdProject.id}`),
      ),
      page.getByRole('button', { name: /^Save$/ }).click(),
    ]);
    expect(saveFRes.status()).toBe(200);

    await page.getByRole('button', { name: /Next: Step 7: Portfolio/i }).click();

    // ==================== STEP 7: PORTFOLIO ====================
    await expect(page.getByRole('heading', { name: 'Step 7: Portfolio' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Generate Portfolio/i })).toBeVisible();

    const [genRes] = await Promise.all([
      page.waitForResponse(
        (res) => res.request().method() === 'PATCH' && res.url().includes(`/projects/${createdProject.id}`),
      ),
      page.getByRole('button', { name: /Generate Portfolio/i }).click(),
    ]);
    expect(genRes.status()).toBe(200);

    // Generated Portfolio card & URL link appear
    await expect(page.getByRole('heading', { name: 'Generated Portfolio' })).toBeVisible();
    const portfolioLink = page.locator(`a[href="/portfolio/${createdProject.shortId}"]`).last();
    await expect(portfolioLink).toBeVisible();
    await expect(page.getByText(/saved in your profile under/i)).toBeVisible();

    // Open generated Portfolio page and verify all consolidated Steps 1–6 render
    await portfolioLink.click();
    await expect(page).toHaveURL(new RegExp(`/portfolio/${createdProject.shortId}`));
    await expect(page.getByRole('heading', { name: projectTitle })).toBeVisible();
    await expect(page.getByText('Step 1: Project Identity')).toBeVisible();
    await expect(page.getByText('DST Rural Innovation Grant')).toBeVisible();
    await expect(page.getByText('Rohan Kulkarni')).toBeVisible();
    await expect(page.getByText('IS 1475')).toBeVisible();
    await expect(page.getByText('PCM Thermal Plates')).toBeVisible();
    await expect(page.getByText(/80mm polyurethane foam insulation/i)).toBeVisible();
    await expect(page.getByText(/maintained 4°C for 34 hours/i)).toBeVisible();
    await expect(page.getByText(/ASME IMECE 2026/i)).toBeVisible();
    await expect(page.getByText(/Smart India Hardware Challenge/i)).toBeVisible();

    // Verify Edit Mode reloads persisted Steps 1–6 values cleanly
    await page.goto(`/projects/${createdProject.id}/edit`, { waitUntil: 'networkidle' });
    await expect(page.getByPlaceholder('Enter project title')).toHaveValue(projectTitle);
    await page.getByRole('button', { name: /Step 3\s+Details/i }).click();
    await expect(page.getByPlaceholder('Enter item / component').first()).toHaveValue(
      'PCM Thermal Plates',
    );
    await page.getByRole('button', { name: /Step 6\s+Additional/i }).click();
    await expect(page.getByPlaceholder('Enter award details...').first()).toHaveValue(
      'Smart India Hardware Challenge — First Prize 2026',
    );

    monitor.assertClean();
  });

  test('3. Prompts with a dialog on unsaved changes when clicking Next, guides to Save, and proceeds without saving on Cancel', async ({
    page,
  }) => {
    await installMockCollab47Api(page);
    const monitor = attachBrowserErrorMonitor(page);

    let projectSaveRequests = 0;
    page.on('request', (req) => {
      if (
        (req.method() === 'POST' && req.url().endsWith('/api/v1/projects')) ||
        (req.method() === 'PATCH' && /\/api\/v1\/projects\/[^/]+$/.test(req.url()))
      ) {
        projectSaveRequests += 1;
      }
    });

    await loginAsMockStudent(page);
    await page.goto('/projects/new', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Step 1: Project Identity' })).toBeVisible();

    // Edit Step 1 without pressing Save, then click Next
    await page.getByPlaceholder('Enter project title').fill('Unsaved Stepper Dialog Test Project');
    await expect(page.getByText('Unsaved changes')).toBeVisible();
    await page.getByRole('button', { name: /Next: Step 2: Team/i }).click();

    // Pop-up dialog asks to save data and instructs user to click the Save button
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Do you want to save your data?');
    await expect(dialog).toContainText(/click the Save button/i);

    // Clicking "Yes, Go to Save Button" closes dialog, stays on Step 1, and shows Save instruction
    await dialog.getByRole('button', { name: /Yes, Go to Save Button/i }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Step 1: Project Identity' })).toBeVisible();
    await expect(page.getByText(/Please click the Save button below to save your changes/i)).toBeVisible();
    expect(projectSaveRequests).toBe(0);

    // Clicking Next again without saving re-opens dialog; clicking Cancel does NOT save and proceeds to Step 2
    await page.getByRole('button', { name: /Next: Step 2: Team/i }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: /^Cancel$/ }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Step 2: Project Team' })).toBeVisible();
    expect(projectSaveRequests).toBe(0);

    // Return to Step 1 (no changes on Step 2 -> no dialog), save Step 1, then Next proceeds with no dialog
    await page.getByRole('button', { name: /Previous: Step 1: Identity/i }).click();
    await expect(page.getByRole('heading', { name: 'Step 1: Project Identity' })).toBeVisible();

    const [createRes] = await Promise.all([
      page.waitForResponse(
        (res) => res.request().method() === 'POST' && res.url().endsWith('/api/v1/projects'),
      ),
      page.getByRole('button', { name: /^Save$/ }).click(),
    ]);
    expect(createRes.status()).toBe(201);
    expect(projectSaveRequests).toBe(1);

    await page.getByRole('button', { name: /Next: Step 2: Team/i }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Step 2: Project Team' })).toBeVisible();

    monitor.assertClean();
  });
});
