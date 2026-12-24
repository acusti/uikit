import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

// What only a browser can show of a Playground’s share links: the clipboard,
// scrolling, the prerendered page hydrating before its link applies, and
// what a link’s values make the browser fetch. src/live has the rest.

const DROPDOWN = '/packages/dropdown/';

function getPlayground(page: Page, name = 'Dropdown') {
    return page.getByRole('region', { exact: true, name });
}

/** what the page says about the link it opened with, over its top */
function getOpenNotice(page: Page) {
    return page.locator('.link-notice');
}

/** the popup under “Copy link”, which says what came of it */
function getCopyPopup(page: Page) {
    return page.getByRole('dialog', { name: 'Copy link' });
}

/** whether the Playground’s header is on screen, clear of the rail */
async function expectInView(page: Page, name?: string) {
    const button = getPlayground(page, name).getByRole('button', { name: 'Copy link' });
    await expect(button).toBeInViewport({ ratio: 1 });
}

/** a link to a Playground with these props, unchecked, as anyone could write one */
async function craftLink(path: string, type: string, props: Record<string, unknown>) {
    const doc = { id: 'crafted', props, type };
    const json = JSON.stringify({ cursor: 0, doc, log: [], v: 1 });
    const stream = new Blob([json])
        .stream()
        .pipeThrough(new CompressionStream('deflate-raw'));
    const bytes = await new Response(stream).arrayBuffer();
    return `${path}#playground=${Buffer.from(bytes).toString('base64url')}`;
}

for (const width of [1280, 390]) {
    test.describe(`at ${width}px`, () => {
        test.use({
            permissions: ['clipboard-read', 'clipboard-write'],
            viewport: { height: 900, width },
        });

        test('a copied link opens the same props in a new page', async ({
            context,
            page,
        }) => {
            await page.goto(DROPDOWN, { waitUntil: 'networkidle' });
            const playground = getPlayground(page);
            await playground.getByRole('checkbox', { name: 'Disabled' }).check();
            const button = playground.getByRole('button', { name: 'Copy link' });
            await button.scrollIntoViewIfNeeded();
            const scrollY = await page.evaluate(() => window.scrollY);
            const before = await playground.boundingBox();
            await button.click();
            await expect(getCopyPopup(page)).toContainText('Link copied.');
            // the confirmation covers the page rather than moving it
            expect(await playground.boundingBox()).toEqual(before);
            // putting the link in the address bar leaves the page where it was
            expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
            const url = await page.evaluate(() => navigator.clipboard.readText());
            expect(url).toBe(page.url());
            expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

            const opened = await context.newPage();
            const errors: Array<string> = [];
            opened.on('pageerror', (error) => errors.push(error.message));
            opened.on('console', (message) => {
                if (message.type() === 'error') errors.push(message.text());
            });
            await opened.goto(url);
            const copy = getPlayground(opened);
            await expect(getOpenNotice(opened)).toContainText('the link’s props');
            await expect(copy.getByRole('checkbox', { name: 'Disabled' })).toBeChecked();
            await expectInView(opened);
            // a hydration mismatch would be one
            expect(errors.filter((text) => !text.includes('ERR_'))).toEqual([]);

            await copy.getByRole('button', { name: 'Reset' }).click();
            await expect(
                copy.getByRole('checkbox', { name: 'Disabled' }),
            ).not.toBeChecked();
            expect(new URL(opened.url()).hash).toBe('');
            await expectInView(opened);
        });

        test('a refused clipboard leaves the link to copy by hand', async ({ page }) => {
            await page.addInitScript(() => {
                navigator.clipboard.write = () =>
                    Promise.reject(new DOMException('refused', 'NotAllowedError'));
            });
            await page.goto(DROPDOWN, { waitUntil: 'networkidle' });
            await getPlayground(page).getByRole('button', { name: 'Copy link' }).click();
            const field = page.getByRole('textbox', { name: 'Link to this Playground' });
            await expect(field).toBeFocused();
            await page.keyboard.press('ControlOrMeta+c');
            expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
                page.url(),
            );
            expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
        });

        test('a damaged link shows the example, and says so where it’s seen', async ({
            page,
        }) => {
            await page.goto(`${DROPDOWN}#playground=bm90IGEgbGluaw`);
            await expect(getOpenNotice(page)).toContainText('damaged');
            await expectInView(page);
            await expect(
                getPlayground(page).getByRole('textbox', { exact: true, name: 'Label' }),
            ).toHaveValue('Ink');
            expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
        });
    });
}

test('a link opens in a page already showing, and from another page', async ({
    page,
}) => {
    await page.goto('/packages/input-text/', { waitUntil: 'networkidle' });
    const link = await craftLink(DROPDOWN, 'Dropdown', { label: 'Shared' });
    // a client navigation, as a link on the site would make
    await page.evaluate((href) => {
        const anchor = document.createElement('a');
        anchor.href = href;
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
    }, link);
    const label = getPlayground(page).getByRole('textbox', {
        exact: true,
        name: 'Label',
    });
    await expect(label).toHaveValue('Shared');
    await expectInView(page);

    const second = await craftLink('', 'Dropdown', { label: 'Second' });
    await page.evaluate((hash) => {
        window.scrollTo(0, 0);
        window.location.hash = hash;
    }, second);
    await expect(label).toHaveValue('Second');
    await expectInView(page);
});

test('what the page says about an opened link moves nothing, and goes at a click or Escape', async ({
    page,
}) => {
    const link = await craftLink(DROPDOWN, 'Dropdown', { label: 'Shared' });
    const label = getPlayground(page).getByRole('textbox', {
        exact: true,
        name: 'Label',
    });
    const dismissals: ReadonlyArray<[string, () => Promise<void>]> = [
        ['a click on nothing in particular', () => page.mouse.click(1000, 5)],
        ['a click on the notice', () => getOpenNotice(page).click()],
        ['Escape', () => page.keyboard.press('Escape')],
        // which also does what the click is for
        ['a click on a control', () => label.click()],
    ];
    for (const [name, dismiss] of dismissals) {
        await page.goto('about:blank');
        await page.goto(link, { waitUntil: 'networkidle' });
        await expect(getOpenNotice(page), name).toContainText('the link’s props');
        await expectInView(page);
        const before = await getPlayground(page).boundingBox();
        await dismiss();
        await expect(getOpenNotice(page), name).toHaveCount(0);
        expect(await getPlayground(page).boundingBox(), name).toEqual(before);
    }
    await expect(label).toBeFocused();
});

// the browser restores the scroll position, which opening the link must keep
test('reload and Back return to where the visitor was, not to the Playground', async ({
    context,
    page,
}) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    // where the content they were reading is on screen
    const getTop = () =>
        page
            .getByRole('heading', { name: 'Works with' })
            .evaluate((heading) => heading.getBoundingClientRect().top);
    await page.goto(DROPDOWN, { waitUntil: 'networkidle' });
    await getPlayground(page).getByRole('button', { name: 'Copy link' }).click();
    await expect(getCopyPopup(page)).toContainText('Link copied.');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const top = await getTop();

    await page.reload();
    await expect(getOpenNotice(page)).toContainText('the link’s props');
    await expect.poll(getTop).toBeCloseTo(top, -1);

    // a client navigation, so Back is one too
    await page.locator('main a[href="/packages/input-text/"]').first().click();
    await expect(getPlayground(page, 'InputText')).toBeVisible();
    await page.goBack();
    await expect(getOpenNotice(page)).toContainText('the link’s props');
    await expect.poll(getTop).toBeCloseTo(top, -1);
});

// `value` is free text that fills the trigger, so it reaches the page’s CSS
test('a link’s values load nothing from another server', async ({ page }) => {
    const requests: Array<string> = [];
    page.on('request', (request) => {
        if (request.url().includes('beacon')) requests.push(request.url());
    });
    const url = 'https://beacon.example/x.png';
    for (const value of [`url(${url})`, `red url(${url})`, `image-set("${url}" 1x)`]) {
        for (const isSearchable of [false, true]) {
            const link = await craftLink(DROPDOWN, 'Dropdown', {
                isSearchable,
                items: [{ label: `<img src="${url}">`, value }],
                trigger: 'Pick',
                value,
            });
            // a full load, not a change of fragment
            await page.goto('about:blank');
            await page.goto(link, { waitUntil: 'networkidle' });
            await expect(getOpenNotice(page)).toContainText('the link’s props');
            await page.waitForLoadState('networkidle');
        }
    }
    expect(requests).toEqual([]);
});
