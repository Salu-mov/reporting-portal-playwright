import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from '../../src/fixtures/test';
import { storageStateOf } from '../../src/data/personas';

/** Automated WCAG 2.1 AA checks on the main screens; serious and critical issues fail the build. */
type AxeOptions = ConstructorParameters<typeof AxeBuilder>[0];

const scan = async (page: Page, include?: string) => {
  // @axe-core/playwright pins its own playwright-core types; the runtime Page object is the same.
  const builder = new AxeBuilder({ page } as unknown as AxeOptions).withTags([
    'wcag2a',
    'wcag2aa',
    'wcag21a',
    'wcag21aa',
  ]);
  if (include) builder.include(include);
  const { violations } = await builder.analyze();
  return violations
    .filter((v) => ['serious', 'critical'].includes(v.impact ?? ''))
    .map((v) => `${v.id}: ${v.help} (${v.nodes.length} nodes)`);
};

test.describe('Accessibility @a11y', () => {
  test('sign-in page', async ({ loginPage, page }) => {
    await loginPage.open();
    expect(await scan(page)).toEqual([]);
  });

  test.describe('signed in', () => {
    test.use({ storageState: storageStateOf('analyst') });

    test('report grid', async ({ reportPage, page }) => {
      await reportPage.open();
      expect(await scan(page)).toEqual([]);
    });

    test('schedule dialog', async ({ reportPage, page }) => {
      await reportPage.open();
      await reportPage.openSchedule.click();
      await expect(reportPage.scheduleDialog.root).toBeVisible();
      expect(await scan(page, 'dialog')).toEqual([]);
    });
  });
});
