// @vitest-environment happy-dom
import {
    append,
    createState,
    type JsonValue,
    type NodeSpec,
    type PropValue,
    serialize,
    type StageState,
} from '@acusti/uikit-stage';
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { registry } from '../playground/entries.js';
import LivePlayground from './LivePlayground.js';

const cssValueInput = registry.get('CSSValueInput')!;
const dropdown = registry.get('Dropdown')!;
const datePicker = registry.get('DatePicker')!;
const inputText = registry.get('InputText')!;

// the clipboard is the browser’s; what a visitor would paste lands here
let clipboardText = '';
const writeToClipboard = vi.fn<(items: Array<ClipboardItem>) => Promise<void>>();

beforeEach(() => {
    clipboardText = '';
    writeToClipboard.mockImplementation(async ([item]) => {
        clipboardText = await (await item.getType('text/plain')).text();
    });
    vi.stubGlobal(
        'ClipboardItem',
        class {
            readonly #data: Record<string, Promise<Blob>>;
            constructor(data: Record<string, Promise<Blob>>) {
                this.#data = data;
            }
            getType(type: string) {
                return this.#data[type];
            }
        },
    );
    Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { write: writeToClipboard },
    });
    window.history.replaceState(null, '', '/packages/demo/');
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

/** presses “Copy link”, waits for the outcome in its popup, and returns the link */
async function copyLink() {
    pressCopyLink();
    await waitForCopyNotice();
    return clipboardText;
}

/** reports the notice closed, as the browser does when it’s dismissed */
function dismissNotice() {
    const toggle = Object.assign(new Event('toggle'), { newState: 'closed' });
    fireEvent(document.querySelector('.link-notice')!, toggle);
}

function getCode() {
    return document.querySelector('.playground pre')!.textContent;
}

/** the text of “Copy link”’s popup */
function getCopyNotice() {
    return within(screen.getByRole('dialog', { name: 'Copy link' })).getByRole('status')
        .textContent;
}

/** what the page says about the link it opened with */
function getNotice() {
    return document.querySelector('.link-notice-region')!.textContent;
}

function pressCopyLink() {
    const button = screen.getByRole('button', { name: 'Copy link' });
    fireEvent.mouseDown(button);
    fireEvent.mouseUp(button);
    fireEvent.click(button);
}

/** waits long enough for work that should come to nothing */
function settle(milliseconds = 50) {
    return act(() => new Promise((resolve) => setTimeout(resolve, milliseconds)));
}

function waitForCopyNotice() {
    return waitFor(() => expect(getCopyNotice()).not.toBe('Copying the link…'));
}

/** waits for the outcome of opening a link */
function waitForNotice() {
    return waitFor(() => expect(getNotice()).not.toMatch(/^(?:|Opening the link…)$/));
}

/** opens a URL in the page already showing, as clicking a link to it would */
function follow(url: string) {
    act(() => {
        window.history.pushState(null, '', url);
        window.dispatchEvent(new Event('hashchange'));
    });
}

/** a link holding whatever document and log it’s given, as a crafted one could */
async function craftLink(state: StageState) {
    return `#playground=${await serialize(state)}`;
}

function craftNodeLink(node: Omit<NodeSpec, 'id'>) {
    return craftLink(createState({ id: 'crafted', ...node }));
}

function craftPropsLink(type: string, props: Record<string, PropValue>) {
    return craftNodeLink({ props, type });
}

describe('sharing a Playground', () => {
    it('copies a link that opens a new page with the same props', async () => {
        render(<LivePlayground entry={dropdown} />);
        fireEvent.click(screen.getByRole('checkbox', { name: 'Disabled' }));
        fireEvent.click(screen.getByRole('button', { name: 'Remove item 1, Cyan' }));
        const code = getCode();
        const url = await copyLink();
        expect(getCopyNotice()).toMatch(/^Link copied\./);
        expect(url).toMatch(
            /^http:\/\/localhost:\d+\/packages\/demo\/#playground=[\w-]+$/,
        );
        // the address bar has it too, so a reload keeps what was shared
        expect(window.location.href).toBe(url);

        cleanup();
        render(<LivePlayground entry={dropdown} />);
        // the prerendered example first, so the page hydrates without a mismatch
        expect(getCode()).toContain('Cyan');
        await waitFor(() => expect(getCode()).toBe(code));
        expect(screen.getByRole('checkbox', { name: 'Disabled' })).toHaveProperty(
            'checked',
            true,
        );
        expect(getNotice()).toContain('Reset returns to the example');
    });

    it('carries a prop the sharer unset, rather than the example’s value for it', async () => {
        const link = await craftPropsLink('InputText', { placeholder: 'Title' });
        window.history.replaceState(null, '', link);
        render(<LivePlayground entry={inputText} />);
        await waitFor(() => expect(getCode()).toContain('placeholder="Title"'));
        expect(getCode()).not.toContain('Quarterly ink usage');
    });

    it('leaves out a value a link would reject, and names it', async () => {
        render(<LivePlayground entry={inputText} />);
        const field = screen.getByRole('textbox', { name: 'Report title' });
        fireEvent.change(field, { target: { value: 'x'.repeat(501) } });
        fireEvent.blur(field);
        await copyLink();
        expect(getCopyNotice()).toContain(
            'It leaves out Value (must be at most 500 characters)',
        );
        // the sharer’s own page keeps it
        expect(getCode()).toContain('x'.repeat(501));

        cleanup();
        render(<LivePlayground entry={inputText} />);
        await waitFor(() => expect(getNotice()).toContain('Reset returns'));
        expect(getCode()).not.toContain('initialValue');
        expect(getCode()).toContain('discardOnEscape');
    });

    it('offers the link to copy by hand when the browser refuses the clipboard', async () => {
        writeToClipboard.mockRejectedValue(new DOMException('no', 'NotAllowedError'));
        render(<LivePlayground entry={dropdown} />);
        await copyLink();
        expect(getCopyNotice()).toContain('copy it from the field below');
        const field = screen.getByRole<HTMLInputElement>('textbox', {
            name: 'Link to this Playground',
        });
        expect(field.value).toBe(window.location.href);
        expect(field.value).toContain('#playground=');
        // focused with its text selected, so the next Ctrl+C copies it
        expect(document.activeElement).toBe(field);
        expect(field.selectionEnd! - field.selectionStart!).toBe(field.value.length);
    });

    it('closes the link to copy by hand on Escape, back to the button', async () => {
        writeToClipboard.mockRejectedValue(new DOMException('no', 'NotAllowedError'));
        render(<LivePlayground entry={dropdown} />);
        await copyLink();
        fireEvent.keyDown(
            screen.getByRole('textbox', { name: 'Link to this Playground' }),
            { key: 'Escape' },
        );
        expect(screen.queryByRole('dialog', { name: 'Copy link' })).toBeNull();
        expect(document.activeElement).toBe(
            screen.getByRole('button', { name: 'Copy link' }),
        );
    });

    it('copies from the keyboard, once for each time it opens', async () => {
        render(<LivePlayground entry={dropdown} />);
        const button = screen.getByRole('button', { name: 'Copy link' });
        button.focus();
        fireEvent.keyDown(button, { key: 'Enter' });
        await waitForCopyNotice();
        expect(getCopyNotice()).toMatch(/^Link copied/);
        expect(writeToClipboard).toHaveBeenCalledTimes(1);
        fireEvent.keyDown(button, { key: 'Enter' });
        expect(screen.queryByRole('dialog', { name: 'Copy link' })).toBeNull();
        fireEvent.keyDown(button, { key: 'Enter' });
        await waitForCopyNotice();
        expect(writeToClipboard).toHaveBeenCalledTimes(2);
    });

    it('closes on a second press without copying, and copies on a third', async () => {
        render(<LivePlayground entry={dropdown} />);
        await copyLink();
        pressCopyLink();
        await settle();
        expect(screen.queryByRole('dialog', { name: 'Copy link' })).toBeNull();
        expect(writeToClipboard).toHaveBeenCalledTimes(1);
        await copyLink();
        expect(writeToClipboard).toHaveBeenCalledTimes(2);
    });

    it('makes a new link when a refused copy is tried again after an edit', async () => {
        writeToClipboard.mockRejectedValue(new DOMException('no', 'NotAllowedError'));
        render(<LivePlayground entry={dropdown} />);
        await copyLink();
        const getField = () =>
            screen.getByRole<HTMLInputElement>('textbox', {
                name: 'Link to this Playground',
            });
        const first = getField().value;
        fireEvent.keyDown(getField(), { key: 'Escape' });
        fireEvent.click(screen.getByRole('checkbox', { name: 'Disabled' }));
        const button = screen.getByRole('button', { name: 'Copy link' });
        button.focus();
        fireEvent.keyDown(button, { key: 'Enter' });
        await waitForCopyNotice();
        expect(writeToClipboard).toHaveBeenCalledTimes(2);
        expect(getField().value).not.toBe(first);
    });

    it('does nothing for a press let go off the button', async () => {
        render(<LivePlayground entry={dropdown} />);
        fireEvent.mouseDown(screen.getByRole('button', { name: 'Copy link' }));
        fireEvent.mouseUp(document.body);
        await settle();
        expect(writeToClipboard).not.toHaveBeenCalled();
        expect(screen.queryByRole('dialog', { name: 'Copy link' })).toBeNull();
    });

    it('copies on a slow press', async () => {
        render(<LivePlayground entry={dropdown} />);
        const button = screen.getByRole('button', { name: 'Copy link' });
        fireEvent.mouseDown(button);
        // Dropdown takes a press of over a second for a drag through its popup
        await settle(1100);
        fireEvent.mouseUp(button);
        fireEvent.click(button);
        await waitForCopyNotice();
        expect(getCopyNotice()).toMatch(/^Link copied/);
    });

    it('says nothing of a copy whose popup closed before it finished', async () => {
        render(<LivePlayground entry={dropdown} />);
        pressCopyLink();
        pressCopyLink();
        await settle();
        writeToClipboard.mockReturnValue(new Promise(() => undefined));
        pressCopyLink();
        await settle();
        expect(getCopyNotice()).toBe('Copying the link…');
    });

    // a press reaches the button before the field being typed in loses focus
    it('includes an edit that commits as the visitor presses the button', async () => {
        render(<LivePlayground entry={inputText} />);
        const field = screen.getByRole('textbox', { name: 'Report title' });
        field.focus();
        fireEvent.change(field, { target: { value: 'Annual ink usage' } });
        const button = screen.getByRole('button', { name: 'Copy link' });
        fireEvent.mouseDown(button);
        fireEvent.blur(field);
        fireEvent.mouseUp(button);
        fireEvent.click(button);
        await waitForCopyNotice();
        cleanup();
        render(<LivePlayground entry={inputText} />);
        await waitFor(() =>
            expect(getCode()).toContain('initialValue="Annual ink usage"'),
        );
    });

    it('copies a link to the page it was asked on, once the visitor has moved on', async () => {
        render(<LivePlayground entry={dropdown} />);
        pressCopyLink();
        follow('/packages/other/#usage');
        await waitForCopyNotice();
        expect(clipboardText).toContain('/packages/demo/#playground=');
        // and leaves the URL they moved to alone
        expect(window.location.pathname + window.location.hash).toBe(
            '/packages/other/#usage',
        );
    });

    it('offers the link by hand where there’s no clipboard at all', async () => {
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: undefined,
        });
        render(<LivePlayground entry={dropdown} />);
        await copyLink();
        expect(screen.getByRole('textbox', { name: 'Link to this Playground' })).toBe(
            document.activeElement,
        );
    });

    it('drops the notice of a link still opening when the visitor copies another', async () => {
        const link = await craftPropsLink('Dropdown', { label: 'Shared' });
        window.history.replaceState(null, '', link);
        render(<LivePlayground entry={dropdown} />);
        await copyLink();
        expect(getCopyNotice()).toMatch(/^Link copied/);
        expect(getNotice()).toBe('');
        expect(getCode()).toContain('label="Ink"');
    });

    it('makes no link of edited code', async () => {
        render(<LivePlayground entry={dropdown} />);
        fireEvent.click(screen.getByRole('button', { name: 'Edit code' }));
        await screen.findByRole('textbox', { name: 'Dropdown code' });
        const button = screen.getByRole('button', { name: 'Copy link' });
        expect(button).toHaveProperty('disabled', true);
        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
        expect(button).toHaveProperty('disabled', false);
    });

    it('returns to the example on Reset, and takes the link out of the URL', async () => {
        const link = await craftPropsLink('Dropdown', { label: 'Shared' });
        window.history.replaceState(null, '', `/packages/demo/?a=1${link}`);
        render(<LivePlayground entry={dropdown} />);
        await waitFor(() => expect(getCode()).toContain('label="Shared"'));
        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
        expect(getCode()).toContain('label="Ink"');
        expect(getNotice()).toBe('');
        expect(window.location.pathname + window.location.search).toBe(
            '/packages/demo/?a=1',
        );
        expect(window.location.hash).toBe('');
        // and the same link opens again
        follow(link);
        await waitFor(() => expect(getCode()).toContain('label="Shared"'));
    });

    it('keeps the example when Reset comes while a link is opening', async () => {
        const link = await craftPropsLink('Dropdown', { label: 'Shared' });
        window.history.replaceState(null, '', link);
        render(<LivePlayground entry={dropdown} />);
        expect(getNotice()).toBe('Opening the link…');
        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
        await settle();
        expect(getCode()).toContain('label="Ink"');
        expect(getNotice()).toBe('');
    });

    it('leaves the URL alone when Reset comes while a link is being copied', async () => {
        render(<LivePlayground entry={dropdown} />);
        pressCopyLink();
        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
        await settle();
        expect(window.location.hash).toBe('');
        expect(getNotice()).toBe('');
    });

    // DatePicker reads its dates only as it mounts
    it('shows a link’s date in the calendar, not only in the code', async () => {
        const link = await craftPropsLink('DatePicker', {
            defaultDateStart: '2030-06-10',
        });
        window.history.replaceState(null, '', link);
        render(<LivePlayground entry={datePicker} />);
        await waitForNotice();
        const live = screen.getByRole('group', { name: 'DatePicker, live' });
        expect(live.textContent).toContain('June 2030');
    });

    it('opens a link in StrictMode, which runs each effect twice', async () => {
        window.history.replaceState(
            null,
            '',
            await craftPropsLink('Dropdown', { label: 'Shared' }),
        );
        render(<LivePlayground entry={dropdown} />, { wrapper: StrictMode });
        await waitFor(() => expect(getCode()).toContain('label="Shared"'));
    });

    it('leaves another fragment in the URL on Reset', () => {
        window.history.replaceState(null, '', '#usage');
        render(<LivePlayground entry={dropdown} />);
        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
        expect(window.location.hash).toBe('#usage');
    });
});

describe('opening a link in a page already showing', () => {
    it('replaces the props, and the code being edited', async () => {
        render(<LivePlayground entry={dropdown} />);
        follow(await craftPropsLink('Dropdown', { label: 'First' }));
        await waitFor(() => expect(getCode()).toContain('label="First"'));
        fireEvent.click(screen.getByRole('button', { name: 'Edit code' }));
        await screen.findByRole('textbox', { name: 'Dropdown code' });
        follow(await craftPropsLink('Dropdown', { label: 'Second' }));
        await waitFor(() => expect(getCode()).toContain('label="Second"'));
        expect(screen.queryByRole('textbox', { name: 'Dropdown code' })).toBeNull();
    });

    it('keeps the visitor’s changes when Back returns to the link they opened', async () => {
        const link = await craftPropsLink('Dropdown', { label: 'Shared' });
        window.history.replaceState(null, '', link);
        render(<LivePlayground entry={dropdown} />);
        await waitFor(() => expect(getCode()).toContain('label="Shared"'));
        fireEvent.click(screen.getByRole('checkbox', { name: 'Disabled' }));
        follow('#usage');
        follow(link);
        // a macrotask is ample for the link’s own work, which another test awaits
        await settle();
        expect(getCode()).toContain('disabled');
    });

    it('leaves the visitor where they went while a link was opening', async () => {
        const scrollIntoView = vi.spyOn(HTMLElement.prototype, 'scrollIntoView');
        render(<LivePlayground entry={dropdown} />);
        follow(await craftPropsLink('Dropdown', { label: 'Shared' }));
        follow('#usage');
        await waitFor(() => expect(getCode()).toContain('label="Shared"'));
        expect(scrollIntoView).not.toHaveBeenCalled();
        expect(window.history.state).toBeNull();
    });

    it('says what came of the link even if “Opening the link…” was dismissed', async () => {
        render(<LivePlayground entry={dropdown} />);
        follow(await craftPropsLink('Dropdown', { label: 'Shared' }));
        dismissNotice();
        expect(getNotice()).toBe('');
        await waitForNotice();
        expect(getNotice()).toContain('Reset returns');
        dismissNotice();
        expect(getNotice()).toBe('');
        expect(getCode()).toContain('label="Shared"');
    });

    it('says what came of the link when “Opening the link…” goes just as it arrives', async () => {
        render(<LivePlayground entry={dropdown} />);
        follow(await craftPropsLink('Dropdown', { label: 'Shared' }));
        await act(async () => {
            // the result is in by now, but act holds back its render
            await new Promise((resolve) => setTimeout(resolve, 50));
            expect(getNotice()).toBe('Opening the link…');
            dismissNotice();
        });
        expect(getNotice()).toContain('Reset returns');
    });

    it('opens the later of two links when the first takes longer', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        // so many undeclared props that its rejection comes after the second opens
        const props = Object.fromEntries(
            Array.from({ length: 40_000 }, (_, index) => [`prop${index}`, index]),
        );
        const slow = await craftPropsLink('Dropdown', props);
        const fast = await craftPropsLink('Dropdown', { label: 'Second' });
        render(<LivePlayground entry={dropdown} />);
        follow(slow);
        follow(fast);
        await waitFor(() => expect(getCode()).toContain('label="Second"'));
        await settle(400);
        expect(getNotice()).toContain('Reset returns');
    });

    it('returns to the link still showing when Back comes before the next one opens', async () => {
        const first = await craftPropsLink('Dropdown', { label: 'First' });
        const second = await craftPropsLink('Dropdown', { label: 'Second' });
        render(<LivePlayground entry={dropdown} />);
        follow(first);
        await waitFor(() => expect(getCode()).toContain('label="First"'));
        follow(second);
        follow(first);
        await settle();
        expect(getCode()).toContain('label="First"');
    });
});

// the site’s one security boundary: a link someone else wrote
describe('a link that can’t be trusted', () => {
    const REJECTED = {
        // the example is still there, and still works
        code: 'the example',
        isUsable: true,
        notice: expect.stringMatching(/^That link is damaged/) as string,
    };

    /** what a visitor sees once a page opened with the link has settled */
    async function openPage(link: string, entry = dropdown) {
        cleanup();
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        window.history.replaceState(null, '', link);
        render(<LivePlayground entry={entry} />);
        const example = getCode();
        await waitForNotice();
        const code = getCode() === example ? 'the example' : getCode();
        fireEvent.click(screen.getByRole('checkbox', { name: 'Disabled' }));
        return {
            code,
            isUsable: getCode().includes('disabled'),
            notice: getNotice(),
        };
    }

    const valid = { label: 'Shared' };

    it('rejects a link cut short, or with nothing in it', async () => {
        const link = await craftPropsLink('Dropdown', valid);
        expect(await openPage(link.slice(0, -4))).toEqual(REJECTED);
        expect(await openPage('#playground=')).toEqual(REJECTED);
    });

    it('rejects text that isn’t base64url, and bytes that aren’t a document', async () => {
        expect(await openPage('#playground=%F0%9F%99%82')).toEqual(REJECTED);
        expect(await openPage('#playground=bm90IGEgZG9jdW1lbnQ')).toEqual(REJECTED);
    });

    it('rejects another component’s link', async () => {
        expect(
            await openPage(await craftPropsLink('InputText', { placeholder: 'x' })),
        ).toEqual(REJECTED);
        // a name every object inherits is no component either
        expect(await openPage(await craftPropsLink('constructor', {}))).toEqual(REJECTED);
    });

    it.each<[string, Record<string, PropValue>]>([
        [
            'a prop no control declares',
            { ...valid, dangerouslySetInnerHTML: { __html: '<img src=x>' } },
        ],
        ['a value of the wrong type', { ...valid, disabled: 'yes' }],
        ['a string past its limit', { label: 'x'.repeat(81) }],
        [
            'more items than a list takes',
            {
                items: Array.from({ length: 31 }, (_, index) => ({
                    label: `${index}`,
                    value: `${index}`,
                })),
            },
        ],
        [
            'an item with more than a label and a value',
            { items: [{ href: 'https://example.com', label: 'a', value: 'a' }] },
        ],
        // the Stage’s links can carry these, but a Playground never makes one,
        // and “Edit code” would print it as the callback
        [
            'an action on a callback',
            { onSubmitItem: { $action: [{ op: 'remove', target: '$self' }] } },
        ],
        ['an action on a control', { label: { $action: [] } }],
        ['a callback that isn’t an action', { onSubmitItem: 'alert(1)' }],
    ])('rejects %s', async (_, props) => {
        expect(await openPage(await craftPropsLink('Dropdown', props))).toEqual(REJECTED);
    });

    it('rejects a number out of range', async () => {
        expect(
            await openPage(
                await craftPropsLink('CSSValueInput', { step: 1001 }),
                cssValueInput,
            ),
        ).toEqual(REJECTED);
    });

    it('rejects children, whether text or more nodes', async () => {
        expect(
            await openPage(
                await craftNodeLink({
                    children: ['text'],
                    props: valid,
                    type: 'Dropdown',
                }),
            ),
        ).toEqual(REJECTED);
        expect(
            await openPage(
                await craftNodeLink({
                    children: [{ id: 'child', props: valid, type: 'Dropdown' }],
                    props: valid,
                    type: 'Dropdown',
                }),
            ),
        ).toEqual(REJECTED);
    });

    it('rejects a log, even one that leads to a valid document', async () => {
        const state = append(
            createState({ id: 'crafted', props: {}, type: 'Dropdown' }),
            [{ op: 'update', props: valid, target: 'crafted' }],
            { at: 0 },
        );
        expect(await openPage(await craftLink(state))).toEqual(REJECTED);
    });

    it('ignores a fragment that isn’t a link', async () => {
        for (const hash of ['#usage', '#', '#playground', '#playgrounds=abc']) {
            window.history.replaceState(null, '', hash);
            render(<LivePlayground entry={dropdown} />);
            // oxlint-disable-next-line no-await-in-loop -- one page at a time
            await settle(20);
            expect(getNotice(), hash).toBe('');
            expect(getCode(), hash).toContain('label="Ink"');
            cleanup();
        }
    });

    // “Edit code” runs the code generated from the props, so a link’s strings
    // have to stay strings in it
    it('never runs a string from a link, even once its code is edited', async () => {
        const hacked = vi.fn<() => void>();
        vi.stubGlobal('hacked', hacked);
        const strings = [
            '{hacked()}',
            '</li><img onError={hacked()} />',
            '"/>{hacked()}<b a="',
            "'+hacked()+'",
            '"+hacked()+"',
            '\\"+hacked()+\\"',
            "\\'+hacked()+\\'",
            '\n{hacked()}\n',
            '\u2028{hacked()}',
            '`${hacked()}`',
            '*/hacked()/*',
        ];
        const items: JsonValue = strings.flatMap((text) => [
            { label: text, value: text },
            { label: text, value: 'plain' },
        ]);
        for (const [index, text] of strings.entries()) {
            // oxlint-disable-next-line no-await-in-loop -- one page at a time
            const link = await craftPropsLink('Dropdown', {
                items,
                label: text,
                trigger: text,
                // with a picked item, its label is printed as state
                ...(index % 2 === 0 ? { value: text } : {}),
            });
            window.history.replaceState(null, '', link);
            render(<LivePlayground entry={dropdown} />);
            // oxlint-disable-next-line no-await-in-loop
            await waitFor(() => expect(getNotice()).toContain('Reset returns'));
            fireEvent.click(screen.getByRole('button', { name: 'Edit code' }));
            // oxlint-disable-next-line no-await-in-loop
            await screen.findByRole('textbox', { name: 'Dropdown code' });
            const live = screen.getByRole('group', { name: 'Dropdown, live' });
            // it ran, and rendered the strings as text
            // oxlint-disable-next-line no-await-in-loop
            await waitFor(() =>
                expect(within(live).getAllByRole('button').length).toBeGreaterThan(0),
            );
            cleanup();
        }
        expect(hacked).not.toHaveBeenCalled();
    });
});
