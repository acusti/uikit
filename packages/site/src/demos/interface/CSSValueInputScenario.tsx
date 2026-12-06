// CSSValueInput’s scenario: a property panel driving the home page’s
// composition. Each field is a CSSValueInput for one custom property, with a
// readout of what the browser computed from it, so a value in any unit
// shows what it came to.
import CSSValueInput from '@acusti/css-value-input';
import type { CSSValueType } from '@acusti/css-values';
import { Style } from '@acusti/styling';
import { type CSSProperties, useEffect, useRef, useState } from 'react';

import Shape from '../../shapes/Shape.js';
import cssValueInputSheet from './css-value-input.css?sheet';
import Scenario, { PanelSection, ScenarioCode } from './Scenario.js';

type Elements = {
    circle: Element | null;
    composition: HTMLElement | null;
    rule: Element | null;
    square: Element | null;
};

type Field = {
    cssValueType: CSSValueType;
    /** what the value came to, read from the composition */
    describe: (elements: Elements, value: string) => null | string;
    hint?: string;
    label: string;
    max?: number;
    min?: number;
    name: FieldName;
    step?: number;
    validator?: RegExp;
};

type FieldName =
    | 'circle-left'
    | 'circle-size'
    | 'rule-weight'
    | 'square-size'
    | 'triangle-turn'
    | 'turn-duration';

const START: Readonly<Record<FieldName, string>> = {
    'circle-left': '-22%',
    'circle-size': '74%',
    'rule-weight': '44px',
    'square-size': '56%',
    'triangle-turn': '0deg',
    'turn-duration': '0.2s',
};

const px = (value: number) => `${Math.round(value * 10) / 10}px`;

const DEGREES_PER_UNIT: Readonly<Record<string, number>> = {
    deg: 1,
    grad: 0.9,
    rad: 180 / Math.PI,
    turn: 360,
};

/** an angle in degrees, from any of CSS’s angle units */
export function toDegrees(value: string) {
    const match = /^(-?[\d.]+)\s*(deg|grad|rad|turn)?$/i.exec(value.trim());
    if (match == null) return null;
    return Number(match[1]) * DEGREES_PER_UNIT[(match[2] ?? 'deg').toLowerCase()];
}

/** a time in milliseconds, from s or ms */
export function toMilliseconds(value: string) {
    const match = /^([\d.]+)\s*(ms|s)?$/i.exec(value.trim());
    if (match == null) return null;
    return Number(match[1]) * (match[2]?.toLowerCase() === 'ms' ? 1 : 1000);
}

const FIELDS: ReadonlyArray<Field> = [
    {
        cssValueType: 'length',
        describe: ({ square }) =>
            square == null ? null : px(square.getBoundingClientRect().width),
        label: 'Square size',
        min: 0,
        name: 'square-size',
    },
    {
        cssValueType: 'length',
        describe: ({ circle }) =>
            circle == null ? null : px(circle.getBoundingClientRect().width),
        label: 'Circle size',
        min: 0,
        name: 'circle-size',
    },
    {
        cssValueType: 'length',
        describe: ({ circle }) =>
            // the used value, against the padding box left resolves in
            circle == null ? null : px(parseFloat(getComputedStyle(circle).left)),
        label: 'Circle from the left',
        name: 'circle-left',
    },
    {
        cssValueType: 'length',
        describe: ({ rule }) =>
            rule == null ? null : getComputedStyle(rule).borderTopWidth,
        hint: 'Also takes thin, medium or thick.',
        label: 'Bar weight',
        min: 0,
        name: 'rule-weight',
        validator: /^(thin|medium|thick)$/i,
    },
    {
        cssValueType: 'angle',
        describe: (_elements, value) => {
            const degrees = toDegrees(value);
            return degrees == null ? null : `${Math.round(degrees * 100) / 100}deg`;
        },
        hint: 'Try 0.25turn, 100grad or 1rad. The arrows step 15 of whatever unit is there.',
        label: 'Triangle turn',
        name: 'triangle-turn',
        step: 15,
    },
    {
        cssValueType: 'time',
        describe: (_elements, value) => {
            const ms = toMilliseconds(value);
            return ms == null ? null : `${Math.round(ms)}ms`;
        },
        hint: 'How long the triangle takes to turn, unless you prefer reduced motion. The arrows step 0.1 of whatever unit is there.',
        label: 'Turn duration',
        min: 0,
        name: 'turn-duration',
        step: 0.1,
    },
];

export default function CSSValueInputScenario() {
    const [values, setValues] = useState(START);
    // what each value came to; empty until the browser has laid it out
    const [computed, setComputed] = useState<Partial<Record<FieldName, string>>>({});
    const compositionRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const composition = compositionRef.current;
        if (composition == null) return;
        const measure = () => {
            const elements: Elements = {
                circle: composition.querySelector('.css-scenario-circle'),
                composition,
                rule: composition.querySelector('.css-scenario-rule'),
                square: composition.querySelector('.css-scenario-square'),
            };
            const next: Partial<Record<FieldName, string>> = {};
            for (const field of FIELDS) {
                const description = field.describe(elements, values[field.name]);
                if (description != null) next[field.name] = description;
            }
            setComputed(next);
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(composition);
        return () => observer.disconnect();
    }, [values]);

    const style = Object.fromEntries(
        Object.entries(values).map(([name, value]) => [`--${name}`, value]),
    ) as CSSProperties;

    return (
        <Scenario
            id="css-value-input-scenario"
            lede="The home page’s composition, with a property panel. Step a value with the arrow keys (Shift steps ten times as far), type a number in any unit, or a keyword where one is allowed. Escape puts back the last value."
            panel={
                <>
                    <Style sheet={cssValueInputSheet} />
                    <PanelSection title="Properties">
                        <div className="css-scenario-fields">
                            {FIELDS.map((field) => (
                                <div className="css-scenario-field" key={field.name}>
                                    <CSSValueInput
                                        aria-describedby={
                                            field.hint == null
                                                ? undefined
                                                : `css-scenario-${field.name}-hint`
                                        }
                                        allowEmpty={false}
                                        className="css-scenario-input"
                                        cssValueType={field.cssValueType}
                                        label={field.label}
                                        max={field.max}
                                        min={field.min}
                                        onSubmitValue={(value) =>
                                            setValues((current) => ({
                                                ...current,
                                                [field.name]: value,
                                            }))
                                        }
                                        step={field.step}
                                        validator={field.validator}
                                        value={values[field.name]}
                                    />
                                    <p className="css-scenario-computed">
                                        <span className="visually-hidden">
                                            {field.label}{' '}
                                        </span>
                                        computed:{' '}
                                        <span>{computed[field.name] ?? '…'}</span>
                                    </p>
                                    {field.hint == null ? null : (
                                        <p
                                            className="css-scenario-hint"
                                            id={`css-scenario-${field.name}-hint`}
                                        >
                                            {field.hint}
                                        </p>
                                    )}
                                </div>
                            ))}
                        </div>
                        <div className="scenario-buttons">
                            <button
                                className="scenario-button"
                                disabled={FIELDS.every(
                                    (field) => values[field.name] === START[field.name],
                                )}
                                onClick={() => setValues(START)}
                                type="button"
                            >
                                Reset
                            </button>
                        </div>
                    </PanelSection>
                </>
            }
            title="Property panel"
        >
            <div className="css-scenario-stage">
                <div
                    aria-hidden
                    className="css-scenario-composition"
                    ref={compositionRef}
                    style={style}
                >
                    <Shape className="css-scenario-square" shape="square" />
                    <Shape className="css-scenario-triangle" shape="triangle" />
                    <Shape className="css-scenario-circle" shape="circle" />
                    <span className="css-scenario-rule" />
                </div>
            </div>
            <ScenarioCode label="CSS">
                {[
                    '.composition {',
                    ...FIELDS.map(
                        (field) => `    --${field.name}: ${values[field.name]};`,
                    ),
                    '}',
                ].join('\n')}
            </ScenarioCode>
        </Scenario>
    );
}
