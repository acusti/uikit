// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { evaluate } from './evaluate.js';

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

function getError(source: string) {
    const evaluation = evaluate(source);
    if (evaluation.ok) throw new Error('expected an error');
    return evaluation.error;
}

/** what the module’s default export renders */
function renderText(source: string) {
    const evaluation = evaluate(source);
    if (!evaluation.ok) throw new Error(evaluation.error.message);
    return render(<evaluation.Component />).container.textContent;
}

/** a clock that moves a millisecond on each reading, so loops hit the budget fast */
function stubFastClock() {
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (now += 1));
}

/** a clock that moves only as the live code calls work(milliseconds) */
function stubManualClock() {
    const clock = { now: 0, readings: 0 };
    vi.spyOn(performance, 'now').mockImplementation(() => {
        clock.readings += 1;
        return clock.now;
    });
    vi.stubGlobal('work', (milliseconds: number) => {
        clock.now += milliseconds;
    });
    return clock;
}

describe('loops in the live editor’s code', () => {
    // each loop kind, with and without a block, since the guard goes into
    // the body and a body that isn’t a block has to become one
    it.each([
        ['for', 'for (let i = 0; ; i++) {}'],
        ['for, without a block', 'for (;;) count++;'],
        ['while', 'while (true) {}'],
        ['while, with an empty body', 'while (true);'],
        ['do…while', 'do {} while (true);'],
        ['do…while, without a block', 'do count++; while (true);'],
        ['do…while, with a comment before its body', 'do /* … */ count++; while (true);'],
        ['for…of, over an endless iterator', 'for (const item of endless) count++;'],
        [
            'while, with a nested loop that ends',
            'while (true) { for (let i = 0; i < 2; i++) count++; }',
        ],
        [
            'while, that catches what it throws',
            'while (true) { try { count++; } catch {} }',
        ],
        // ?. stays as written (evaluate.ts); compiled, its helper’s loop on
        // line 1 would be the one reported
        ['while, with ?. in its body', 'while (true) { count = endless?.x; }'],
    ])('stops a %s loop that never ends, at its line', (_kind, loop) => {
        stubFastClock();
        expect(
            getError(
                `let count = 0;\nconst endless = { [Symbol.iterator]() { return { next: () => ({ done: false, value: 0 }) }; } };\n${loop}\nexport default () => null;`,
            ),
        ).toEqual({
            kind: 'runtime',
            line: 3,
            message: expect.stringMatching(/^This loop ran for over/),
        });
    });

    it('reports the line of the loop that didn’t end', () => {
        stubFastClock();
        expect(
            getError(
                'let count = 0;\nfor (let i = 0; i < 10; i++) count++;\n\nwhile (count > 0) {\n    count++;\n}\nexport default () => null;',
            ),
        ).toMatchObject({ line: 4 });
    });

    it('stops a loop in a render', () => {
        stubFastClock();
        const evaluation = evaluate(
            'export default function Example() {\n    const items = [];\n    for (let i = 0; i >= 0; i++) items.push(i);\n    return <p>{items.length}</p>;\n}',
        );
        if (!evaluation.ok) throw new Error(evaluation.error.message);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        expect(() => render(<evaluation.Component />)).toThrow(/This loop ran for over/);
    });

    // The guard has to stop a loop however long its turns take, or the tab is
    // frozen for many times the budget. A loop can take 64 turns before the
    // guard sees it has slowed.
    it.each([
        ['slow turns', 'while (true) work(10);', 1100],
        ['very slow turns', 'while (true) work(300);', 1300],
        [
            'fast turns, then slow ones',
            'for (let turn = 0; ; turn++) work(turn < 100_000 ? 0.0001 : 10);',
            1700,
        ],
        [
            'a nested fast loop between slow calls',
            'while (true) { for (let i = 0; i < 500; i++) work(0.0001); work(10); }',
            1700,
        ],
        [
            'a slow loop nested in a fast one',
            'for (let turn = 0; ; turn++) { work(0.0001); if (turn > 1000) while (true) work(10); }',
            1700,
        ],
    ])('stops a loop with %s soon after its second is up', (_kind, loop, latest) => {
        const clock = stubManualClock();
        expect(getError(`${loop}\nexport default () => null;`)).toMatchObject({
            message: expect.stringMatching(/^This loop ran for over/),
        });
        expect(clock.now).toBeGreaterThanOrEqual(1000);
        expect(clock.now).toBeLessThan(latest);
    });

    // one slow call between loops, which end, isn’t the loops’ doing
    it('leaves short loops alone on either side of slow work', () => {
        stubManualClock();
        expect(
            renderText(
                "let text = '';\nfor (const c of 'GO') text += c;\nwork(1500);\nfor (const c of 'OD') text += c;\nexport default () => <p>{text}</p>;",
            ),
        ).toBe('GOOD');
    });

    // reading the clock takes many times as long as a short turn
    it('reads the clock rarely while turns are fast', () => {
        const clock = stubManualClock();
        renderText(
            'for (let i = 0; i < 100_000; i++) work(0.0001);\nexport default () => <p>done</p>;',
        );
        // React reads it too, a few times
        expect(clock.readings).toBeLessThan(100_000 / 50);
    });

    it('leaves a loop that ends to run as many times as it takes', () => {
        // a million turns of real work, on the real clock: well within the budget
        expect(
            renderText(
                'let total = 0;\nfor (let i = 0; i < 1_000_000; i++) total += i % 3;\nexport default () => <p>{total}</p>;',
            ),
        ).toBe('999999');
    });

    it('lets a loop that awaits on each turn run until it ends', async () => {
        stubFastClock();
        const evaluation = evaluate(
            'globalThis.asyncLoop = (async () => {\n    let turns = 0;\n    while (turns < 20_000) {\n        turns++;\n        await null;\n    }\n    return turns;\n})();\nexport default () => null;',
        );
        expect(evaluation.ok).toBe(true);
        expect(await Reflect.get(globalThis, 'asyncLoop')).toBe(20_000);
        Reflect.deleteProperty(globalThis, 'asyncLoop');
    });

    // a settled await resumes in a microtask, before the browser can render
    // or handle input, so this freezes the tab as surely as a plain loop
    it('stops a loop that awaits a settled value and never ends', async () => {
        stubFastClock();
        const evaluation = evaluate(
            'globalThis.asyncLoop = (async () => {\n    while (true) await null;\n})();\nexport default () => null;',
        );
        expect(evaluation.ok).toBe(true);
        await expect(Reflect.get(globalThis, 'asyncLoop')).rejects.toThrow(
            /^This loop ran for over a second/,
        );
        Reflect.deleteProperty(globalThis, 'asyncLoop');
    });

    it('lets a loop that waits on a timer each turn run on', async () => {
        stubFastClock();
        const evaluation = evaluate(
            'globalThis.asyncLoop = (async () => {\n    let turns = 0;\n    while (turns < 20) {\n        turns++;\n        for (let i = 0; i < 10_000; i++);\n        await new Promise((resolve) => setTimeout(resolve, 0));\n    }\n    return turns;\n})();\nexport default () => null;',
        );
        expect(evaluation.ok).toBe(true);
        expect(await Reflect.get(globalThis, 'asyncLoop')).toBe(20);
        Reflect.deleteProperty(globalThis, 'asyncLoop');
    });

    // each version gets a guard of its own, so a trip in the one being
    // edited doesn’t stop the loops of the one the preview falls back to
    it('leaves another module’s loops running after one trips', () => {
        stubFastClock();
        const good = evaluate(
            "let text = '';\nfor (const c of 'GOOD') text += c;\nexport default () => { let shown = ''; for (const c of text) shown += c; return <p>{shown}</p>; };",
        );
        if (!good.ok) throw new Error(good.error.message);
        getError('while (true) {}\nexport default () => null;');
        // in the same synchronous stretch, as React renders a fallback
        expect(render(<good.Component />).container.textContent).toBe('GOOD');
    });

    // behaviour the guard has to keep: what the loops compute, and code that
    // only looks like a loop
    it.each([
        [
            'labelled continue and break',
            'let hits = 0;\nouter: for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) { if (j === 1) continue outer; if (i === 2) break outer; hits++; } }\nconst text = String(hits);',
            '2',
        ],
        [
            'a do…while that runs once',
            'let runs = 0;\ndo runs++; while (false);\nconst text = String(runs);',
            '1',
        ],
        [
            'a for…in',
            "const keys = [];\nfor (const key in { a: 1, b: 2 }) keys.push(key);\nconst text = keys.join('');",
            'ab',
        ],
        [
            'an if whose branch is a loop',
            'let n = 0;\nif (true) while (n < 3) n++; else n = -1;\nconst text = String(n);',
            '3',
        ],
        [
            'loops written in strings, a template, a comment and a regex',
            "// while (true) {}\nconst text = 'for (;;) {}' + `do {} while (${'true'})` + /while (x) {}/.source;",
            'for (;;) {}do {} while (true)while (x) {}',
        ],
    ])('keeps %s working as written', (_name, code, expected) => {
        expect(renderText(`${code}\nexport default () => <p>{text}</p>;`)).toBe(expected);
    });

    it('leaves a loop written as JSX text as text', () => {
        expect(renderText('export default () => <p>while (true) {"{}"}</p>;')).toBe(
            'while (true) {}',
        );
    });
});
