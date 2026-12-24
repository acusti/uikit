import { applyOp, assertNodeSpec, StageError, walkNodes } from './document.js';
import { isRecord } from './guards.js';
import { seek } from './history.js';
import { defaultGenerateId } from './resolve.js';
import type { LogEntry, NodeSpec, Op, StageState } from './types.js';

export type DeserializeResult =
    | { error: string; ok: false }
    | { ok: true; state: StageState };

/** Version of the serialized format */
export const SERIALIZATION_VERSION = 1;

/** Most log entries a serialized state holds (serialize keeps those nearest the cursor) */
export const MAX_SERIALIZED_ENTRIES = 2000;

/**
 * Most nodes the document of a serialized state may hold at any point in its
 * log. Each replayed op costs time proportional to the document’s size, so
 * with MAX_SERIALIZED_ENTRIES this bounds the time deserialize spends on a
 * crafted link.
 */
export const MAX_SERIALIZED_NODES = 3000;

/** Upper bound on the decompressed size of a serialized state, in bytes */
const MAX_DECOMPRESSED_BYTES = 4 * 1024 * 1024;

/**
 * Restores a state serialized with serialize(), giving its log entries (and
 * groups) fresh ids. Never throws: malformed, truncated, oversized or
 * tampered input (including a log that doesn’t replay onto its document)
 * resolves to `{ ok: false, error }`.
 */
export async function deserialize(
    input: string,
    { generateId = defaultGenerateId }: { generateId?: () => string } = {},
): Promise<DeserializeResult> {
    try {
        const json = await decompress(fromBase64Url(input.trim()));
        return { ok: true, state: parse(JSON.parse(json) as unknown, generateId) };
    } catch (error) {
        return {
            error: error instanceof Error ? error.message : String(error),
            ok: false,
        };
    }
}

/**
 * Serializes the document, log and cursor into a compact, URL-safe string
 * (deflate-raw, base64url). Inverses and entry ids aren’t stored: inverses
 * are recomputed by replaying the log from the document at the start of it,
 * and entries get new ids when the string is deserialized. A log over
 * deserialize’s caps is cut to fit, so every link a stage makes can be
 * opened: it keeps at most MAX_SERIALIZED_ENTRIES entries, those before the
 * cursor first, and leaves out any stretch of history or redo tail in which
 * the document passed MAX_SERIALIZED_NODES. Rejects with a StageError,
 * rather than make a link deserialize would refuse, if the document at the
 * cursor has more than MAX_SERIALIZED_NODES or the state is over 4 MB
 * before compression (e.g. a prop holding a large data URL).
 */
export async function serialize(state: StageState): Promise<string> {
    const { end, start } = shareWindow(state);
    const log = state.log.slice(start, end);
    const payload: SerializedState = {
        cursor: state.cursor - start,
        doc: seek(state, start).doc,
        log: log.map(({ actor, at, group, op }, index) => {
            // only whether an entry joins the previous one’s group is stored
            const grouped = group !== undefined && log[index - 1]?.group === group;
            return grouped ? { actor, at, grouped, op } : { actor, at, op };
        }),
        v: SERIALIZATION_VERSION,
    };
    const json = JSON.stringify(payload);
    // decompress counts UTF-8 bytes, so measure the same way
    if (new TextEncoder().encode(json).byteLength > MAX_DECOMPRESSED_BYTES) {
        throw new StageError('The stage is too big to share');
    }
    return toBase64Url(await compress(json));
}

// Internals

type SerializedEntry = Pick<LogEntry, 'actor' | 'at' | 'op'> & { grouped?: true };

type SerializedState = {
    cursor: number;
    doc: StageState['doc'];
    log: Array<SerializedEntry>;
    v: number;
};

async function compress(text: string): Promise<Uint8Array> {
    const stream = new Blob([text])
        .stream()
        .pipeThrough(new CompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Counts the objects in a node tree, stopping early once past the limit */
function countNodes(node: unknown): number {
    let count = 0;
    const stack = [node];
    while (stack.length > 0 && count <= MAX_SERIALIZED_NODES) {
        const next = stack.pop();
        if (!isRecord(next)) continue;
        count++;
        if (Array.isArray(next.children)) {
            for (const child of next.children as Array<unknown>) stack.push(child);
        }
    }
    return count;
}

async function decompress(bytes: Uint8Array): Promise<string> {
    const stream = new Blob([bytes as Uint8Array<ArrayBuffer>])
        .stream()
        .pipeThrough(new DecompressionStream('deflate-raw'));
    const reader = stream.getReader();
    const chunks: Array<Uint8Array> = [];
    let size = 0;
    for (;;) {
        // oxlint-disable-next-line no-await-in-loop -- chunks arrive in order
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_DECOMPRESSED_BYTES) {
            await reader.cancel();
            throw new StageError('Serialized state is too large');
        }
        chunks.push(value);
    }
    const bytesOut = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
        bytesOut.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(bytesOut);
}

function fromBase64Url(text: string): Uint8Array {
    if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) {
        throw new StageError('Serialized state isn’t base64url');
    }
    const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
}

function isOp(value: unknown): value is Op {
    if (!isRecord(value)) return false;
    const isRef = (ref: unknown) => typeof ref === 'string' && ref.length > 0;
    switch (value.op) {
        case 'insert':
            return (
                isRef(value.parent) &&
                isRecord(value.node) &&
                (value.index === undefined || Number.isInteger(value.index))
            );
        case 'move':
            return (
                isRef(value.parent) &&
                isRef(value.target) &&
                Number.isInteger(value.index)
            );
        case 'remove':
            return isRef(value.target);
        case 'update':
            return (
                isRef(value.target) &&
                isRecord(value.props) &&
                (value.unset === undefined ||
                    (Array.isArray(value.unset) &&
                        value.unset.every((key) => typeof key === 'string')))
            );
        default:
            return false;
    }
}

function parse(value: unknown, generateId: () => string): StageState {
    if (!isRecord(value)) throw new StageError('Serialized state isn’t an object');
    if (value.v !== SERIALIZATION_VERSION) {
        throw new StageError(`Unsupported serialization version: ${String(value.v)}`);
    }
    const { cursor, doc, log } = value;
    assertNodeSpec(doc);
    if (!Array.isArray(log)) throw new StageError('Serialized log isn’t a list');
    if (log.length > MAX_SERIALIZED_ENTRIES) {
        throw new StageError('Serialized log is too long');
    }
    // the document’s size as the log replays, which bounds each op’s cost
    let nodes = countNodes(doc);
    const assertNodes = () => {
        if (nodes > MAX_SERIALIZED_NODES) {
            throw new StageError('Serialized state has too many nodes');
        }
    };
    assertNodes();
    if (
        !Number.isInteger(cursor) ||
        (cursor as number) < 0 ||
        (cursor as number) > log.length
    ) {
        throw new StageError('Serialized cursor is out of range');
    }

    // replay the whole log to recompute inverses (and check that it applies)
    let current = doc;
    const entries: Array<LogEntry> = [];
    log.forEach((entry: unknown, index) => {
        if (
            !isRecord(entry) ||
            typeof entry.at !== 'number' ||
            !(
                entry.actor === 'user' ||
                (typeof entry.actor === 'string' && entry.actor.startsWith('node:'))
            ) ||
            !(entry.grouped === undefined || (entry.grouped === true && index > 0)) ||
            !isOp(entry.op)
        ) {
            throw new StageError(`Serialized log entry ${index} is malformed`);
        }
        if (entry.op.op === 'insert') {
            nodes += countNodes(entry.op.node);
            assertNodes();
        }
        const result = applyOp(current, entry.op);
        current = result.doc;
        if (result.inverse.op === 'insert') nodes -= countNodes(result.inverse.node);
        const restored: LogEntry = {
            actor: entry.actor as LogEntry['actor'],
            at: entry.at,
            id: generateId(),
            inverse: result.inverse,
            op: entry.op,
        };
        if (entry.grouped) {
            const previous = entries[index - 1];
            previous.group ??= generateId();
            restored.group = previous.group;
        }
        entries.push(restored);
    });
    return seek({ cursor: entries.length, doc: current, log: entries }, cursor as number);
}

/**
 * Picks the slice of the log a link keeps: at most MAX_SERIALIZED_ENTRIES
 * entries, those before the cursor first, cut short wherever the document
 * would pass MAX_SERIALIZED_NODES, which parse rejects.
 */
function shareWindow({ cursor, doc, log }: StageState): { end: number; start: number } {
    const sizeOf = (node: NodeSpec) => {
        let size = 0;
        walkNodes(node, () => {
            size++;
        });
        return size;
    };
    // docSizes[i]: nodes in the document with the first i entries applied
    const docSizes = new Array<number>(log.length + 1);
    docSizes[cursor] = sizeOf(doc);
    if (docSizes[cursor] > MAX_SERIALIZED_NODES) {
        throw new StageError('The stage has too many nodes to share');
    }
    for (let i = cursor; i < log.length; i++) {
        const { inverse, op } = log[i];
        docSizes[i + 1] = docSizes[i] + sizeChange(op, inverse, sizeOf);
    }
    for (let i = cursor - 1; i >= 0; i--) {
        const { inverse, op } = log[i];
        docSizes[i] = docSizes[i + 1] - sizeChange(op, inverse, sizeOf);
    }

    let start = Math.max(0, cursor - MAX_SERIALIZED_ENTRIES);
    let end = Math.min(log.length, start + MAX_SERIALIZED_ENTRIES);
    // the redo tail stops before the document first gets too big, and the
    // history starts after the last point at which it was too big
    for (let i = cursor + 1; i <= end; i++) {
        if (docSizes[i] > MAX_SERIALIZED_NODES) {
            end = i - 1;
            break;
        }
    }
    for (let i = cursor - 1; i >= start; i--) {
        if (docSizes[i] > MAX_SERIALIZED_NODES) {
            start = i + 1;
            break;
        }
    }
    return { end, start };
}

/** How many nodes an entry adds to the document (negative for a remove) */
function sizeChange(op: Op, inverse: Op, sizeOf: (node: NodeSpec) => number): number {
    if (op.op === 'insert') return sizeOf(op.node);
    if (inverse.op === 'insert') return -sizeOf(inverse.node);
    return 0;
}

function toBase64Url(bytes: Uint8Array): string {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/[=]+$/, '');
}
