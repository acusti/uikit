import { applyOp, assertNodeSpec } from './document.js';
import { defaultGenerateId } from './resolve.js';
import type { Actor, LogEntry, Op, StageDocument, StageState } from './types.js';

export type AppendOptions = {
    /** Who made the change; defaults to `'user'` */
    actor?: Actor;
    /** Time of the change, in milliseconds */
    at: number;
    /**
     * Updates to the same props of the same node by the same actor within this
     * many milliseconds of the previous one merge into its entry (default 1000;
     * 0 turns coalescing off)
     */
    coalesceWindow?: number;
    /** Returns a new entry id; defaults to a random 8-character string */
    generateId?: () => string;
};

export const DEFAULT_COALESCE_WINDOW = 1000;

/**
 * Applies concrete ops to the document at the cursor and records them in the
 * log, dropping any entries after the cursor (the redo tail). Ops appended
 * together form a group that undoes and redoes as one step. Throws a
 * StageError, leaving state untouched, if an op doesn’t fit the document.
 */
export function append(
    state: StageState,
    ops: ReadonlyArray<Op>,
    {
        actor = 'user',
        at,
        coalesceWindow = DEFAULT_COALESCE_WINDOW,
        generateId = defaultGenerateId,
    }: AppendOptions,
): StageState {
    if (!ops.length) return state;

    let { doc } = state;
    const inverses: Array<Op> = [];
    for (const op of ops) {
        const result = applyOp(doc, op);
        doc = result.doc;
        inverses.push(result.inverse);
    }

    const log = state.log.slice(0, state.cursor);
    const last = log.at(-1);
    if (
        ops.length === 1 &&
        last &&
        state.cursor === state.log.length &&
        canCoalesce(last, ops[0], actor, at, coalesceWindow)
    ) {
        // keep the first entry’s inverse, so undo returns to the state before it
        log[log.length - 1] = { ...last, at, op: ops[0] };
        return { cursor: log.length, doc, log };
    }

    const group = ops.length > 1 ? generateId() : undefined;
    ops.forEach((op, index) => {
        const entry: LogEntry = {
            actor,
            at,
            id: generateId(),
            inverse: inverses[index],
            op,
        };
        if (group !== undefined) entry.group = group;
        log.push(entry);
    });
    return { cursor: log.length, doc, log };
}

/**
 * Starts an empty log on doc. Throws a StageError if doc breaks a rule that
 * applyOp enforces (e.g. duplicate or $-prefixed ids, $-prefixed props), so a
 * bad starting document fails here rather than on a later undo or share.
 */
export function createState(doc: StageDocument): StageState {
    assertNodeSpec(doc);
    return { cursor: 0, doc, log: [] };
}

/** Re-applies the next entry (or group of entries) after the cursor */
export function redo(state: StageState): StageState {
    const entry = state.log.at(state.cursor);
    if (!entry) return state;
    let cursor = state.cursor + 1;
    while (entry.group !== undefined && state.log.at(cursor)?.group === entry.group) {
        cursor++;
    }
    return seek(state, cursor);
}

/**
 * Moves the cursor to index (clamped to the log), applying entries’ ops
 * forward or their inverses backward to get there
 */
export function seek(state: StageState, index: number): StageState {
    const target = Math.max(0, Math.min(state.log.length, Math.trunc(index)));
    let { cursor, doc } = state;
    while (cursor < target) {
        doc = applyOp(doc, state.log[cursor].op).doc;
        cursor++;
    }
    while (cursor > target) {
        cursor--;
        doc = applyOp(doc, state.log[cursor].inverse).doc;
    }
    return cursor === state.cursor ? state : { cursor, doc, log: state.log };
}

/** Reverts the entry (or group of entries) before the cursor */
export function undo(state: StageState): StageState {
    if (state.cursor === 0) return state;
    const entry = state.log[state.cursor - 1];
    let cursor = state.cursor - 1;
    while (entry.group !== undefined && state.log.at(cursor - 1)?.group === entry.group) {
        cursor--;
    }
    return seek(state, cursor);
}

// Internals

function canCoalesce(
    last: LogEntry,
    op: Op,
    actor: Actor,
    at: number,
    coalesceWindow: number,
): boolean {
    return (
        last.op.op === 'update' &&
        op.op === 'update' &&
        last.group === undefined &&
        last.actor === actor &&
        last.op.target === op.target &&
        coalesceWindow > 0 &&
        at >= last.at &&
        at - last.at <= coalesceWindow &&
        sameKeys(last.op, op)
    );
}

function keysOf(op: Extract<Op, { op: 'update' }>) {
    return [...new Set([...Object.keys(op.props), ...(op.unset ?? [])])].sort();
}

function sameKeys(a: Extract<Op, { op: 'update' }>, b: Extract<Op, { op: 'update' }>) {
    const keysA = keysOf(a);
    const keysB = keysOf(b);
    return keysA.length === keysB.length && keysA.every((key, i) => key === keysB[i]);
}
