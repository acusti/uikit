// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { registry } from '../playground/entries.js';
import LivePlayground from './LivePlayground.js';

// the editor’s chunk failing to load, as offline or after a deploy
vi.mock(import('./LiveEditor.js'), () => {
    throw new Error('Failed to fetch dynamically imported module');
});

afterEach(cleanup);

it('says the editor couldn’t load, rather than throwing', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<LivePlayground entry={registry.get('Dropdown')!} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit code' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
        'The code editor couldn’t load. Reload the page to try again.',
    );
    // the rest of the Playground is still there, Reset and all
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDefined();
    // and the console says why
    expect(consoleError).toHaveBeenCalledWith(expect.any(Error));
    consoleError.mockRestore();
});
