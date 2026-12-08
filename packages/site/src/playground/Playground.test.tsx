// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { registry } from './entries.js';
import Playground from './Playground.js';

afterEach(cleanup);

const dropdown = registry.get('Dropdown')!;
const inputText = registry.get('InputText')!;
const datePicker = registry.get('DatePicker')!;

/** the code view of the one Playground rendered */
function getCode() {
    return document.querySelector('.playground pre')!.textContent;
}

describe('Playground', () => {
    it('renders on the server, code and all', () => {
        for (const entry of registry.values()) {
            const html = renderToString(<Playground entry={entry} />);
            expect(html, entry.type).toContain('class="playground kit-theme"');
            // highlighted in the HTML, so it’s coloured before any script runs
            expect(html, entry.type).toContain(
                `<span class="tok-keyword">from</span> <span class="tok-string">&#x27;${entry.packageName}&#x27;</span>`,
            );
            expect(html, entry.type).toContain(
                '<span class="tok-keyword">export</span> <span class="tok-keyword">default</span> <span class="tok-keyword">function</span> Example()',
            );
            expect(html, entry.type).toContain(
                `&lt;<span class="tok-typeName">${entry.import.localName}</span>`,
            );
        }
    });

    it('updates the code as the props panel changes', () => {
        render(<Playground entry={dropdown} />);
        expect(getCode()).toMatch(/<Dropdown\s+isSearchable\s+label="Ink"/);
        expect(getCode()).not.toContain('openOnHover');
        fireEvent.click(screen.getByRole('checkbox', { name: 'Open on hover' }));
        expect(getCode()).toContain('openOnHover');
        fireEvent.click(screen.getByRole('checkbox', { name: 'Searchable' }));
        expect(getCode()).not.toContain('isSearchable');
    });

    it('edits items through the items control', () => {
        render(<Playground entry={dropdown} />);
        fireEvent.click(screen.getByRole('button', { name: 'Remove item 1, Cyan' }));
        expect(getCode()).not.toContain('Cyan');
        fireEvent.click(screen.getByRole('button', { name: 'Add item' }));
        expect(getCode()).toContain('<li data-ukt-value="item-4">Item 4</li>');
    });

    it('syncs props from a callback and logs its payload', () => {
        render(<Playground entry={inputText} />);
        const field = screen.getByRole('textbox', { name: 'Report title' });
        fireEvent.change(field, { target: { value: 'Annual ink usage' } });
        // synced when the field commits, so discardOnEscape still has a value to restore
        fireEvent.blur(field);
        const region = screen.getByRole('region', { name: 'InputText' });
        expect(region.querySelector('pre')!.textContent).toContain(
            'initialValue="Annual ink usage"',
        );
        const log = within(region).getByRole('log', { name: 'Latest callbacks' });
        expect(log.textContent).toContain('onChangeValue');
        expect(log.textContent).toContain('"value": "Annual ink usage"');
    });

    it('resets to the example', () => {
        render(<Playground entry={dropdown} />);
        fireEvent.click(screen.getByRole('checkbox', { name: 'Disabled' }));
        expect(getCode()).toContain('disabled');
        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
        expect(getCode()).not.toContain('disabled');
        expect(screen.getByRole('checkbox', { name: 'Disabled' })).toHaveProperty(
            'checked',
            false,
        );
    });

    it('leaves a seam for editing code: the button, and a forked mode', () => {
        const onEditCode = vi.fn<(code: string) => void>();
        const { rerender } = render(
            <Playground entry={dropdown} onEditCode={onEditCode} />,
        );
        fireEvent.click(screen.getByRole('button', { name: 'Edit code' }));
        expect(onEditCode).toHaveBeenCalledWith(expect.stringContaining('<Dropdown'));

        rerender(
            <Playground
                entry={dropdown}
                forked={<p>editor</p>}
                mode="forked"
                onEditCode={onEditCode}
            />,
        );
        expect(screen.getByText('editor')).toBeTruthy();
        expect(screen.queryByText(/export default function Example/)).toBeNull();
        expect(screen.getByRole('group', { name: 'Props' })).toHaveProperty(
            'disabled',
            true,
        );
    });

    it('says when the visitor points at or focuses “Edit code”', () => {
        const onEditCodeIntent = vi.fn<() => void>();
        render(
            <Playground
                entry={dropdown}
                onEditCode={() => undefined}
                onEditCodeIntent={onEditCodeIntent}
            />,
        );
        const button = screen.getByRole('button', { name: 'Edit code' });
        fireEvent.pointerEnter(button);
        fireEvent.focus(button);
        expect(onEditCodeIntent).toHaveBeenCalledTimes(2);
    });

    it('renders only declared props from a spec, whatever else it holds', () => {
        const { container } = render(
            <Playground
                entry={dropdown}
                spec={{
                    id: 'shared',
                    props: {
                        className: 'injected',
                        dangerouslySetInnerHTML: { __html: '<b id="injected">x</b>' },
                        label: 'Ink',
                        onClick: { $action: [] },
                        style: { background: 'url(https://example.com/beacon)' },
                    },
                    type: 'Dropdown',
                }}
            />,
        );
        expect(container.querySelector('#injected')).toBeNull();
        expect(container.querySelector('.injected')).toBeNull();
        expect(container.querySelector('.uktdropdown')!.getAttribute('style')).toBeNull();
        expect(getCode()).not.toMatch(/dangerouslySetInnerHTML|className|beacon|onClick/);
        expect(getCode()).toContain('label="Ink"');
    });

    it('remounts the instance for a prop read on mount, and only then', () => {
        render(<Playground entry={datePicker} />);
        const region = screen.getByRole('region', { name: 'DatePicker' });
        const getInstance = () => region.querySelector('.uktdatepicker');
        const first = getInstance();
        fireEvent.click(screen.getByRole('checkbox', { name: 'Two months' }));
        expect(getInstance()).toBe(first);
        // a date picked in the instance syncs its props without a remount
        const day = region.querySelector<HTMLElement>(
            '.playground-instance button[data-date]:not([disabled])',
        )!;
        fireEvent.click(day);
        // data-date is the day as YYYY-MM-DD; onChange reports its local midnight
        const picked = new Date(`${day.dataset.date}T00:00:00`).toISOString();
        expect(getCode()).toContain(`defaultDateStart="${picked}"`);
        expect(getInstance()).toBe(first);
        fireEvent.click(screen.getByRole('checkbox', { name: 'Show end first' }));
        expect(getInstance()).not.toBe(first);
    });

    // a share link’s limits are for what someone else wrote; what the
    // visitor types into their own page applies as is
    it('applies a value past the limits a share link is held to', () => {
        render(<Playground entry={inputText} />);
        const field = screen.getByRole('textbox', { name: 'Report title' });
        fireEvent.change(field, { target: { value: 'x'.repeat(501) } });
        fireEvent.blur(field);
        expect(getCode()).toContain(`initialValue="${'x'.repeat(501)}"`);
    });

    it('keeps the last value its component can take when a callback syncs another', () => {
        // a callback that syncs a value of the wrong type, as a broken
        // syncProps might: the instance keeps rendering
        const broken = {
            ...inputText,
            callbacks: {
                ...inputText.callbacks,
                onBlur: {
                    ...inputText.callbacks.onBlur,
                    syncProps: () => ({ initialValue: 42 }),
                },
            },
        };
        render(<Playground entry={broken} />);
        const field = screen.getByRole('textbox', { name: 'Report title' });
        fireEvent.change(field, { target: { value: 'Annual' } });
        fireEvent.blur(field);
        expect(getCode()).toContain('initialValue="Quarterly ink usage"');
    });

    it('lets Escape discard an edit, as the example’s discardOnEscape promises', () => {
        render(<Playground entry={inputText} />);
        const field = screen.getByRole<HTMLInputElement>('textbox', {
            name: 'Report title',
        });
        fireEvent.doubleClick(field);
        fireEvent.change(field, { target: { value: 'Draft title' } });
        fireEvent.keyDown(field, { key: 'Escape' });
        fireEvent.blur(field);
        expect(field.value).toBe('Quarterly ink usage');
        const region = screen.getByRole('region', { name: 'InputText' });
        expect(region.querySelector('pre')!.textContent).toContain(
            'initialValue="Quarterly ink usage"',
        );
    });

    it('leaves out the callback log for a component with no callbacks', () => {
        render(<Playground entry={{ ...inputText, callbacks: {} }} />);
        expect(screen.queryByRole('heading', { name: 'Callbacks' })).toBeNull();
        expect(screen.getByRole('heading', { name: 'Props' })).toBeDefined();
    });
});
