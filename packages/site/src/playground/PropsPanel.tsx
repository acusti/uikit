// The props panel, built from the kit’s own components, in fields/: Dropdown
// for enums, CSSValueInput for numbers and lengths, InputText for strings,
// DatePicker (in a Dropdown) for dates, and a checkbox of its own for
// booleans. The controls are a demo too.
import { Style } from '@acusti/sheets';
import type { JsonValue } from '@acusti/uikit-stage';
import { type ComponentType, useId } from 'react';

import type { Control, ControlKind, ControlsSchema } from './controls.js';
import type { FieldProps, Fields } from './fields/types.js';
import kitThemeSheet from './kit-theme.css?sheet';
import propsPanelSheet from './props-panel.css?sheet';
import type { ControlValues } from './registry.js';

type ChangeHandler = (name: string, value: JsonValue | undefined) => void;

type Props = {
    controls: ControlsSchema;
    /** a forked instance’s panel is disabled: its code is the source now */
    disabled?: boolean;
    /** the field for each kind of control there is, besides boolean */
    fields: Fields;
    onChange: ChangeHandler;
    values: ControlValues;
};

// fields first, then choices, then switches, then lists
const KIND_ORDER: ReadonlyArray<ControlKind> = [
    'string',
    'enum',
    'number',
    'css-length',
    'color',
    'date',
    'boolean',
    'items',
];

type ControlFieldProps = {
    control: Control;
    fields: Fields;
    name: string;
    onChange: ChangeHandler;
    value: JsonValue | undefined;
};

export default function PropsPanel({
    controls,
    disabled = false,
    fields,
    onChange,
    values,
}: Props) {
    const entries = Object.entries(controls).toSorted(
        ([, first], [, second]) =>
            (first.order ?? 0) - (second.order ?? 0) ||
            KIND_ORDER.indexOf(first.kind) - KIND_ORDER.indexOf(second.kind),
    );
    return (
        <fieldset className="playground-props kit-theme" disabled={disabled}>
            <Style sheet={kitThemeSheet} />
            <Style sheet={propsPanelSheet} />
            <legend className="visually-hidden">Props</legend>
            {entries.map(([name, control]) => (
                <ControlField
                    control={control}
                    fields={fields}
                    key={name}
                    name={name}
                    onChange={onChange}
                    value={values[name]}
                />
            ))}
        </fieldset>
    );
}

function ControlField({ control, fields, name, onChange, value }: ControlFieldProps) {
    const id = useId();
    const descriptionId = control.description == null ? undefined : `${id}-description`;
    const noteId = control.note == null ? undefined : `${id}-note`;
    const describedBy = [descriptionId, noteId].filter(Boolean).join(' ') || undefined;
    const description = (
        <>
            {descriptionId == null ? null : (
                <p className="playground-control-description" id={descriptionId}>
                    {control.description}
                </p>
            )}
            {control.note == null ? null : (
                <p
                    className="playground-control-note"
                    data-tone={control.note.tone}
                    id={noteId}
                >
                    {control.note.subject == null ? null : (
                        <>
                            <code className="playground-control-note-subject">
                                {control.note.subject}
                            </code>
                            :{' '}
                        </>
                    )}
                    {control.note.text}
                </p>
            )}
        </>
    );
    if (control.kind === 'boolean') {
        return (
            <div className="playground-control playground-control-boolean">
                <input
                    aria-describedby={describedBy}
                    checked={
                        typeof value === 'boolean' ? value : (control.default ?? false)
                    }
                    className="playground-control-checkbox"
                    id={id}
                    onChange={(event) => onChange(name, event.currentTarget.checked)}
                    type="checkbox"
                />
                <label className="playground-control-label" htmlFor={id}>
                    {control.label}
                </label>
                {description}
            </div>
        );
    }

    const Field = fields[control.kind] as ComponentType<FieldProps> | undefined;
    if (Field == null) {
        throw new Error(
            `PropsPanel needs a field for ${control.kind} controls (${name})`,
        );
    }
    return (
        <Field
            control={control}
            describedBy={describedBy}
            description={description}
            id={id}
            onChange={(next) => onChange(name, next)}
            value={value}
        />
    );
}
