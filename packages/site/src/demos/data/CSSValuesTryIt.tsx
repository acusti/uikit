import {
    type CSSValueType,
    getCSSValueAsNumber,
    getCSSValueWithUnit,
    getMillisecondsFromCSSValue,
    getUnitFromCSSValue,
} from '@acusti/css-values';
import InputText from '@acusti/input-text';
import { Style } from '@acusti/styling';
import { useId, useState } from 'react';

import DemoFrame from '../DemoFrame.js';
import dataSheet from './data.css?sheet';
import Outputs from './Outputs.js';

const TYPES: ReadonlyArray<CSSValueType> = [
    'length',
    'angle',
    'time',
    'percent',
    'integer',
];

/** a value of each type to switch to, so the outputs have something to show */
const EXAMPLES: Readonly<Record<CSSValueType, string>> = {
    angle: '0.25turn',
    integer: '12',
    length: '1.5',
    percent: '50',
    time: '0.3s',
};

export default function CSSValuesTryIt() {
    const id = useId();
    const [cssValueType, setCSSValueType] = useState<CSSValueType>('length');
    const [value, setValue] = useState(EXAMPLES.length);
    const payload = { cssValueType, value };

    // each type brings its own example, even over an edited value, so every
    // type shows its unit; the value field passes edits back, so it follows
    const pickType = (type: CSSValueType) => {
        setCSSValueType(type);
        setValue(EXAMPLES[type]);
    };

    return (
        <DemoFrame
            lede="Pick a type of value to start from its example, then edit it, with or without a unit."
            title="Try it"
        >
            <Style sheet={dataSheet} />
            <div
                aria-label="CSS value type (cssValueType)"
                className="demo-options"
                role="group"
            >
                {TYPES.map((type) => (
                    <button
                        aria-pressed={type === cssValueType}
                        className="demo-option"
                        key={type}
                        onClick={() => pickType(type)}
                        type="button"
                    >
                        {type}
                    </button>
                ))}
            </div>
            <div className="demo-field data-field-ruled">
                <label className="demo-field-label" htmlFor={`${id}-value`}>
                    value
                </label>
                <InputText
                    id={`${id}-value`}
                    initialValue={value}
                    maxLength={40}
                    onChangeValue={setValue}
                />
            </div>
            <p className="demo-body data-field-ruled">
                <code>
                    const payload = {'{'} cssValueType: {JSON.stringify(cssValueType)},
                    value: {JSON.stringify(value)} {'}'};
                </code>
            </p>
            <Outputs
                label="What the value gives"
                rows={[
                    ['getCSSValueAsNumber(value)', getCSSValueAsNumber(value)],
                    ['getUnitFromCSSValue(payload)', getUnitFromCSSValue(payload)],
                    ['getCSSValueWithUnit(payload)', getCSSValueWithUnit(payload)],
                    [
                        'getMillisecondsFromCSSValue(value)',
                        getMillisecondsFromCSSValue(value),
                    ],
                ]}
            />
        </DemoFrame>
    );
}
