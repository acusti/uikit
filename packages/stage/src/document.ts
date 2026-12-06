import type { NodeSpec, Op, PropValue, StageDocument } from './types.js';

export type FoundNode = {
    /** Index of the node among its parent’s children (-1 for the root) */
    index: number;
    node: NodeSpec;
    parent: NodeSpec | null;
};

type Located = FoundNode & {
    /** Child indices from the root down to the node */
    path: Array<number>;
};

export class StageError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'StageError';
    }
}

/**
 * Applies a concrete op (node ids for refs, a numeric index) to the document
 * without mutating it. Returns the new document and the op that undoes it.
 * Throws a StageError if the op doesn’t fit the document.
 */
export function applyOp(doc: StageDocument, op: Op): { doc: StageDocument; inverse: Op } {
    switch (op.op) {
        case 'insert': {
            const parent = locateOrThrow(doc, op.parent);
            const children = parent.node.children ?? [];
            const index = op.index ?? children.length;
            assertIndex(index, children.length);
            assertNodeSpec(op.node);
            assertDepth(parent.path.length + 1 + heightOf(op.node));
            // one walk of the document against the (usually few) new ids
            const newIds = collectIds(op.node);
            walkNodes(doc, ({ id }) => {
                if (newIds.has(id)) throw new StageError(`Duplicate node id: ${id}`);
            });
            return {
                doc: replaceAt(doc, parent.path, {
                    ...parent.node,
                    children: splice(children, index, 0, op.node),
                }),
                inverse: { op: 'remove', target: op.node.id },
            };
        }
        case 'move': {
            const target = locateOrThrow(doc, op.target);
            if (!target.parent) throw new StageError('Can’t move the root node');
            const newParent = locateOrThrow(doc, op.parent);
            if (isPrefix(target.path, newParent.path)) {
                throw new StageError(`Can’t move ${target.node.id} into itself`);
            }
            const oldParentId = target.parent.id;
            const detached = removeAt(doc, target.path);
            // the new parent may have shifted if it followed the target
            const parent = locateOrThrow(detached, op.parent);
            const children = parent.node.children ?? [];
            assertIndex(op.index, children.length);
            assertDepth(parent.path.length + 1 + heightOf(target.node));
            return {
                doc: replaceAt(detached, parent.path, {
                    ...parent.node,
                    children: splice(children, op.index, 0, target.node),
                }),
                inverse: {
                    index: target.index,
                    op: 'move',
                    parent: oldParentId,
                    target: target.node.id,
                },
            };
        }
        case 'remove': {
            const target = locateOrThrow(doc, op.target);
            if (!target.parent) throw new StageError('Can’t remove the root node');
            return {
                doc: removeAt(doc, target.path),
                inverse: {
                    index: target.index,
                    node: target.node,
                    op: 'insert',
                    parent: target.parent.id,
                },
            };
        }
        case 'update': {
            const target = locateOrThrow(doc, op.target);
            const props: Record<string, PropValue> = { ...target.node.props };
            const inverseProps: Record<string, PropValue> = {};
            const inverseUnset: Array<string> = [];
            const keys = [...Object.keys(op.props), ...(op.unset ?? [])];
            // JSON.parse makes __proto__ an own key, which assigning would turn
            // into a prototype change rather than a prop
            if (keys.includes('__proto__')) {
                throw new StageError('__proto__ isn’t a valid prop name');
            }
            const reserved = keys.find((key) => key.startsWith('$'));
            if (reserved !== undefined) {
                throw new StageError(
                    `Prop names starting with $ are reserved: ${reserved}`,
                );
            }
            for (const key of new Set(keys)) {
                if (Object.hasOwn(target.node.props, key)) {
                    inverseProps[key] = target.node.props[key];
                } else {
                    inverseUnset.push(key);
                }
            }
            for (const key of op.unset ?? []) delete props[key];
            Object.assign(props, op.props);
            const inverse: Op = {
                op: 'update',
                props: inverseProps,
                target: target.node.id,
            };
            if (inverseUnset.length) inverse.unset = inverseUnset;
            return {
                doc: replaceAt(doc, target.path, { ...target.node, props }),
                inverse,
            };
        }
        default: {
            throw new StageError(
                `Unknown op: ${JSON.stringify((op as { op: unknown }).op)}`,
            );
        }
    }
}

/** Throws a StageError if depth (levels below the root) is over the limit, 256 */
export function assertDepth(depth: number) {
    if (depth > MAX_DEPTH) throw new StageError('Node tree is too deep');
}

/** Throws a StageError unless value is a well-formed NodeSpec tree with unique ids */
export function assertNodeSpec(value: unknown): asserts value is NodeSpec {
    const ids = new Set<string>();
    const visit = (node: unknown, depth: number) => {
        assertDepth(depth);
        if (!isRecord(node)) throw new StageError('Node is not an object');
        if (typeof node.id !== 'string' || !node.id) {
            throw new StageError('Node id must be a non-empty string');
        }
        if (node.id.startsWith('$')) {
            throw new StageError(`Node ids starting with $ are reserved: ${node.id}`);
        }
        if (ids.has(node.id)) throw new StageError(`Duplicate node id: ${node.id}`);
        ids.add(node.id);
        if (typeof node.type !== 'string') {
            throw new StageError(`Node ${node.id} has no type`);
        }
        if (!isRecord(node.props)) {
            throw new StageError(`Node ${node.id} props must be an object`);
        }
        if (Object.hasOwn(node.props, '__proto__')) {
            throw new StageError(`Node ${node.id} props can’t have a __proto__ key`);
        }
        const reserved = Object.keys(node.props).find((key) => key.startsWith('$'));
        if (reserved !== undefined) {
            throw new StageError(`Prop names starting with $ are reserved: ${reserved}`);
        }
        if (node.label !== undefined && typeof node.label !== 'string') {
            throw new StageError(`Node ${node.id} label must be a string`);
        }
        if (node.children === undefined) return;
        if (!Array.isArray(node.children)) {
            throw new StageError(`Node ${node.id} children must be an array`);
        }
        for (const child of node.children as Array<unknown>) {
            if (typeof child !== 'string') visit(child, depth + 1);
        }
    };
    visit(value, 0);
}

export function collectIds(node: NodeSpec, ids = new Set<string>()): Set<string> {
    walkNodes(node, (descendant) => {
        ids.add(descendant.id);
    });
    return ids;
}

/** Finds the node with the given id, along with its parent and position */
export function findNode(doc: StageDocument, id: string): FoundNode | null {
    const located = locate(doc, id);
    if (!located) return null;
    const { index, node, parent } = located;
    return { index, node, parent };
}

/** The name a node is shown by: its label, or its type if it has none */
export function getLabel(node: NodeSpec): string {
    return node.label ?? node.type;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Calls fn for node and each of its descendants, depth first */
export function walkNodes(node: NodeSpec, fn: (node: NodeSpec) => void) {
    fn(node);
    for (const child of node.children ?? []) {
        if (typeof child !== 'string') walkNodes(child, fn);
    }
}

// Internals

/** Maximum depth of a node below the root */
const MAX_DEPTH = 256;

function assertIndex(index: number, length: number) {
    if (!Number.isInteger(index) || index < 0 || index > length) {
        throw new StageError(`Index ${index} is out of range 0–${length}`);
    }
}

/** Number of levels below node (0 for a node without child nodes) */
function heightOf(node: NodeSpec): number {
    let height = 0;
    for (const child of node.children ?? []) {
        if (typeof child !== 'string') height = Math.max(height, heightOf(child) + 1);
    }
    return height;
}

function isPrefix(prefix: Array<number>, path: Array<number>) {
    return prefix.length <= path.length && prefix.every((value, i) => value === path[i]);
}

/** Like findNode, plus the node’s path (linear in the size of the tree) */
function locate(doc: StageDocument, id: string): Located | null {
    const path: Array<number> = [];
    const visit = (
        node: NodeSpec,
        parent: NodeSpec | null,
        index: number,
    ): Located | null => {
        if (node.id === id) return { index, node, parent, path: path.slice() };
        const children = node.children ?? [];
        for (let i = 0; i < children.length; i++) {
            const child = children[i];
            if (typeof child === 'string') continue;
            path.push(i);
            const found = visit(child, node, i);
            path.pop();
            if (found) return found;
        }
        return null;
    };
    return visit(doc, null, -1);
}

function locateOrThrow(doc: StageDocument, id: string): Located {
    const located = locate(doc, id);
    if (!located) throw new StageError(`No node with id ${id}`);
    return located;
}

function nodeAt(doc: StageDocument, path: Array<number>): NodeSpec {
    let node = doc;
    for (const index of path) node = node.children![index] as NodeSpec;
    return node;
}

function removeAt(doc: StageDocument, path: Array<number>): StageDocument {
    const parentPath = path.slice(0, -1);
    const { children = [], ...parent } = nodeAt(doc, parentPath);
    const remaining = splice(children, path[path.length - 1], 1);
    // an empty children list is left out, so removing the last child of a node
    // that had none before an insert restores it exactly
    return replaceAt(
        doc,
        parentPath,
        remaining.length ? { ...parent, children: remaining } : parent,
    );
}

/** Returns a copy of doc with the node at path replaced, copying only its ancestors */
function replaceAt(
    node: NodeSpec,
    path: Array<number>,
    next: NodeSpec,
    depth = 0,
): NodeSpec {
    if (depth === path.length) return next;
    const index = path[depth];
    const children = node.children!;
    const child = children[index] as NodeSpec;
    return {
        ...node,
        children: splice(children, index, 1, replaceAt(child, path, next, depth + 1)),
    };
}

function splice<T>(
    items: Array<T>,
    start: number,
    deleteCount: number,
    ...insert: Array<T>
) {
    const copy = items.slice();
    copy.splice(start, deleteCount, ...insert);
    return copy;
}
