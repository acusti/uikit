// @vitest-environment happy-dom
// React never removes a hoisted <style> from document.head, and the tests in
// this file share one document: tests that check sheet-lazy.css before its
// first mount run before the test that mounts it.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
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
    });

    it('expands and collapses a row’s live <style> tag on demand', async () => {
        const user = userEvent.setup();
        render(<StylingDemo />);

        const toggle = screen.getByRole('button', { name: 'Show CSS' });
        expect(toggle.getAttribute('aria-expanded')).toBe('false');
        await user.click(toggle);
        expect(toggle.getAttribute('aria-expanded')).toBe('true');
        expect(toggle.textContent).toBe('Hide CSS');
        expect(document.querySelector('.toolchain-head-code')?.textContent).toContain(
            `<style data-precedence="sheet-demo" data-href="${DEMO_HREF}">`,
        );

        await user.click(toggle);
        expect(toggle.getAttribute('aria-expanded')).toBe('false');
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

    it('mounts the lazy sheet on demand, deduplicates across instances, and keeps it on unmount', async () => {
        const user = userEvent.setup();
        render(<StylingDemo />);

        await user.click(screen.getByRole('button', { name: 'Mount component' }));
        expect(screen.getByText('#1')).toBeTruthy();
        expect(screen.getByText(LAZY_HREF)).toBeTruthy();
        expect(
            document.head.querySelectorAll(`style[data-href="${LAZY_HREF}"]`).length,
        ).toBe(1);
        expect(screen.getByRole('button', { name: 'This demo (2)' })).toBeTruthy();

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

        await user.click(screen.getByRole('button', { name: 'Unmount all' }));
        expect(screen.queryByText('#1')).toBeNull();
        // React retains the hoisted <style> in document.head after unmount
        expect(
            document.head.querySelectorAll(`style[data-href="${LAZY_HREF}"]`).length,
        ).toBe(1);
        expect(document.body.textContent).toContain('0 mounted · 1 <style> in <head>');
    });

    it('renders each RuntimeStyle override under its own href and marks earlier ones retained', async () => {
        const user = userEvent.setup();
        render(<StylingDemo />);

        await user.click(screen.getByRole('button', { name: 'Magenta circle' }));
        const firstWrapper = document.querySelector('[data-sheet-demo-edit]')!;
        const firstHref = firstWrapper.getAttribute('data-sheet-demo-edit')!;
        expect(firstHref).toMatch(/^sheet-demo-edit-/);
        expect(screen.getByText('RuntimeStyle · active')).toBeTruthy();
        expect(
            document.head.querySelector(`style[data-href="${firstHref}"]`)?.textContent,
        ).toBe(
            `[data-sheet-demo][data-sheet-demo-edit="${firstHref}"] { .card-circle { background: var(--magenta); } }`,
        );

        // typing a custom rule (including an explicit [data-sheet-demo] prefix)
        // produces a new href and leaves the earlier <style> retained in <head>
        const field = screen.getByRole<HTMLTextAreaElement>('textbox', {
            name: 'Override with RuntimeStyle',
        });
        await act(async () => {
            fireEvent.change(field, {
                target: { value: '[data-sheet-demo] .card { border-width: 6px; }' },
            });
        });
        const secondWrapper = document.querySelector('[data-sheet-demo-edit]')!;
        const secondHref = secondWrapper.getAttribute('data-sheet-demo-edit')!;
        expect(secondHref).not.toBe(firstHref);
        expect(
            document.head.querySelector(`style[data-href="${secondHref}"]`)?.textContent,
        ).toBe(
            `[data-sheet-demo][data-sheet-demo-edit="${secondHref}"] { .card { border-width: 6px; } }`,
        );
        expect(screen.getByText('RuntimeStyle · active')).toBeTruthy();
        expect(screen.getByText('RuntimeStyle · inactive (kept by React)')).toBeTruthy();

        await user.click(screen.getByRole('button', { name: 'Reset' }));
        expect(document.querySelector('[data-sheet-demo-edit]')).toBeNull();
        expect(field.value).toBe('');
        expect(screen.queryByText('RuntimeStyle · active')).toBeNull();
        expect(
            screen.getAllByText('RuntimeStyle · inactive (kept by React)').length,
        ).toBe(2);
    });

    it('links to how this site is built by the id that demo carries', () => {
        render(<StylingDemo />);
        const link = screen.getByRole('link', { name: 'how this site is built' });
        expect(link.getAttribute('href')).toBe(`/#${SITE_BUILD_ID}`);
    });
});
