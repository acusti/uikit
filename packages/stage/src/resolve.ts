import uniquify from '@acusti/uniquify';

import {
    applyOp,
    assertDepth,
    collectIds,
    findNode,
    getLabel,
    isRecord,
    StageError,
    walkNodes,
} from './document.js';
import type {
    ActionSpec,
    CloneSpec,
    EventPayload,
    JsonValue,
    NodeSpec,
    NodeTemplate,
    Op,
    OpTemplate,
    PropValue,
    StageDocument,
} from './types.js';

export type ResolveOptions = {
    /** Returns a new node id; defaults to a random 8-character string */
    generateId?: () => string;
    /** The node that `$self`, `$parent` and `'after-self'` refer to */
    self?: string;
};

const OP_KINDS = new Set(['insert', 'move', 'remove', 'update']);

/** Returns a random 8-character base-36 id */
export function defaultGenerateId(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    let id = '';
    for (const byte of bytes) id += (byte % 36).toString(36);
    return id;
}

/** Whether a prop value is an ActionSpec, i.e. an object with an `$action` key */
export function isActionSpec(value: unknown): value is ActionSpec {
    return isRecord(value) && Object.hasOwn(value, '$action');
}

/**
 * Resolves an action into the concrete ops it dispatches, in order. `$self`
 * and `$parent` refer to the node the action belongs to and its parent at the
 * time the action fires; `$item` and `$value` (optionally with a path, e.g.
 * `$item.value`) refer to the event payload. Every inserted node gets fresh
 * ids. Throws a StageError if the action is malformed or doesn’t fit the
 * document.
 */
export function resolveAction(
    doc: StageDocument,
    action: ActionSpec,
    {
        generateId,
        payload = {},
        self,
    }: Omit<ResolveOptions, 'self'> & { payload?: EventPayload; self: string },
): Array<Op> {
    if (!isActionSpec(action)) throw new StageError('Malformed action');
    const located = findNode(doc, self);
    if (!located) throw new StageError(`No node with id ${self}`);
    const parent = located.parent?.id ?? null;
    const substitute = (value: unknown): unknown => {
        if (typeof value === 'string') {
            if (value === '$self') return self;
            if (value === '$parent') {
                if (parent === null) throw new StageError('The root node has no $parent');
                return parent;
            }
            const match = /^\$(item|value)(?:\.(.+))?$/.exec(value);
            if (match) {
                const root = match[1] === 'item' ? payload.item : payload.value;
                return toJson(getPath(root, match[2]));
            }
            return value;
        }
        if (Array.isArray(value)) return value.map(substitute);
        if (isRecord(value)) {
            return Object.fromEntries(
                Object.entries(value).map(([key, item]) => [key, substitute(item)]),
            );
        }
        return value;
    };

    const body: unknown = action.$action;
    let templates: unknown;
    if (Array.isArray(body)) {
        templates = body;
    } else if (isRecord(body) && typeof body.match === 'string' && isRecord(body.cases)) {
        const { cases } = body;
        const value = substitute(body.match);
        const key =
            value === null ||
            typeof value === 'string' ||
            typeof value === 'number' ||
            typeof value === 'boolean'
                ? String(value)
                : null;
        templates =
            (key !== null && Object.hasOwn(cases, key) ? cases[key] : null) ??
            body.default ??
            [];
    } else {
        throw new StageError('Malformed action');
    }
    if (!Array.isArray(templates)) throw new StageError('Malformed action case');

    const ops: Array<Op> = [];
    let current = doc;
    for (const template of templates as Array<OpTemplate>) {
        const op = resolveTemplate(
            current,
            substituteTemplate(template, substitute),
            { generateId, self },
            true,
        );
        current = applyOp(current, op).doc;
        ops.push(op);
    }
    return ops;
}

/**
 * Resolves an op template into a concrete op for the given document: `$self`
 * and `$parent` become ids, `'after-self'` becomes an index, and an inserted
 * node becomes a complete NodeSpec (a clone or a template filled in with
 * generated ids) whose nodes are labelled uniquely with @acusti/uniquify.
 */
export function resolveOp(
    doc: StageDocument,
    template: OpTemplate,
    options: ResolveOptions = {},
): Op {
    return resolveTemplate(doc, template, options, false);
}

// Internals

function getPath(value: JsonValue | undefined, path: string | undefined): unknown {
    if (!path) return value;
    let current: unknown = value;
    for (const key of path.split('.')) {
        // only own properties, so a path like $item.constructor is just missing
        if (
            !(isRecord(current) || Array.isArray(current)) ||
            !Object.hasOwn(current, key)
        ) {
            return undefined;
        }
        current = (current as Record<string, unknown>)[key];
    }
    return current;
}

function isCloneSpec(value: unknown): value is CloneSpec {
    return isRecord(value) && Object.hasOwn(value, 'clone');
}

/**
 * The name a taken label is made unique from: the node’s type when its label
 * is the type, alone or followed by a number of 2 or more (“Dropdown”,
 * “Dropdown 3”), so the node takes the first free name of its type, and the
 * label itself otherwise (“Hero” gives “Hero 2”)
 */
function labelBase({ label, type }: NodeSpec): string {
    if (label === undefined || label === type) return type;
    const counter = label.startsWith(`${type} `) ? label.slice(type.length + 1) : '';
    return /^(?:[2-9]|[1-9][0-9]+)$/.test(counter) ? type : label;
}

function resolveIndex(
    doc: StageDocument,
    index: unknown,
    parent: string,
    self: string | undefined,
): number | undefined {
    if (index === undefined || Number.isInteger(index))
        return index as number | undefined;
    if (index !== 'after-self')
        throw new StageError(`Invalid index: ${JSON.stringify(index)}`);
    if (self === undefined) throw new StageError('after-self needs a $self');
    const located = findNode(doc, self);
    if (!located) throw new StageError(`No node with id ${self}`);
    if (located.parent?.id !== parent) {
        throw new StageError('after-self only applies to inserts into $parent');
    }
    return located.index + 1;
}

function resolveNode(
    doc: StageDocument,
    template: unknown,
    { generateId = defaultGenerateId, self }: ResolveOptions,
    freshIds: boolean,
): NodeSpec {
    const usedIds = collectIds(doc);
    let source: unknown = template;
    if (isCloneSpec(template)) {
        const id = resolveRef(doc, template.clone, self);
        const located = findNode(doc, id);
        if (!located) throw new StageError(`No node with id ${id}`);
        source = located.node;
        freshIds = true;
    }
    const nextId = () => {
        for (let attempt = 0; attempt < 100; attempt++) {
            const id = generateId();
            if (id && !id.startsWith('$') && !usedIds.has(id)) return id;
        }
        throw new StageError('Couldn’t generate a valid, unique node id');
    };
    const build = (value: unknown, depth: number): NodeSpec => {
        assertDepth(depth);
        if (!isRecord(value)) throw new StageError('Node is not an object');
        const { children, id, label, props, type } = value as NodeTemplate;
        if (typeof type !== 'string') throw new StageError('Node has no type');
        if (!isRecord(props)) throw new StageError('Node props must be an object');
        if (label !== undefined && typeof label !== 'string') {
            throw new StageError('Node label must be a string');
        }
        if (children !== undefined && !Array.isArray(children)) {
            throw new StageError('Node children must be an array');
        }
        let nodeId: string;
        if (freshIds || id === undefined) {
            nodeId = nextId();
        } else if (typeof id !== 'string' || !id) {
            throw new StageError('Node id must be a non-empty string');
        } else if (id.startsWith('$')) {
            throw new StageError(`Node ids starting with $ are reserved: ${id}`);
        } else if (usedIds.has(id)) {
            throw new StageError(`Duplicate node id: ${id}`);
        } else {
            nodeId = id;
        }
        usedIds.add(nodeId);
        const node: NodeSpec = {
            id: nodeId,
            props: structuredClone(props) as Record<string, PropValue>,
            type,
        };
        // an empty label (e.g. from a missing $value) falls back to the type
        if (label) node.label = label;
        if (children !== undefined && children.length > 0) {
            node.children = children.map((child) =>
                typeof child === 'string' ? child : build(child, depth + 1),
            );
        }
        return node;
    };
    const node = build(source, 0);

    const labels: Array<string> = [];
    walkNodes(doc, (existing) => {
        labels.push(getLabel(existing));
    });
    walkNodes(node, (inserted) => {
        // a free label is kept; a taken one (always, for a clone) counts from
        // labelBase. uniquify returns its value as is exactly when it’s free
        const own = getLabel(inserted);
        const label =
            uniquify({ items: labels, value: own }) === own
                ? own
                : uniquify({ items: labels, value: labelBase(inserted) });
        inserted.label = label;
        labels.push(label);
    });
    return node;
}

function resolveRef(doc: StageDocument, ref: unknown, self: string | undefined): string {
    if (typeof ref !== 'string' || !ref)
        throw new StageError('A node ref must be a string');
    if (ref !== '$self' && ref !== '$parent') return ref;
    if (self === undefined) throw new StageError(`${ref} needs a $self`);
    if (ref === '$self') return self;
    const located = findNode(doc, self);
    if (!located) throw new StageError(`No node with id ${self}`);
    if (!located.parent) throw new StageError('The root node has no $parent');
    return located.parent.id;
}

/** resolveOp, optionally giving every inserted node a fresh id (for actions) */
function resolveTemplate(
    doc: StageDocument,
    template: OpTemplate,
    options: ResolveOptions,
    freshIds: boolean,
): Op {
    if (!isRecord(template) || !OP_KINDS.has(template.op)) {
        throw new StageError('Malformed op');
    }
    const ref = (value: unknown) => resolveRef(doc, value, options.self);
    switch (template.op) {
        case 'insert': {
            const parent = ref(template.parent);
            const index = resolveIndex(doc, template.index, parent, options.self);
            const node = resolveNode(doc, template.node, options, freshIds);
            return index === undefined
                ? { node, op: 'insert', parent }
                : { index, node, op: 'insert', parent };
        }
        case 'move': {
            if (!Number.isInteger(template.index)) {
                throw new StageError('A move needs an integer index');
            }
            return {
                index: template.index,
                op: 'move',
                parent: ref(template.parent),
                target: ref(template.target),
            };
        }
        case 'remove': {
            return { op: 'remove', target: ref(template.target) };
        }
        case 'update': {
            if (!isRecord(template.props))
                throw new StageError('Update props must be an object');
            const { unset } = template;
            if (
                unset !== undefined &&
                !(Array.isArray(unset) && unset.every((key) => typeof key === 'string'))
            ) {
                throw new StageError('Update unset must be a list of prop names');
            }
            const op: Op = {
                op: 'update',
                props: { ...template.props },
                target: ref(template.target),
            };
            if (unset !== undefined && unset.length > 0) op.unset = [...unset];
            return op;
        }
    }
}

function substituteNode(
    node: Record<string, unknown>,
    substitute: (value: unknown) => unknown,
): Record<string, unknown> {
    const result = { ...node };
    // labels and text children stay strings
    const substituteText = (text: string) => {
        const value = substitute(text);
        if (typeof value === 'string') return value;
        return value === null ? '' : JSON.stringify(value);
    };
    if (isRecord(result.props)) result.props = substituteProps(result.props, substitute);
    if (typeof result.label === 'string') result.label = substituteText(result.label);
    if (Array.isArray(result.children)) {
        result.children = result.children.map((child: unknown) => {
            if (typeof child === 'string') return substituteText(child);
            return isRecord(child) ? substituteNode(child, substitute) : child;
        });
    }
    return result;
}

function substituteProps(
    props: Record<string, unknown>,
    substitute: (value: unknown) => unknown,
) {
    // only a prop’s whole value can be an action, which refers to its own node
    // when it fires, so it is left alone
    return Object.fromEntries(
        Object.entries(props).map(([key, value]) => [
            key,
            isActionSpec(value) ? value : substitute(value),
        ]),
    );
}

function substituteTemplate(
    template: OpTemplate,
    substitute: (value: unknown) => unknown,
): OpTemplate {
    if (!isRecord(template)) throw new StageError('Malformed op');
    const result: Record<string, unknown> = { ...template };
    for (const key of ['parent', 'target']) {
        if (key in result) result[key] = substitute(result[key]);
    }
    if (isRecord(result.props)) result.props = substituteProps(result.props, substitute);
    if (isCloneSpec(result.node)) {
        result.node = { clone: substitute(result.node.clone) };
    } else if (isRecord(result.node)) {
        result.node = substituteNode(result.node, substitute);
    }
    return result as OpTemplate;
}

/** Coerces a payload value to JSON so it can be logged and serialized */
function toJson(value: unknown): JsonValue {
    if (value === undefined) return null;
    try {
        return JSON.parse(JSON.stringify(value)) as JsonValue;
    } catch {
        throw new StageError('Event payload isn’t serializable');
    }
}
