import { describe, expect, it } from 'vitest';

import { applyOp, findNode, StageError } from './document.js';
import type { NodeSpec, Op, StageDocument } from './types.js';

const createDoc = (): StageDocument => ({
    children: [
        { id: 'a', props: { label: 'Pick one' }, type: 'Dropdown' },
        {
            children: [{ id: 'c', props: {}, type: 'Text' }, 'plain text'],
            id: 'b',
            props: { gap: 8 },
            type: 'Box',
        },
        { id: 'd', props: {}, type: 'Box' },
    ],
    id: 'root',
    props: {},
    type: 'Stage',
});

const roundTrip = (doc: StageDocument, op: Op) => {
    const applied = applyOp(doc, op);
    const reverted = applyOp(applied.doc, applied.inverse);
    expect(reverted.doc).toEqual(doc);
    return applied;
};

const childIds = (node: NodeSpec | undefined) =>
    (node?.children ?? []).map((child) => (typeof child === 'string' ? child : child.id));

describe('applyOp', () => {
    describe('insert', () => {
        it('appends a node when no index is given and inverts to a remove', () => {
            const doc = createDoc();
            const node = { id: 'e', props: {}, type: 'Text' };
            const { doc: next, inverse } = roundTrip(doc, {
                node,
                op: 'insert',
                parent: 'root',
            });
            expect(childIds(next)).toEqual(['a', 'b', 'd', 'e']);
            expect(inverse).toEqual({ op: 'remove', target: 'e' });
        });

        it('inserts at an index, counting text children', () => {
            const doc = createDoc();
            const node = { id: 'e', props: {}, type: 'Text' };
            const { doc: next } = roundTrip(doc, {
                index: 2,
                node,
                op: 'insert',
                parent: 'b',
            });
            expect(childIds(findNode(next, 'b')?.node)).toEqual(['c', 'plain text', 'e']);
        });

        it('inserts into a node that has no children yet', () => {
            const doc = createDoc();
            const node = { id: 'e', props: {}, type: 'Text' };
            const { doc: next } = roundTrip(doc, {
                index: 0,
                node,
                op: 'insert',
                parent: 'd',
            });
            expect(childIds(findNode(next, 'd')?.node)).toEqual(['e']);
        });

        it('doesn’t mutate the document and keeps untouched subtrees', () => {
            const doc = createDoc();
            const snapshot = structuredClone(doc);
            const node = { id: 'e', props: {}, type: 'Text' };
            const { doc: next } = applyOp(doc, { node, op: 'insert', parent: 'b' });
            expect(doc).toEqual(snapshot);
            expect(next.children![0]).toBe(doc.children![0]);
            expect(next.children![1]).not.toBe(doc.children![1]);
        });

        it('rejects duplicate ids, missing parents, bad indexes and unresolved refs', () => {
            const doc = createDoc();
            const node = { id: 'e', props: {}, type: 'Text' };
            const dupe = {
                children: [{ id: 'c', props: {}, type: 'Text' }],
                id: 'f',
                props: {},
                type: 'Box',
            };
            const invalid: Array<Op> = [
                {
                    node: { id: 'a', props: {}, type: 'Text' },
                    op: 'insert',
                    parent: 'root',
                },
                { node: dupe, op: 'insert', parent: 'root' },
                { node, op: 'insert', parent: 'nope' },
                { node, op: 'insert', parent: '$parent' },
                { index: 4, node, op: 'insert', parent: 'root' },
                { index: -1, node, op: 'insert', parent: 'root' },
                { index: 1.5, node, op: 'insert', parent: 'root' },
                // unresolved templates are a type error, but still fail cleanly
                {
                    index: 'after-self',
                    node,
                    op: 'insert',
                    parent: 'root',
                } as unknown as Op,
                {
                    node: { id: '', props: {}, type: 'Text' },
                    op: 'insert',
                    parent: 'root',
                },
                // reserved for $self and $parent
                {
                    node: { id: '$self', props: {}, type: 'Text' },
                    op: 'insert',
                    parent: 'root',
                },
                {
                    node: JSON.parse(
                        '{"id":"e","props":{"__proto__":{"x":1}},"type":"Text"}',
                    ) as NodeSpec,
                    op: 'insert',
                    parent: 'root',
                },
            ];
            for (const op of invalid) {
                expect(() => applyOp(doc, op)).toThrow(StageError);
            }
        });
    });

    describe('remove', () => {
        it('removes a subtree and inverts to an insert of it at the same index', () => {
            const doc = createDoc();
            const { doc: next, inverse } = roundTrip(doc, { op: 'remove', target: 'b' });
            expect(childIds(next)).toEqual(['a', 'd']);
            expect(findNode(next, 'c')).toBeNull();
            expect(inverse).toEqual({
                index: 1,
                node: doc.children![1],
                op: 'insert',
                parent: 'root',
            });
        });

        it('removes a nested node', () => {
            const doc = createDoc();
            const { doc: next } = roundTrip(doc, { op: 'remove', target: 'c' });
            expect(childIds(findNode(next, 'b')?.node)).toEqual(['plain text']);
        });

        it('rejects removing the root or a missing node', () => {
            expect(() => applyOp(createDoc(), { op: 'remove', target: 'root' })).toThrow(
                StageError,
            );
            expect(() => applyOp(createDoc(), { op: 'remove', target: 'x' })).toThrow(
                StageError,
            );
        });
    });

    describe('update', () => {
        it('rejects $-prefixed prop names, which are reserved', () => {
            const doc = createDoc();
            expect(() =>
                applyOp(doc, { op: 'update', props: { $action: [] }, target: 'a' }),
            ).toThrow(StageError);
            expect(() =>
                applyOp(doc, { op: 'update', props: {}, target: 'a', unset: ['$x'] }),
            ).toThrow(StageError);
            expect(() =>
                applyOp(doc, {
                    node: { id: 'e', props: { $x: 1 }, type: 'Text' },
                    op: 'insert',
                    parent: 'root',
                }),
            ).toThrow(StageError);
        });

        it('rejects __proto__ as a prop name', () => {
            const props = JSON.parse('{"__proto__":{"polluted":true}}') as Record<
                string,
                never
            >;
            const doc = createDoc();
            expect(() => applyOp(doc, { op: 'update', props, target: 'a' })).toThrow(
                StageError,
            );
            expect(() =>
                applyOp(doc, {
                    op: 'update',
                    props: {},
                    target: 'a',
                    unset: ['__proto__'],
                }),
            ).toThrow(StageError);
        });

        it('merges props and inverts to the previous values', () => {
            const doc = createDoc();
            const { doc: next, inverse } = roundTrip(doc, {
                op: 'update',
                props: { gap: 16 },
                target: 'b',
            });
            expect(findNode(next, 'b')?.node.props).toEqual({ gap: 16 });
            expect(inverse).toEqual({ op: 'update', props: { gap: 8 }, target: 'b' });
        });

        it('inverts a new prop to an unset', () => {
            const doc = createDoc();
            const { doc: next, inverse } = roundTrip(doc, {
                op: 'update',
                props: { color: 'red', gap: 4 },
                target: 'b',
            });
            expect(findNode(next, 'b')?.node.props).toEqual({ color: 'red', gap: 4 });
            expect(inverse).toEqual({
                op: 'update',
                props: { gap: 8 },
                target: 'b',
                unset: ['color'],
            });
        });

        it('unsets props and restores them on inverse', () => {
            const doc = createDoc();
            const { doc: next } = roundTrip(doc, {
                op: 'update',
                props: {},
                target: 'b',
                unset: ['gap', 'missing'],
            });
            expect(findNode(next, 'b')?.node.props).toEqual({});
        });

        it('stores ActionSpecs and null as prop values', () => {
            const doc = createDoc();
            const action = { $action: [{ op: 'remove' as const, target: '$self' }] };
            const { doc: next } = roundTrip(doc, {
                op: 'update',
                props: { onClick: action, value: null },
                target: 'a',
            });
            expect(findNode(next, 'a')?.node.props).toEqual({
                label: 'Pick one',
                onClick: action,
                value: null,
            });
        });

        it('can update the root', () => {
            const { doc } = roundTrip(createDoc(), {
                op: 'update',
                props: { title: 'x' },
                target: 'root',
            });
            expect(doc.props).toEqual({ title: 'x' });
        });
    });

    describe('move', () => {
        it('moves a subtree across parents and inverts to a move back', () => {
            const doc = createDoc();
            const { doc: next, inverse } = roundTrip(doc, {
                index: 0,
                op: 'move',
                parent: 'd',
                target: 'b',
            });
            expect(childIds(next)).toEqual(['a', 'd']);
            expect(childIds(findNode(next, 'd')?.node)).toEqual(['b']);
            expect(findNode(next, 'c')?.parent?.id).toBe('b');
            expect(inverse).toEqual({
                index: 1,
                op: 'move',
                parent: 'root',
                target: 'b',
            });
        });

        it('moves into a nested parent', () => {
            const doc = createDoc();
            const { doc: next } = roundTrip(doc, {
                index: 1,
                op: 'move',
                parent: 'b',
                target: 'a',
            });
            expect(childIds(findNode(next, 'b')?.node)).toEqual(['c', 'a', 'plain text']);
        });

        it('moves out of a nested parent to before it', () => {
            const doc = createDoc();
            const { doc: next } = roundTrip(doc, {
                index: 0,
                op: 'move',
                parent: 'root',
                target: 'c',
            });
            expect(childIds(next)).toEqual(['c', 'a', 'b', 'd']);
        });

        it('reorders within a parent, forward and backward', () => {
            const doc = createDoc();
            const forward = roundTrip(doc, {
                index: 2,
                op: 'move',
                parent: 'root',
                target: 'a',
            });
            expect(childIds(forward.doc)).toEqual(['b', 'd', 'a']);
            const backward = roundTrip(doc, {
                index: 0,
                op: 'move',
                parent: 'root',
                target: 'd',
            });
            expect(childIds(backward.doc)).toEqual(['d', 'a', 'b']);
        });

        it('rejects inserts and moves that would make the tree too deep', () => {
            // a chain 256 levels below the root, the most allowed
            let chain: NodeSpec = { id: 'n256', props: {}, type: 'Box' };
            for (let depth = 255; depth >= 1; depth--) {
                chain = { children: [chain], id: `n${depth}`, props: {}, type: 'Box' };
            }
            const doc: StageDocument = {
                children: [chain, { id: 'leaf', props: {}, type: 'Box' }],
                id: 'root',
                props: {},
                type: 'Stage',
            };
            const node = { id: 'x', props: {}, type: 'Box' };
            expect(() => applyOp(doc, { node, op: 'insert', parent: 'n256' })).toThrow(
                'too deep',
            );
            expect(() =>
                applyOp(doc, { index: 0, op: 'move', parent: 'n256', target: 'leaf' }),
            ).toThrow('too deep');
            // one level higher is fine
            expect(() =>
                applyOp(doc, { node, op: 'insert', parent: 'n255' }),
            ).not.toThrow();
        });

        it('rejects moving the root, into itself or a descendant, or out of range', () => {
            const doc = createDoc();
            const invalid: Array<Op> = [
                { index: 0, op: 'move', parent: 'b', target: 'root' },
                { index: 0, op: 'move', parent: 'b', target: 'b' },
                { index: 0, op: 'move', parent: 'c', target: 'b' },
                { index: 3, op: 'move', parent: 'root', target: 'a' },
                { index: 0, op: 'move', parent: 'nope', target: 'a' },
            ];
            for (const op of invalid) {
                expect(() => applyOp(doc, op)).toThrow(StageError);
            }
        });
    });

    it('rejects unknown ops', () => {
        expect(() => applyOp(createDoc(), { op: 'nope' } as unknown as Op)).toThrow(
            StageError,
        );
    });

    it('undoes any sequence of ops by applying their inverses in reverse', () => {
        // a small deterministic pseudo-random walk over every op kind
        let seed = 42;
        const random = (n: number) => {
            seed = (seed * 1103515245 + 12345) % 2147483648;
            return seed % n;
        };
        const ids = () => {
            const result: Array<string> = [];
            const visit = (node: NodeSpec) => {
                result.push(node.id);
                for (const child of node.children ?? []) {
                    if (typeof child !== 'string') visit(child);
                }
            };
            visit(doc);
            return result;
        };
        const original = createDoc();
        let doc = original;
        const inverses: Array<Op> = [];
        let next = 0;
        for (let step = 0; step < 200; step++) {
            const all = ids();
            const target = all[random(all.length)];
            const parent = all[random(all.length)];
            const length = findNode(doc, parent)!.node.children?.length ?? 0;
            const candidates: Array<Op> = [
                {
                    index: random(length + 1),
                    node: { id: `n${next++}`, props: { step }, type: 'Box' },
                    op: 'insert',
                    parent,
                },
                { op: 'remove', target },
                { op: 'update', props: { step }, target, unset: ['gap'] },
                { index: random(length + 1), op: 'move', parent, target },
            ];
            let result: ReturnType<typeof applyOp> | StageError;
            try {
                result = applyOp(doc, candidates[random(candidates.length)]);
            } catch (error) {
                result = error as StageError;
            }
            // invalid ops (e.g. removing the root) must fail cleanly
            expect(result).not.toBeInstanceOf(TypeError);
            if (result instanceof StageError) continue;
            doc = result.doc;
            inverses.push(result.inverse);
        }
        expect(inverses.length).toBeGreaterThan(50);
        for (const inverse of inverses.reverse()) {
            doc = applyOp(doc, inverse).doc;
        }
        expect(doc).toEqual(original);
    });
});
