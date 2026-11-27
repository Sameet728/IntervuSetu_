import { test, expect } from '@playwright/test';
import fs from 'fs';

const BACKEND_LOG = process.env.BACKEND_LOG_PATH || '';

function waitForOtpInLog(email, timeoutMs = 10000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const poll = () => {
      if (BACKEND_LOG && fs.existsSync(BACKEND_LOG)) {
        const content = fs.readFileSync(BACKEND_LOG, 'utf8');
        const re = new RegExp(`\\[DEVELOPMENT\\] Signup OTP for ${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}: (\\d{6})`, 'g');
        let match;
        let lastOtp = null;
        while ((match = re.exec(content)) !== null) {
          lastOtp = match[1];
        }
        if (lastOtp) return resolve(lastOtp);
      }
      if (Date.now() - start > timeoutMs) {
        return reject(new Error(`Timed out waiting for OTP in log for ${email}`));
      }
      setTimeout(poll, 150);
    };
    poll();
  });
}

test.use({
  actionTimeout: 15000,
  launchOptions: {
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
    ],
  },
});

test.describe('Full Combined Website & Interview Flow E2E', () => {
  test('Signup -> OTP -> CV + Calibration + HR Rules -> Live Room + Focus Overlay -> Report + PDF -> Profile', async ({ page }) => {
    test.skip(!BACKEND_LOG, 'Set BACKEND_LOG_PATH to run the full OTP-verified browser interview E2E flow');
    test.setTimeout(120000);
    const email = `e2e.candidate.${Date.now()}@gmail.com`;

    // 1. Register + OTP Verify
    await page.goto('/register');
    await page.fill('input[placeholder="Arjun Sharma"]', 'E2E Candidate');
    await page.fill('input[type="email"]', email);
    await page.fill('#cand-reg-password', 'StrongPass123!');
    await page.click('button[role="checkbox"]');
    await page.click('button[type="submit"]:has-text("Create account")');

    await expect(page.locator('h1:has-text("Check your email")')).toBeVisible({ timeout: 10000 });
    const otp = await waitForOtpInLog(email);

    await page.fill('input[placeholder*="000000"], input[inputmode="numeric"], input[maxlength="6"]', otp);
    await page.click('button[type="submit"]:has-text("Verify")');
    await page.waitForURL('**/dashboard', { timeout: 15000 });
    await expect(page.locator('text=Upgrade to IntervuSetu Pro')).toBeVisible();

    // 2. Create Custom HR Interview with CV upload & calibration
    await page.goto('/interview/create');
    await page.click('button[role="tab"]:has-text("Custom with AI")');

    // Select HR round — Tech stack step should hide and show "Stack not required"
    await page.click('div[aria-label="Interview type"] button:has-text("HR")');
    await expect(page.locator('text=Stack not required')).toBeVisible();

    // Set role & 30 min (5 questions for free plan)
    await page.fill('input[placeholder*="Backend Developer"]', 'Product Manager');
    await page.click('div[aria-labelledby="dur-label"] button:has-text("30 min")');

    // Upload a CV via file input
    const fileInput = page.locator('input[type="file"]').first();
    await fileInput.setInputFiles({
      name: 'resume.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(
        'E2E Candidate\nProduct Manager\n4 years of experience leading cross-functional teams, roadmaps, and agile delivery.',
        'utf8'
      ),
    });
    await expect(page.locator('text=CV parsed').first()).toBeVisible({ timeout: 10000 });

    // Submit -> Calibration modal opens -> Skip & generate
    await page.click('button[type="submit"]:has-text("Generate & start")');
    const skipCalibBtn = page.locator('button:has-text("Skip & generate")');
    if (await skipCalibBtn.isVisible({ timeout: 8000 }).catch(() => false)) {
      await skipCalibBtn.click();
    }

    await page.waitForURL('**/interview/**/room', { timeout: 30000 });
    const roomUrl = page.url();
    const interviewId = roomUrl.match(/\/interview\/([^/]+)\/room/)?.[1];
    expect(interviewId).toBeTruthy();

    // 3. System check -> Countdown -> Active room
    await expect(page.locator('h1:has-text("System check")')).toBeVisible({ timeout: 10000 });
    await page.click('button:has-text("Skip checks and start now")');

    // Wait for countdown (3s) + WS INTERVIEW_STARTED
    await expect(page.locator('text=AI interviewer')).toBeVisible({ timeout: 20000 });
    await expect(page.locator('button:has-text("Submit answer")')).toBeVisible({ timeout: 15000 });

    // 4. Test Focus-Loss Overlay & Focus Restore
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('blur'));
    });
    await expect(page.locator('h2:has-text("You left the interview")')).toBeVisible({ timeout: 5000 });

    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('focus'));
    });
    await expect(page.locator('h2:has-text("You left the interview")')).toBeHidden({ timeout: 5000 });

    // Helper: interrupt TTS if speaking so Submit/Skip is immediately enabled
    const interruptIfSpeaking = async () => {
      const answerNow = page.locator('button:has-text("Answer now")');
      if (await answerNow.isVisible({ timeout: 1500 }).catch(() => false)) {
        await answerNow.click();
        const stopRec = page.locator('button:has-text("Stop recording")');
        if (await stopRec.isVisible({ timeout: 1000 }).catch(() => false)) {
          await stopRec.click();
        }
      }
    };

    // 5. Answer Q1 (intro) via typed notes, wait for next question
    await interruptIfSpeaking();
    const answerInput = page.locator('textarea[aria-label="Add typed notes to your answer"]');
    await answerInput.fill('Hi, I am an experienced product manager who enjoys collaborating with engineers and users to ship impactful software.');
    const submitBtn = page.locator('button:has-text("Submit answer")');
    await expect(submitBtn).toBeEnabled({ timeout: 25000 });
    await submitBtn.click();

    await expect(page.locator('text=Q2/')).toBeVisible({ timeout: 30000 });

    // 6. Skip Q2, answer remaining questions until redirected to report
    await interruptIfSpeaking();
    const skipBtn = page.locator('button:has-text("Skip")');
    await expect(skipBtn).toBeEnabled({ timeout: 25000 });
    await skipBtn.click();

    await expect(page.locator('text=Q3/')).toBeVisible({ timeout: 30000 });

    for (let turn = 0; turn < 12; turn++) {
      if (page.url().includes('/report')) break;
      const boxVisible = await answerInput.isVisible({ timeout: 1500 }).catch(() => false);
      if (!boxVisible) break;
      await interruptIfSpeaking();
      if (!(await answerInput.isVisible().catch(() => false))) break;
      await answerInput.fill('I prioritize roadmap items by balancing customer impact, technical risk, and measurable business outcomes with clear stakeholder alignment and measurable KPIs.');
      await expect(submitBtn).toBeEnabled({ timeout: 30000 });
      await submitBtn.click();
      await page.waitForTimeout(1500);
      if (page.url().includes('/report')) break;
      const processingVisible = await page.locator('text=Evaluating').isVisible().catch(() => false);
      if (processingVisible) {
        await page.locator('text=Evaluating').waitFor({ state: 'hidden', timeout: 30000 }).catch(() => {});
      }
    }

    // Wait for completion -> redirect to /report
    await page.waitForURL(`**/interview/${interviewId}/report`, { timeout: 40000 });
    await expect(page.locator('#report-heading')).toContainText('Product Manager', { timeout: 20000 });
    await expect(page.locator('text=Interviewer summary')).toBeVisible();
    await expect(page.locator('text=Score breakdown')).toBeVisible();

    // 7. Export PDF download
    const downloadPromise = page.waitForEvent('download', { timeout: 25000 });
    await page.click('button:has-text("Export PDF")');
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.pdf$/i);

    // 8. Profile & UpgradeModal UI
    await page.goto('/profile');
    await expect(page.locator('#profile-membership')).toBeVisible();
    await page.click('#profile-membership button:has-text("Upgrade to Pro")');
    await expect(page.locator('text=Upgrade to Pro').first()).toBeVisible();
  });
});
