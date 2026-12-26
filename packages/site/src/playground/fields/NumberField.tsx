import CSSValueInput from '@acusti/css-value-input';
import { useRef } from 'react';

import {
    type CSSLengthControl,
    type NumberControl,
    parseCSSLength,
} from '../controls.js';
import type { FieldProps } from './types.js';

/** edits a number, or a CSS length */
export default function NumberField({
    control,
    describedBy,
    description,
    onChange,
    value,
}: FieldProps<CSSLengthControl | NumberControl>) {
    // so a rejected value can be put back in place (a remount would drop the
    // focus of someone typing in it)
    const inputRef = useRef<HTMLInputElement>(null);
    const isNumber = control.kind === 'number';
    // unset shows the default the component falls back to
    const shown = value ?? control.default;
    const current =
        typeof shown === 'number' || typeof shown === 'string' ? String(shown) : '';
    return (
        <div className="playground-control">
            <CSSValueInput
                aria-describedby={describedBy}
                className="playground-control-css-value"
                cssValueType={isNumber && control.integer ? 'integer' : 'length'}
                label={control.label}
                max={control.max}
                min={control.min}
                onSubmitValue={(submitted) => {
                    if (submitted.trim() === '') {
                        onChange(undefined);
                        return;
                    }
                    // CSSValueInput holds the value to min, max and
                    // whole numbers; what’s left is whether it parses
                    let next: null | number | string = null;
                    if (isNumber) {
                        const number = Number(submitted);
                        if (Number.isFinite(number)) next = number;
                    } else if (parseCSSLength(submitted) != null) {
                        next = submitted.trim();
                    }
                    if (next == null) {
                        // show the value that still applies, in the same input
                        if (inputRef.current != null) {
                            inputRef.current.value = current;
                        }
                    } else {
                        onChange(next);
                    }
                }}
                ref={inputRef}
                step={isNumber ? control.step : undefined}
                unit={isNumber ? '' : undefined}
                value={current}
            />
            {description}
        </div>
    );
}
