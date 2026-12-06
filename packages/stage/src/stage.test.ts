import { describe, expect, it } from 'vitest';

import { findNode } from './document.js';
import { append, createState, undo } from './history.js';
import { deserialize } from './serialize.js';
import { createStage } from './stage.js';
import type { ActionSpec, Op, StageDocument, StageState } from './types.js';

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

describe('createStage', () => {
    it('dispatches op templates, notifies subscribers and uses the injected clock', () => {
        let now = 1000;
        const stage = createStage(createDoc(), { generateId: counter(), now: () => now });
        let notified = 0;
        const unsubscribe = stage.subscribe(() => notified++);

        const ops = stage.dispatch(
            [
                {
                    index: 'after-self',
                    node: { clone: '$self' },
                    op: 'insert',
                    parent: '$parent',
                },
                { op: 'update', props: { size: 9 }, target: '$self' },
            ],
            { self: 'a' },
        );
        expect(ops).toMatchObject([
            { index: 1, node: { id: 'e1', label: 'Box 2' } },
            { op: 'update', props: { size: 9 }, target: 'a' },
        ]);
        expect(findNode(stage.getState().doc, 'e1')?.index).toBe(1);
        expect(sizeOf(stage.getState())).toBe(9);
        expect(stage.getState().log).toMatchObject([
            { actor: 'user', at: 1000, group: 'e2' },
            { actor: 'user', at: 1000, group: 'e2' },
        ]);
        expect(notified).toBe(1);

        now = 9000;
        stage.undo();
        expect(stage.getState().cursor).toBe(0);
        stage.redo();
        stage.seek(1);
        expect(notified).toBe(4);
        stage.seek(1);
        expect(notified).toBe(4);
        unsubscribe();
        stage.undo();
        expect(notified).toBe(4);
    });

    it('runs actions as the node that owns them', () => {
        const action: ActionSpec = {
            $action: {
                cases: { delete: [{ op: 'remove', target: '$self' }] },
                match: '$item.value',
            },
        };
        const stage = createStage(createDoc(), { generateId: counter(), now: () => 0 });
        stage.runAction(action, { payload: { item: { value: 'delete' } }, self: 'b' });
        expect(stage.getState().log).toMatchObject([
            { actor: 'node:b', op: { op: 'remove', target: 'b' } },
        ]);
        expect(
            stage.runAction(action, { payload: { item: { value: 'x' } }, self: 'a' }),
        ).toEqual([]);
        expect(stage.getState().log).toHaveLength(1);
    });

    it('coalesces dispatched updates within the configured window', () => {
        let now = 0;
        const stage = createStage(createDoc(), { coalesceWindow: 100, now: () => now });
        for (let size = 2; size < 6; size++) {
            now += 50;
            stage.dispatch({ op: 'update', props: { size }, target: 'a' });
        }
        expect(stage.getState().log).toHaveLength(1);
        now += 500;
        stage.dispatch({ op: 'update', props: { size: 10 }, target: 'a' });
        expect(stage.getState().log).toHaveLength(2);
        stage.undo();
        stage.undo();
        expect(sizeOf(stage.getState())).toBe(1);
    });

    it('starts from a restored state', () => {
        const state = append(createState(createDoc()), [insert('c')], { at: 0 });
        const stage = createStage(undo(state));
        stage.redo();
        expect(findNode(stage.getState().doc, 'c')).not.toBeNull();
    });

    it('serializes its state for a share link', async () => {
        const stage = createStage(createDoc(), { now: () => 0 });
        stage.dispatch([insert('c'), insert('d')]);
        stage.dispatch({ op: 'remove', target: 'a' });
        stage.undo();
        const result = await deserialize(await stage.serialize());
        // entry ids are new, and everything else is the same
        const { cursor, doc, log } = stage.getState();
        expect(result).toMatchObject({
            ok: true,
            state: {
                cursor,
                doc,
                log: log.map(({ id: _id, group: _group, ...entry }) => entry),
            },
        });
    });

    it('makes links that open, however long the session', async () => {
        // the brief’s spawn/delete dropdown, with 5 items: 6 nodes per copy
        const action: ActionSpec = {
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
        const doc: StageDocument = {
            children: [
                {
                    children: Array.from({ length: 5 }, (_, index) => ({
                        id: `item${index}`,
                        props: {},
                        type: 'Item',
                    })),
                    id: 'dd',
                    props: { onSubmitItem: action },
                    type: 'Dropdown',
                },
            ],
            id: 'root',
            props: {},
            type: 'Stage',
        };
        let now = 0;
        const stage = createStage(doc, {
            generateId: counter(),
            now: () => (now += 5000),
        });
        // 6,000 nodes inserted over the session, but never more than 13 at once
        for (let round = 0; round < 1000; round++) {
            const [spawn] = stage.runAction(action, {
                payload: { item: { value: 'spawn' } },
                self: 'dd',
            });
            const copy = (spawn as { node: { id: string } }).node.id;
            stage.runAction(action, {
                payload: { item: { value: 'delete' } },
                self: copy,
            });
        }
        const result = await deserialize(await stage.serialize());
        expect(result).toMatchObject({ ok: true, state: { cursor: 2000 } });
        expect((result as { state: { log: Array<unknown> } }).state.log).toHaveLength(
            2000,
        );
    });
});
