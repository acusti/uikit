// A query against a list, ranked as Dropdown ranks its items while someone
// searches: every item with its score and place, updated on each keystroke.
import InputText from '@acusti/input-text';
import { getMatchScore, sortByBestMatch } from '@acusti/matchmaking';
import { Style } from '@acusti/styling';
import { useId, useState } from 'react';

import { getPackage } from '../../catalog.js';
import { getPackagePath } from '../../router.js';
import DemoFrame from '../DemoFrame.js';
import dataSheet from './data.css?sheet';

/** typefaces and their sizes: words to misspell, numbers with units to near-miss */
export const ITEMS: ReadonlyArray<string> = [
    'Futura',
    'Gill Sans',
    'Helvetica',
    'Akzidenz-Grotesk',
    'Universal',
    'Erbar',
    'Kabel',
    'Jost',
    'Avenir',
    'Century Gothic',
    '12px',
    '14px',
    '16px',
    '1.5rem',
    '2rem',
];

export const INITIAL_QUERY = 'futra';

export default function MatchmakingRanking() {
    const id = useId();
    const [query, setQuery] = useState(INITIAL_QUERY);
    const [excludeMismatches, setExcludeMismatches] = useState(false);
    const items = [...ITEMS];
    const ranked = sortByBestMatch({ excludeMismatches, items, text: query });
    // what excludeMismatches would leave in, to mark the rest as mismatches
    const matches = new Set(
        sortByBestMatch({ excludeMismatches: true, items, text: query }),
    );
    const hasQuery = query.trim() !== '';
    const dropdown = getPackage('dropdown');

    return (
        <DemoFrame
            lede="Type to search, misspell on purpose, try a number. Each item’s score is from 0 to 1, and the list sorts by it."
            title="Ranked as you type"
        >
            <Style sheet={dataSheet} />
            <div className="data-controls">
                <div className="demo-field">
                    <label className="demo-field-label" htmlFor={`${id}-query`}>
                        Search typefaces and sizes
                    </label>
                    <InputText
                        id={`${id}-query`}
                        initialValue={INITIAL_QUERY}
                        maxLength={80}
                        onChangeValue={setQuery}
                        type="search"
                    />
                </div>
                <label className="demo-toggle">
                    <input
                        checked={excludeMismatches}
                        onChange={(event) =>
                            setExcludeMismatches(event.currentTarget.checked)
                        }
                        type="checkbox"
                    />
                    <code>excludeMismatches</code>
                </label>
            </div>
            <ol
                aria-label={`${ranked.length} of ${ITEMS.length} items, best match first`}
                className="data-ranking"
            >
                {ranked.map((item, index) => {
                    const isMatch = !hasQuery || matches.has(item);
                    return (
                        <li
                            className="data-ranked"
                            data-best={
                                hasQuery && index === 0 && isMatch ? true : undefined
                            }
                            data-mismatch={isMatch ? undefined : true}
                            key={item}
                        >
                            <span className="data-rank">{index + 1}</span>
                            <span className="data-item">{item}</span>
                            <span className="data-score">
                                {hasQuery ? formatScore(getMatchScore(item, query)) : '–'}
                            </span>
                            <span className="data-note">
                                {!hasQuery
                                    ? ''
                                    : isMatch
                                      ? index === 0
                                          ? 'best'
                                          : ''
                                      : 'mismatch'}
                            </span>
                        </li>
                    );
                })}
            </ol>
            {ranked.length === 0 ? (
                <p className="demo-body demo-empty">
                    Nothing scores as a match. Uncheck excludeMismatches to see every
                    score.
                </p>
            ) : null}
            {dropdown == null ? null : (
                <p className="demo-link">
                    Dropdown’s search runs on this ranking: try it on{' '}
                    <a href={getPackagePath(dropdown)}>the dropdown page</a>.
                </p>
            )}
        </DemoFrame>
    );
}

function formatScore(score: number) {
    return score.toFixed(5);
}
