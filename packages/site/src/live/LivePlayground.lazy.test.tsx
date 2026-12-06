// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { registry } from '../playground/entries.js';
import type * as LiveEditorModule from './LiveEditor.js';
import LivePlayground from './LivePlayground.js';

// counts the editor chunk’s loads, without CodeMirror
const loaded = vi.hoisted(() => vi.fn<() => void>());
vi.mock(import('./LiveEditor.js'), () => {
    loaded();
    return {
        DEBOUNCE_MS: 300,
        default: () => <p>editor</p>,
    } as unknown as typeof LiveEditorModule;
});

afterEach(cleanup);

it('loads the editor only once the visitor points at “Edit code”', async () => {
    render(<LivePlayground entry={registry.get('Dropdown')!} />);
    // no idle prefetch: a reader who never edits never downloads it
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(loaded).not.toHaveBeenCalled();
    fireEvent.pointerEnter(screen.getByRole('button', { name: 'Edit code' }));
    await vi.waitFor(() => expect(loaded).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole('button', { name: 'Edit code' }));
    expect(await screen.findByText('editor')).toBeDefined();
    expect(loaded).toHaveBeenCalledOnce();
});
