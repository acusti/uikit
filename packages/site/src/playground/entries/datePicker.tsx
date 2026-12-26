import { DatePicker } from '@acusti/date-picker';
import type { EventPayload } from '@acusti/uikit-stage';
import type { ComponentProps } from 'react';

import DateField from '../fields/DateField.js';
import { defineEntry } from '../registry.js';
import { asDate } from './values.js';

const entry = defineEntry<ComponentProps<typeof DatePicker>>({
    callbacks: {
        onChange: {
            description: 'A date is picked: the start, then (for a range) the end.',
            syncProps: ({ value }) => {
                const dates = value as { dateEnd?: null | string; dateStart: string };
                return {
                    defaultDateEnd: dates.dateEnd ?? undefined,
                    defaultDateStart: dates.dateStart,
                };
            },
            toPayload: ({
                dateEnd,
                dateStart,
            }: {
                dateEnd?: null | string;
                dateStart: string;
            }): EventPayload => ({
                // dateEnd is null while a range waits for its end, and left out
                // when the picker isn’t a range
                value: dateEnd === undefined ? { dateStart } : { dateEnd, dateStart },
            }),
        },
    },
    controls: {
        defaultDateStart: { kind: 'date', label: 'Start date', remount: true },
        defaultDateEnd: { kind: 'date', label: 'End date', remount: true },
        // No default: DatePicker’s own is `defaultDateEnd != null`. Were false
        // the default, the code would leave out isRange={false}, and the
        // pasted picker would infer a range from its defaultDateEnd.
        isRange: { kind: 'boolean', label: 'Range' },
        isTwoUp: { default: false, kind: 'boolean', label: 'Two months' },
        showEndInitially: {
            default: false,
            description: 'Opens on the end date’s month rather than the start’s.',
            kind: 'boolean',
            label: 'Show end first',
            remount: true,
        },
        useMonthAbbreviations: {
            default: false,
            kind: 'boolean',
            label: 'Abbreviate months',
        },
    },
    // local midday (no offset), so the dates are the same calendar days in
    // every time zone, and the prerendered page matches the browser’s
    example: {
        defaultDateEnd: '2027-03-19T12:00:00',
        defaultDateStart: '2027-03-12T12:00:00',
        isRange: true,
        isTwoUp: true,
    },
    fields: { date: DateField },
    import: {
        exportName: 'DatePicker',
        localName: 'DatePicker',
        source: '@acusti/date-picker',
    },
    packageName: '@acusti/date-picker',
    render: ({ defaultDateEnd, defaultDateStart, ...values }, callbacks) => (
        <DatePicker
            {...values}
            defaultDateEnd={asDate(defaultDateEnd)}
            defaultDateStart={asDate(defaultDateStart)}
            onChange={callbacks.onChange}
        />
    ),
    type: 'DatePicker',
});

export default entry;
