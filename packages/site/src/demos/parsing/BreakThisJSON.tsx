// An editable response: break the JSON in it any way a model might, and see
// what parseAsJSON makes of it, next to what JSON.parse does.
import InputText from '@acusti/input-text';
import { parseAsJSON } from '@acusti/parsing';
import { Style } from '@acusti/styling';
import { useId, useState } from 'react';

import DemoFrame from '../DemoFrame.js';
import useIsHydrated from '../useIsHydrated.js';
import parsingSheet from './parsing.css?sheet';

/** each way a model breaks JSON, as a response to start from */
export const BREAKAGES: ReadonlyArray<{ label: string; text: string }> = [
    {
        label: 'Trailing commas',
        text: `{
  "name": "Process",
  "inks": ["cyan", "magenta", "yellow", "key",],
}`,
    },
    {
        label: 'Missing commas',
        text: `{
  "name": "Process"
  "inks": ["cyan", "magenta", "yellow", "key"]
}`,
    },
    {
        label: 'Missing quotes',
        text: `{
  "name": "Process,
  "plates": "four,
  "inks": ["cyan", "magenta", "yellow", "key"]
}`,
    },
    {
        label: 'Comments',
        text: `{
  // the four-colour set
  "name": "Process",
  "inks": ["cyan", "magenta", "yellow", "key"] /* in print order */
}`,
    },
    {
        label: 'Raw line breaks',
        text: `{
  "name": "Process",
  "note": "Cyan, magenta and yellow
print first; key prints last."
}`,
    },
    {
        label: 'Cut off',
        text: `{
  "name": "Process",
  "inks": ["cyan", "magenta", "yel`,
    },
    {
        label: 'Prose around it',
        text: `Here is the palette you asked for:
{"name": "Process", "inks": ["cyan", "magenta", "yellow", "key"]}
Each ink prints as a separate plate.`,
    },
];

type NaiveResult = { error: SyntaxError; ok: false } | { ok: true; value: unknown };

export default function BreakThisJSON() {
    const id = useId();
    const [text, setText] = useState(BREAKAGES[0].text);
    const isHydrated = useIsHydrated();
    const { postscript, preamble, value } = parseAsJSON(text);
    const strict = parseStrictly(text);

    return (
        <DemoFrame
            lede="Edit the response, or start from one of these. parseAsJSON repairs the mistakes models commonly make, and keeps any text before or after the JSON apart from it."
            title="Break this JSON"
        >
            <Style sheet={parsingSheet} />
            <div aria-label="Start from" className="demo-options" role="group">
                {BREAKAGES.map((breakage) => (
                    <button
                        aria-pressed={breakage.text === text}
                        className="demo-option"
                        key={breakage.label}
                        onClick={() => setText(breakage.text)}
                        type="button"
                    >
                        {breakage.label}
                    </button>
                ))}
            </div>
            <div className="demo-cells">
                <div className="demo-cell">
                    <div className="demo-field">
                        <label className="demo-field-label" htmlFor={`${id}-text`}>
                            Response
                        </label>
                        {/* onChangeValue keeps initialValue in step with the
                            field, so a picked breakage replaces what was typed */}
                        <InputText
                            id={`${id}-text`}
                            initialValue={text}
                            maxLength={4000}
                            multiLine
                            onChangeValue={setText}
                        />
                    </div>
                    <p className="parsing-status">
                        JSON.parse: {strict.ok ? '✓ parses' : '✕ throws'}
                    </p>
                    {strict.ok ? null : (
                        <pre className="demo-code">
                            SyntaxError
                            {isHydrated ? `: ${strict.error.message}` : null}
                        </pre>
                    )}
                </div>
                <div className="demo-cell">
                    <h4 className="playground-label" id={`${id}-parsed`}>
                        parseAsJSON
                    </h4>
                    <dl aria-labelledby={`${id}-parsed`} className="parsing-parts">
                        <dt>preamble</dt>
                        <dd>
                            <code>{JSON.stringify(preamble)}</code>
                        </dd>
                        <dt>value</dt>
                        <dd>
                            <pre className="demo-code parsing-value">
                                {value == null
                                    ? 'null: no JSON it can read'
                                    : JSON.stringify(value, null, 2)}
                            </pre>
                        </dd>
                        <dt>postscript</dt>
                        <dd>
                            <code>{JSON.stringify(postscript)}</code>
                        </dd>
                    </dl>
                </div>
            </div>
        </DemoFrame>
    );
}

function parseStrictly(text: string): NaiveResult {
    try {
        return { ok: true, value: JSON.parse(text) };
    } catch (error) {
        return { error: error as SyntaxError, ok: false };
    }
}
