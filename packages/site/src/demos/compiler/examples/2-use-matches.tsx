import { sortByBestMatch } from '@acusti/matchmaking';
import { useDeferredValue } from 'react';

export function useMatches(items: Array<string>, text: string) {
    const deferredText = useDeferredValue(text);
    return sortByBestMatch({ excludeMismatches: true, items, text: deferredText });
}
