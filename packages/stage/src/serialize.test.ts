import { describe, expect, it } from 'vitest';

import { append, createState, redo, seek, undo } from './history.js';
import {
    deserialize,
    MAX_SERIALIZED_ENTRIES,
    MAX_SERIALIZED_NODES,
    serialize,
} from './serialize.js';
import type { Op, StageDocument, StageState } from './types.js';

const createDoc = (): StageDocument => ({
    children: [
        {
            children: ['Hello'],
            id: 'a',
            label: 'Dropdown',
            props: {
                onSubmitItem: { $action: [{ op: 'remove', target: '$self' }] },
                size: 1,
            },
            type: 'Dropdown',
        },
    ],
    id: 'root',
    props: {},
    type: 'Stage',
});

const createHistory = (): StageState => {
    let id = 0;
    const generateId = () => `e${++id}`;
    let state = createState(createDoc());
    const steps: Array<Array<Op>> = [
        [
            {
                node: { id: 'b', props: { emoji: '■ ●' }, type: 'Box' },
                op: 'insert',
                parent: 'root',
            },
        ],
        [{ op: 'update', props: { size: 2 }, target: 'a', unset: ['onSubmitItem'] }],
        [
            { index: 0, op: 'move', parent: 'b', target: 'a' },
            { op: 'update', props: { title: 'moved' }, target: 'b' },
        ],
        [{ op: 'remove', target: 'b' }],
    ];
    steps.forEach((ops, index) => {
        state = append(state, ops, {
            actor: index % 2 ? 'node:a' : 'user',
            at: index * 5000,
            generateId,
        });
    });
    return state;
};

/** Replaces entry and group ids, which a share link doesn’t keep, with positions */
const withoutIds = (state: StageState) => ({
    ...state,
    log: state.log.map((entry, index) => ({
        ...entry,
        group:
            entry.group === undefined
                ? undefined
                : state.log.findIndex(({ group }) => group === entry.group),
        id: index,
    })),
});

const roundTrip = async (state: StageState) => {
    const result = await deserialize(await serialize(state));
    if (!result.ok) throw new Error(result.error);
    return result.state;
};

/** Encodes arbitrary JSON the way serialize() does, to test validation */
const encode = async (value: unknown) => {
    const stream = new Blob([JSON.stringify(value)])
        .stream()
        .pipeThrough(new CompressionStream('deflate-raw'));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    return btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/[=]+$/, '');
};

describe('serialize and deserialize', () => {
    it('round-trips the document, log and cursor, recomputing inverses', async () => {
        const state = undo(undo(createHistory()));
        expect(state.cursor).toBe(2);
        const serialized = await serialize(state);
        expect(serialized).toMatch(/^[A-Za-z0-9_-]+$/);
        const result = await deserialize(serialized);
        expect(result.ok).toBe(true);
        expect(withoutIds((result as { state: StageState }).state)).toEqual(
            withoutIds(state),
        );
    });

    it('gives restored entries and groups fresh ids', async () => {
        const state = createHistory();
        let count = 0;
        const result = await deserialize(await serialize(state), {
            generateId: () => `new${++count}`,
        });
        const { log } = (result as { state: StageState }).state;
        expect(log.map(({ group, id }) => [id, group])).toEqual([
            ['new1', undefined],
            ['new2', undefined],
            ['new3', 'new5'],
            ['new4', 'new5'],
            ['new6', undefined],
        ]);
        // the restored groups still undo as one step
        expect(undo(undo((result as { state: StageState }).state)).cursor).toBe(2);
    });

    it('keeps at most MAX_SERIALIZED_ENTRIES entries, history first', async () => {
        let state = createState(createDoc());
        const total = MAX_SERIALIZED_ENTRIES + 10;
        for (let i = 0; i < total; i++) {
            state = append(state, [{ op: 'update', props: { size: i }, target: 'a' }], {
                at: i * 5000,
            });
        }
        // at the end of the log, the oldest entries are dropped
        const latest = await roundTrip(state);
        expect(latest.log).toHaveLength(MAX_SERIALIZED_ENTRIES);
        expect(latest.cursor).toBe(MAX_SERIALIZED_ENTRIES);
        expect(latest.doc).toEqual(state.doc);
        expect(seek(latest, 0).doc).toEqual(seek(state, 10).doc);
        // near the start, the end of the redo tail is dropped
        const early = seek(state, 3);
        const restored = await roundTrip(early);
        expect(restored.log).toHaveLength(MAX_SERIALIZED_ENTRIES);
        expect(restored.cursor).toBe(3);
        expect(restored.doc).toEqual(early.doc);
        expect(redo(restored).doc).toEqual(redo(early).doc);
    });

    it('round-trips an empty log and a log at either end', async () => {
        for (const state of [
            createState(createDoc()),
            createHistory(),
            undo(undo(undo(undo(createHistory())))),
        ]) {
            // oxlint-disable-next-line no-await-in-loop
            expect(withoutIds(await roundTrip(state))).toEqual(withoutIds(state));
        }
    });

    it('leaves out history in which the document passed MAX_SERIALIZED_NODES', async () => {
        const big = {
            children: Array.from({ length: MAX_SERIALIZED_NODES }, (_, index) => ({
                id: `big-${index}`,
                props: {},
                type: 'Box',
            })),
            id: 'big',
            props: {},
            type: 'Box',
        };
        const box = (id: string) => ({ id, props: {}, type: 'Box' });
        let state = createState(createDoc());
        const steps: Array<Op> = [
            { node: box('c'), op: 'insert', parent: 'root' },
            { node: big, op: 'insert', parent: 'root' },
            { op: 'remove', target: 'big' },
            { node: box('d'), op: 'insert', parent: 'root' },
        ];
        steps.forEach((op, index) => {
            state = append(state, [op], { at: index * 5000 });
        });
        // at the end of the log, history starts after the big subtree’s removal
        const latest = await roundTrip(state);
        expect(latest.doc).toEqual(state.doc);
        expect(latest.log.map(({ op }) => op)).toEqual([steps[3]]);
        // before the big insert, the redo tail stops short of it
        const rewound = seek(state, 1);
        const restored = await roundTrip(rewound);
        expect(restored.doc).toEqual(rewound.doc);
        expect(restored.log.map(({ op }) => op)).toEqual([steps[0]]);
        expect(restored.cursor).toBe(1);
    });

    it('rejects a stage too big in bytes to share', async () => {
        // a prop holding about 1.1 MB, set five times over: each value stays
        // in the log, so the state is over 4 MB before compression
        let state = createState(createDoc());
        for (let i = 0; i < 5; i++) {
            const image = `data:image/png;base64,${String(i).repeat(1_100_000)}`;
            state = append(state, [{ op: 'update', props: { image }, target: 'a' }], {
                at: i * 5000,
            });
        }
        await expect(serialize(state)).rejects.toThrow('too big to share');
        // a single such value is fine
        const once = append(createState(createDoc()), [state.log[0].op], { at: 0 });
        expect((await roundTrip(once)).doc).toEqual(once.doc);
    });

    it('rejects a stage whose document alone is too big to share', async () => {
        const doc: StageDocument = {
            children: Array.from({ length: MAX_SERIALIZED_NODES }, (_, index) => ({
                id: `n${index}`,
                props: {},
                type: 'Box',
            })),
            id: 'root',
            props: {},
            type: 'Stage',
        };
        await expect(serialize(createState(doc))).rejects.toThrow('too many nodes');
    });

    it('compresses repetitive documents', async () => {
        let state = createState(createDoc());
        for (let i = 0; i < 100; i++) {
            const node = {
                id: `n${i}`,
                label: `Dropdown ${i + 2}`,
                props: { size: i },
                type: 'Dropdown',
            };
            state = append(state, [{ node, op: 'insert', parent: 'root' }], { at: i });
        }
        const serialized = await serialize(state);
        // the same fields serialize() writes, uncompressed
        const json = JSON.stringify({
            cursor: state.cursor,
            doc: createDoc(),
            log: state.log.map(({ actor, at, op }) => ({ actor, at, op })),
            v: 1,
        });
        expect(serialized.length).toBeLessThan(json.length / 4);
    });

    it('rejects malformed input without throwing', async () => {
        const valid = JSON.parse(
            JSON.stringify({ cursor: 0, doc: createDoc(), log: [], v: 1 }),
        ) as Record<string, unknown>;
        const insertA = {
            node: { id: 'a', props: {}, type: 'Box' },
            op: 'insert',
            parent: 'root',
        };
        const entry = { actor: 'user', at: 0 };
        const removeA = { op: 'remove', target: 'a' };
        // the encoder matches serialize(), so each rejection below is for its content
        expect(await deserialize(await encode(valid))).toMatchObject({ ok: true });
        const inputs = [
            '',
            'not base64!',
            'abcde',
            'AAAA',
            (await encode(valid)).slice(0, -6),
            await encode('just a string'),
            await encode({ ...valid, v: 2 }),
            await encode({ ...valid, v: undefined }),
            await encode({ ...valid, doc: { id: 'root', type: 'Stage' } }),
            await encode({ ...valid, doc: { ...createDoc(), children: [createDoc()] } }),
            await encode({ ...valid, log: {} }),
            await encode({ ...valid, cursor: 1 }),
            await encode({ ...valid, cursor: -1 }),
            await encode({ ...valid, cursor: 0.5 }),
            await encode({ ...valid, log: [{ ...entry, op: { op: 'remove' } }] }),
            await encode({
                ...valid,
                log: [{ ...entry, op: { op: 'explode', target: 'a' } }],
            }),
            await encode({
                ...valid,
                log: [{ ...entry, actor: 'robot', op: { op: 'remove', target: 'a' } }],
            }),
            await encode({
                ...valid,
                log: [{ ...entry, at: '0', op: { op: 'remove', target: 'a' } }],
            }),
            await encode({
                ...valid,
                log: [{ ...entry, grouped: 1, op: { op: 'remove', target: 'a' } }],
            }),
            // grouped joins the previous entry, so the first can’t be grouped
            await encode({ ...valid, log: [{ ...entry, grouped: true, op: removeA }] }),
            // too long, or too many nodes
            await encode({
                ...valid,
                log: Array.from({ length: MAX_SERIALIZED_ENTRIES + 1 }, (_, index) => ({
                    ...entry,
                    op: { op: 'update', props: { index }, target: 'a' },
                })),
            }),
            await encode({
                ...valid,
                log: [
                    {
                        ...entry,
                        op: {
                            node: {
                                children: Array.from(
                                    { length: MAX_SERIALIZED_NODES },
                                    (_, index) => ({
                                        id: `n${index}`,
                                        props: {},
                                        type: 'Box',
                                    }),
                                ),
                                id: 'big',
                                props: {},
                                type: 'Box',
                            },
                            op: 'insert',
                            parent: 'root',
                        },
                    },
                ],
            }),
            await encode({
                ...valid,
                log: [
                    {
                        ...entry,
                        op: { op: 'update', props: {}, target: 'a', unset: 'x' },
                    },
                ],
            }),
            // $-prefixed node ids and prop keys are reserved
            await encode({ ...valid, doc: { ...createDoc(), id: '$self' } }),
            await encode({ ...valid, doc: { ...createDoc(), props: { $action: [] } } }),
            await encode({
                ...valid,
                log: [
                    {
                        ...entry,
                        op: {
                            node: { id: '$x', props: {}, type: 'Box' },
                            op: 'insert',
                            parent: 'root',
                        },
                    },
                ],
            }),
            await encode({
                ...valid,
                log: [
                    {
                        ...entry,
                        op: { op: 'update', props: { $x: 1 }, target: 'a' },
                    },
                ],
            }),
            // well formed, but doesn’t apply to the document
            await encode({ ...valid, log: [{ ...entry, op: insertA }] }),
            await encode({
                ...valid,
                log: [{ ...entry, op: { op: 'remove', target: 'zzz' } }],
            }),
        ];
        for (const input of inputs) {
            // oxlint-disable-next-line no-await-in-loop
            const result = await deserialize(input);
            expect(result.ok, input).toBe(false);
            expect(result).toHaveProperty('error', expect.any(String));
        }
    });

    it('rejects input that decompresses to more than the size limit', async () => {
        const huge = await encode({ padding: 'x'.repeat(5 * 1024 * 1024) });
        expect(huge.length).toBeLessThan(20_000);
        expect(await deserialize(huge)).toEqual({
            error: 'Serialized state is too large',
            ok: false,
        });
    });
});
