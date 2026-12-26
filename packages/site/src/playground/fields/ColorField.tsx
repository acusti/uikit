import InputText from '@acusti/input-text';

import ColorSwatch from '../ColorSwatch.js';
import type { ColorControl } from '../controls.js';
import toStringValue from './toStringValue.js';
import type { FieldProps } from './types.js';

export default function ColorField({
    control,
    describedBy,
    description,
    id,
    onChange,
    value,
}: FieldProps<ColorControl>) {
    const current = typeof value === 'string' ? value : (control.default ?? '');
    return (
        <div className="playground-control">
            <label className="playground-control-label" htmlFor={id}>
                {control.label}
            </label>
            <div className="playground-control-color">
                <ColorSwatch
                    allowTransparent
                    aria-describedby={describedBy}
                    aria-label={`Pick ${control.label}`}
                    fallback="#141414"
                    onPick={(picked) =>
                        onChange(picked ?? (control.allowNone ? 'none' : undefined))
                    }
                    value={current}
                />
                {/*
                 * no discardOnEscape: each change is passed back as
                 * initialValue, which leaves Escape nothing to discard
                 */}
                <InputText
                    aria-describedby={describedBy}
                    className="playground-control-input playground-control-input-mono"
                    id={id}
                    initialValue={current}
                    maxLength={40}
                    onChangeValue={(text) => {
                        // a colour applies once CSS takes it as one (or
                        // `none` for SVG paint props), so a half-typed one
                        // leaves the instance on its last colour
                        if (text !== '') {
                            const isNone =
                                control.allowNone && text.trim().toLowerCase() === 'none';
                            if (!isNone && !CSS.supports('color', text)) return;
                        }
                        onChange(toStringValue(control, text));
                    }}
                    selectTextOnFocus
                />
                {current === '' ? null : (
                    <button
                        aria-label={`Clear ${control.label.toLowerCase()}`}
                        className="playground-control-button"
                        onClick={() => {
                            document.getElementById(id)?.focus();
                            onChange(undefined);
                        }}
                        type="button"
                    >
                        Clear
                    </button>
                )}
            </div>
            {description}
        </div>
    );
}
