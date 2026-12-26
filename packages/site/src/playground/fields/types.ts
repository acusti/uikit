import type { JsonValue } from '@acusti/uikit-stage';
import type { ComponentType, ReactNode } from 'react';

import type { Control, ControlKind } from '../controls.js';

export type FieldProps<C extends Control = Control> = {
    control: C;
    /** the ids of the description’s elements, if it has any */
    describedBy: string | undefined;
    /** the control’s description and note, to render after the field */
    description: ReactNode;
    /** the id to give the field’s input or button */
    id: string;
    onChange: (value: JsonValue | undefined) => void;
    value: JsonValue | undefined;
};

/**
 * The field that edits each kind of control. Whoever renders a PropsPanel
 * imports the ones its controls need, so a page loads no others: DateField
 * alone brings in all of the date picker. A boolean’s checkbox is the
 * panel’s own.
 */
export type Fields = {
    readonly [Kind in Exclude<ControlKind, 'boolean'>]?: ComponentType<
        FieldProps<Extract<Control, { kind: Kind }>>
    >;
};
