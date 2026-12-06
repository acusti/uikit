import { useSyncExternalStore } from 'react';

// nothing changes after hydration, so there’s nothing to unsubscribe
const unsubscribe = () => undefined;
const subscribe = () => unsubscribe;

/**
 * false on the server and while the client hydrates, then true: for text
 * that differs between the two (an engine’s error message, say), so the
 * prerendered page hydrates without a mismatch
 */
export default function useIsHydrated() {
    return useSyncExternalStore(
        subscribe,
        () => true,
        () => false,
    );
}
