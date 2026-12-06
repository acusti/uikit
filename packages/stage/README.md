# @acusti/uikit-stage

The core of the Stage on uikit.acusti.ca: a document of `NodeSpec`s, the
four ops that change it, the action language that components use to
dispatch ops, an undoable event log, and URL serialization. Pure TypeScript
with no React dependency. Private: it isn’t published.

## Document

A document is a tree of nodes whose root is the Stage itself:

```ts
type NodeSpec = {
    id: string;
    type: string; // key into the component registry
    label?: string; // set with @acusti/uniquify on insert: “Dropdown”, “Dropdown 2”
    props: Record<string, JsonValue | ActionSpec>;
    children?: Array<NodeSpec | string>; // left out when empty
};
```

## Ops

```ts
type Op =
    | { op: 'insert'; node: NodeSpec; parent: string; index?: number }
    | { op: 'remove'; target: string }
    | {
          op: 'update';
          target: string;
          props: Record<string, PropValue>;
          unset?: string[];
      }
    | { op: 'move'; target: string; parent: string; index: number };
```

An `Op` is concrete: refs are node ids, and an insert without an `index`
appends. `applyOp(doc, op)` returns `{ doc, inverse }` without mutating
`doc`; applying `inverse` to the result gives back an equal document. It
throws a `StageError` for an op that doesn’t fit the document, including
one that would put a node more than 256 levels below the root. `index`
counts text children, and a move’s `index` is the node’s position in its
new parent once it is there. `findNode(doc, id)` returns
`{ node, parent, index }` or `null`.

An `OpTemplate` has the same shape, except that refs are a `NodeRef` (an
id, `$self` or `$parent`), an insert’s `index` may be `'after-self'`, and
its `node` may be a `NodeTemplate` (ids optional) or `{ clone: NodeRef }`.
`resolveOp(doc, template, { self, generateId })` turns it into an `Op`:
`$self` and `$parent` become ids, `'after-self'` becomes an index, and an
inserted `{ clone: NodeRef }` or node template becomes a complete
`NodeSpec` with generated ids and unique labels. An inserted node keeps its
label (or its type, if it has none) when no other node has it. Otherwise
`@acusti/uniquify` makes it unique, starting from the node’s type when the
label is the type, alone or followed by a number of 2 or more (“Dropdown”,
“Dropdown 3”), and from the label otherwise. So a copy of “Dropdown 3”
takes the first free name (“Dropdown”, then “Dropdown 2”, …), whichever
earlier Dropdowns were deleted, and a copy of a node labelled “Hero” is
“Hero 2”.

## Actions

A prop whose value is an `ActionSpec`, an object with an `$action` key, is
a callback that dispatches ops. Its body is either an op list or a `match`
on one value:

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

`$action` is a reserved key in a prop value: `isActionSpec(value)` only
checks for an own `$action` key, so any object prop value with that key is
an action. Prop names starting with `$` are reserved too.

`resolveAction(doc, action, { self, payload, generateId })` returns the
concrete ops, each resolved against the document the previous ones produce.
Strings that are exactly `$self`, `$parent`, `$item`, `$value`,
`$item.<path>` or `$value.<path>` are substituted anywhere in an op (as
text in a label or text child), except in a prop whose whole value is
itself an action (that one resolves when it fires). Node ids can’t start
with `$`. Nodes written in an action always get fresh ids, and a clone
gives the node and every descendant one.

## Event log

`StageState` is `{ doc, log, cursor }`, where `doc` is the document with
the first `cursor` entries of `log` applied. Each entry is
`{ id, at, actor, op, inverse, group? }`, where `actor` is `'user'` or
`node:<id>`.

- `createState(doc)` starts an empty log. It throws a `StageError` if `doc`
  breaks a rule `applyOp` enforces (duplicate or `$`-prefixed ids,
  `$`-prefixed props), so a bad starting document fails at once rather than
  on a later undo or share.
- `append(state, ops, { at, actor, coalesceWindow, generateId })` applies
  ops at the cursor and drops the redo tail. Ops appended together share a
  `group`, which `undo` and `redo` treat as one step. An update to the same
  props of the same node by the same actor within `coalesceWindow` ms
  (default 1000) of the last entry merges into it, keeping the entry’s
  inverse, so undo returns to the state before the first edit.
- `undo(state)`, `redo(state)` and `seek(state, index)` move the cursor by
  applying ops or inverses; `seek` clamps to the log.

`createStage(docOrState, { now, generateId, coalesceWindow })` wraps these
in a store with `getState`, `subscribe` (for `useSyncExternalStore`),
`dispatch(templates, { self, actor })`,
`runAction(action, { self, payload })`, `undo`, `redo`, `seek` and
`serialize`.

## Serialization

`serialize(state)` resolves to a URL-safe string: the document at the start
of the log, the log without inverses or entry ids and the cursor, as
versioned JSON compressed with `CompressionStream('deflate-raw')` and
encoded as base64url. A log over the caps `deserialize` enforces (below) is
cut to fit, so every link a stage makes can be opened: it keeps at most
`MAX_SERIALIZED_ENTRIES` entries, those before the cursor first, and leaves
out any stretch of history or redo tail in which the document passed
`MAX_SERIALIZED_NODES`. Rather than make a link `deserialize` would refuse,
it rejects with a `StageError` if the document at the cursor has more than
`MAX_SERIALIZED_NODES`, or if the state is over 4 MB before compression
(e.g. a prop holding a large data URL), so the UI can say the stage is too
big to share.

`deserialize(string, { generateId })` replays the log to recompute
inverses, gives entries and groups fresh ids (so entry ids don’t survive a
share), and resolves to `{ ok: true, state }`. It resolves to
`{ ok: false, error }` for anything malformed, not replayable or too big:
over 4 MB decompressed, over `MAX_SERIALIZED_ENTRIES` (2,000) entries, or a
document that passes `MAX_SERIALIZED_NODES` (3,000) nodes at any point in
the log. Each replayed op costs time proportional to the document’s size,
so those caps keep a crafted link’s replay to about half a second. It never
throws.
