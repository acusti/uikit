// @vitest-environment happy-dom
// React never removes a hoisted <style> from document.head, and the tests in
// this file share one document: tests that check sheet-lazy.css before its
// first mount run before the test that mounts it.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { SITE_BUILD_ID } from '../ids.js';
import StylingDemo from './StylingDemo.js';

const DEMO_HREF = 'src/demos/toolchain/sheet-demo.css';
const LAZY_HREF = 'src/demos/toolchain/sheet-lazy.css';

afterEach(() => {
    cleanup();
});

describe('the styling demo', () => {
    it('inspects the demo’s hoisted sheet in document.head without mounting the lazy one', () => {
        render(<StylingDemo />);
        expect(screen.getByText(DEMO_HREF)).toBeTruthy();
        expect(screen.queryByText(LAZY_HREF)).toBeNull();
        expect(screen.getByRole('group', { name: 'Override presets' })).toBeTruthy();
        expect(screen.getByRole('group', { name: 'Inspector scope' })).toBeTruthy();
        expect(
            screen
                .getByRole('button', { name: 'This demo (1)' })
                .getAttribute('aria-pressed'),
        ).toBe('true');
        expect(
            document.head.querySelector(`style[data-href="${DEMO_HREF}"]`),
        ).not.toBeNull();
        expect(document.head.querySelector(`style[data-href="${LAZY_HREF}"]`)).toBeNull();
        // CSS stays collapsed until the user expands a row
        expect(document.querySelector('.toolchain-head-code')).toBeNull();
        // dev mode copy acknowledges ?sheet stays inline for HMR
        expect(document.body.textContent).toContain(
            'In dev, ?sheet stays inline for HMR',
        );
    });

    it('expands and collapses a row’s live <style> tag with accessible names', async () => {
        const user = userEvent.setup();
        render(<StylingDemo />);

        const showButton = screen.getByRole('button', {
            name: `Show CSS for ${DEMO_HREF}`,
        });
        expect(showButton.getAttribute('aria-expanded')).toBe('false');
        await user.click(showButton);

        const hideButton = screen.getByRole('button', {
            name: `Hide CSS for ${DEMO_HREF}`,
        });
        expect(hideButton.getAttribute('aria-expanded')).toBe('true');
        const codePane = screen.getByLabelText(`CSS for ${DEMO_HREF}`);
        expect(codePane.textContent).toContain(
            `<style data-precedence="sheet-demo" data-href="${DEMO_HREF}">`,
        );

        await user.click(hideButton);
        expect(
            screen
                .getByRole('button', { name: `Show CSS for ${DEMO_HREF}` })
                .getAttribute('aria-expanded'),
        ).toBe('false');
        expect(document.querySelector('.toolchain-head-code')).toBeNull();
    });

    it('switches the document.head inspector between this demo and the whole page', async () => {
        const user = userEvent.setup();
        render(<StylingDemo />);

        const wholePage = screen.getByRole('button', { name: /^Whole page \(/ });
        await user.click(wholePage);
        expect(wholePage.getAttribute('aria-pressed')).toBe('true');
        expect(screen.getByText('src/demos/toolchain/toolchain.css')).toBeTruthy();
    });

    it('mounts the lazy sheet on demand, deduplicates across instances, and preserves focus on unmount', async () => {
        const user = userEvent.setup();
        render(<StylingDemo />);

        const unmountAll = screen.getByRole('button', { name: 'Unmount all' });
        expect(unmountAll.hasAttribute('disabled')).toBe(true);

        const mountButton = screen.getByRole('button', { name: 'Mount component' });
        await user.click(mountButton);
        expect(screen.getByText('#1')).toBeTruthy();
        expect(screen.getByText(LAZY_HREF)).toBeTruthy();
        expect(
            document.head.querySelectorAll(`style[data-href="${LAZY_HREF}"]`).length,
        ).toBe(1);
        expect(screen.getByRole('button', { name: 'This demo (2)' })).toBeTruthy();
        expect(unmountAll.hasAttribute('disabled')).toBe(false);

        const addAnother = screen.getByRole('button', { name: 'Mount another' });
        await user.click(addAnother);
        expect(screen.getByText('#2')).toBeTruthy();
        expect(
            document.head.querySelectorAll(`style[data-href="${LAZY_HREF}"]`).length,
        ).toBe(1);
        expect(document.body.textContent).toContain('2 mounted · 1 <style> in <head>');

        // capped at 4 instances so the stage stays bounded
        await user.click(addAnother);
        await user.click(addAnother);
        expect(screen.getByText('#4')).toBeTruthy();
        expect(addAnother.hasAttribute('disabled')).toBe(true);

        await user.click(unmountAll);
        expect(screen.queryByText('#1')).toBeNull();
        expect(unmountAll.hasAttribute('disabled')).toBe(true);
        // focus returns to Mount component instead of dropping to document.body
        expect(document.activeElement).toBe(
            screen.getByRole('button', { name: 'Mount component' }),
        );
        // React retains the hoisted <style> in document.head after unmount
        expect(
            document.head.querySelectorAll(`style[data-href="${LAZY_HREF}"]`).length,
        ).toBe(1);
        expect(document.body.textContent).toContain('0 mounted · 1 <style> in <head>');
    });

    it('applies presets immediately, toggles them off on repeat click, and returns focus on Reset', async () => {
        const user = userEvent.setup();
        render(<StylingDemo />);

        const magenta = screen.getByRole('button', { name: 'Magenta circle' });
        const reset = screen.getByRole('button', { name: 'Reset' });
        const field = screen.getByRole<HTMLTextAreaElement>('textbox', {
            name: 'Override with RuntimeStyle',
        });
        expect(reset.hasAttribute('disabled')).toBe(true);

        await user.click(magenta);
        expect(magenta.getAttribute('aria-pressed')).toBe('true');
        const firstHref = document
            .querySelector('[data-sheet-demo-edit]')!
            .getAttribute('data-sheet-demo-edit')!;
        expect(firstHref).toMatch(/^sheet-demo-edit-/);
        expect(screen.getByText('RuntimeStyle · active')).toBeTruthy();
        expect(
            document.head.querySelector(`style[data-href="${firstHref}"]`)?.textContent,
        ).toBe(
            `[data-sheet-demo][data-sheet-demo-edit="${firstHref}"] { .card-circle { background: var(--magenta); } }`,
        );

        // clicking an already-pressed preset toggles it off
        await user.click(magenta);
        expect(magenta.getAttribute('aria-pressed')).toBe('false');
        expect(document.querySelector('[data-sheet-demo-edit]')).toBeNull();
        expect(field.value).toBe('');

        // Reset clears an active preset and returns focus to the CSS input
        await user.click(screen.getByRole('button', { name: 'Yellow card' }));
        expect(reset.hasAttribute('disabled')).toBe(false);
        await user.click(reset);
        expect(document.querySelector('[data-sheet-demo-edit]')).toBeNull();
        expect(field.value).toBe('');
        expect(reset.hasAttribute('disabled')).toBe(true);
        expect(document.activeElement).toBe(field);
    });

    it('hoists typed CSS only on Apply and handles [data-sheet-demo] and empty inputs safely', async () => {
        const user = userEvent.setup();
        render(<StylingDemo />);

        const field = screen.getByRole<HTMLTextAreaElement>('textbox', {
            name: 'Override with RuntimeStyle',
        });
        const apply = screen.getByRole('button', { name: 'Apply' });
        const editStyleCount = () =>
            document.head.querySelectorAll('style[data-href^="sheet-demo-edit-"]').length;
        const before = editStyleCount();

        // whitespace or bare [data-sheet-demo] never enables Apply or hoists an empty sheet
        await user.type(field, '   [[data-sheet-demo]   ');
        expect(apply.hasAttribute('disabled')).toBe(true);
        expect(editStyleCount()).toBe(before);

        // typing a full rule character-by-character hoists nothing until Apply is clicked
        await user.clear(field);
        await user.type(field, '[[data-sheet-demo] {{ background: var(--yellow); }');
        expect(editStyleCount()).toBe(before);
        expect(apply.hasAttribute('disabled')).toBe(false);

        await user.click(apply);
        expect(editStyleCount()).toBe(before + 1);
        const rootEditHref = document
            .querySelector('[data-sheet-demo-edit]')!
            .getAttribute('data-sheet-demo-edit')!;
        // [data-sheet-demo] becomes & for valid CSS Nesting (not invalid `{ { ... } }`)
        expect(
            document.head.querySelector(`style[data-href="${rootEditHref}"]`)
                ?.textContent,
        ).toBe(
            `[data-sheet-demo][data-sheet-demo-edit="${rootEditHref}"] { & { background: var(--yellow); } }`,
        );

        // a second edit hoists a new href and marks the earlier one inactive
        await user.clear(field);
        await user.type(field, '[[data-sheet-demo] .card {{ border-width: 6px; }');
        await user.click(apply);
        expect(editStyleCount()).toBe(before + 2);
        const secondHref = document
            .querySelector('[data-sheet-demo-edit]')!
            .getAttribute('data-sheet-demo-edit')!;
        expect(secondHref).not.toBe(rootEditHref);
        expect(
            document.head.querySelector(`style[data-href="${secondHref}"]`)?.textContent,
        ).toBe(
            `[data-sheet-demo][data-sheet-demo-edit="${secondHref}"] { & .card { border-width: 6px; } }`,
        );
        const rootRow = screen.getByText(rootEditHref).closest('li')!;
        const secondRow = screen.getByText(secondHref).closest('li')!;
        expect(
            within(rootRow).getByText('RuntimeStyle · inactive (kept by React)'),
        ).toBeTruthy();
        expect(within(secondRow).getByText('RuntimeStyle · active')).toBeTruthy();
    });

    it('links to how this site is built by the id that demo carries', () => {
        render(<StylingDemo />);
        const link = screen.getByRole('link', { name: 'how this site is built' });
        expect(link.getAttribute('href')).toBe(`/#${SITE_BUILD_ID}`);
    });
});
