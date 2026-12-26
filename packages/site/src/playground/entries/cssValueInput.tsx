import CSSValueInput from '@acusti/css-value-input';
import type { ComponentProps } from 'react';

import EnumField from '../fields/EnumField.js';
import NumberField from '../fields/NumberField.js';
import StringField from '../fields/StringField.js';
import { defineEntry } from '../registry.js';
import { asString } from './values.js';

const entry = defineEntry<ComponentProps<typeof CSSValueInput>>({
    callbacks: {
        onSubmitValue: {
            description: 'A value is committed: with Enter, an arrow key, or on blur.',
            syncProps: ({ value }) => ({ value: asString(value) }),
            toPayload: (value: string) => ({ value }),
        },
    },
    controls: {
        allowEmpty: { default: true, kind: 'boolean', label: 'Allow empty' },
        cssValueType: {
            default: 'length',
            kind: 'enum',
            label: 'Value type',
            options: ['length', 'angle', 'integer', 'percent', 'time'],
        },
        disabled: { default: false, kind: 'boolean', label: 'Disabled' },
        label: { kind: 'string', label: 'Label', maxLength: 80 },
        max: { kind: 'number', label: 'Max', max: 1e6, min: -1e6 },
        min: { kind: 'number', label: 'Min', max: 1e6, min: -1e6 },
        placeholder: { default: '', kind: 'string', label: 'Placeholder', maxLength: 80 },
        step: { default: 1, kind: 'number', label: 'Step', max: 1000, min: 0.001 },
        unit: {
            description: 'Added to a bare number. Defaults to the value type’s unit.',
            kind: 'string',
            label: 'Unit',
            maxLength: 8,
        },
        value: {
            description: 'Committing a value in the field sets it.',
            kind: 'string',
            label: 'Value',
            maxLength: 80,
        },
    },
    example: { label: 'Rule weight', min: 0, step: 0.5, value: '3px' },
    fields: { enum: EnumField, number: NumberField, string: StringField },
    import: {
        exportName: 'default',
        localName: 'CSSValueInput',
        source: '@acusti/css-value-input',
    },
    packageName: '@acusti/css-value-input',
    render: (values, callbacks) => (
        <CSSValueInput {...values} onSubmitValue={callbacks.onSubmitValue} />
    ),
    type: 'CSSValueInput',
});

export default entry;
