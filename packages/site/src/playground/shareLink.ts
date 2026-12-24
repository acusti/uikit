// What a Playground’s share link holds, and the checks it goes through. This
// is the site’s one security boundary: a link is written by someone else, so
// readShareLink is the only way its contents reach a Playground. The format
// is the Stage’s, as a document of one node with an empty log, so the site
// has a single link format. It loads on demand (see useShareLink).
import {
    createState,
    deserialize,
    isActionSpec,
    type NodeSpec,
    serialize,
} from '@acusti/uikit-stage';

import {
    type ControlValues,
    formatError,
    type PropError,
    type RegistryEntry,
    validateNode,
} from './registry.js';

export type ShareLink = {
    /** the props left out, each with the reason a link can’t hold its value */
    omitted: ReadonlyArray<PropError>;
    payload: string;
};

export type ShareLinkResult = { error: string; ok: false } | { ok: true; spec: NodeSpec };

/**
 * A link’s payload for a Playground’s props. Each value that readShareLink
 * would reject is left out, so that every link made here opens.
 */
export async function createShareLink(
    entry: RegistryEntry,
    values: ControlValues,
): Promise<ShareLink> {
    const node = createNode(entry, values as NodeSpec['props']);
    const omitted = validateNode(getRegistry(entry), node);
    const names = new Set(omitted.map((error) => error.prop));
    const props = Object.fromEntries(
        Object.entries(node.props).filter(([name]) => !names.has(name)),
    );
    const payload = await serialize(createState(createNode(entry, props)));
    return { omitted, payload };
}

/**
 * The spec a link’s payload holds, if it’s one createShareLink could have
 * made for this entry: one node of its type, with no children, log or
 * actions, whose every prop is declared and within its control’s limits.
 * One failure rejects the whole link. It never throws.
 */
export async function readShareLink(
    entry: RegistryEntry,
    payload: string,
): Promise<ShareLinkResult> {
    const result = await deserialize(payload);
    if (!result.ok) return result;
    const { doc, log } = result.state;
    if (log.length > 0) return { error: 'It has a log', ok: false };
    const errors = validateNode(getRegistry(entry), doc);
    // validateNode takes an action on a callback, for the Stage to run
    for (const [prop, value] of Object.entries(doc.props)) {
        if (isActionSpec(value)) errors.push({ message: 'is an action', prop });
    }
    if (errors.length > 0) {
        return { error: errors.map(formatError).join('; '), ok: false };
    }
    // only what was checked, without anything else the node held
    return { ok: true, spec: createNode(entry, doc.props) };
}

function createNode(entry: RegistryEntry, props: NodeSpec['props']): NodeSpec {
    return { id: 'playground', props, type: entry.type };
}

// a registry of the one component the page’s Playground shows, so a node of
// any other type is unknown
function getRegistry(entry: RegistryEntry) {
    return new Map([[entry.type, entry]]);
}
