import { expect, test } from '@playwright/test';

test.describe('WIRD Gemini Smart Assistant UX', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'المتابعة كزائر دون تسجيل حساب' }).click();
    await page.goto('/#/advisor');
  });

  test('renders pure Gemini thinking workspace without legacy static tabs', async ({ page }) => {
    await expect(page.getByTestId('gemini-advisor-workspace')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'مساعد وِرد الذكي' })).toBeVisible();

    // Legacy static tabs must no longer clutter the page
    await expect(page.getByRole('button', { name: 'منهجيات الحفظ المعتمدة' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'قواعد ضبط المتشابهات' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'حاسبة التخطيط القرآني' })).toHaveCount(0);

    const balancedBtn = page.getByRole('button', { name: 'متوازن' });
    const deepBtn = page.getByRole('button', { name: 'تفكير عميق' });
    await expect(balancedBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(deepBtn).toHaveAttribute('aria-pressed', 'false');

    await deepBtn.click();
    await expect(deepBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(balancedBtn).toHaveAttribute('aria-pressed', 'false');

    const contextToggle = page.getByRole('button', { name: 'بيانات حفظي' });
    await expect(contextToggle).toHaveAttribute('aria-pressed', 'true');
    await contextToggle.click();
    await expect(contextToggle).toHaveAttribute('aria-pressed', 'false');
  });

  test('starter prompts, thinking toggles, and composer controls are accessible on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    await expect(page.getByRole('button', { name: 'متوازن' })).toHaveCSS('min-height', '44px');
    await expect(page.getByRole('button', { name: 'تفكير عميق' })).toHaveCSS('min-height', '44px');
    await expect(page.getByRole('button', { name: 'بيانات حفظي' })).toHaveCSS('min-height', '44px');
    await expect(page.getByRole('button', { name: /تحليل أدائي الأسبوعي/ })).toHaveCSS('min-height', '44px');
    await expect(page.getByRole('textbox', { name: 'رسالتك إلى المساعد الذكي' })).toHaveCSS('min-height', '44px');
    await expect(page.getByRole('button', { name: 'إرسال الرسالة' })).toHaveCSS('min-height', '44px');

    const overflowX = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflowX).toBeLessThanOrEqual(1);
  });
});
