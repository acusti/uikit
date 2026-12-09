import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';

import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

const CLIENT = join(import.meta.dirname, '../dist/client');

type Entry = {
    /** why the finding is accepted */
    reason: string;
    /** the axe rule’s id */
    rule: string;
    /** a selector every element the finding names must match */
    selector: string;
};

type Pending = Entry & {
    /** where the finding reproduces: a path, and the trigger of a popup to open there */
    at: { path: string; popup?: string };
    /** the pull request that fixes it */
    pr: number;
};

// findings axe gets wrong, accepted for good
const FALSE_POSITIVES: ReadonlyArray<Entry> = [
    {
        reason: 'a dropdown’s items are reached with the arrow keys, and each scrolls into view as it becomes active, so the list never needs focus of its own to scroll',
        rule: 'scrollable-region-focusable',
        selector: '.uktdropdown-content',
    },
    {
        reason: 'CodeMirror’s scroller holds its editable content, which Tab reaches, and moving the caret scrolls it; axe doesn’t count a contenteditable as focusable',
        rule: 'scrollable-region-focusable',
        selector: '.cm-scroller:has(> .cm-content[contenteditable="true"])',
    },
];

/**
 * Real findings whose fix is in review, accepted until it merges. Each one’s
 * test at the end of this file fails once the finding stops reproducing, so
 * the fix’s pull request has to delete its entry.
 */
const PENDING: ReadonlyArray<Pending> = [];

const KNOWN: ReadonlyArray<Entry> = [...FALSE_POSITIVES, ...PENDING];

// every prerendered page, by its path, and a path no page has
const PATHS = [
    ...(await readdir(CLIENT, { recursive: true }))
        .filter((file) => file === 'index.html' || file.endsWith('/index.html'))
        .map((file) => `/${file.slice(0, -'index.html'.length)}`)
        .toSorted(),
    '/no-such-page/',
];

const TRIGGERS = 'main [aria-haspopup]:not([aria-haspopup="false"]):visible';

const WIDTHS = [1280, 390];

/** every element axe reports, each with the KNOWN entries that accept it */
async function analyze(page: Page) {
    const { violations } = await new AxeBuilder({ page }).analyze();
    const nodes = violations.flatMap(({ help, id, nodes: found }) =>
        found.map((node) => ({
            candidates: KNOWN.filter((entry) => entry.rule === id),
            help,
            id,
            // an element in an iframe or a shadow root has a target of more
            // than one selector, which document.querySelector can’t resolve
            selector:
                node.target.length === 1 && typeof node.target[0] === 'string'
                    ? node.target[0]
                    : null,
            target: node.target.join(' '),
        })),
    );
    // an element that doesn’t resolve matches no entry, so it’s reported
    const matches = await page.evaluate(
        (lookups) =>
            lookups.map(({ selector, selectors }) => {
                const element =
                    selector == null ? null : document.querySelector(selector);
                return selectors.map((matcher) => element?.matches(matcher) ?? false);
            }),
        nodes.map(({ candidates, selector }) => ({
            selector,
            selectors: candidates.map((entry) => entry.selector),
        })),
    );
    return nodes.map(({ candidates, help, id, target }, index) => ({
        entries: candidates.filter((_, candidate) => matches[index]?.[candidate]),
        help,
        id,
        target,
    }));
}

/** what axe reports that no KNOWN entry accepts, by rule */
async function getViolations(page: Page) {
    const violations = new Map<
        string,
        { help: string; rule: string; targets: Array<string> }
    >();
    for (const { entries, help, id, target } of await analyze(page)) {
        if (entries.length > 0) continue;
        const violation = violations.get(id) ?? { help, rule: id, targets: [] };
        violation.targets.push(target);
        violations.set(id, violation);
    }
    return [...violations.values()];
}

// the role and accessible name Playwright gives an element, e.g. `button "Time zone"`
async function getRoleAndName(locator: Locator) {
    const snapshot = await locator.ariaSnapshot();
    // a snapshot opens with `- role "name"`, then any value or children
    return /^- ([\w-]+(?: "(?:[^"\\]|\\.)*")?)/.exec(snapshot)?.[1] ?? snapshot;
}

async function openPopup(page: Page, trigger: Locator, name: string) {
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    // a text-input trigger has no aria-expanded, but every trigger names its
    // popup
    const popup = page.locator(`[id="${await trigger.getAttribute('aria-controls')}"]`);
    await expect(popup, name).toBeVisible();
    // a menu or a listbox opens with no item active, and the markup that
    // points at the active one is part of what axe has to check
    const kind = await trigger.getAttribute('aria-haspopup');
    if (kind === 'listbox' || kind === 'menu' || kind === 'true') {
        await page.keyboard.press('ArrowDown');
    }
    return popup;
}

for (const width of WIDTHS) {
    test.describe(`at ${width}px`, () => {
        test.use({ viewport: { height: 900, width } });

        for (const path of PATHS) {
            test(`${path} has no violations as it loads`, async ({ page }) => {
                await page.goto(path, { waitUntil: 'networkidle' });
                expect(await getViolations(page)).toEqual([]);
            });

            // a popup’s markup exists only while it’s open, so a pass at load
            // never sees it
            test(`${path} has no violations with each of its popups open`, async ({
                page,
            }) => {
                await page.goto(path, { waitUntil: 'networkidle' });
                const triggers = page.locator(TRIGGERS);
                const count = await triggers.count();
                for (let index = 0; index < count; index++) {
                    const trigger = triggers.nth(index);
                    const name = `the popup of ${await getRoleAndName(trigger)}`;
                    const popup = await openPopup(page, trigger, name);
                    expect(await getViolations(page), name).toEqual([]);
                    await page.keyboard.press('Escape');
                    await expect(popup, name).toBeHidden();
                }
            });

            // the same goes for a live editor, which loads on “Edit code”
            test(`${path} has no violations with each live editor open`, async ({
                page,
            }) => {
                await page.goto(path, { waitUntil: 'networkidle' });
                const main = page.locator('main');
                const buttons = main.getByRole('button', {
                    exact: true,
                    name: 'Edit code',
                });
                const editors = main.getByRole('textbox');
                // the editor and the compiler each load behind a “Loading the
                // …” status
                const loading = main.getByText(/^Loading the /);
                const tabs = main.getByRole('tab');
                const count = await buttons.count();
                for (let index = 0; index < count; index++) {
                    // an open editor disables its button or replaces it, so
                    // each one opens on a fresh page, where the only tabs in
                    // main are its own
                    if (index > 0) await page.goto(path, { waitUntil: 'networkidle' });
                    const name = `editor ${index + 1} of ${count}`;
                    const before = await editors.count();
                    await buttons.nth(index).click();
                    await expect(editors, name).toHaveCount(before + 1);
                    await expect(loading, name).toHaveCount(0);
                    expect(await getViolations(page), name).toEqual([]);
                    const tabCount = await tabs.count();
                    for (let tabIndex = 0; tabIndex < tabCount; tabIndex++) {
                        const tab = tabs.nth(tabIndex);
                        // the selected tab was checked with the editor
                        if ((await tab.getAttribute('aria-selected')) === 'true') {
                            continue;
                        }
                        const tabName = `${name}, ${await getRoleAndName(tab)}`;
                        await tab.click();
                        await expect(tab, tabName).toHaveAttribute(
                            'aria-selected',
                            'true',
                        );
                        await expect(loading, tabName).toHaveCount(0);
                        expect(await getViolations(page), tabName).toEqual([]);
                    }
                }
            });
        }
    });
}

for (const entry of PENDING) {
    const { path, popup } = entry.at;
    const where = popup == null ? path : `${path} with the popup of ${popup} open`;
    test(`${entry.rule} on ${entry.selector} still reproduces on ${where} (#${entry.pr})`, async ({
        page,
    }) => {
        await page.goto(path, { waitUntil: 'networkidle' });
        if (popup != null) {
            const triggers = page.locator(TRIGGERS);
            const count = await triggers.count();
            let trigger = null;
            for (let index = 0; index < count && trigger == null; index++) {
                const candidate = triggers.nth(index);
                if ((await getRoleAndName(candidate)) === popup) trigger = candidate;
            }
            if (trigger == null) throw new Error(`${path} has no popup of ${popup}`);
            await openPopup(page, trigger, popup);
        }
        const findings = await analyze(page);
        expect(
            findings.some(({ entries }) => entries.includes(entry)),
            `once #${entry.pr} fixes this, delete its entry from PENDING`,
        ).toBe(true);
    });
}
