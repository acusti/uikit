// Dropdown’s controls, without its entry, which would bring its fields and
// their components to the home page: the scenario there shows four of these
import type { ControlsSchema } from '../controls.js';

export const dropdownControls = {
    allowCreate: {
        default: false,
        description:
            'Text typed in the search field can be submitted as a new value: try a CSS colour.',
        kind: 'boolean',
        label: 'Allow create',
    },
    allowEmpty: { default: true, kind: 'boolean', label: 'Allow empty' },
    disabled: { default: false, kind: 'boolean', label: 'Disabled' },
    isSearchable: { default: false, kind: 'boolean', label: 'Searchable' },
    items: { kind: 'items', label: 'Items', maxItems: 30 },
    keepOpenOnSubmit: {
        default: false,
        kind: 'boolean',
        label: 'Keep open on submit',
    },
    label: { kind: 'string', label: 'Label', maxLength: 80 },
    openOnHover: { default: false, kind: 'boolean', label: 'Open on hover' },
    placeholder: {
        default: '',
        description: 'Shown in the search field while it’s empty.',
        kind: 'string',
        label: 'Placeholder',
        maxLength: 80,
    },
    trigger: {
        default: '',
        description:
            'A button with this text opens the dropdown, until an item is picked: then it shows that item. Not searchable only.',
        kind: 'string',
        label: 'Trigger text',
        maxLength: 80,
    },
    value: {
        description: 'The picked item’s value. Picking an item sets it.',
        kind: 'string',
        label: 'Value',
        maxLength: 500,
    },
} satisfies ControlsSchema;
