const { test, expect, open, demo } = require('./helpers');

test.describe('Shop & checkout', () => {
  test.beforeEach(async ({ app }) => open(app, 'shop'));

  test('SHOP-01 catalog shows 8 products', async ({ app }) => {
    await expect(app.locator('#product-result-count')).toContainText('8 products');
    await expect(app.locator('#product-grid article')).toHaveCount(8);
  });

  test('SHOP-02 search narrows the catalog', async ({ app }) => {
    await app.locator('#product-search').fill('lamp');
    await expect(app.locator('#product-grid article')).toHaveCount(1);
    await expect(app.locator('#product-card-lamp')).toBeVisible();
  });

  test('SHOP-03 category filter - Electronics', async ({ app }) => {
    await app.locator('#category-filter').selectOption({ label: 'Electronics' });
    await expect(app.locator('#product-grid article')).toHaveCount(3);
  });

  test('SHOP-04 sort by price low to high', async ({ app }) => {
    await app.locator('#product-sort').selectOption({ label: 'Price: low to high' });
    await expect(app.locator('#product-grid h3').first()).toHaveText('Dot Grid Notebook');
  });

  test('SHOP-05 add to cart updates count and subtotal', async ({ app }) => {
    await app.locator('#add-mug').click();
    await expect(app.locator('#cart-count')).toHaveText('1');
    await expect(app.locator('#cart-subtotal')).toHaveText('$19.25');
  });

  // DEMO FAILURE #5 - wrong shipping expectation
  test('SHOP-06 small orders pay shipping [demo-fail]', async ({ app }) => {
    await app.locator('#add-mug').click();
    await expect(app.locator('#shipping-cost')).toHaveText(demo('$4.99', 'Free'));
  });

  test('SHOP-07 increasing quantity doubles the subtotal', async ({ app }) => {
    await app.locator('#add-mug').click();
    await app.getByRole('button', { name: 'Increase Ceramic Travel Mug quantity' }).click();
    await expect(app.locator('#cart-subtotal')).toHaveText('$38.50');
  });

  test('SHOP-08 checkout with cash on delivery completes the order', async ({ app }) => {
    await app.locator('#add-headphones').click();
    await app.locator('#begin-checkout').click();
    await app.locator('#address-name').fill('Test User');
    await app.locator('#address-email').fill('test@example.com');
    await app.locator('#address-line').fill('12 Test Street');
    await app.locator('#address-city').fill('Hyderabad');
    await app.locator('#address-postal').fill('500001');
    await app.locator('#field-input-radio-payment-method-cod-2').check();
    await app.locator('#place-order').click();
    await expect(app.locator('#order-success')).toContainText('Your mock order is confirmed', { timeout: 10_000 });
  });
});
