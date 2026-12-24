import { describe, expect, it } from 'vitest';

import { applyOp, findNode, StageError } from './document.js';
import { isActionSpec } from './guards.js';
import { defaultGenerateId, resolveAction, resolveOp } from './resolve.js';
import type { ActionSpec, NodeSpec, Op, StageDocument } from './types.js';

const counter = () => {
    let count = 0;
    return () => `id${++count}`;
};

const spawnOrDelete: ActionSpec = {
    $action: {
        cases: {
            delete: [{ op: 'remove', target: '$self' }],
            spawn: [
                {
                    index: 'after-self',
                    node: { clone: '$self' },
                    op: 'insert',
                    parent: '$parent',
                },
            ],
        },
        match: '$item.value',
    },
};

const createDoc = (): StageDocument => ({
    children: [
        {
            children: [{ id: 'opt', props: { text: 'Option' }, type: 'Item' }],
            id: 'dd',
            props: { onSubmitItem: spawnOrDelete, placeholder: 'Pick' },
            type: 'Dropdown',
        },
        { id: 'box', props: {}, type: 'Box' },
    ],
    id: 'root',
    props: {},
    type: 'Stage',
});

const applyAll = (doc: StageDocument, ops: Array<Op>) =>
    ops.reduce((current, op) => applyOp(current, op).doc, doc);

describe('resolveOp', () => {
    it('resolves $self and $parent to ids', () => {
        const doc = createDoc();
        expect(
            resolveOp(doc, { op: 'remove', target: '$self' }, { self: 'opt' }),
        ).toEqual({
            op: 'remove',
            target: 'opt',
        });
        expect(
            resolveOp(
                doc,
                { index: 0, op: 'move', parent: '$parent', target: 'box' },
                { self: 'opt' },
            ),
        ).toEqual({ index: 0, op: 'move', parent: 'dd', target: 'box' });
    });

    it('resolves after-self to the index after $self', () => {
        const op = resolveOp(
            createDoc(),
            {
                index: 'after-self',
                node: { props: {}, type: 'Box' },
                op: 'insert',
                parent: '$parent',
            },
            { generateId: counter(), self: 'dd' },
        );
        expect(op).toMatchObject({ index: 1, op: 'insert', parent: 'root' });
    });

    it('rejects relative refs without a self, and after-self into another parent', () => {
        const doc = createDoc();
        expect(() => resolveOp(doc, { op: 'remove', target: '$self' })).toThrow(
            StageError,
        );
        expect(() =>
            resolveOp(doc, { op: 'remove', target: '$parent' }, { self: 'root' }),
        ).toThrow(StageError);
        expect(() =>
            resolveOp(
                doc,
                {
                    index: 'after-self',
                    node: { props: {}, type: 'Box' },
                    op: 'insert',
                    parent: 'box',
                },
                { self: 'dd' },
            ),
        ).toThrow(StageError);
    });

    it('fills in missing ids and keeps given ones', () => {
        const op = resolveOp(
            createDoc(),
            {
                node: {
                    children: [{ props: {}, type: 'Text' }, 'hello'],
                    id: 'mine',
                    props: {},
                    type: 'Box',
                },
                op: 'insert',
                parent: 'root',
            },
            { generateId: counter() },
        );
        expect(op).toEqual({
            node: {
                children: [
                    { id: 'id1', label: 'Text', props: {}, type: 'Text' },
                    'hello',
                ],
                id: 'mine',
                label: 'Box 2',
                props: {},
                type: 'Box',
            },
            op: 'insert',
            parent: 'root',
        });
    });

    it('rejects a given id that is already in the document', () => {
        expect(() =>
            resolveOp(createDoc(), {
                node: { id: 'box', props: {}, type: 'Box' },
                op: 'insert',
                parent: 'root',
            }),
        ).toThrow(StageError);
    });

    it('skips generated ids that are already taken, empty or reserved', () => {
        const ids = ['box', 'dd', '', '$x', 'fresh'];
        const op = resolveOp(
            createDoc(),
            { node: { props: {}, type: 'Box' }, op: 'insert', parent: 'root' },
            { generateId: () => ids.shift()! },
        );
        expect(op).toMatchObject({ node: { id: 'fresh' } });
    });

    it('gives up after a bounded number of unusable generated ids', () => {
        let calls = 0;
        expect(() =>
            resolveOp(
                createDoc(),
                { node: { props: {}, type: 'Box' }, op: 'insert', parent: 'root' },
                {
                    generateId: () => {
                        calls++;
                        return '$taken';
                    },
                },
            ),
        ).toThrow(StageError);
        expect(calls).toBe(100);
    });

    it('generates ids that are never empty or $-prefixed by default', () => {
        for (let i = 0; i < 1000; i++) {
            expect(defaultGenerateId()).toMatch(/^[0-9a-z]{8}$/);
        }
    });

    describe('labels of inserted nodes', () => {
        const stage = (labels: Array<string>): StageDocument => ({
            children: labels.map((label, index) => ({
                id: `n${index}`,
                label,
                props: {},
                type: label.startsWith('Dropdown') ? 'Dropdown' : 'Box',
            })),
            id: 'root',
            props: {},
            type: 'Stage',
        });
        const cloneLabel = (doc: StageDocument, self: string) =>
            (
                resolveOp(
                    doc,
                    { node: { clone: '$self' }, op: 'insert', parent: '$parent' },
                    { generateId: counter(), self },
                ) as { node: NodeSpec }
            ).node.label;

        it('are made unique with uniquify', () => {
            let doc = createDoc();
            const labels: Array<string | undefined> = [];
            const generateId = counter();
            for (let i = 0; i < 3; i++) {
                const op = resolveOp(
                    doc,
                    {
                        node: { props: {}, type: 'Dropdown' },
                        op: 'insert',
                        parent: 'root',
                    },
                    { generateId },
                );
                labels.push((op as { node: NodeSpec }).node.label);
                doc = applyOp(doc, op).doc;
            }
            // the unlabelled Dropdown already in the document counts as “Dropdown”
            expect(labels).toEqual(['Dropdown 2', 'Dropdown 3', 'Dropdown 4']);
        });

        it('count from the type for a copy, not from the copied label', () => {
            // copying “Dropdown 3” with “Dropdown” and “Dropdown 2” deleted
            expect(cloneLabel(stage(['Dropdown 3']), 'n0')).toBe('Dropdown');
            expect(cloneLabel(stage(['Dropdown', 'Dropdown 3']), 'n1')).toBe(
                'Dropdown 2',
            );
            expect(
                cloneLabel(stage(['Dropdown', 'Dropdown 2', 'Dropdown 3']), 'n2'),
            ).toBe('Dropdown 4');
        });

        it('keep counting past 99', () => {
            const labels = [
                'Dropdown',
                ...Array.from({ length: 99 }, (_, index) => `Dropdown ${index + 2}`),
            ];
            expect(cloneLabel(stage(labels), 'n99')).toBe('Dropdown 101');
        });

        it('keep a free label on a template or action node', () => {
            const insert = (doc: StageDocument, label: string) =>
                (
                    resolveOp(
                        doc,
                        {
                            node: { label, props: {}, type: 'Dropdown' },
                            op: 'insert',
                            parent: 'root',
                        },
                        { generateId: counter() },
                    ) as { node: NodeSpec }
                ).node.label;
            expect(insert(stage([]), 'Dropdown 5')).toBe('Dropdown 5');
            expect(insert(stage(['Dropdown']), 'Dropdown 5')).toBe('Dropdown 5');
            // a taken one counts from the type, like a copy
            expect(insert(stage(['Dropdown', 'Dropdown 5']), 'Dropdown 5')).toBe(
                'Dropdown 2',
            );
            const action: ActionSpec = {
                $action: [
                    {
                        node: { label: '$value', props: {}, type: 'Dropdown' },
                        op: 'insert',
                        parent: '$parent',
                    },
                ],
            };
            expect(
                resolveAction(stage(['Box']), action, {
                    generateId: counter(),
                    payload: { value: 'Dropdown 7' },
                    self: 'n0',
                }),
            ).toMatchObject([{ node: { label: 'Dropdown 7' } }]);
        });

        it('count from a label someone gave the node', () => {
            expect(cloneLabel(stage(['Hero']), 'n0')).toBe('Hero 2');
            expect(cloneLabel(stage(['Hero', 'Hero 2']), 'n1')).toBe('Hero 3');
            // a number that isn’t a counter of the type is part of the label
            expect(cloneLabel(stage(['Dropdown 1']), 'n0')).toBe('Dropdown 1 2');
        });
    });

    it('clones a node with fresh ids for it and every descendant', () => {
        const doc = createDoc();
        const op = resolveOp(
            doc,
            { node: { clone: '$self' }, op: 'insert', parent: '$parent' },
            { generateId: counter(), self: 'dd' },
        );
        expect(op).toEqual({
            node: {
                children: [
                    {
                        id: 'id2',
                        label: 'Item 2',
                        props: { text: 'Option' },
                        type: 'Item',
                    },
                ],
                id: 'id1',
                label: 'Dropdown 2',
                props: { onSubmitItem: spawnOrDelete, placeholder: 'Pick' },
                type: 'Dropdown',
            },
            op: 'insert',
            parent: 'root',
        });
        // the copy shares nothing with the original
        const { node } = op as { node: NodeSpec };
        expect(node.props).not.toBe(findNode(doc, 'dd')!.node.props);
    });

    it('rejects malformed templates', () => {
        const doc = createDoc();
        const invalid = [
            null,
            { op: 'explode' },
            { op: 'remove', target: 7 },
            { op: 'remove', target: '' },
            { op: 'update', props: [], target: 'box' },
            { op: 'update', props: {}, target: 'box', unset: [1] },
            { index: 'end', op: 'move', parent: 'root', target: 'box' },
            {
                index: 'end',
                node: { props: {}, type: 'Box' },
                op: 'insert',
                parent: 'root',
            },
            { node: { props: {} }, op: 'insert', parent: 'root' },
            { node: { props: 'x', type: 'Box' }, op: 'insert', parent: 'root' },
            {
                node: { children: 'x', props: {}, type: 'Box' },
                op: 'insert',
                parent: 'root',
            },
            { node: { label: 3, props: {}, type: 'Box' }, op: 'insert', parent: 'root' },
            { node: { id: 4, props: {}, type: 'Box' }, op: 'insert', parent: 'root' },
            {
                node: { id: '$parent', props: {}, type: 'Box' },
                op: 'insert',
                parent: 'root',
            },
            { node: { clone: 'nope' }, op: 'insert', parent: 'root' },
        ];
        for (const template of invalid) {
            expect(() => resolveOp(doc, template as never)).toThrow(StageError);
        }
    });
});

describe('resolveAction', () => {
    it('spawns a clone after the node (the brief’s example)', () => {
        const doc = createDoc();
        const ops = resolveAction(doc, spawnOrDelete, {
            generateId: counter(),
            payload: { item: { label: 'Spawn', value: 'spawn' } },
            self: 'dd',
        });
        expect(ops).toHaveLength(1);
        expect(ops[0]).toMatchObject({
            index: 1,
            node: { id: 'id1' },
            op: 'insert',
            parent: 'root',
        });
        const next = applyAll(doc, ops);
        expect(next.children!.map((child) => (child as NodeSpec).id)).toEqual([
            'dd',
            'id1',
            'box',
        ]);
        // the clone carries the action unchanged, so it can spawn and delete itself
        expect(findNode(next, 'id1')!.node.props.onSubmitItem).toEqual(spawnOrDelete);
        const spawnedAgain = resolveAction(next, spawnOrDelete, {
            generateId: counter(),
            payload: { item: { value: 'delete' } },
            self: 'id1',
        });
        expect(spawnedAgain).toEqual([{ op: 'remove', target: 'id1' }]);
    });

    it('falls back to the default case, or to no ops', () => {
        const action: ActionSpec = {
            $action: {
                cases: { a: [{ op: 'remove', target: '$self' }] },
                default: [{ op: 'update', props: { picked: '$value' }, target: '$self' }],
                match: '$value',
            },
        };
        expect(
            resolveAction(createDoc(), action, { payload: { value: 'b' }, self: 'box' }),
        ).toEqual([{ op: 'update', props: { picked: 'b' }, target: 'box' }]);
        expect(
            resolveAction(createDoc(), spawnOrDelete, {
                payload: { item: { value: 'x' } },
                self: 'dd',
            }),
        ).toEqual([]);
        expect(resolveAction(createDoc(), spawnOrDelete, { self: 'dd' })).toEqual([]);
    });

    it('matches numbers, booleans and null by their string form', () => {
        const action: ActionSpec = {
            $action: {
                cases: {
                    '3': [{ op: 'remove', target: '$self' }],
                    null: [{ op: 'update', props: { cleared: true }, target: '$self' }],
                    true: [{ op: 'remove', target: 'dd' }],
                },
                match: '$value',
            },
        };
        expect(
            resolveAction(createDoc(), action, { payload: { value: 3 }, self: 'box' }),
        ).toEqual([{ op: 'remove', target: 'box' }]);
        expect(
            resolveAction(createDoc(), action, { payload: { value: true }, self: 'box' }),
        ).toEqual([{ op: 'remove', target: 'dd' }]);
        expect(
            resolveAction(createDoc(), action, { payload: { value: null }, self: 'box' }),
        ).toEqual([{ op: 'update', props: { cleared: true }, target: 'box' }]);
    });

    it('labels a node by its type when its label substitutes to nothing', () => {
        const action: ActionSpec = {
            $action: [
                {
                    node: { label: '$item.missing', props: {}, type: 'Text' },
                    op: 'insert',
                    parent: '$self',
                },
            ],
        };
        const options = { generateId: counter(), payload: { item: {} }, self: 'box' };
        const doc = applyAll(createDoc(), resolveAction(createDoc(), action, options));
        expect(resolveAction(doc, action, options)).toMatchObject([
            { node: { label: 'Text 2' } },
        ]);
    });

    it('substitutes in the label and text children of an inserted node', () => {
        const action: ActionSpec = {
            $action: [
                {
                    node: {
                        children: ['$value', '$item', '$item.missing', 'plain'],
                        label: '$value',
                        props: {},
                        type: 'Text',
                    },
                    op: 'insert',
                    parent: '$self',
                },
            ],
        };
        const [op] = resolveAction(createDoc(), action, {
            generateId: counter(),
            payload: { item: { n: 1 }, value: 'Note' },
            self: 'box',
        });
        expect(op).toMatchObject({
            node: { children: ['Note', '{"n":1}', '', 'plain'], label: 'Note' },
        });
    });

    it('substitutes inside a prop value that only contains an action', () => {
        const action: ActionSpec = {
            $action: [
                {
                    op: 'update',
                    props: { log: [{ $action: [{ op: 'remove', target: '$self' }] }] },
                    target: '$self',
                },
            ],
        };
        expect(resolveAction(createDoc(), action, { self: 'box' })).toEqual([
            {
                op: 'update',
                props: { log: [{ $action: [{ op: 'remove', target: 'box' }] }] },
                target: 'box',
            },
        ]);
    });

    it('treats inherited properties in a path as missing', () => {
        const action: ActionSpec = {
            $action: [
                {
                    op: 'update',
                    props: {
                        a: '$item.constructor',
                        b: '$item.__proto__',
                        c: '$value.1',
                    },
                    target: '$self',
                },
            ],
        };
        expect(
            resolveAction(createDoc(), action, {
                payload: { item: {}, value: [1, 2] },
                self: 'box',
            }),
        ).toEqual([{ op: 'update', props: { a: null, b: null, c: 2 }, target: 'box' }]);
    });

    it('substitutes $item and $value, with paths, in props', () => {
        const action: ActionSpec = {
            $action: [
                {
                    op: 'update',
                    props: {
                        label: '$item.label',
                        missing: '$item.nope.deeper',
                        nested: { list: ['$value', '$self', 'plain'] },
                        whole: '$item',
                    },
                    target: '$self',
                },
            ],
        };
        const [op] = resolveAction(createDoc(), action, {
            payload: { item: { label: 'Hi', value: 1 }, value: 'v' },
            self: 'box',
        });
        expect(op).toEqual({
            op: 'update',
            props: {
                label: 'Hi',
                missing: null,
                nested: { list: ['v', 'box', 'plain'] },
                whole: { label: 'Hi', value: 1 },
            },
            target: 'box',
        });
    });

    it('leaves nested actions in props alone, so their refs resolve when they fire', () => {
        const nested: ActionSpec = { $action: [{ op: 'remove', target: '$self' }] };
        const action: ActionSpec = {
            $action: [
                {
                    node: { props: { onClick: nested, title: '$value' }, type: 'Button' },
                    op: 'insert',
                    parent: '$self',
                },
            ],
        };
        const [op] = resolveAction(createDoc(), action, {
            generateId: counter(),
            payload: { value: 'Delete me' },
            self: 'box',
        });
        expect(op).toEqual({
            node: {
                id: 'id1',
                label: 'Button',
                props: { onClick: nested, title: 'Delete me' },
                type: 'Button',
            },
            op: 'insert',
            parent: 'box',
        });
    });

    it('always generates ids for nodes written in an action', () => {
        const action: ActionSpec = {
            $action: [
                {
                    node: { id: 'handwritten', props: {}, type: 'Box' },
                    op: 'insert',
                    parent: '$self',
                },
            ],
        };
        const options = { generateId: counter(), self: 'box' };
        const doc = applyAll(createDoc(), resolveAction(createDoc(), action, options));
        // firing twice doesn’t collide
        const ops = resolveAction(doc, action, options);
        expect(ops).toMatchObject([{ node: { id: 'id2', label: 'Box 3' } }]);
    });

    it('resolves each op against the document the previous ones produce', () => {
        const action: ActionSpec = {
            $action: [
                {
                    index: 'after-self',
                    node: { props: {}, type: 'Box' },
                    op: 'insert',
                    parent: '$parent',
                },
                {
                    index: 'after-self',
                    node: { props: {}, type: 'Text' },
                    op: 'insert',
                    parent: '$parent',
                },
                { index: 0, op: 'move', parent: '$self', target: 'box' },
            ],
        };
        const doc = createDoc();
        const ops = resolveAction(doc, action, { generateId: counter(), self: 'dd' });
        expect(ops.map((op) => (op.op === 'insert' ? op.index : op.op))).toEqual([
            1,
            1,
            'move',
        ]);
        const next = applyAll(doc, ops);
        expect(next.children!.map((child) => (child as NodeSpec).id)).toEqual([
            'dd',
            'id2',
            'id1',
        ]);
    });

    it('resolves $parent once, when the action fires', () => {
        const action: ActionSpec = {
            $action: [
                { index: 0, op: 'move', parent: 'box', target: '$self' },
                { op: 'update', props: { touched: true }, target: '$parent' },
            ],
        };
        const ops = resolveAction(createDoc(), action, { self: 'dd' });
        expect(ops[1]).toEqual({
            op: 'update',
            props: { touched: true },
            target: 'root',
        });
    });

    it('rejects malformed actions, unknown nodes and unserializable payloads', () => {
        const doc = createDoc();
        for (const malformed of [{}, { $action: 'nope' }, { $action: { match: 1 } }]) {
            expect(() => resolveAction(doc, malformed as never, { self: 'dd' })).toThrow(
                StageError,
            );
        }
        expect(() => resolveAction(doc, spawnOrDelete, { self: 'nope' })).toThrow(
            StageError,
        );
        expect(() =>
            resolveAction(
                doc,
                { $action: { cases: { x: 'nope' }, match: '$value' } } as never,
                {
                    payload: { value: 'x' },
                    self: 'dd',
                },
            ),
        ).toThrow(StageError);
        expect(() =>
            resolveAction(
                doc,
                { $action: [{ op: 'remove', target: '$parent' }] },
                { self: 'root' },
            ),
        ).toThrow(StageError);
        const cyclic: Record<string, unknown> = {};
        cyclic.self = cyclic;
        expect(() =>
            resolveAction(
                doc,
                { $action: [{ op: 'update', props: { v: '$value' }, target: '$self' }] },
                {
                    payload: { value: cyclic as never },
                    self: 'dd',
                },
            ),
        ).toThrow(StageError);
    });
});

describe('isActionSpec', () => {
    it('recognizes values with an $action key', () => {
        expect(isActionSpec({ $action: [{ op: 'remove', target: '$self' }] })).toBe(true);
        expect(isActionSpec(spawnOrDelete)).toBe(true);
    });

    it('rejects plain JSON values, including ones shaped like an action body', () => {
        for (const value of [
            null,
            'remove',
            3,
            [],
            [{ op: 'remove', target: '$self' }],
            { cases: {}, match: '$value' },
            { label: 'x' },
            [{ $action: [] }],
        ]) {
            expect(isActionSpec(value)).toBe(false);
        }
    });
});
