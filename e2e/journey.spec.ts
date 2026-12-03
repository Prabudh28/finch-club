import { expect, test } from '@playwright/test';

test('guest joins at table 12 and a server redeems the welcome starter once', async ({ page }) => {
  await page.goto('/guest/?t=gf-t12');
  await expect(page.getByText('Table 12')).toBeVisible();
  await expect(page.getByRole('button', { name: /Crispy chilli chicken bites/ })).toBeVisible();

  // The menu is never blocked: search and allergen filter work before joining.
  await page.getByPlaceholder(/Ask the menu/).fill('chicken gluten free');
  await expect(page.getByRole('button', { name: /Grilled chicken salad/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Chicken, leek and ham pie/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear search' }).click();

  // Join: email, one-time code, name and unticked consent boxes.
  await page.getByRole('button', { name: /Join the Finch Club/ }).click();
  await page.getByLabel('Email address').fill('mary@example.com');
  await page.getByRole('button', { name: 'Send me a code' }).click();
  await page.getByLabel('6-digit code').fill('123456');
  await page.getByRole('button', { name: 'Confirm' }).click();
  await page.getByLabel('First name').fill('Mary');
  await expect(page.getByRole('checkbox', { name: /Email me offers/ })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: /Text me offers/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Join and get my starter' }).click();

  const codeText = (await page.locator('p.font-mono').first().textContent())!.trim();
  expect(codeText).toMatch(/^[A-Z2-9]{4} [A-Z2-9]{4}$/);

  // Staff screen on the same device (shared demo storage): check, then redeem.
  await page.goto('/admin/');
  await page.getByLabel('Reward code').fill(codeText);
  await page.getByRole('button', { name: 'Check code' }).click();
  await expect(page.getByText('For Mary')).toBeVisible();
  await expect(page.getByText('Welcome starter')).toBeVisible();
  await page.getByRole('button', { name: 'Redeem now' }).click();
  await expect(page.getByText('Redeemed: Welcome starter')).toBeVisible();

  // The same code cannot be used twice.
  await page.getByRole('button', { name: 'Next guest' }).click();
  await page.getByLabel('Reward code').fill(codeText);
  await page.getByRole('button', { name: 'Check code' }).click();
  await expect(page.getByText('This reward has already been used.')).toBeVisible();

  // Back in the guest app, points show and the reward is marked used.
  await page.goto('/guest/');
  await page.getByRole('button', { name: 'My rewards' }).click();
  await expect(page.getByText('10', { exact: true })).toBeVisible();
  await expect(page.getByText('Used')).toBeVisible();
});

test('table QR sheet links each card to its table', async ({ page }) => {
  await page.goto('/admin/');
  await page.getByLabel('Screen').selectOption('tables'); // mobile layout uses a menu
  await expect(page.getByRole('img', { name: 'QR code for table T12' })).toBeVisible();
  await expect(page.getByText('Table 24')).toBeVisible();
});

test('journeys queue messages through the guard rails, and a toggle turns one off', async ({
  page,
}) => {
  await page.goto('/admin/');
  await page.getByLabel('Screen').selectOption('journeys');
  await expect(page.getByText('7 days before their birthday')).toBeVisible();
  await page.getByRole('button', { name: 'Run now' }).click();
  await expect(page.getByRole('status')).toContainText('held back by the guard rails');
  await expect(page.getByText(/Happy almost-birthday, Ann\./)).toBeVisible();
  await expect(page.getByText(/Held back: No marketing consent/)).toBeVisible();

  const winBack = page.getByRole('switch', { name: 'Win-back on' });
  await winBack.click();
  await expect(winBack).toHaveAttribute('aria-checked', 'false');

  // A reward link in a message opens the guest's rewards.
  await page.goto('/guest/?r=1');
  await expect(page.getByRole('dialog', { name: 'My rewards' })).toBeVisible();
});
