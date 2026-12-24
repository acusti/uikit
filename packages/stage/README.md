# @acusti/uikit-stage

`@acusti/uikit-stage` is the data layer of the Stage on uikit.acusti.ca: a
document that’s a tree of component nodes, the four ops that change it, an
action language that lets a node’s props dispatch ops, an undoable event
log, and a URL-safe serialization for sharing a stage as a link. It’s pure
TypeScript with no React dependency; `createStage` returns a store that
fits React’s `useSyncExternalStore`.

It’s an internal workspace package of this repo, not published to npm. In
this repo, `packages/site` uses it for the Playgrounds: its types, its
`isActionSpec` to tell an action from a plain prop value, and
`createState`, `serialize` and `deserialize` for their share links, each a
document of one node with an empty log. Nothing uses the ops, the action
language or the store yet, because the Stage page is switched off
(`IS_STAGE_ENABLED` in `packages/site/src/router.ts`).

## Installation

There’s nothing to install from npm. A workspace in this repo depends on it
by name:

```json
{
    "dependencies": {
        "@acusti/uikit-stage": "workspace:^"
    }
}
```

Its exports point at `dist`, so run `bun run build` at the repo root (or
`bun run --filter '@acusti/uikit-stage' build`) before another workspace
imports it. Its tests run with `bunx vitest run packages/stage` from the
root.

## Quick Start

```ts
import {
    createStage,
    deserialize,
    type StageDocument,
} from '@acusti/uikit-stage';

const doc: StageDocument = {
    children: [
        {
            id: 'menu',
            props: { placeholder: 'Pick one' },
            type: 'Dropdown',
        },
    ],
    id: 'root',
    props: {},
    type: 'Stage',
};

const stage = createStage(doc);

// insert a copy of the dropdown right after it
stage.dispatch(
    {
        index: 'after-self',
        node: { clone: '$self' },
        op: 'insert',
        parent: '$parent',
    },
    { self: 'menu' },
);
stage.dispatch({
    op: 'update',
    props: { placeholder: 'Choose' },
    target: 'menu',
});
stage.getState().log.length; // 2

stage.undo();
stage.getState().cursor; // 1

const result = await deserialize(await stage.serialize());
if (result.ok) createStage(result.state).getState().cursor; // 1
```

### Key Exports

- **`createStage`** (`(initial, options?) => Stage`): A store around a
  document and its log, with `dispatch`, `runAction`, `undo`, `redo`,
  `seek`, `serialize`, `getState` and `subscribe`.
- **`applyOp`** (`(doc, op) => { doc, inverse }`): Applies a concrete op
  without mutating `doc`, and returns the op that undoes it.
- **`resolveOp`** (`(doc, template, options?) => Op`): Turns an op
  template, with `$self`, `$parent`, `'after-self'`, clones and node
  templates, into a concrete op.
- **`resolveAction`** (`(doc, action, options) => Array<Op>`): Turns an
  action prop and an event payload into concrete ops.
- **`append`** (`(state, ops, options) => StageState`): Applies ops at the
  cursor and records them in the log; `undo`, `redo` and `seek` move
  through it.
- **`serialize`** (`(state) => Promise<string>`): Packs a state into a
  string for a URL.
- **`deserialize`** (`(input, options?) => Promise<DeserializeResult>`):
  Restores a serialized state, and never throws.

## Usage

### Document

A document is a tree of [`NodeSpec`](#types) nodes whose root is the Stage
itself. A node’s `children` mix nodes and text strings, and are left out
when empty.

Every node needs a non-empty, unique `id`, a `type` string and a `props`
object. Ids and prop names that start with `$` are reserved, and so is a
`__proto__` prop. Nodes can sit at most 256 levels below the root.

### Ops

An [`Op`](#types) is concrete: refs are node ids, and an insert without an
`index` appends. `index` counts text children, and a move’s `index` is the
node’s position in its new parent once it’s there. The four kinds of op are
the only way a document changes.

`applyOp(doc, op)` returns `{ doc, inverse }` without mutating `doc`, and
applying `inverse` to the result gives back an equal document. It throws a
`StageError` for an op that doesn’t fit the document, such as one that
names a missing node, uses an index out of range, repeats an id, removes or
moves the root, moves a node into itself, or nests deeper than 256 levels.

### Op templates

An [`OpTemplate`](#types) has the same shape as an `Op`, with three
differences:

- A ref is a [`NodeRef`](#types): an id, `$self` (the node given as `self`)
  or `$parent` (that node’s parent). Either one throws without a `self`,
  and `$parent` throws when `self` is the root.
- An insert’s `index` may be `'after-self'`, the position just after
  `self`. It only works when the insert’s `parent` is `self`’s parent;
  otherwise it throws.
- An insert’s `node` may be a [`NodeTemplate`](#types), whose ids are
  optional, or `{ clone: NodeRef }`, a deep copy of a node.

`resolveOp(doc, template, { self, generateId })` turns a template into an
`Op`. A template keeps the ids it gives and gets generated ids for the ones
it leaves out; a clone gets a fresh id for itself and every descendant. An
id that a template gives throws a `StageError` if another node already has
it or it starts with `$`.

### Labels

`resolveOp` also gives every inserted node, and each of its descendants, a
`label` that no other node has, using [@acusti/uniquify][] (which ignores
case):

- A label that’s free is kept. A node without a label uses its type.
- A taken label that’s the type, alone or followed by a number of 2 or
  more, takes the first free name for the type. Copying “Dropdown 3” gives
  “Dropdown” if no node has that name, then “Dropdown 2”, and so on,
  whichever earlier Dropdowns were deleted.
- Any other taken label counts up from itself: a copy of “Hero” is “Hero
  2”.

[@acusti/uniquify]:
    https://github.com/acusti/uikit/tree/main/packages/uniquify

### Actions

A prop whose value is an [`ActionSpec`](#types), an object with an
`$action` key, is a callback that dispatches ops. Its body is either a list
of op templates or a `match` on one value:

```json
{
    "onSubmitItem": {
        "$action": {
            "match": "$item.value",
            "cases": {
                "spawn": [
                    {
                        "op": "insert",
                        "parent": "$parent",
                        "index": "after-self",
                        "node": { "clone": "$self" }
                    }
                ],
                "delete": [{ "op": "remove", "target": "$self" }]
            },
            "default": []
        }
    }
}
```

`isActionSpec(value)` only checks for an own `$action` key, so any object
prop value with that key is an action. A `match` value that’s a string,
number, boolean or `null` picks the case with that key as a string. Any
other value, or a value with no case, runs `default`, or nothing.

`resolveAction(doc, action, { self, payload, generateId })` returns the
concrete ops, each resolved against the document the ones before it
produce. `$self` and `$parent` refer to the node that fired the action.
`$item` and `$value` refer to `payload.item` and `payload.value`, with an
optional dot path into them (`$item.value`); a path that doesn’t exist
gives `null`.

These references are replaced only where a string is exactly one of them,
and only in these places:

- an op’s `parent` and `target`, and the `match` value;
- the values in an update’s `props`, and in an inserted node’s `props`, at
  any depth, except a prop whose whole value is an action (that one
  resolves when it fires);
- an inserted node’s `label` and text children, as text: other JSON values
  are written out as JSON and `null` as an empty string (an empty label
  falls back to the type);
- `clone` in an inserted `{ clone }`.

Everything else stays as written, including `op`, `index`, `unset`, an
inserted node’s `type` and `id`, and a string like `'Hi $value'`. Nodes
inserted by an action always get fresh ids, even where the template gives
one.

### Event log

A [`StageState`](#types) is `{ doc, log, cursor }`, where `doc` is the
document with the first `cursor` entries of `log` applied. Each
[`LogEntry`](#types) is `{ id, at, actor, op, inverse, group? }`. `actor`
is `'user'` or `node:<id>`.

- `createState(doc)` starts an empty log. It throws a `StageError` if `doc`
  breaks a rule from [Document](#document), so a bad starting document
  fails at once rather than on a later undo or share.
- `append(state, ops, { at, actor, coalesceWindow, generateId })` applies
  ops at the cursor and drops the redo tail. Ops appended together share a
  `group`, which `undo` and `redo` treat as one step. It throws a
  `StageError`, leaving the state as it was, if an op doesn’t fit.
- `undo(state)`, `redo(state)` and `seek(state, index)` move the cursor by
  applying ops or inverses. `seek` clamps `index` to the log.

An update merges into the last entry instead of adding one when all of
these hold: it’s appended alone; the cursor is at the end of the log; the
last entry is an ungrouped update to the same node by the same actor; both
touch the same set of keys, counting `props` and `unset` together; and its
`at` is no earlier than the last entry’s and at most `coalesceWindow` ms
after it. The merged entry keeps its first inverse, so undo returns to the
state before the first edit, and takes the new `at`, so a steady stream of
edits keeps merging. A `coalesceWindow` of `0` turns this off.

### Stage store

`createStage(initial, { now, generateId, coalesceWindow })` wraps these
functions in a store. Given a document, it validates it with `createState`;
given a `StageState`, such as one from `deserialize`, it uses it as is,
without validating it.

- `dispatch(templates, { self, actor })` takes one op template or a list,
  resolves each against the document the previous ones produce, appends
  them as one step and returns the resolved ops. `actor` defaults to
  `'user'`.
- `runAction(action, { self, payload })` resolves an action fired by the
  node `self`, appends its ops as one step with the actor `node:<self>`,
  and returns them.
- Both throw a `StageError` and leave the state unchanged when a template
  doesn’t fit.
- `subscribe(listener)` calls `listener` after every change and returns a
  function that unsubscribes it.

### Serialization

`serialize(state)` resolves to a URL-safe string. It holds the document at
the start of the log, the log without inverses or entry ids, and the
cursor, as versioned JSON compressed with
`CompressionStream('deflate-raw')` and encoded as base64url.

A log too big for `deserialize` is cut to fit, so every link a stage makes
can be opened. It keeps at most `MAX_SERIALIZED_ENTRIES` (2,000) entries,
those before the cursor first. It also leaves out the history before the
last point where the document had more than `MAX_SERIALIZED_NODES` (3,000)
nodes, and the redo tail from the first point where it would.

`serialize` rejects with a `StageError`, rather than make a link
`deserialize` would refuse, when the document at the cursor has more than
`MAX_SERIALIZED_NODES` nodes, or when the JSON it would compress, after the
log is cut as above, is over 4 MB (for example, a prop holding a large data
URL). The UI can then say the stage is too big to share.

`deserialize(string, { generateId })` replays the log to recompute
inverses, gives entries and groups fresh ids, so entry ids don’t survive a
share, and resolves to `{ ok: true, state }`. It never throws. Anything
malformed, not replayable or too big resolves to `{ ok: false, error }`:
over 4 MB decompressed, over `MAX_SERIALIZED_ENTRIES` entries, or a
document that passes `MAX_SERIALIZED_NODES` at any point in the log. Each
replayed op costs time in proportion to the document’s size, so those caps
bound how long a crafted link takes to replay.

## API Reference

### createStage

```ts
function createStage(
    initial: StageDocument | StageState,
    options?: StageOptions,
): Stage;

type StageOptions = {
    coalesceWindow?: number;
    generateId?: () => string;
    now?: () => number;
};

type Stage = {
    dispatch: (
        ops: OpTemplate | ReadonlyArray<OpTemplate>,
        options?: { actor?: Actor; self?: string },
    ) => Array<Op>;
    getState: () => StageState;
    redo: () => void;
    runAction: (
        action: ActionSpec,
        options: { payload?: EventPayload; self: string },
    ) => Array<Op>;
    seek: (index: number) => void;
    serialize: () => Promise<string>;
    subscribe: (listener: () => void) => () => void;
    undo: () => void;
};
```

- `coalesceWindow`: passed to [`append`](#append).
- `generateId`: makes node, entry and group ids. Default
  `defaultGenerateId`.
- `now`: the time recorded as each entry’s `at`. Default `Date.now`.

See [Stage store](#stage-store) for what each method does.

### applyOp

```ts
function applyOp(
    doc: StageDocument,
    op: Op,
): { doc: StageDocument; inverse: Op };
```

See [Ops](#ops).

### findNode

```ts
function findNode(doc: StageDocument, id: string): FoundNode | null;

type FoundNode = {
    index: number; // among the parent’s children; -1 for the root
    node: NodeSpec;
    parent: NodeSpec | null;
};
```

Returns `null` when no node has `id`.

### getLabel

```ts
function getLabel(node: NodeSpec): string;
```

Returns `node.label`, or `node.type` if it has no label.

### resolveOp

```ts
function resolveOp(
    doc: StageDocument,
    template: OpTemplate,
    options?: ResolveOptions,
): Op;

type ResolveOptions = {
    generateId?: () => string;
    self?: string;
};
```

- `generateId`: makes node ids. Default `defaultGenerateId`. Ids that are
  empty, start with `$` or are taken are skipped; after 100 tries it
  throws.
- `self`: the node that `$self`, `$parent` and `'after-self'` refer to.

See [Op templates](#op-templates) and [Labels](#labels).

### resolveAction

```ts
function resolveAction(
    doc: StageDocument,
    action: ActionSpec,
    options: Omit<ResolveOptions, 'self'> & {
        payload?: EventPayload;
        self: string;
    },
): Array<Op>;
```

Throws a `StageError` if the action is malformed or an op doesn’t fit. See
[Actions](#actions).

### isActionSpec

```ts
function isActionSpec(value: unknown): value is ActionSpec;
```

### defaultGenerateId

```ts
function defaultGenerateId(): string;
```

Returns a random 8-character base-36 id from `crypto.getRandomValues`.

### createState

```ts
function createState(doc: StageDocument): StageState;
```

### append

```ts
function append(
    state: StageState,
    ops: ReadonlyArray<Op>,
    options: AppendOptions,
): StageState;

type AppendOptions = {
    actor?: Actor;
    at: number;
    coalesceWindow?: number;
    generateId?: () => string;
};
```

- `actor`: who made the change. Default `'user'`.
- `at`: the time of the change, in milliseconds.
- `coalesceWindow`: see [Event log](#event-log). Default `1000`.
- `generateId`: makes entry and group ids. Default `defaultGenerateId`.

An empty `ops` list returns `state` itself.

### undo, redo and seek

```ts
function undo(state: StageState): StageState;
function redo(state: StageState): StageState;
function seek(state: StageState, index: number): StageState;
```

Each returns `state` itself when the cursor doesn’t move.

### serialize

```ts
function serialize(state: StageState): Promise<string>;
```

### deserialize

```ts
function deserialize(
    input: string,
    options?: { generateId?: () => string },
): Promise<DeserializeResult>;

type DeserializeResult =
    | { error: string; ok: false }
    | { ok: true; state: StageState };
```

### StageError

```ts
class StageError extends Error {
    constructor(message: string);
}
```

What every function here throws for a document, op or action that doesn’t
fit, with `name` set to `'StageError'`. Its messages are for people, not
for matching.

### Constants

```ts
const DEFAULT_COALESCE_WINDOW = 1000;
const MAX_SERIALIZED_ENTRIES = 2000;
const MAX_SERIALIZED_NODES = 3000;
const SERIALIZATION_VERSION = 1;
```

### Types

```ts
type JsonValue =
    | boolean
    | null
    | number
    | string
    | Array<JsonValue>
    | { [key: string]: JsonValue };

type PropValue = ActionSpec | JsonValue;

type NodeSpec = {
    children?: Array<NodeSpec | string>; // left out when empty
    id: string;
    label?: string;
    props: Record<string, PropValue>;
    type: string; // key into the component registry
};

type StageDocument = NodeSpec; // the root node

type NodeTemplate = Omit<NodeSpec, 'children' | 'id'> & {
    children?: Array<NodeTemplate | string>;
    id?: string;
};

type NodeRef = '$parent' | '$self' | (string & {});

type CloneSpec = { clone: NodeRef };

type Op =
    | { index?: number; node: NodeSpec; op: 'insert'; parent: string }
    | { index: number; op: 'move'; parent: string; target: string }
    | { op: 'remove'; target: string }
    | {
          op: 'update';
          props: Record<string, PropValue>;
          target: string;
          unset?: Array<string>;
      };

type OpTemplate =
    | {
          index?: 'after-self' | number;
          node: CloneSpec | NodeTemplate;
          op: 'insert';
          parent: NodeRef;
      }
    | { index: number; op: 'move'; parent: NodeRef; target: NodeRef }
    | { op: 'remove'; target: NodeRef }
    | {
          op: 'update';
          props: Record<string, PropValue>;
          target: NodeRef;
          unset?: Array<string>;
      };

type ActionBody =
    | Array<OpTemplate>
    | {
          cases: Record<string, Array<OpTemplate>>;
          default?: Array<OpTemplate>;
          match: string;
      };

type ActionSpec = { $action: ActionBody };

type EventPayload = { item?: JsonValue; value?: JsonValue };

type Actor = 'user' | `node:${string}`;

type LogEntry = {
    actor: Actor;
    at: number; // of the latest edit, if updates were merged into it
    group?: string;
    id: string;
    inverse: Op;
    op: Op;
};

type StageState = {
    cursor: number; // number of log entries applied to doc
    doc: StageDocument;
    log: Array<LogEntry>;
};
```

`FoundNode`, `ResolveOptions`, `AppendOptions`, `StageOptions`, `Stage` and
`DeserializeResult` are exported too, and shown above with the functions
that use them.

## Caveats

`serialize` and `deserialize` need `CompressionStream` and
`DecompressionStream`, and `defaultGenerateId` needs
`crypto.getRandomValues`. Current browsers, Bun and Node 22 have all three.
