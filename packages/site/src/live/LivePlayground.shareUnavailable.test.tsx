// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { registry } from '../playground/entries.js';
import LivePlayground from './LivePlayground.js';

// the link code’s chunk failing to load, as offline or after a deploy
vi.mock(import('../playground/shareLink.js'), () => {
    throw new Error('Failed to fetch dynamically imported module');
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

it('says a link couldn’t be opened or made, and why in the console', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    window.history.replaceState(null, '', '#playground=abc');
    render(<LivePlayground entry={registry.get('Dropdown')!} />);
    const notice = screen.getByRole('status');
    await waitFor(() =>
        expect(notice.textContent).toBe(
            'The link couldn’t be opened. Reload the page to try again.',
        ),
    );
    expect(consoleError).toHaveBeenCalledWith(expect.any(Error));

    const button = screen.getByRole('button', { name: 'Copy link' });
    button.focus();
    fireEvent.keyDown(button, { key: 'Enter' });
    const popup = screen.getByRole('dialog', { name: 'Copy link' });
    await waitFor(() =>
        expect(popup.textContent).toBe(
            'The link couldn’t be made. Try again, or reload the page, which loses your changes.',
        ),
    );
    // the Playground still works
    fireEvent.click(screen.getByRole('checkbox', { name: 'Disabled' }));
    expect(screen.getByRole('checkbox', { name: 'Disabled' })).toHaveProperty(
        'checked',
        true,
    );
});
