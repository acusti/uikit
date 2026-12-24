// A Playground’s share links: “Copy link” puts its props in the URL’s
// fragment, and opening such a URL loads them. The code that packs and checks
// a link loads on intent, or when the page opens with a link.
import type { NodeSpec } from '@acusti/uikit-stage';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

import type { ControlValues, RegistryEntry } from '../playground/registry.js';
import type { ShareLink } from '../playground/shareLink.js';

/** what came of “Copy link” */
export type CopyNotice = {
    message: string;
    /** the link, for the visitor to copy by hand */
    url?: string;
};

type CreatedLink = ShareLink & { url: string };

// no element’s id holds an =, so this never collides with an anchor
const FRAGMENT_PREFIX = '#playground=';

/** where a history entry’s state keeps the payload last opened or copied in it */
const ENTRY_KEY = 'playgroundLink';

const OPENING = 'Opening the link…';

const loadShareLink = () => import('../playground/shareLink.js');

/** starts the download; the failure of one is reported when it’s needed */
export function prefetchShareLink() {
    void loadShareLink().catch(() => undefined);
}

/**
 * Loads the URL’s link into `linkedSpec`, now and as the fragment changes,
 * and makes links with `copyLink`. It takes one Playground per page, since
 * the fragment holds one link.
 */
export default function useShareLink({
    entry,
    onOpen,
}: {
    entry: RegistryEntry;
    /** called as a link is about to replace the Playground’s props */
    onOpen: () => void;
}) {
    const [linkedSpec, setLinkedSpec] = useState<NodeSpec | null>(null);
    // what to say about the link the page opened with
    const [openNotice, setOpenNotice] = useState<null | string>(null);
    const playgroundRef = useRef<HTMLElement>(null);
    // The payload the Playground last opened or copied. Back can return to
    // it from another fragment (#usage), and opening it again would discard
    // what the visitor has changed since.
    const payloadRef = useRef<null | string>(null);
    // count requests, so one that finishes after a later one does nothing
    const copyRequestRef = useRef(0);
    const openRequestRef = useRef(0);

    const openLink = async (payload: string) => {
        const request = ++openRequestRef.current;
        const pageURL = window.location.href;
        setOpenNotice(OPENING);
        const result = await readLink(entry, payload);
        if (request !== openRequestRef.current) return;
        if (result.spec != null) {
            onOpen();
            setLinkedSpec(result.spec);
        }
        setOpenNotice(result.message);
        // the visitor went elsewhere (to #usage, say) while it opened
        if (window.location.href !== pageURL) return;
        // on a reload, or Back from another page, the browser has returned the
        // visitor to where they were
        if (isEntryMarked(payload)) return;
        playgroundRef.current?.scrollIntoView({ block: 'start' });
        // only now: a replaceState during the traversal that brought the
        // visitor here would abort it, and lose their scroll position
        markEntry(payload, pageURL);
    };

    const handleFragment = useEffectEvent(() => {
        const payload = getPayload();
        if (payload == null || payload === payloadRef.current) return;
        payloadRef.current = payload;
        void openLink(payload);
    });

    useEffect(() => {
        const handleHashChange = () => handleFragment();
        handleHashChange();
        window.addEventListener('hashchange', handleHashChange);
        return () => {
            window.removeEventListener('hashchange', handleHashChange);
            // oxlint-disable-next-line react-hooks/exhaustive-deps -- a counter, not an element
            openRequestRef.current++;
            // the open it cancelled never happened
            payloadRef.current = null;
        };
    }, []);

    /** resolves to what came of it, or null if a later copy or a Reset overtook it */
    const copyLink = async (values: ControlValues): Promise<CopyNotice | null> => {
        const request = ++copyRequestRef.current;
        const pageURL = window.location.href;
        // the copied link takes the place of one that’s still opening
        openRequestRef.current++;
        setOpenNotice((current) => (current === OPENING ? null : current));
        const linkPromise = createLink(entry, values, pageURL);
        // called before anything is awaited, while the press still counts
        const copiedPromise = writeToClipboard(linkPromise);
        const link = await linkPromise;
        const isCopied = await copiedPromise;
        if (request !== copyRequestRef.current) return null;
        if (link == null) {
            return {
                message:
                    'The link couldn’t be made. Try again, or reload the page, which loses your changes.',
            };
        }
        // the URL is another page’s, or fragment’s, once the visitor has moved on
        if (window.location.href === pageURL) {
            payloadRef.current = link.payload;
            markEntry(link.payload, link.url);
        }
        const omission = describeOmitted(entry, link.omitted);
        if (isCopied) {
            return { message: `Link copied. Later changes won’t be in it.${omission}` };
        }
        return {
            message: `The browser didn’t let this page copy the link, so copy it from the field below.${omission}`,
            url: link.url,
        };
    };

    // the message may have moved on by the time the browser reports it closed
    const dismissNotice = (message: string) => {
        setOpenNotice((current) => (current === message ? null : current));
    };

    /** forgets the link, and takes it out of the URL */
    const clearLink = () => {
        copyRequestRef.current++;
        openRequestRef.current++;
        payloadRef.current = null;
        setOpenNotice(null);
        if (getPayload() == null) return;
        const { pathname, search } = window.location;
        window.history.replaceState(window.history.state, '', pathname + search);
    };

    return {
        clearLink,
        copyLink,
        dismissNotice,
        linkedSpec,
        openNotice,
        playgroundRef,
    };
}

/** a link to pageURL’s page with these props, or null if its code didn’t load */
async function createLink(
    entry: RegistryEntry,
    values: ControlValues,
    pageURL: string,
): Promise<CreatedLink | null> {
    try {
        const { createShareLink } = await loadShareLink();
        const link = await createShareLink(entry, values);
        const url = new URL(pageURL);
        url.hash = `${FRAGMENT_PREFIX}${link.payload}`;
        return { ...link, url: url.href };
    } catch (error) {
        // the notice doesn’t say why; the console should
        console.error(error);
        return null;
    }
}

function describeOmitted(entry: RegistryEntry, omitted: ShareLink['omitted']) {
    if (omitted.length === 0) return '';
    const props = omitted.map(({ message, prop = '' }) => {
        const label = Object.hasOwn(entry.controls, prop)
            ? entry.controls[prop].label
            : prop;
        return `${label} (${message})`;
    });
    return ` It leaves out ${props.join(', ')}, so whoever opens it sees the default.`;
}

/** the payload of the link in the URL’s fragment, or null without one */
function getPayload() {
    const { hash } = window.location;
    return hash.startsWith(FRAGMENT_PREFIX) ? hash.slice(FRAGMENT_PREFIX.length) : null;
}

/** whether this history entry’s link has been opened or copied before */
function isEntryMarked(payload: string) {
    const state = window.history.state as null | Record<string, unknown>;
    return state?.[ENTRY_KEY] === payload;
}

/** gives this history entry the URL, and records that its link has been seen */
function markEntry(payload: string, url: string) {
    const state = window.history.state as null | Record<string, unknown>;
    window.history.replaceState({ ...state, [ENTRY_KEY]: payload }, '', url);
}

/** a link’s spec, or null if it can’t be opened, and what to say about it */
async function readLink(
    entry: RegistryEntry,
    payload: string,
): Promise<{ message: string; spec: NodeSpec | null }> {
    try {
        const { readShareLink } = await loadShareLink();
        const result = await readShareLink(entry, payload);
        if (result.ok) {
            return {
                message: 'Opened with the link’s props. Reset returns to the example.',
                spec: result.spec,
            };
        }
        console.warn(`The Playground’s link was rejected: ${result.error}`);
        return {
            message:
                'That link is damaged, or isn’t for this Playground, so nothing from it was used.',
            spec: null,
        };
    } catch (error) {
        console.error(error);
        return {
            message: 'The link couldn’t be opened. Reload the page to try again.',
            spec: null,
        };
    }
}

/**
 * Whether the browser copied the link. The clipboard gets a promise of the
 * text rather than the text, because Safari refuses a write that starts once
 * the handler of the press has awaited something.
 */
async function writeToClipboard(linkPromise: Promise<CreatedLink | null>) {
    const getText = async () => {
        const link = await linkPromise;
        if (link == null) throw new Error('There’s no link to copy');
        return new Blob([link.url], { type: 'text/plain' });
    };
    const text = getText();
    // the browser can refuse without ever waiting for the text
    text.catch(() => undefined);
    try {
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': text })]);
        return true;
    } catch {
        return false;
    }
}
