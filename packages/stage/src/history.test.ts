import { describe, expect, it } from 'vitest';

import { findNode, StageError } from './document.js';
import { append, createState, redo, seek, undo } from './history.js';
import type { Op, StageDocument, StageState } from './types.js';

const counter = (prefix = 'e') => {
    let count = 0;
    return () => `${prefix}${++count}`;
};

const createDoc = (): StageDocument => ({
    children: [
        { id: 'a', props: { size: 1 }, type: 'Box' },
        { id: 'b', props: {}, type: 'Box' },
    ],
    id: 'root',
    props: {},
    type: 'Stage',
});

const insert = (id: string): Op => ({
    node: { id, props: {}, type: 'Box' },
    op: 'insert',
    parent: 'root',
});

const sizeOf = (state: StageState) => findNode(state.doc, 'a')!.node.props.size;

describe('createState', () => {
    it('rejects a document that applyOp would reject', () => {
        const node = (id: string, props = {}) => ({ id, props, type: 'Box' });
        const invalid = [
            { ...createDoc(), children: [node('a', { $x: 1 })] },
            { ...createDoc(), children: [node('$a')] },
            { ...createDoc(), children: [node('a'), node('a')] },
        ];
        for (const doc of invalid) {
            expect(() => createState(doc)).toThrow(StageError);
        }
    });
});

describe('event log', () => {
    it('appends entries with id, time, actor, op and inverse', () => {
        const state = append(createState(createDoc()), [insert('c')], {
            actor: 'node:a',
            at: 100,
            generateId: counter(),
        });
        expect(state.cursor).toBe(1);
        expect(state.log).toEqual([
            {
                actor: 'node:a',
                at: 100,
                id: 'e1',
                inverse: { op: 'remove', target: 'c' },
                op: insert('c'),
            },
        ]);
    });

    it('undoes and redoes one entry at a time', () => {
        const initial = createState(createDoc());
        let state = append(initial, [insert('c')], { at: 0, generateId: counter() });
        state = append(state, [insert('d')], { at: 5000, generateId: counter('f') });
        const latest = state.doc;

        state = undo(state);
        expect(state.cursor).toBe(1);
        expect(findNode(state.doc, 'd')).toBeNull();
        state = undo(state);
        expect(state.doc).toEqual(initial.doc);
        expect(undo(state)).toBe(state);

        state = redo(redo(state));
        expect(state.cursor).toBe(2);
        expect(state.doc).toEqual(latest);
        expect(redo(state)).toBe(state);
    });

    it('seeks anywhere in the log, clamping out-of-range indexes', () => {
        let state = createState(createDoc());
        const docs = [state.doc];
        for (let i = 0; i < 4; i++) {
            state = append(
                state,
                [{ op: 'update', props: { size: i + 2 }, target: 'a' }],
                {
                    at: i * 10_000,
                    generateId: counter(`${i}-`),
                },
            );
            docs.push(state.doc);
        }
        for (const index of [2, 0, 4, 1, 3]) {
            state = seek(state, index);
            expect(state.cursor).toBe(index);
            expect(state.doc).toEqual(docs[index]);
        }
        expect(seek(state, -5).cursor).toBe(0);
        expect(seek(state, 99).cursor).toBe(4);
        expect(seek(state, 3)).toBe(state);
    });

    it('truncates the redo tail when appending after a rewind', () => {
        let state = createState(createDoc());
        state = append(state, [insert('c')], { at: 0, generateId: counter('x') });
        state = append(state, [insert('d')], { at: 1, generateId: counter('y') });
        state = append(undo(state), [insert('e')], { at: 2, generateId: counter('z') });
        expect(state.log.map((entry) => entry.id)).toEqual(['x1', 'z1']);
        expect(state.cursor).toBe(2);
        expect(findNode(state.doc, 'd')).toBeNull();
        expect(redo(state)).toBe(state);
    });

    it('undoes and redoes ops appended together as one step', () => {
        const initial = createState(createDoc());
        let state = append(
            initial,
            [insert('c'), insert('d'), { op: 'remove', target: 'a' }],
            {
                at: 0,
                generateId: counter(),
            },
        );
        expect(state.log.map((entry) => entry.group)).toEqual(['e1', 'e1', 'e1']);
        const after = state.doc;
        state = undo(state);
        expect(state.cursor).toBe(0);
        expect(state.doc).toEqual(initial.doc);
        state = redo(state);
        expect(state.cursor).toBe(3);
        expect(state.doc).toEqual(after);
        // the scrubber can still stop inside a group
        expect(findNode(seek(state, 1).doc, 'd')).toBeNull();
    });

    it('leaves state untouched when an op fails', () => {
        const state = append(createState(createDoc()), [insert('c')], { at: 0 });
        expect(() =>
            append(state, [insert('d'), { op: 'remove', target: 'nope' }], { at: 1 }),
        ).toThrow(StageError);
        expect(state.log).toHaveLength(1);
        expect(findNode(state.doc, 'd')).toBeNull();
        expect(append(state, [], { at: 2 })).toBe(state);
    });

    describe('coalescing', () => {
        const update = (size: number): Op => ({
            op: 'update',
            props: { size },
            target: 'a',
        });

        it('merges rapid updates to the same prop, and undoes to before the first', () => {
            const initial = createState(createDoc());
            let state = initial;
            for (const [index, at] of [0, 300, 600, 900, 1200].entries()) {
                state = append(state, [update(index + 2)], {
                    at,
                    coalesceWindow: 500,
                    generateId: counter(`${index}-`),
                });
            }
            expect(state.log).toHaveLength(1);
            expect(state.log[0]).toMatchObject({ at: 1200, id: '0-1', op: update(6) });
            expect(sizeOf(state)).toBe(6);
            state = undo(state);
            expect(state.doc).toEqual(initial.doc);
            expect(sizeOf(redo(state))).toBe(6);
        });

        it('undoes coalesced updates of a prop that didn’t exist to its absence', () => {
            const initial = createState(createDoc());
            let state = append(
                initial,
                [{ op: 'update', props: { color: 'r' }, target: 'b' }],
                {
                    at: 0,
                },
            );
            state = append(
                state,
                [{ op: 'update', props: { color: 're' }, target: 'b' }],
                {
                    at: 10,
                },
            );
            expect(state.log).toHaveLength(1);
            expect(undo(state).doc).toEqual(initial.doc);
        });

        it('starts a new entry after the window, for another prop, node or actor', () => {
            const cases: Array<[Op, Parameters<typeof append>[2]]> = [
                [update(3), { at: 2000 }],
                [{ op: 'update', props: { size: 3, x: 1 }, target: 'a' }, { at: 100 }],
                [{ op: 'update', props: { size: 3 }, target: 'b' }, { at: 100 }],
                [update(3), { actor: 'node:b', at: 100 }],
                [update(3), { at: 100, coalesceWindow: 0 }],
                [update(3), { at: 0, coalesceWindow: 0 }],
                [update(3), { at: -100 }],
            ];
            for (const [op, options] of cases) {
                const state = append(createState(createDoc()), [update(2)], { at: 0 });
                expect(append(state, [op], options).log).toHaveLength(2);
            }
        });

        it('doesn’t merge into an entry before the cursor after a rewind', () => {
            // every entry is inside the window, and the middle one sets another
            // prop, so only the cursor check keeps update(4) out of the first
            let state = append(createState(createDoc()), [update(2)], { at: 0 });
            state = append(state, [{ op: 'update', props: { x: 1 }, target: 'a' }], {
                at: 10,
            });
            state = append(undo(state), [update(4)], { at: 20 });
            expect(state.log).toHaveLength(2);
            expect(sizeOf(undo(state))).toBe(2);
        });

        it('doesn’t merge into a group', () => {
            // the group ends with an update, so only the group check keeps
            // update(3) out of it
            let state = append(createState(createDoc()), [insert('c'), update(2)], {
                at: 0,
            });
            state = append(state, [update(3)], { at: 10 });
            expect(state.log).toHaveLength(3);
        });
    });
});
