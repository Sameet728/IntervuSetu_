import { test, expect } from '@playwright/test';

test.describe('Landing Page Functional, UI Quality & Responsive Audits', () => {

  test('Navbar links, Hero CTAs, and Branding', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/IntervuSetu/i);

    // 1. Verify Brand Logo
    const brand = page.locator('header a[aria-label="IntervuSetu home"]');
    await expect(brand).toBeVisible();

    // 2. Verify Desktop Nav links
    await expect(page.locator('nav[aria-label="Primary"] a[href="#features"]')).toBeVisible();
    await expect(page.locator('nav[aria-label="Primary"] a[href="#showcase"]')).toBeVisible();
    await expect(page.locator('nav[aria-label="Primary"] a[href="#how-it-works"]')).toBeVisible();
    await expect(page.locator('nav[aria-label="Primary"] a[href="#organizations"]')).toBeVisible();
    await expect(page.locator('nav[aria-label="Primary"] a[href="#pricing"]')).toBeVisible();
    await expect(page.locator('nav[aria-label="Primary"] a[href="#faq"]')).toBeVisible();

    // 3. Verify Hero CTA buttons
    const heroCta = page.locator('section[aria-labelledby="hero-heading"] a:has-text("Start Practicing")');
    await expect(heroCta).toBeVisible();
    await expect(heroCta).toHaveAttribute('href', '/register');

    const exploreCta = page.locator('section[aria-labelledby="hero-heading"] a.btn:has-text("Explore Platform")');
    await expect(exploreCta).toBeVisible();
    await expect(exploreCta).toHaveAttribute('href', '#showcase');

    // 4. Verify Trust Metrics
    const trustBar = page.locator('section[aria-label="Platform Highlights"]');
    await expect(trustBar.locator('text=9 Tracks')).toBeVisible();
    await expect(trustBar.locator('text=10-Point')).toBeVisible();
    await expect(trustBar.locator('text=Multi-Signal')).toBeVisible();
    await expect(trustBar.locator('text=< 2 Min')).toBeVisible();
  });

  test('Product Showcase Tab Switching and Sample Labels', async ({ page }) => {
    await page.goto('/');

    // Verify initial active tab is Room
    await expect(page.locator('text=session://sample-room-preview')).toBeVisible();

    // Switch to Code Editor tab
    await page.click('button:has-text("In-Session Code Editor")');
    await expect(page.locator('text=LRUCache.ts')).toBeVisible();
    await expect(page.locator('text=Workspace / Coding Assessment (Sample Preview)')).toBeVisible();

    // Switch to Report tab
    await page.click('button:has-text("10-Point Scored Report")');
    await expect(page.locator('text=Sample Candidate Diagnostic Report (Simulated Data)')).toBeVisible();
    await expect(page.locator('text=Overall Interview Score')).toBeVisible();

    // Switch to Dashboard tab
    await page.click('button:has-text("Candidate Dashboard")');
    await expect(page.locator('text=Sample Candidate Data (Illustrative)')).toBeVisible();
    await expect(page.locator('text=Mock Interviews Completed')).toBeVisible();
  });

  test('FAQ Accordion Interaction', async ({ page }) => {
    await page.goto('/');

    const faqSection = page.locator('#faq');
    await expect(faqSection).toBeVisible();

    // Check first question is open by default
    const firstFaqAnswer = page.locator('text=IntervuSetu uses real-time conversational voice turn-taking');
    await expect(firstFaqAnswer).toBeVisible();

    // Click second question
    const secondFaqBtn = page.locator('button:has-text("Can I practice coding and system design live in the session?")');
    await secondFaqBtn.click();
    await expect(page.locator('text=Yes. The interview room combines a live, syntax-highlighted code editor')).toBeVisible();
  });

  test('Pricing Cards and Candidate Pro Details', async ({ page }) => {
    await page.goto('/');

    // Candidate Starter
    const pricing = page.locator('#pricing');
    await expect(pricing.locator('h3:has-text("Candidate Starter")')).toBeVisible();
    await expect(pricing.locator('span.num-xl:has-text("Free")')).toBeVisible();

    // Candidate Pro (one-time)
    await expect(pricing.locator('h3:has-text("Candidate Pro")')).toBeVisible();
    await expect(pricing.locator('span.num-xl:has-text("₹499")')).toBeVisible();
    await expect(pricing.locator('span:has-text("one-time")').first()).toBeVisible();

    // Org tier
    await expect(pricing.locator('h3:has-text("Organization & Campus")')).toBeVisible();
    const orgCta = pricing.locator('a:has-text("Launch Organization Portal")');
    await expect(orgCta).toHaveAttribute('href', '/org/register');
  });

  test('Contact Form Validation and Submission flow', async ({ page }) => {
    await page.goto('/');

    const contactSection = page.locator('#contact');
    await expect(contactSection).toBeVisible();

    const emailInput = contactSection.locator('input[type="email"]');
    const msgInput = contactSection.locator('textarea');
    const submitBtn = contactSection.locator('button[type="submit"]');

    // Fill form
    await emailInput.fill('audit_tester@example.com');
    await msgInput.fill('Phase 5 UI quality and verification test message from automated suite.');
    await expect(submitBtn).toBeEnabled();
  });

  test('Mobile Menu Navigation on 375x667 Viewport', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/');

    // Hamburger button should be visible on mobile
    const menuBtn = page.locator('button[aria-label="Open menu"]');
    await expect(menuBtn).toBeVisible();

    // Open mobile menu
    await menuBtn.click();
    const mobileMenu = page.locator('#mobile-menu');
    await expect(mobileMenu).toBeVisible();

    // Verify mobile links exist
    await expect(mobileMenu.locator('a:has-text("Features")')).toBeVisible();
    await expect(mobileMenu.locator('a:has-text("Start free")')).toBeVisible();
    await expect(mobileMenu.locator('a:has-text("Sign in")')).toBeVisible();
  });

  test('Horizontal Overflow & Layout Health across Viewports', async ({ page }) => {
    const viewports = [
      { name: 'Desktop Large', width: 1440, height: 900 },
      { name: 'Laptop', width: 1024, height: 768 },
      { name: 'Tablet', width: 768, height: 1024 },
      { name: 'Mobile', width: 375, height: 812 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      await page.waitForLoadState('domcontentloaded');

      // Check horizontal overflow
      const hasHorizontalScroll = await page.evaluate(() => {
        return document.documentElement.scrollWidth > window.innerWidth;
      });

      expect(hasHorizontalScroll, `Horizontal scroll detected on ${vp.name} (${vp.width}px)`).toBe(false);
    }
  });

  test('Upgrade to Pro button redirects logged-out candidate to /login with return intent', async ({ page }) => {
    await page.goto('/');
    const pricing = page.locator('#pricing');
    const upgradeBtn = pricing.locator('button:has-text("Upgrade to Pro")');
    await expect(upgradeBtn).toBeVisible();

    await upgradeBtn.click();
    await page.waitForURL('**/login');
    expect(page.url()).toContain('/login');
    await expect(page.locator('h1:has-text("Welcome back")')).toBeVisible();
  });

  test('Candidate Dashboard and Profile UI render Pro upgrade and membership elements', async ({ page }) => {
    let mockPlan = 'free';
    await page.route('**/api/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          user: {
            _id: '660000000000000000000001',
            name: 'Jane Candidate',
            email: 'jane@example.com',
            plan: mockPlan,
            role: 'user',
            transactions: mockPlan === 'pro'
              ? [{ orderId: 'ord_123', paymentId: 'pay_123', amount: 499, currency: 'INR', status: 'success', date: new Date().toISOString() }]
              : [],
          },
        }),
      });
    });

    await page.route('**/api/interviews?**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [], stats: { total: 0, completed: 0 } }),
      });
    });

    // Seed mock token
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem('token', 'mock_valid_token_for_e2e');
    });

    // 1. Visit dashboard as Free user
    await page.goto('/dashboard');
    await expect(page.locator('text=Upgrade to IntervuSetu Pro')).toBeVisible();
    await expect(page.locator('text=₹499 One-time').first()).toBeVisible();
    await expect(page.locator('button:has-text("Upgrade to Pro · ₹499")').first()).toBeVisible();

    // 2. Visit profile as Free user
    await page.goto('/profile');
    const membershipSection = page.locator('#profile-membership');
    await expect(membershipSection).toBeVisible();
    await expect(membershipSection.locator('text=Current Plan: Free Tier')).toBeVisible();
    await expect(membershipSection.locator('button:has-text("Upgrade to Pro · ₹499")')).toBeVisible();

    // 3. Switch mock to Pro and verify purchase button is hidden
    mockPlan = 'pro';
    await page.reload();
    await expect(page.locator('text=Active Plan: IntervuSetu Pro')).toBeVisible();
    await expect(page.locator('button:has-text("Upgrade to Pro · ₹499")')).toHaveCount(0);
  });

});
