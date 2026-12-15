const { test, expect, open, demo } = require('./helpers');

test.describe('Widgets', () => {
  test.beforeEach(async ({ app }) => open(app, 'widgets'));

  test('WID-01 Activity tab content', async ({ app }) => {
    await app.locator('#tab-activity').click();
    await expect(app.locator('#tab-result')).toContainText('Recent activity');
  });

  // DEMO FAILURE #4 - wrong tab content
  test('WID-02 Details tab content [demo-fail]', async ({ app }) => {
    await app.locator('#tab-details').click();
    await expect(app.locator('#tab-result')).toContainText(
      demo('18 tests completed across 4 browsers', '250 tests completed across 12 browsers')
    );
  });

  test('WID-03 Settings tab content', async ({ app }) => {
    await app.locator('#tab-settings').click();
    await expect(app.locator('#tab-result')).toContainText('Retries are enabled for flaky tests');
  });

  test('WID-04 accordion item expands', async ({ app }) => {
    await app.locator('#accordion-trigger-1').click();
    await expect(app.locator('#accordion-trigger-1')).toHaveAttribute('aria-expanded', 'true');
    await expect(app.locator('#widgets')).toContainText('A locator identifies an element.');
  });

  test('WID-05 email notifications toggle flips state', async ({ app }) => {
    const before = await app.locator('#email-state').innerText();
    await app.locator('#toggle-email-notifications').click();
    await expect(app.locator('#email-state')).not.toHaveText(before);
  });

  test('WID-06 country dropdown selection', async ({ app }) => {
    await app.locator('#country').selectOption({ label: 'India' });
    await expect(app.locator('#country')).toHaveValue(/india/i);
  });
});
