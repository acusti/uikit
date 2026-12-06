/**
 * What an action does: either a list of ops, or a `match` on one value (e.g.
 * `"$item.value"`) whose `cases` are op lists keyed by that value
 */
export type ActionBody =
    | Array<OpTemplate>
    | {
          cases: Record<string, Array<OpTemplate>>;
          default?: Array<OpTemplate>;
          match: string;
      };

/**
 * A declarative callback, as a prop value. An own `$action` key is what marks
 * it, so `$action` is reserved in prop values.
 */
export type ActionSpec = { $action: ActionBody };

/** Who made a change: the user directly, or the action of the node with that id */
export type Actor = 'user' | `node:${string}`;

/** Deep-copies the referenced node, giving it and every descendant a fresh id */
export type CloneSpec = { clone: NodeRef };

/** What `$item` and `$value` refer to in an action */
export type EventPayload = {
    item?: JsonValue;
    value?: JsonValue;
};

export type JsonValue =
    | boolean
    | null
    | number
    | string
    | Array<JsonValue>
    | { [key: string]: JsonValue };

export type LogEntry = {
    actor: Actor;
    /** Time of the entry (of its latest edit, if updates were coalesced into it) */
    at: number;
    /** Entries appended together share a group and undo and redo as one step */
    group?: string;
    id: string;
    inverse: Op;
    op: Op;
};

/** A node id, or a reference relative to the node an action belongs to */
export type NodeRef = '$parent' | '$self' | (string & {});

export type NodeSpec = {
    /** Left out when empty */
    children?: Array<NodeSpec | string>;
    id: string;
    /** Display name, made unique with @acusti/uniquify when the node is inserted */
    label?: string;
    props: Record<string, PropValue>;
    /** Key into the component registry */
    type: string;
};

/** A NodeSpec whose ids may be left out (they are generated when it is inserted) */
export type NodeTemplate = Omit<NodeSpec, 'children' | 'id'> & {
    children?: Array<NodeTemplate | string>;
    id?: string;
};

/**
 * A concrete op, as applyOp takes it and the event log records it: refs are
 * node ids, an insert’s index is a number (append when left out) and an
 * inserted node is a complete NodeSpec. The four kinds are the entire
 * mutation vocabulary.
 */
export type Op =
    | { index?: number; node: NodeSpec; op: 'insert'; parent: string }
    | { index: number; op: 'move'; parent: string; target: string }
    | { op: 'remove'; target: string }
    | {
          op: 'update';
          props: Record<string, PropValue>;
          target: string;
          /** Props to delete (an update’s inverse needs this for props that didn’t exist) */
          unset?: Array<string>;
      };

/**
 * An op as written in an action or passed to dispatch: refs may be relative,
 * an insert may go `'after-self'`, and its node may be a template or a clone.
 * resolveOp turns it into an Op.
 */
export type OpTemplate =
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

export type PropValue = ActionSpec | JsonValue;

/** The root node of a Stage document */
export type StageDocument = NodeSpec;

export type StageState = {
    /** Number of log entries applied to doc */
    cursor: number;
    doc: StageDocument;
    log: Array<LogEntry>;
};
