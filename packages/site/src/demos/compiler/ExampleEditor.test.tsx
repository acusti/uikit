// @vitest-environment happy-dom
// The compiler demo in edit mode, with the compiler’s WASM worker stood in
// for: “Edit code” loads the editor, an edit compiles once typing pauses, and
// the note under the panes follows the result.
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EditorView } from '@codemirror/view';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { CompileResult } from '../../live/compiler.js';
import CompilerExamples from './CompilerExamples.js';
import { compilerExamples } from './examples.js';

const compile = vi.fn<(source: string) => Promise<CompileResult>>(async (source) => {
    if (source.includes('broken')) return { code: '', errors: [], fatal: true };
    if (source.includes('offline'))
        return { failedToStart: 'TypeError: Failed to fetch' };
    if (source.includes('retry')) return new Promise<CompileResult>(() => undefined);
    return source.includes('useRef')
        ? { code: source, errors: [], fatal: false }
        : {
              code: 'import { c as _c } from "react/compiler-runtime";\nconst $ = _c(3);',
              errors: [],
              fatal: false,
          };
});

const prefetchCompiler = vi.fn<() => void>();

vi.mock('../../live/compiler.js', () => ({
    compile: (source: string) => compile(source),
    prefetchCompiler: () => prefetchCompiler(),
}));

/** replaces the editor’s text, as typing would */
function setCode(code: string) {
    const view = EditorView.findFromDOM(
        document.querySelector<HTMLElement>('.cm-content')!,
    )!;
    view.dispatch({ changes: { from: 0, insert: code, to: view.state.doc.length } });
}

afterEach(() => {
    vi.useRealTimers();
    cleanup();
    compile.mockClear();
    prefetchCompiler.mockClear();
});

describe('the compiler demo, edited', () => {
    it('compiles an edit and says what the compiler made of it', async () => {
        const user = userEvent.setup();
        render(<CompilerExamples />);
        await user.click(
            screen.getByRole('button', { name: 'A rule-breaking component' }),
        );
        await user.click(screen.getByRole('button', { name: 'Edit code' }));
        const skipped = compilerExamples.at(-1)!;
        const editor = await screen.findByRole('textbox', {
            name: `${skipped.title}, as written`,
        });
        expect(screen.getByRole('region', { name: 'Compiled as you edit' })).toBeTruthy();
        // it starts from the build’s output, with nothing to load
        expect(screen.queryByText('Loading the compiler…')).toBeNull();
        // Tab indents, so the editor says how to leave it
        const hint = document.getElementById(editor.getAttribute('aria-describedby')!);
        expect(hint?.textContent).toBe('Esc then Tab leaves the editor');
        expect(compile).toHaveBeenCalledWith(skipped.source);
        // the example as written needs no compiler download, an edit does
        expect(prefetchCompiler).not.toHaveBeenCalled();

        // an edit compiles only once typing pauses for 300ms
        vi.useFakeTimers();
        act(() => setCode('export default () => <p />;'));
        expect(prefetchCompiler).toHaveBeenCalled();
        await act(() => vi.advanceTimersByTimeAsync(299));
        expect(compile).not.toHaveBeenCalledWith('export default () => <p />;');
        await act(() => vi.advanceTimersByTimeAsync(1));
        expect(compile).toHaveBeenLastCalledWith('export default () => <p />;');
        vi.useRealTimers();
        expect(
            await screen.findByText('gives it a cache of 3 slots', { exact: false }),
        ).toBeTruthy();

        // an edit that doesn’t compile leaves the last code that did in view
        act(() => setCode('broken ('));
        expect(
            await screen.findByText(
                'This edit doesn’t compile. Here is the last code that did.',
            ),
        ).toBeTruthy();
        expect(
            screen.getByRole('region', { name: 'Compiled as you edit' }).textContent,
        ).toContain('_c(3)');

        // the example already open keeps the edit
        await user.click(
            screen.getByRole('button', { name: 'A rule-breaking component' }),
        );
        expect(
            screen.getByRole('textbox', { name: `${skipped.title}, as written` })
                .textContent,
        ).toBe('broken (');

        await user.click(screen.getByRole('button', { name: 'Reset' }));
        expect(
            screen.getByRole('region', { name: 'Compiled at build time' }),
        ).toBeTruthy();
        expect(screen.queryByRole('textbox')).toBeNull();
    });

    it('says it’s compiling while a retry after a failure is under way', async () => {
        const user = userEvent.setup();
        render(<CompilerExamples />);
        await user.click(screen.getByRole('button', { name: 'Edit code' }));
        await screen.findByRole('textbox', {
            name: `${compilerExamples[0].title}, as written`,
        });
        act(() => setCode('offline'));
        expect(await screen.findByText(/couldn’t load/)).toBeTruthy();
        // the visitor edits again, as the message asks, and the compile hangs
        act(() => setCode('retry'));
        expect(await screen.findByText('Compiling your edit…')).toBeTruthy();
        expect(screen.queryByText(/couldn’t load/)).toBeNull();
    });
});
