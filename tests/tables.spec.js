const { test, expect, open, demo } = require('./helpers');

test.describe('Tables', () => {
  test.beforeEach(async ({ app }) => open(app, 'tables'));

  // DEMO FAILURE #3 - wrong row count
  test('TBL-01 project table lists all projects [demo-fail]', async ({ app }) => {
    await expect(app.locator('#rows tr')).toHaveCount(demo(6, 10));
  });

  test('TBL-02 counter shows total projects', async ({ app }) => {
    await expect(app.locator('#table-count')).toContainText('Showing 6 of 6 projects');
  });

  test('TBL-03 search filters the rows', async ({ app }) => {
    await app.locator('#search').fill('Atlas');
    await expect(app.locator('#rows tr')).toHaveCount(1);
    await expect(app.locator('#rows')).toContainText('Atlas Dashboard');
  });

  test('TBL-04 search with no match shows empty message', async ({ app }) => {
    await app.locator('#search').fill('zzz-no-match');
    await expect(app.locator('#table-count')).toContainText('Showing 0 of 6 projects');
    await expect(app.locator('#tables')).toContainText('No projects match your search.');
  });

  test('TBL-05 clicking sort twice reverses the order', async ({ app }) => {
    const names = () => app.locator('#rows tr td:first-child').allInnerTexts();
    await app.locator('#sort-name').click();
    const first = await names();
    await app.locator('#sort-name').click();
    const second = await names();
    expect(second).toEqual([...first].reverse());
  });

  test('TBL-06 row action selects the project', async ({ app }) => {
    await app.locator('#row-action-1').click();
    await expect(app.locator('#toasts')).toContainText('selected');
  });
});
