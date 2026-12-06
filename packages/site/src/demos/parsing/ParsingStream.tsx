// A model’s response streaming in token by token, read at every step two
// ways: JSON.parse on the text inside the code block, as a hand-rolled
// reader would, and parseAsJSON on the whole response.
import { parseAsJSON } from '@acusti/parsing';
import { Style } from '@acusti/styling';
import { useEffect, useId, useState } from 'react';

import DemoFrame from '../DemoFrame.js';
import useIsHydrated from '../useIsHydrated.js';
import parsingSheet from './parsing.css?sheet';
import { getFencedText, TOKENS } from './response.js';

/** where the prerendered page stops the stream: partway through the JSON */
export const INITIAL_STEP = 58;

/** milliseconds between tokens while it plays */
const TOKEN_INTERVAL = 70;

type NaiveResult = { error: SyntaxError; ok: false } | { ok: true; value: unknown };

type Outcome = { naive: boolean; parsed: boolean };

export function parseNaively(text: string): NaiveResult {
    try {
        return { ok: true, value: JSON.parse(getFencedText(text)) };
    } catch (error) {
        return { error: error as SyntaxError, ok: false };
    }
}

let outcomes: ReadonlyArray<Outcome> | null = null;

/** at every step of the stream, whether each reader got a value */
export function getOutcomes(): ReadonlyArray<Outcome> {
    outcomes ??= Array.from({ length: TOKENS.length + 1 }, (_, step) => {
        const text = getText(step);
        return {
            naive: parseNaively(text).ok,
            parsed: parseAsJSON(text).value != null,
        };
    });
    return outcomes;
}

/**
 * where a reader first had a value, and where it had one from then on
 * (the start of its last unbroken run), as token numbers
 */
export function getSpan(steps: ReadonlyArray<Outcome>, key: keyof Outcome) {
    const first = steps.findIndex((outcome) => outcome[key]);
    let steady = steps.length;
    while (steady > 0 && steps[steady - 1][key]) steady--;
    return { first, steady };
}

export default function ParsingStream() {
    const id = useId();
    const [step, setStep] = useState(INITIAL_STEP);
    const [isPlaying, setIsPlaying] = useState(false);
    const isHydrated = useIsHydrated();

    useEffect(() => {
        if (!isPlaying) return;
        const timer = setInterval(() => {
            setStep((current) => Math.min(current + 1, TOKENS.length));
        }, TOKEN_INTERVAL);
        return () => clearInterval(timer);
    }, [isPlaying]);

    // stops at the end of the stream
    if (isPlaying && step === TOKENS.length) setIsPlaying(false);

    const text = getText(step);
    const naive = parseNaively(text);
    const { postscript, preamble, value } = parseAsJSON(text);
    const allOutcomes = getOutcomes();
    const naiveSpan = getSpan(allOutcomes, 'naive');
    const parsedSpan = getSpan(allOutcomes, 'parsed');

    const handlePlay = () => {
        if (isPlaying) {
            setIsPlaying(false);
            return;
        }
        if (step === TOKENS.length) setStep(0);
        setIsPlaying(true);
    };

    return (
        <DemoFrame
            actions={
                <button className="playground-button" onClick={handlePlay} type="button">
                    {isPlaying ? 'Pause' : 'Play'}
                </button>
            }
            lede="Drag through the response as it streams in, or play it. At every token, each side gets the same text."
            title="A streaming response"
        >
            <Style sheet={parsingSheet} />
            <div className="parsing-scrubber">
                <label className="demo-field-label" htmlFor={`${id}-step`}>
                    Tokens received
                </label>
                <input
                    aria-valuetext={`${step} of ${TOKENS.length} tokens`}
                    className="parsing-range"
                    id={`${id}-step`}
                    max={TOKENS.length}
                    min={0}
                    onChange={(event) => {
                        setIsPlaying(false);
                        setStep(Number(event.currentTarget.value));
                    }}
                    type="range"
                    value={step}
                />
                {/* the slider’s aria-valuetext says the same: a live region here
                    would announce every token while it plays */}
                <output aria-hidden className="parsing-count" htmlFor={`${id}-step`}>
                    {/* padded to the total’s digits, so the count keeps its width */}
                    {String(step).padStart(String(TOKENS.length).length, '0')} /{' '}
                    {TOKENS.length}
                </output>
                <StreamStrip outcomes={allOutcomes} step={step} />
                <p className="parsing-tally">
                    JSON.parse first has a value at token {naiveSpan.first}
                    {naiveSpan.steady === naiveSpan.first
                        ? ''
                        : `, loses it while the closing fence arrives a backtick at a time, and has it again from token ${naiveSpan.steady}`}
                    . parseAsJSON has one from token {parsedSpan.first}
                    {parsedSpan.steady === parsedSpan.first
                        ? ', and keeps it to the end'
                        : ''}
                    .
                </p>
            </div>
            <div className="demo-cells">
                <div className="demo-cell">
                    <h4 className="playground-label" id={`${id}-text`}>
                        Response so far
                    </h4>
                    <pre
                        aria-labelledby={`${id}-text`}
                        className="demo-code parsing-response"
                        // focusable so a keyboard can scroll it
                        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
                        tabIndex={0}
                    >
                        {text}
                        <span aria-hidden className="parsing-caret" />
                    </pre>
                </div>
                <div className="demo-cell">
                    <h4 className="playground-label" id={`${id}-naive`}>
                        JSON.parse(code block)
                    </h4>
                    <div
                        aria-labelledby={`${id}-naive`}
                        className="parsing-result"
                        role="group"
                    >
                        {naive.ok ? (
                            <>
                                <p className="parsing-status">✓ Parsed</p>
                                <pre className="demo-code">
                                    {formatValue(naive.value)}
                                </pre>
                            </>
                        ) : (
                            <>
                                <p className="parsing-status">✕ Throws</p>
                                <pre className="demo-code">
                                    {/* engines word it differently: shown once hydrated */}
                                    SyntaxError
                                    {isHydrated ? `: ${naive.error.message}` : null}
                                </pre>
                            </>
                        )}
                    </div>
                </div>
                <div className="demo-cell">
                    <h4 className="playground-label" id={`${id}-parsed`}>
                        parseAsJSON(response)
                    </h4>
                    <div
                        aria-labelledby={`${id}-parsed`}
                        className="parsing-result"
                        role="group"
                    >
                        <dl className="parsing-parts">
                            <dt>preamble</dt>
                            <dd>
                                <code>{JSON.stringify(preamble)}</code>
                            </dd>
                            <dt>value</dt>
                            <dd>
                                <pre className="demo-code parsing-value">
                                    {formatValue(value)}
                                </pre>
                            </dd>
                            <dt>postscript</dt>
                            <dd>
                                <code>{JSON.stringify(postscript)}</code>
                            </dd>
                        </dl>
                    </div>
                </div>
            </div>
        </DemoFrame>
    );
}

function formatValue(value: unknown) {
    return JSON.stringify(value, null, 2);
}

function getText(step: number) {
    return TOKENS.slice(0, step).join('');
}

/**
 * Two rows of ticks, one per step of the stream and centred on it, as the
 * slider’s thumb is (step 0 at x 0): an ink tick where a reader
 * had a value, a gap where it had none, and a taller line at the current
 * step. The tally under it says the same in words, so the strip is hidden
 * from assistive tech.
 */
function StreamStrip({
    outcomes: allOutcomes,
    step,
}: {
    outcomes: ReadonlyArray<Outcome>;
    step: number;
}) {
    const rows = [
        { key: 'naive', y: 0.15 },
        { key: 'parsed', y: 0.85 },
    ] as const;
    return (
        <div aria-hidden className="parsing-strip">
            <span className="parsing-strip-label">JSON.parse</span>
            <span className="parsing-strip-label">parseAsJSON</span>
            <svg
                className="parsing-strip-ticks"
                preserveAspectRatio="none"
                viewBox={`0 0 ${allOutcomes.length - 1} 1.4`}
            >
                {rows.map((row) =>
                    allOutcomes.map((outcome, index) =>
                        outcome[row.key] ? (
                            <rect
                                height="0.4"
                                key={`${row.key}-${index}`}
                                width="0.7"
                                x={index - 0.35}
                                y={row.y}
                            />
                        ) : null,
                    ),
                )}
                <rect height="1.4" width="0.5" x={step - 0.25} y="0" />
            </svg>
        </div>
    );
}
