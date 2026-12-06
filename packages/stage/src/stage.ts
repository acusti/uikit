import { applyOp } from './document.js';
import { append, createState, redo, seek, undo } from './history.js';
import { defaultGenerateId, resolveAction, resolveOp } from './resolve.js';
import { serialize } from './serialize.js';
import type {
    ActionSpec,
    Actor,
    EventPayload,
    Op,
    OpTemplate,
    StageDocument,
    StageState,
} from './types.js';

export type Stage = {
    /** Resolves op templates (relative to `self`, if given) and appends them as one step */
    dispatch: (
        ops: OpTemplate | ReadonlyArray<OpTemplate>,
        options?: { actor?: Actor; self?: string },
    ) => Array<Op>;
    getState: () => StageState;
    redo: () => void;
    /** Resolves an action fired by the node `self` and appends its ops as one step */
    runAction: (
        action: ActionSpec,
        options: { payload?: EventPayload; self: string },
    ) => Array<Op>;
    seek: (index: number) => void;
    serialize: () => Promise<string>;
    /** Calls listener after every change; returns a function that unsubscribes it */
    subscribe: (listener: () => void) => () => void;
    undo: () => void;
};

export type StageOptions = {
    /** See AppendOptions.coalesceWindow */
    coalesceWindow?: number;
    /** Returns new node and log entry ids */
    generateId?: () => string;
    /** Returns the current time in milliseconds */
    now?: () => number;
};

/**
 * A small store around the pure functions, for use with e.g. React’s
 * useSyncExternalStore. Starts from a document or a deserialized state.
 */
export function createStage(
    initial: StageDocument | StageState,
    { coalesceWindow, generateId = defaultGenerateId, now = Date.now }: StageOptions = {},
): Stage {
    let state = 'log' in initial ? initial : createState(initial);
    const listeners = new Set<() => void>();
    const setState = (next: StageState) => {
        if (next === state) return;
        state = next;
        for (const listener of listeners) listener();
    };
    const commit = (ops: Array<Op>, actor: Actor) => {
        setState(append(state, ops, { actor, at: now(), coalesceWindow, generateId }));
        return ops;
    };

    return {
        dispatch(templates, { actor = 'user', self } = {}) {
            const list: ReadonlyArray<OpTemplate> = Array.isArray(templates)
                ? templates
                : [templates as OpTemplate];
            // resolve each op against the document the previous ones produce
            const ops: Array<Op> = [];
            let preview = state.doc;
            for (const template of list) {
                const op = resolveOp(preview, template, { generateId, self });
                preview = applyOp(preview, op).doc;
                ops.push(op);
            }
            return commit(ops, actor);
        },
        getState: () => state,
        redo: () => setState(redo(state)),
        runAction(action, { payload, self }) {
            return commit(
                resolveAction(state.doc, action, { generateId, payload, self }),
                `node:${self}`,
            );
        },
        seek: (index) => setState(seek(state, index)),
        serialize: () => serialize(state),
        subscribe(listener) {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        undo: () => setState(undo(state)),
    };
}
