// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { registry } from '../playground/entries.js';
import { DEBOUNCE_MS } from './LiveEditor.js';
import type { CompileResult } from './compiler.js';
import LivePlayground from './LivePlayground.js';
// loaded before any test fires an intent, so the Compiled tab’s lookup in it
// settles within a macrotask whichever test runs first
import './precompiled.js';

// the WASM compiler has its own test (compiler.test.ts); this one echoes the
// source it was asked to compile
const compile = vi.hoisted(() =>
    vi.fn<(source: string) => Promise<CompileResult>>((source: string) =>
        Promise.resolve({ code: `// compiled\n${source}`, errors: [], fatal: false }),
    ),
);
const prefetchCompiler = vi.hoisted(() => vi.fn<() => void>());
vi.mock(import('./compiler.js'), () => ({ compile, prefetchCompiler }));

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    // the console spies, even when a test fails before restoring them
    vi.restoreAllMocks();
});

const dropdown = registry.get('Dropdown')!;

// these render the visitor’s code twice over and catch errors on the way,
// which takes longer than the default second when every project runs at once
const SLOW = { timeout: 5000 };

/**
 * Fakes the timers typing waits on, and leaves the clock alone. React can
 * render while they’re faked, and the loop guard needs a clock that moves to
 * stop an endless loop in what it renders.
 */
function fakeTimers() {
    vi.useFakeTimers({ toFake: ['clearTimeout', 'setTimeout'] });
}

async function fork() {
    render(<LivePlayground entry={dropdown} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit code' }));
    return screen.findByRole('textbox', { name: 'Dropdown code' });
}

/** sets the editor’s text as typing would; CodeMirror reads input from its DOM */
async function setCode(code: string) {
    const { EditorView } = await import('@codemirror/view');
    const view = EditorView.findFromDOM(
        document.querySelector<HTMLElement>('.cm-content')!,
    )!;
    view.dispatch({ changes: { from: 0, insert: code, to: view.state.doc.length } });
}

describe('LivePlayground', () => {
    it('renders the spec Playground on the server, without the editor', () => {
        const html = renderToString(<LivePlayground entry={dropdown} />);
        expect(html).toContain('data-mode="spec"');
        expect(html).not.toContain('cm-editor');
    });

    it('forks into the editor, starting from the generated code', async () => {
        const editor = await fork();
        const region = screen.getByRole('region', { name: 'Dropdown' });
        expect(region.dataset.mode).toBe('forked');
        expect(editor.textContent).toContain("import Dropdown from '@acusti/dropdown';");
        expect(
            within(region).getByRole('group', { name: 'Dropdown, live' }).textContent,
        ).toContain('Ink');
        // the props panel is disabled while forked
        expect(screen.getByRole('group', { name: 'Props' })).toHaveProperty(
            'disabled',
            true,
        );
        expect(screen.getByRole('button', { name: 'Edit code' })).toHaveProperty(
            'disabled',
            true,
        );
    });

    it('returns to the spec on Reset', async () => {
        await fork();
        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
        const region = screen.getByRole('region', { name: 'Dropdown' });
        expect(region.dataset.mode).toBe('spec');
        expect(screen.queryByRole('textbox', { name: 'Dropdown code' })).toBeNull();
        expect(region.querySelector('pre')!.textContent).toContain('<Dropdown');
        expect(screen.getByRole('group', { name: 'Props' })).toHaveProperty(
            'disabled',
            false,
        );
    });

    it('marks the Code tab selected and switches to Compiled', async () => {
        await fork();
        const code = screen.getByRole('tab', { name: 'Code' });
        const compiled = screen.getByRole('tab', { name: 'Compiled' });
        expect(code.getAttribute('aria-selected')).toBe('true');
        fireEvent.keyDown(code, { key: 'ArrowRight' });
        expect(compiled.getAttribute('aria-selected')).toBe('true');
        expect(document.activeElement).toBe(compiled);
        const panel = screen.getByRole('tabpanel', { name: 'Compiled' });
        expect(
            await within(panel).findByText('React Compiler left this code as it was.'),
        ).toBeDefined();
        // the editor stays mounted, hidden, so it keeps its text and history
        expect(
            document.querySelector('[role="tabpanel"][hidden] .cm-editor'),
        ).not.toBeNull();
    });

    // the compiler is about 1.5 MB gzipped: a visitor who edits but never
    // opens Compiled, or opens it on code the build compiled, shouldn't
    // download it
    describe.each([
        ['points at', fireEvent.pointerEnter],
        ['focuses', fireEvent.focus],
    ])('when the visitor %s a tab', (_intent, fire) => {
        // the handler looks the source up in precompiled.js, imported above
        const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

        it('prefetches no compiler for Code, or for Compiled on the forked example', async () => {
            prefetchCompiler.mockClear();
            await fork();
            fire(screen.getByRole('tab', { name: 'Code' }));
            fire(screen.getByRole('tab', { name: 'Compiled' }));
            await settle();
            expect(prefetchCompiler).not.toHaveBeenCalled();
        });

        it('prefetches the compiler for Compiled on edited code', async () => {
            prefetchCompiler.mockClear();
            await fork();
            fakeTimers();
            await setCode(
                'export default function Example() {\n    return <p>Hi</p>;\n}\n',
            );
            await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
            vi.useRealTimers();
            // the edit is the editor’s source once its run is on screen
            await screen.findByText('The code runs.');
            fire(screen.getByRole('tab', { name: 'Compiled' }));
            await vi.waitFor(() => expect(prefetchCompiler).toHaveBeenCalledOnce());
        });
    });

    it('compiles the code being edited in the Compiled tab', async () => {
        await fork();
        fakeTimers();
        const source = 'export default function Example() {\n    return <p>Hi</p>;\n}\n';
        await setCode(source);
        await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
        vi.useRealTimers();
        fireEvent.click(screen.getByRole('tab', { name: 'Compiled' }));
        const panel = screen.getByRole('tabpanel', { name: 'Compiled' });
        expect(await within(panel).findByText(/compiled/)).toBeDefined();
        expect(compile).toHaveBeenLastCalledWith(source);
        expect(panel.textContent).toContain('return <p>Hi</p>;');
    });

    it('runs the code once typing has paused for the whole delay', async () => {
        const runs: Array<string> = [];
        // the code calls this as it’s evaluated, so there’s no render to wait for
        vi.stubGlobal('recordRun', (name: string) => runs.push(name));
        await fork();
        fakeTimers();
        await setCode("recordRun('first');\nexport default () => <p>Hello</p>;\n");
        vi.advanceTimersByTime(DEBOUNCE_MS - 1);
        // more typing restarts the wait: the code above never runs
        await setCode("recordRun('second');\nexport default () => <p>Hi</p>;\n");
        vi.advanceTimersByTime(DEBOUNCE_MS - 1);
        expect(runs).toEqual([]);
        vi.advanceTimersByTime(1);
        expect(runs).toEqual(['second']);
        await vi.waitFor(() =>
            expect(
                screen.getByRole('group', { name: 'Dropdown, live' }).textContent,
            ).toBe('Hi'),
        );
    });

    it('shows an error at its line and keeps the last version that worked', async () => {
        await fork();
        fakeTimers();
        await setCode('export default function Example() {\n    return <p>;\n}\n');
        vi.advanceTimersByTime(DEBOUNCE_MS);
        await vi.waitFor(() =>
            expect(screen.getByText(/Syntax error on line 2/)).toBeDefined(),
        );
        // the last version that worked stays up
        expect(
            screen.getByRole('group', { name: 'Dropdown, live' }).textContent,
        ).toContain('Ink');
        expect(
            screen.getByText('The preview shows the last version that worked.'),
        ).toBeDefined();
        expect(document.querySelectorAll('.cm-error-line')).toHaveLength(1);
    });

    /** forks, runs code that renders GOOD, then runs `code` in its place */
    async function runAfterGood(
        code: string,
        good = 'export default function Example() {\n    return <p>GOOD</p>;\n}\n',
    ) {
        await fork();
        fakeTimers();
        await setCode(good);
        await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
        await vi.waitFor(
            () =>
                expect(
                    screen.getByRole('group', { name: 'Dropdown, live' }).textContent,
                ).toBe('GOOD'),
            SLOW,
        );
        // React logs each error it catches
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        await setCode(code);
        await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
        vi.useRealTimers();
    }

    it('keeps the last good version when a render throws', async () => {
        await runAfterGood(
            "export default function Example() {\n    throw new Error('in render');\n}\n",
        );
        expect(
            (await screen.findByText(/Runtime error on line 2/, undefined, SLOW))
                .textContent,
        ).toBeDefined();
        expect(screen.getByRole('group', { name: 'Dropdown, live' }).textContent).toBe(
            'GOOD',
        );
    });

    it('keeps the last good version when an effect throws', async () => {
        await runAfterGood(
            "import { useEffect } from 'react';\nexport default function Example() {\n    useEffect(() => {\n        globalThis.effectRuns = (globalThis.effectRuns ?? 0) + 1;\n        throw new Error('in effect');\n    }, []);\n    return <p>BAD</p>;\n}\n",
        );
        expect(
            await screen.findByText(/Runtime error on line 5/, undefined, SLOW),
        ).toBeDefined();
        await vi.waitFor(
            () =>
                expect(
                    screen.getByRole('group', { name: 'Dropdown, live' }).textContent,
                ).toBe('GOOD'),
            SLOW,
        );
        // the visitor’s effect ran once: the failing run wasn’t mounted again
        expect(Reflect.get(globalThis, 'effectRuns')).toBe(1);
        Reflect.deleteProperty(globalThis, 'effectRuns');
    });

    it('shows an error from an event handler, at its line', async () => {
        await runAfterGood(
            'export default function Example() {\n    return (\n        <button onClick={() => {\n            throw new Error(\'in handler\');\n        }} type="button">Go</button>\n    );\n}\n',
        );
        const preview = screen.getByRole('group', { name: 'Dropdown, live' });
        // React reports a handler’s error to the window
        fireEvent.click(await within(preview).findByRole('button', { name: 'Go' }, SLOW));
        expect(
            await screen.findByText(/Runtime error on line 4/, undefined, SLOW),
        ).toBeDefined();
        expect(document.querySelector('.live-error-message')!.textContent).toBe(
            'Error: in handler',
        );
        // the preview rendered, so it stays
        expect(within(preview).getByRole('button', { name: 'Go' })).toBeDefined();
        expect(
            screen.queryByText('The preview shows the last version that worked.'),
        ).toBeNull();
    });

    // on the real clock: the guard stops the loop once it has run for a second
    it('stops a loop that never ends and keeps the last good version', async () => {
        await runAfterGood(
            'export default function Example() {\n    let n = 0;\n    while (n >= 0) n++;\n    return <p>BAD</p>;\n}\n',
        );
        expect(
            await screen.findByText(/Runtime error on line 3/, undefined, SLOW),
        ).toBeDefined();
        expect(screen.getByRole('group', { name: 'Dropdown, live' }).textContent).toBe(
            'GOOD',
        );
    });

    // the fallback renders in the same pass as the trip, so its loops must
    // still run
    it('keeps showing a last good version that has loops of its own', async () => {
        await runAfterGood(
            'export default function Example() {\n    let n = 0;\n    while (n >= 0) n++;\n    return <p>BAD</p>;\n}\n',
            "export default function Example() {\n    let text = '';\n    for (const c of 'GOOD') text += c;\n    return <p>{text}</p>;\n}\n",
        );
        expect(
            await screen.findByText(/Runtime error on line 3/, undefined, SLOW),
        ).toBeDefined();
        expect(screen.getByRole('group', { name: 'Dropdown, live' }).textContent).toBe(
            'GOOD',
        );
    });

    // React re-renders after reporting the handler’s error, and that render’s
    // own loop has to run
    it('stops a handler’s endless loop in a component whose render loops too', async () => {
        await runAfterGood(
            "export default function Example() {\n    let total = 0;\n    for (let i = 0; i < 5000; i++) total += i;\n    return (\n        <button onClick={() => {\n            for (;;) {}\n        }} type=\"button\">{total > 0 ? 'Go' : 'No'}</button>\n    );\n}\n",
        );
        const preview = screen.getByRole('group', { name: 'Dropdown, live' });
        fireEvent.click(await within(preview).findByRole('button', { name: 'Go' }, SLOW));
        expect(
            await screen.findByText(/Runtime error on line 6/, undefined, SLOW),
        ).toBeDefined();
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(within(preview).getByRole('button', { name: 'Go' })).toBeDefined();
    });

    it('stops a loop that never ends in an event handler, at its line', async () => {
        await runAfterGood(
            'export default function Example() {\n    return (\n        <button onClick={() => {\n            for (;;) {}\n        }} type="button">Go</button>\n    );\n}\n',
        );
        const preview = screen.getByRole('group', { name: 'Dropdown, live' });
        fireEvent.click(await within(preview).findByRole('button', { name: 'Go' }, SLOW));
        expect(
            await screen.findByText(/Runtime error on line 4/, undefined, SLOW),
        ).toBeDefined();
        expect(document.querySelector('.live-error-message')!.textContent).toMatch(
            /^This loop ran for over/,
        );
    });

    it('shows an error from a handler that runs as soon as the run commits', async () => {
        await runAfterGood(
            'export default function Example() {\n    return <p>OK</p>;\n}\n',
        );
        const preview = screen.getByRole('group', { name: 'Dropdown, live' });
        await within(preview).findByText('OK', undefined, SLOW);
        // click the moment the button is inserted: before React’s passive
        // effects, as a timer set in a layout effect would fire
        const observer = new MutationObserver(() => {
            const button = preview.querySelector('button');
            if (button == null) return;
            observer.disconnect();
            fireEvent.click(button);
        });
        observer.observe(preview, { childList: true, subtree: true });
        fakeTimers();
        await setCode(
            'export default function Example() {\n    return (\n        <button onClick={() => {\n            throw new Error(\'early\');\n        }} type="button">Go</button>\n    );\n}\n',
        );
        await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
        vi.useRealTimers();
        expect(
            await screen.findByText(/Runtime error on line 4/, undefined, SLOW),
        ).toBeDefined();
        observer.disconnect();
    });

    it('ignores window errors that no code of its own threw', async () => {
        await runAfterGood(
            'export default function Example() {\n    return <p>OK</p>;\n}\n',
        );
        const preview = screen.getByRole('group', { name: 'Dropdown, live' });
        await within(preview).findByText('OK', undefined, SLOW);
        // from the site, not the visitor’s code (evaluate.test covers a
        // message that names a module)
        window.dispatchEvent(new ErrorEvent('error', { error: new Error('elsewhere') }));
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(screen.queryByText(/Runtime error/)).toBeNull();
    });
});
