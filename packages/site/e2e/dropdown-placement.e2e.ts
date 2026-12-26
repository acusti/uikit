import { expect, type Page, test } from '@playwright/test';

// Where a menu opens on a page with styles of its own. It takes a real
// layout to show: the menu is placed with CSS anchor positioning.

// one dropdown for each rule that picks what a menu is placed against, and one
// with another inside its body
const EXAMPLE = `import Dropdown, { Menubar } from '@acusti/dropdown';

export default function Example() {
    return (
        <div style={{ display: 'grid', gap: 20 }}>
            <Dropdown className="plain">
                Fruit
                <ul><li>Apple</li></ul>
            </Dropdown>
            <Dropdown className="labelled field" label="Vegetable">
                Choose one
                <ul><li>Carrot</li></ul>
            </Dropdown>
            <Dropdown className="field" label="Herb">
                Choose one
                <ul><li>Basil</li></ul>
            </Dropdown>
            <Dropdown className="outer field" hasItems={false} label="Filters">
                Edit
                <div style={{ padding: 40 }}>
                    <Dropdown className="inner">
                        Size
                        <ul><li>Small</li></ul>
                    </Dropdown>
                </div>
            </Dropdown>
            <Menubar>
                <Dropdown className="member" label="File">
                    <ul><li>Open</li></ul>
                </Dropdown>
            </Menubar>
        </div>
    );
}
`;

const CASES = [
    { anchor: '> button', dropdown: '.plain', kind: 'its trigger' },
    {
        anchor: '> label > button',
        dropdown: '.labelled',
        kind: 'its trigger, not its label',
    },
    { anchor: '> label', dropdown: '.member', kind: 'its title in a Menubar' },
];

// by element name, and by class
const RESETS = ['button', '.uktdropdown-trigger'];

for (const reset of RESETS) {
    for (const { anchor, dropdown, kind } of CASES) {
        test(`with ${reset} reset, a menu opens against ${kind}`, async ({ page }) => {
            await openExample(page);
            await page.addStyleTag({ content: `${reset} { all: unset; }` });
            await page.locator(`${dropdown} ${anchor}`).click();
            await expectMenuBelow({ anchor, dropdown, page });
        });
    }
}

// as Dropdown’s README has it, on several dropdowns, whose bodies each have to
// find their own label
const OWN_ANCHOR = `
    .field.uktdropdown { anchor-scope: all; }
    .field > .uktdropdown-label { anchor-name: --field; }
    .field > .uktdropdown-body { position-anchor: --field; }
`;

// React puts Dropdown’s styles first in the head, so a page’s own usually come
// after them, unless it gives React a stylesheet to order too
const PLACES = [
    { method: 'append', place: 'after' },
    { method: 'prepend', place: 'before' },
] as const;

for (const { method, place } of PLACES) {
    test(`a page’s styles ${place} Dropdown’s can pick another anchor`, async ({
        page,
    }) => {
        await openExample(page);
        await page.evaluate(
            ([css, insert]) => {
                const style = document.createElement('style');
                style.textContent = css;
                document.head[insert](style);
            },
            [OWN_ANCHOR, method] as const,
        );
        await page.locator('.labelled button').click();
        await expectMenuBelow({ anchor: '> label', dropdown: '.labelled', page });

        // a dropdown in the body of one that does keeps its own trigger
        await page.keyboard.press('Escape');
        await page.locator('.outer > label > button').click();
        await expectMenuBelow({ anchor: '> label', dropdown: '.outer', page });
        await page.locator('.inner > button').click();
        await expectMenuBelow({ anchor: '> button', dropdown: '.inner', page });
    });
}

async function openExample(page: Page) {
    await page.goto('/packages/dropdown/', { waitUntil: 'networkidle' });
    await page.getByRole('button', { exact: true, name: 'Edit code' }).first().click();
    await page.locator('.cm-content[contenteditable="true"]').fill(EXAMPLE);
}

/** whether a dropdown’s menu is open under its anchor, their left edges lined up */
async function expectMenuBelow({
    anchor,
    dropdown,
    page,
}: {
    anchor: string; // a selector, from the dropdown’s root
    dropdown: string;
    page: Page;
}) {
    const menu = page.locator(`${dropdown} > .uktdropdown-body`);
    await expect(menu).toBeVisible();
    const anchorBox = (await page.locator(`${dropdown} ${anchor}`).boundingBox())!;
    const menuBox = (await menu.boundingBox())!;
    expect(menuBox.x).toBeCloseTo(anchorBox.x, 0);
    // give or take the gap the site’s theme leaves
    const gap = menuBox.y - (anchorBox.y + anchorBox.height);
    expect(gap).toBeGreaterThan(-1);
    expect(gap).toBeLessThan(10);
}
