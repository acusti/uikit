import InputText from '@acusti/input-text';

import { MAX_STRING_LENGTH, type StringControl } from '../controls.js';
import toStringValue from './toStringValue.js';
import type { FieldProps } from './types.js';

export default function StringField({
    control,
    describedBy,
    description,
    id,
    onChange,
    value,
}: FieldProps<StringControl>) {
    return (
        <div className="playground-control">
            <label className="playground-control-label" htmlFor={id}>
                {control.label}
            </label>
            {/*
             * no discardOnEscape: each change is passed back as
             * initialValue, which leaves Escape nothing to discard
             */}
            <InputText
                aria-describedby={describedBy}
                className="playground-control-input"
                id={id}
                initialValue={typeof value === 'string' ? value : (control.default ?? '')}
                maxLength={control.maxLength ?? MAX_STRING_LENGTH}
                onChangeValue={(text) => onChange(toStringValue(control, text))}
                selectTextOnFocus
            />
            {description}
        </div>
    );
}
