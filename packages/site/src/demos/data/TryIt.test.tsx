// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import CSSValuesTryIt from './CSSValuesTryIt.js';
import TextualTryIt from './TextualTryIt.js';
import UniquifyTryIt from './UniquifyTryIt.js';

afterEach(cleanup);

describe('the try-it widgets', () => {
    it('adds a unique name with uniquify, from the button and from Enter', async () => {
        render(<UniquifyTryIt />);
        fireEvent.click(screen.getByRole('button', { name: 'Add' }));
        // Enter in a field submits the form, as the button does
        const user = userEvent.setup();
        await user.click(screen.getByRole('textbox', { name: 'value' }));
        await user.keyboard('{Enter}');
        const items = screen.getByRole('list', { name: 'items' });
        expect(items.textContent).toContain('Untitled 3');
        expect(items.textContent).toContain('Untitled 4, just added');
        expect(screen.getByRole('status').textContent).toBe('Added Untitled 4');
    });

    it('removes a name, announces it and keeps focus in the list', async () => {
        render(<UniquifyTryIt />);
        const user = userEvent.setup();
        const items = screen.getByRole('list', { name: 'items' });
        await user.click(screen.getByRole('button', { name: 'Remove Untitled 2' }));
        expect(items.textContent).not.toContain('Untitled 2');
        expect(screen.getByRole('status').textContent).toBe('Removed Untitled 2');
        // the next item’s button takes focus
        expect(document.activeElement).toBe(
            screen.getByRole('button', { name: 'Remove Poster' }),
        );
        // with Untitled 2 gone, uniquify hands it out again
        await user.click(screen.getByRole('button', { name: 'Add' }));
        expect(items.textContent).toContain('Untitled 2');
    });

    it('moves focus back from the last item, and to the field from no items', async () => {
        render(<UniquifyTryIt />);
        const user = userEvent.setup();
        // the last item’s removal hands focus to the item before it
        await user.click(screen.getByRole('button', { name: 'Remove Poster copy' }));
        expect(document.activeElement).toBe(
            screen.getByRole('button', { name: 'Remove Poster' }),
        );
        for (const item of ['Poster', 'Untitled 2', 'Untitled']) {
            await user.click(screen.getByRole('button', { name: `Remove ${item}` }));
        }
        expect(screen.queryAllByRole('button', { name: /^Remove / })).toHaveLength(0);
        // with none left, the value field takes it
        expect(document.activeElement).toBe(
            screen.getByRole('textbox', { name: 'value' }),
        );
    });

    it('reads an untouched example as each CSS value type', () => {
        render(<CSSValuesTryIt />);
        const group = screen.getByRole('group', {
            name: 'CSS value type (cssValueType)',
        });
        const expected = {
            angle: '"0.25turn"',
            integer: '"12"',
            length: '"1.5px"',
            percent: '"50%"',
            time: '300',
        };
        for (const [type, output] of Object.entries(expected)) {
            const button = within(group).getByRole('button', { name: type });
            fireEvent.click(button);
            expect(button.getAttribute('aria-pressed'), type).toBe('true');
            expect(document.body.textContent, type).toContain(output);
        }
    });

    it('resets the value to each type’s example, even after an edit', () => {
        render(<CSSValuesTryIt />);
        const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'value' });
        fireEvent.change(field, { target: { value: '45' } });
        fireEvent.click(screen.getByRole('button', { name: 'angle' }));
        expect(field.value).toBe('0.25turn');
        // an edit reads as the type picked
        fireEvent.change(field, { target: { value: '45' } });
        expect(document.body.textContent).toContain('"45deg"');
        // and picking the same type again brings its example back
        fireEvent.click(screen.getByRole('button', { name: 'angle' }));
        expect(field.value).toBe('0.25turn');
        expect(document.body.textContent).toContain('"0.25turn"');
    });

    it('lets a call without spaces break before its arguments', () => {
        render(<CSSValuesTryIt />);
        const calls = [...document.querySelectorAll('dt')].map((dt) => dt.innerHTML);
        expect(calls).toContain('getMillisecondsFromCSSValue<wbr>(value)');
    });

    it('writes NaN and Infinity as JavaScript does, not as JSON’s null', () => {
        render(<CSSValuesTryIt />);
        const field = screen.getByRole('textbox', { name: 'value' });
        fireEvent.change(field, { target: { value: 'abc' } });
        expect(document.body.textContent).toContain('getCSSValueAsNumber(value)NaN');
        fireEvent.change(field, { target: { value: '1e999' } });
        expect(document.body.textContent).toContain('getCSSValueAsNumber(value)Infinity');
    });

    it('capitalizes a name and reads one from an email address', () => {
        render(<TextualTryIt />);
        expect(document.body.textContent).toContain('"Franklin Delano Roosevelt"');
        expect(document.body.textContent).toContain('"FDR"');
        expect(document.body.textContent).toContain('"Marianne Brandt Metal"');
    });
});
