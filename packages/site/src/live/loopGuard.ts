// Stops a loop in the live editor’s code that would never end. The code runs
// on the main thread, so such a loop (often a half-typed one) would freeze
// the tab, and the reload that ends it would lose the visitor’s code.
// guardLoops() puts a call to a guard at the head of every loop body, and
// the guard throws once loops have run for longer than LOOP_BUDGET_MS
// without the browser getting a turn.
import { parser } from '@lezer/javascript';

/** how long loops may run in one go before the guard stops them */
const LOOP_BUDGET_MS = 1000;

/** the parameter the guard is passed to the visitor’s module as */
export const LOOP_GUARD_NAME = '__liveLoopGuard';

// Reading the clock takes many times as long as a short turn, so a loop of
// them reads it less and less often, down to once in MAX_TURNS_PER_CHECK.
// That’s also how many turns can pass unseen when a fast loop turns slow, so
// it’s kept small: turns of 10 ms can overrun the budget by 0.6 s.
const MAX_TURNS_PER_CHECK = 64;

/** the time between two readings past which the next turn reads the clock too */
const SLOW_CHECK_MS = 1;

// The most that the time between two readings counts towards the budget. The
// guard can’t tell a slow turn from slow work between two loops, and one
// such call shouldn’t get a short loop stopped. The cost: a loop whose turns
// each take longer than this is stopped after LOOP_BUDGET_MS / MAX_COUNTED_MS
// of them, however long they are.
const MAX_COUNTED_MS = 250;

export class LoopLimitError extends Error {
    override name = 'LoopLimitError';
}

/**
 * A guard for one evaluated module. Each has its own state, so a trip in
 * the code being edited can’t stop the loops of the last version that
 * worked, which the preview renders in its place.
 *
 * 1. A run is the time until the browser next runs a task. It starts at a
 *    guarded loop’s first turn and ends in a task queued then. A loop that
 *    awaits a settled value resumes in microtasks, which run before the
 *    browser renders or handles input, so its turns add up to one run and
 *    can trip; a loop that waits on a timer or an event starts a new run
 *    on each turn.
 * 2. A trip stops every loop in the module until the call stack empties,
 *    so a loop that catches the error can’t keep the tab frozen, and
 *    React’s synchronous retry of a render fails at once. It clears in a
 *    microtask, because React re-renders after a handler’s error in one,
 *    and that render’s loops should run.
 */
export function createLoopGuard() {
    // when the clock was last read in this run, or null between runs
    let lastCheck: number | null = null;
    let spent = 0;
    let turnsPerCheck = 1;
    let turnsLeft = 1;
    let stopped = false;

    return function loopGuard() {
        if (stopped) throw createError();
        if (lastCheck == null) {
            lastCheck = performance.now();
            spent = 0;
            turnsPerCheck = 1;
            turnsLeft = 1;
            queueTask(() => {
                lastCheck = null;
            });
            return;
        }
        turnsLeft -= 1;
        if (turnsLeft > 0) return;
        const now = performance.now();
        const elapsed = now - lastCheck;
        spent += Math.min(elapsed, MAX_COUNTED_MS);
        if (spent < LOOP_BUDGET_MS) {
            turnsPerCheck =
                elapsed > SLOW_CHECK_MS
                    ? 1
                    : Math.min(turnsPerCheck * 2, MAX_TURNS_PER_CHECK);
            turnsLeft = turnsPerCheck;
            lastCheck = now;
            return;
        }
        stopped = true;
        lastCheck = null;
        queueMicrotask(() => {
            stopped = false;
        });
        throw createError();
    };
}

function createError() {
    return new LoopLimitError(
        'This loop ran for over a second, so it was stopped. Can it ever end?',
    );
}

// a message is a task of its own, which a test’s fake timers leave alone
function queueTask(callback: () => void) {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
        channel.port1.close();
        callback();
    };
    channel.port2.postMessage(null);
}

const LOOP_TYPES = new Set(['DoStatement', 'ForStatement', 'WhileStatement']);
const COMMENT_TYPES = new Set(['BlockComment', 'LineComment']);
const GUARD_CALL = `${LOOP_GUARD_NAME}();`;

/**
 * Puts a guard call at the head of each loop body in `code`, which is
 * JavaScript as sucrase emits it. Nothing it adds is a line break, so every
 * line stays where it was. Code the parser can’t read cleanly comes back as
 * it was, unguarded, rather than risk an insertion in the wrong place.
 */
export function guardLoops(code: string) {
    const tree = parser.parse(code);
    const insertions: Array<{ at: number; text: string }> = [];
    let hasError = false;
    tree.iterate({
        enter(node) {
            if (node.type.isError) hasError = true;
            if (!LOOP_TYPES.has(node.name)) return;
            // for and while end with their body; do’s comes right after its keyword
            const parts: Array<typeof node.node> = [];
            for (
                let child = node.node.firstChild;
                child != null;
                child = child.nextSibling
            ) {
                if (!COMMENT_TYPES.has(child.name)) parts.push(child);
            }
            const body = node.name === 'DoStatement' ? parts[1] : parts.at(-1);
            if (body == null) return;
            if (body.name === 'Block') {
                insertions.push({ at: body.from + 1, text: GUARD_CALL });
            } else {
                // a single statement, or an empty one (`while (x);`)
                insertions.push(
                    { at: body.from, text: `{${GUARD_CALL}` },
                    { at: body.to, text: '}' },
                );
            }
        },
    });
    if (hasError || insertions.length === 0) return code;

    insertions.sort((a, b) => a.at - b.at);
    let result = '';
    let last = 0;
    for (const { at, text } of insertions) {
        result += code.slice(last, at) + text;
        last = at;
    }
    return result + code.slice(last);
}
