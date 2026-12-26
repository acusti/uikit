import InputText from '@acusti/input-text';
import type { ComponentProps, FocusEvent } from 'react';

import EnumField from '../fields/EnumField.js';
import NumberField from '../fields/NumberField.js';
import StringField from '../fields/StringField.js';
import { defineEntry } from '../registry.js';
import { asString } from './values.js';

const entry = defineEntry<ComponentProps<typeof InputText>>({
    callbacks: {
        // synced on blur, not on each change: a new initialValue is the value
        // discardOnEscape goes back to, and Escape restores it before blurring
        onBlur: {
            description: 'The field loses focus, with its text committed.',
            syncProps: ({ value }) => ({ initialValue: asString(value) }),
            toPayload: (event: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => ({
                value: event.currentTarget.value,
            }),
        },
        onChangeValue: {
            description: 'The text changes.',
            toPayload: (value: string) => ({ value }),
        },
    },
    controls: {
        'aria-label': {
            description: 'The field’s accessible name, when no <label> names it.',
            kind: 'string',
            label: 'Accessible name',
            maxLength: 80,
        },
        disabled: { default: false, kind: 'boolean', label: 'Disabled' },
        discardOnEscape: { default: false, kind: 'boolean', label: 'Discard on Escape' },
        doubleClickToEdit: {
            default: false,
            kind: 'boolean',
            label: 'Double-click to edit',
        },
        initialValue: {
            default: '',
            description: 'Leaving the field sets it to what you typed.',
            kind: 'string',
            label: 'Value',
        },
        maxLength: {
            integer: true,
            kind: 'number',
            label: 'Max length',
            max: 500,
            min: 1,
        },
        multiLine: { default: false, kind: 'boolean', label: 'Multiple lines' },
        placeholder: { default: '', kind: 'string', label: 'Placeholder', maxLength: 80 },
        selectTextOnFocus: { default: false, kind: 'boolean', label: 'Select on focus' },
        type: {
            default: 'text',
            kind: 'enum',
            label: 'Type',
            options: ['text', 'email', 'number', 'password', 'search', 'tel', 'url'],
        },
    },
    example: {
        'aria-label': 'Report title',
        discardOnEscape: true,
        doubleClickToEdit: true,
        initialValue: 'Quarterly ink usage',
        selectTextOnFocus: true,
    },
    fields: { enum: EnumField, number: NumberField, string: StringField },
    import: {
        exportName: 'default',
        localName: 'InputText',
        source: '@acusti/input-text',
    },
    packageName: '@acusti/input-text',
    render: (values, callbacks) => <InputText {...values} {...callbacks} />,
    type: 'InputText',
});

export default entry;
