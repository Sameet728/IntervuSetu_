import { test, expect } from '@playwright/test';

test.describe('Authentication Flows', () => {

  test('Candidate Registration Form and Step Progression', async ({ page }) => {
    await page.goto('/register');
    await expect(page.locator('h1:has-text("Create your account")')).toBeVisible();

    const uniqueEmail = `audit_tester_${Date.now()}@example.com`;

    // Fill form
    await page.fill('input[placeholder="Arjun Sharma"]', 'Audit Candidate');
    await page.fill('input[type="email"]', uniqueEmail);
    await page.fill('#cand-reg-password', 'StrongPass123!');

    // Accept terms
    await page.click('button[role="checkbox"]');

    // Submit
    await page.click('button[type="submit"]:has-text("Create account")');

    // Should transition to Step 2: OTP Verification
    await expect(page.locator('h1:has-text("Check your email")')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=We sent a 6-digit code')).toBeVisible();
  });

  test('Candidate Login Validation (Invalid Credentials)', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('h1:has-text("Welcome back")')).toBeVisible();

    await page.fill('input[type="email"]', 'nonexistent_candidate@example.com');
    await page.fill('input[type="password"]', 'WrongPassword123!');
    await page.click('button[type="submit"]:has-text("Sign in")');

    // Assert error message appears
    await expect(page.locator('text=Invalid email or password').or(page.locator('text=Invalid credentials'))).toBeVisible({ timeout: 6000 });
  });

  test('Organization Login Validation (Invalid Credentials)', async ({ page }) => {
    await page.goto('/org/login');
    await expect(page.locator('text=Sign in to your organization')).toBeVisible();

    await page.fill('input[type="email"]', 'invalidorg@example.com');
    await page.fill('input[type="password"]', 'wrongpassword');
    await page.click('button:has-text("Sign In")');

    // Expect an error toast or message
    await expect(page.locator('text=Invalid credentials')).toBeVisible({ timeout: 6000 });
  });

  test('Organization Registration Page Renders Required Fields', async ({ page }) => {
    await page.goto('/org/register');
    await expect(page.locator('h1:has-text("Register your organization")')).toBeVisible();
    await expect(page.locator('input[placeholder*="Acme Corp"]')).toBeVisible();
    await expect(page.locator('input[type="email"]')).toBeVisible();
    await expect(page.locator('input[type="password"]')).toBeVisible();
  });

});
