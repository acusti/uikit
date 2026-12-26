import { DatePicker } from '@acusti/date-picker';
import Dropdown from '@acusti/dropdown';
import { useState } from 'react';

import { type DateControl, toLocalDate } from '../controls.js';
import formatDate from '../formatDate.js';
import type { FieldProps } from './types.js';

export default function DateField({
    control,
    describedBy,
    description,
    id,
    onChange,
    value: controlValue,
}: FieldProps<DateControl>) {
    const value = typeof controlValue === 'string' ? controlValue : undefined;
    // The picker is replaced when the date changes from outside it (Clear,
    // Reset, a sync), so it opens on that date’s month. A date picked in it
    // keeps it, and with it the focused day.
    const [pickerKey, setPickerKey] = useState(0);
    const [pickedDate, setPickedDate] = useState<string | undefined>();
    const [shownValue, setShownValue] = useState(value);
    if (value !== shownValue) {
        setShownValue(value);
        if (value !== pickedDate) {
            setPickerKey((count) => count + 1);
            // a new picker: a later return to the date it picked is a change too
            setPickedDate(undefined);
        }
    }

    return (
        <div className="playground-control">
            <span className="playground-control-label" id={`${id}-label`}>
                {control.label}
            </span>
            <div className="playground-control-date">
                <Dropdown className="playground-control-dropdown" hasItems={false}>
                    <button
                        aria-describedby={describedBy}
                        aria-labelledby={`${id}-label ${id}`}
                        className="playground-control-trigger"
                        id={id}
                        type="button"
                    >
                        {value == null ? 'None' : formatDate(value)}
                    </button>
                    <div className="playground-control-date-picker">
                        <DatePicker
                            defaultDateStart={
                                value == null ? undefined : toLocalDate(value)
                            }
                            key={pickerKey}
                            onChange={({ dateStart }) => {
                                setPickedDate(dateStart);
                                onChange(dateStart);
                            }}
                        />
                    </div>
                </Dropdown>
                {value == null ? null : (
                    <button
                        aria-label={`Clear ${control.label.toLowerCase()}`}
                        className="playground-control-button"
                        onClick={() => {
                            // this button goes with the date: keep focus in the field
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
