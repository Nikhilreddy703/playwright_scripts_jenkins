const { test, expect, open } = require('./helpers');

test.describe('Navigation', () => {
  test.beforeEach(async ({ app }) => open(app, 'navigation'));

  for (const route of ['dashboard', 'projects', 'reports']) {
    test(`NAV-0${['dashboard', 'projects', 'reports'].indexOf(route) + 1} route simulator - ${route}`, async ({ app }) => {
      await app.locator(`#route-${route}`).click();
      await expect(app.locator('#route-display')).toHaveText(`/app/${route}`);
      await expect(app).toHaveURL(new RegExp(`#route/${route}$`));
    });
  }

  test('NAV-04 loading state finishes with data', async ({ app }) => {
    await app.locator('#load-button').click();
    await expect(app.locator('#load-result')).toContainText('Loading');
    await expect(app.locator('#load-result')).toContainText('Project data loaded successfully', { timeout: 10_000 });
  });
});
