import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { deleteScenario, setOwnAssessment } from '@teamgym/domain';
import { competitionWorkspace } from '../fixtures/competition-workspace';
import { openWorkspace } from './drive-fixture';
import { expect, test } from './test';

async function openOverview(page: Page) {
  await page.getByRole('link', { name: 'Konkurrenceoverblik', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Konkurrenceoverblik', exact: true })).toBeVisible();
}

for (const width of [390, 1440]) {
  test(`midlertidige scenarier, sortering og detaljer ved ${width} px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 980 });
    const fixture = competitionWorkspace();
    const source = await openWorkspace(page, fixture.workspace);
    await openOverview(page);
    const sort = page.getByLabel('Sortér efter');
    const bane = page.getByRole('combobox', { name: 'Bane', exact: true });
    const trampet = page.getByRole('combobox', { name: 'Trampet', exact: true });
    await expect(bane).toHaveValue(fixture.choices.tumbling);
    await expect(trampet).toHaveValue(fixture.choices.trampet);
    const athleteRows = width === 390 ? page.locator('.competition-mobile-list > details') : page.locator('.competition-table tbody tr');
    await expect(athleteRows.first()).toContainText('Test 2');
    await sort.selectOption('safety');
    await expect(athleteRows.first()).toContainText('Test 1');
    const first = athleteRows.first();
    if (width === 390) {
      const summary = first.locator('summary');
      await summary.focus();
      await summary.press('Enter');
      const detail = first.locator('.competition-athlete-detail');
      await expect(detail.getByText('Syntetisk baneserie', { exact: true }).first()).toBeVisible();
      await expect(detail.getByText('Sikkerhed 2 af 5', { exact: true }).first()).toBeVisible();
      await expect(detail.getByText('Reserve', { exact: true })).toBeVisible();
      await expect(detail.getByText('Spring mangler', { exact: true })).toBeVisible();
      await summary.press('Enter');
      await expect(summary).toBeFocused();
    } else {
      await expect(first.getByRole('cell', { name: 'Ekstra · Sikkerhed 2 af 5' })).toBeVisible();
      const trigger = first.getByRole('button', { name: /Maja Test/ });
      await trigger.click();
      const detail = page.getByRole('dialog', { name: 'Maja Test' });
      await expect(detail.getByText('Sikkerhed 1 af 5', { exact: true })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
    }
    const lineup = page.getByRole('region', { name: 'Omgangenes opstillinger' });
    const url = page.url();
    await page.getByRole('button', { name: 'Se omgange' }).press('Enter');
    await expect(lineup.getByRole('heading', { name: 'Omgange', exact: true })).toBeFocused();
    expect(page.url()).toBe(url);
    await lineup.locator('summary').first().click();
    await expect(lineup.getByText('Gymnasten er flyttet fra holdet', { exact: true })).toBeVisible();
    await lineup.locator('summary').nth(2).click();
    await expect(lineup.getByText('Ubesat ambition', { exact: true })).toBeVisible();
    expect(await page.locator('main').evaluate((main) => main.scrollWidth <= main.clientWidth)).toBe(true);
    const accessibility = await new AxeBuilder({ page }).include('.competition-page').analyze();
    expect(accessibility.violations).toEqual([]);
    await page.evaluate(() => {
      document.querySelector('main')?.scrollTo({ top: 0, behavior: 'instant' });
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
    await page.screenshot({ path: testInfo.outputPath(`konkurrence-${width}.png`) });

    await bane.selectOption({ label: 'Bane B' });
    await expect(trampet).toHaveValue(fixture.choices.trampet);
    await expect(lineup.getByText('Bane B', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Uændret', exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Springplan', exact: true }).click();
    await expect(page.getByRole('tab', { name: 'Bane A', exact: true })).toHaveAttribute('aria-selected', 'true');
    await openOverview(page);
    await expect(bane).toHaveValue(fixture.workspace.plans[0]!.tumbling[1]!.id);
    expect(source.puts).toBe(0);
    expect(source.failures).toEqual([]);
  });
}

test('gemmer flere konkurrencer, låser én og bevarer historikken efter kildeskift', async ({ page }) => {
  const fixture = competitionWorkspace();
  const source = await openWorkspace(page, fixture.workspace);
  await openOverview(page);
  const competition = page.getByRole('combobox', { name: 'Konkurrence', exact: true });
  async function create(name: string, date = '') {
    await page.getByRole('button', { name: 'Gem som konkurrence', exact: true }).click();
    const form = page.getByRole('dialog', { name: 'Gem som konkurrence' });
    await form.getByLabel('Konkurrencenavn').fill(name);
    if (date) await form.getByLabel('Dato (valgfri)').fill(date);
    await form.getByRole('button', { name: 'Opret konkurrence' }).click();
    await expect(form).toHaveCount(0);
  }
  await create('Syntetisk mesterskab', '2026-11-05');
  const first = await competition.inputValue();
  await competition.selectOption('');
  await page.getByRole('combobox', { name: 'Trampet', exact: true }).selectOption({ label: 'Trampet B' });
  await create('Syntetisk opvisning');
  const second = await competition.inputValue();
  expect(second).not.toBe(first);
  await competition.selectOption(first);
  await page.getByRole('button', { name: 'Fastlås konkurrence' }).click();
  const preview = page.getByRole('dialog', { name: 'Forhåndsvisning af fastlåsning' });
  await expect(preview.getByRole('table', { name: 'Gymnaster og omgange' })).toBeVisible();
  await expect(preview.getByRole('button', { name: 'Bekræft fastlåsning' })).toBeInViewport();
  const ambitionRound = preview.locator('.competition-rounds summary').nth(2);
  await ambitionRound.click();
  await expect(preview.getByText('Ubesat ambition', { exact: true })).toBeVisible();
  await preview.getByRole('button', { name: 'Annuller', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Redigér konkurrence' })).toBeVisible();
  await page.getByRole('button', { name: 'Fastlås konkurrence' }).click();
  await preview.getByRole('button', { name: 'Bekræft fastlåsning' }).click();
  await expect(page.getByRole('heading', { name: /Historisk holdliste/ })).toBeVisible();
  expect(source.puts).toBe(0);
  await page.getByRole('button', { name: 'Lokale ændringer', exact: false }).click();
  await expect(page.getByRole('button', { name: 'Gemt', exact: true })).toBeVisible();
  const history = source.workspace.plans[0]!.competitions.find((item) => item.id === first);
  expect(history?.status).toBe('locked');

  let newPlan = setOwnAssessment(source.workspace, fixture.low, { stability: 5, assessedAt: '2026-11-06', note: '' });
  newPlan = deleteScenario(newPlan, fixture.planId, 'tumbling', fixture.choices.tumbling);
  source.external(newPlan);
  await page.reload();
  await openOverview(page);
  await competition.selectOption(first);
  await expect(page.getByRole('heading', { name: /Historisk holdliste/ })).toBeVisible();
  const historical = page.getByRole('table', { name: 'Gymnaster og omgange' });
  await expect(historical.getByRole('cell', { name: 'Ekstra · Sikkerhed 2 af 5' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Redigér konkurrence' })).toHaveCount(0);
  expect(source.workspace.plans[0]!.competitions.find((item) => item.id === first)).toEqual(history);
  await competition.selectOption(second);
  await expect(page.getByText('Scenarie mangler. Tallene dækker kun de omgange, der kan vises.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fastlås konkurrence' })).toBeDisabled();
  await expect(page.getByRole('region', { name: 'Omgangenes opstillinger' }).getByText('Trampet B', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Redigér konkurrence' }).click();
  const edit = page.getByRole('dialog', { name: 'Redigér konkurrence' });
  const savedBane = edit.getByRole('combobox', { name: 'Bane', exact: true });
  await expect(savedBane).toHaveValue(fixture.choices.tumbling);
  await savedBane.selectOption({ label: 'Bane B' });
  await edit.getByRole('button', { name: 'Gem ændringer' }).click();
  await expect(page.getByRole('button', { name: 'Fastlås konkurrence' })).toBeEnabled();
  expect(source.failures).toEqual([]);
});

test('læseadgang giver adgang til begge konkurrencetilstande og detaljerne', async ({ page }) => {
  const example = readFileSync(new URL('../../examples/konkurrencer-v8.json', import.meta.url), 'utf8');
  const source = await openWorkspace(page, example, false);
  await openOverview(page);
  const picker = page.getByRole('combobox', { name: 'Konkurrence', exact: true });
  await picker.selectOption({ label: 'Syntetisk opvisning · Planlagt' });
  await expect(page.getByRole('heading', { name: /^Gymnaster/ })).toBeVisible();
  await picker.selectOption(source.workspace.plans[0]!.competitions[0]!.id);
  await expect(page.getByRole('heading', { name: /^Historisk holdliste/ })).toBeVisible();
  await page.getByRole('button', { name: /Maja Test Test 1/ }).click();
  await expect(page.getByRole('dialog', { name: 'Maja Test' }).getByText('Sikkerhed 2 af 5').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /Gem som konkurrence|Redigér konkurrence|Fastlås konkurrence/ })).toHaveCount(0);
  expect(source.puts).toBe(0);
  expect(source.failures).toEqual([]);
});
