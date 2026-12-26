// InputText’s scenario: an exhibition label whose headings are edited in
// place (double-click or Enter, Escape to back out) and whose notes grow
// with what you write.
import InputText, { type InputElement, isIMEKeyEvent } from '@acusti/input-text';
import { Style } from '@acusti/sheets';
import type { JsonValue } from '@acusti/uikit-stage';
import { type KeyboardEvent, useRef, useState } from 'react';

import type { ControlsSchema } from '../../playground/controls.js';
import inputTextEntry from '../../playground/entries/inputText.js';
import NumberField from '../../playground/fields/NumberField.js';
import PropsPanel from '../../playground/PropsPanel.js';
import type { ControlValues } from '../../playground/registry.js';
import inputTextSheet from './input-text.css?sheet';
import Scenario, { PanelSection } from './Scenario.js';

const inputTextControls = inputTextEntry.controls;

// the Playground’s controls for the headings, on by default here

const toggle = (name: string, description?: string) => ({
    default: true,
    description,
    kind: 'boolean' as const,
    label: inputTextControls[name].label,
});

const controls: ControlsSchema = {
    discardOnEscape: toggle('discardOnEscape'),
    doubleClickToEdit: toggle(
        'doubleClickToEdit',
        'Or Enter, from the keyboard. Off: a click edits.',
    ),
    maxHeight: {
        description: 'The notes stop growing here, and scroll.',
        integer: true,
        kind: 'number',
        label: 'Notes max height (px)',
        max: 800,
        min: 40,
    },
    selectTextOnFocus: toggle('selectTextOnFocus'),
};

const FIELDS = { number: NumberField };

const START_NOTES =
    'Printed in four inks: cyan, magenta, yellow and black. Add a line or three, and watch the field grow to fit.';

/** how many entries the log keeps */
const LOG_LENGTH = 4;

type LogEntry = { id: number; text: string };

export default function InputTextScenario() {
    const [values, setValues] = useState<ControlValues>({});
    const [log, setLog] = useState<ReadonlyArray<LogEntry>>([]);
    const [notes, setNotes] = useState(START_NOTES);
    const [notesHeight, setNotesHeight] = useState<null | number>(null);
    const notesRef = useRef<HTMLInputElement>(null);
    // the heading Escape was pressed in and what it held, so its blur reads as
    // a discard
    const escapedRef = useRef<{ name: string; text: string } | null>(null);
    // each heading’s last committed text
    const [headings, setHeadings] = useState<Readonly<Record<string, string>>>({
        Kicker: 'Exhibition, room 4',
        Title: 'Four inks',
    });

    const addEntry = (text: string) =>
        setLog((current) => [
            { id: (current[0]?.id ?? 0) + 1, text },
            ...current.slice(0, LOG_LENGTH - 1),
        ]);

    const discardOnEscape = values.discardOnEscape !== false;
    const doubleClickToEdit = values.doubleClickToEdit !== false;
    const selectTextOnFocus = values.selectTextOnFocus !== false;
    const maxHeight = typeof values.maxHeight === 'number' ? values.maxHeight : undefined;

    const getHeadingProps = (name: string) => ({
        'aria-label': name,
        discardOnEscape,
        doubleClickToEdit,
        initialValue: headings[name],
        // only real changes and real discards are logged, not a heading
        // tabbed through or an Escape with nothing to put back
        onBlur: (event: { currentTarget: { value: string } }) => {
            const text = event.currentTarget.value;
            const previous = headings[name];
            const escaped = escapedRef.current;
            escapedRef.current = null;
            if (escaped?.name === name && discardOnEscape) {
                if (escaped.text !== previous) {
                    addEntry(`${name}: Escape dropped “${escaped.text}”, kept “${text}”`);
                }
                return;
            }
            if (text === previous) return;
            setHeadings((current) => ({ ...current, [name]: text }));
            addEntry(`${name}: “${previous}” is now “${text}”`);
        },
        onKeyDown: (event: KeyboardEvent<InputElement>) => {
            // an Escape that cancels an IME composition is the IME’s
            if (isIMEKeyEvent(event)) return;
            if (event.key === 'Escape') {
                escapedRef.current = { name, text: event.currentTarget.value };
            }
        },
        selectTextOnFocus,
        // Enter keeps the change with doubleClickToEdit off too: with no form
        // to submit, it only blurs the heading, and its blur keeps the change
        submitOnEnter: true,
    });

    const measureNotes = () =>
        requestAnimationFrame(() => {
            const field = notesRef.current;
            if (field != null) setNotesHeight(field.offsetHeight);
        });

    const handleChange = (name: string, value: JsonValue | undefined) => {
        setValues((current) => ({ ...current, [name]: value }));
        if (name === 'maxHeight') measureNotes();
    };

    return (
        <Scenario
            id="input-text-scenario"
            lede="A gallery label with in-context editing. Double-click a heading (or Tab to it and press Enter) to edit it; Enter or clicking away keeps the change, Escape puts back what was there. The notes grow as you write."
            panel={
                <>
                    <Style sheet={inputTextSheet} />
                    <PanelSection title="Props">
                        <PropsPanel
                            controls={controls}
                            fields={FIELDS}
                            onChange={handleChange}
                            values={values}
                        />
                    </PanelSection>
                    <PanelSection title="What happened">
                        {log.length === 0 ? (
                            <p className="scenario-note">
                                Edit a heading to see what it keeps.
                            </p>
                        ) : null}
                        {/* mounted while empty, so its first entry is announced; the
                            role is on a div because a list can’t take it */}
                        <div aria-label="Latest edits" role="log">
                            <ol className="input-text-scenario-log">
                                {log.map((entry) => (
                                    <li key={entry.id}>{entry.text}</li>
                                ))}
                            </ol>
                        </div>
                        <dl className="scenario-readout">
                            <dt>Notes</dt>
                            <dd>
                                {notesHeight == null
                                    ? 'Type in them to see their height.'
                                    : `${notesHeight}px tall${maxHeight != null && notesHeight >= maxHeight ? ', at its max: it scrolls now' : ''}`}
                            </dd>
                        </dl>
                    </PanelSection>
                </>
            }
            title="Edit in place"
        >
            <div className="input-text-scenario-stage">
                <article className="input-text-scenario-label">
                    <p className="input-text-scenario-kicker">
                        <InputText
                            {...getHeadingProps('Kicker')}
                            className="input-text-scenario-heading"
                            // it reads doubleClickToEdit on mount
                            key={String(doubleClickToEdit)}
                            maxLength={60}
                        />
                    </p>
                    <h4 className="input-text-scenario-title">
                        <InputText
                            {...getHeadingProps('Title')}
                            className="input-text-scenario-heading"
                            // it reads doubleClickToEdit on mount
                            key={String(doubleClickToEdit)}
                            maxLength={40}
                        />
                    </h4>
                    <label className="input-text-scenario-notes">
                        <span className="input-text-scenario-notes-label">Notes</span>
                        <InputText
                            className="input-text-scenario-notes-field"
                            // each change is passed back as initialValue, so
                            // Escape has nothing to put back and only leaves
                            // the notes (without it, Escape does nothing)
                            discardOnEscape
                            initialValue={notes}
                            // fitted again to a new limit
                            key={maxHeight ?? 'none'}
                            maxHeight={maxHeight}
                            multiLine
                            onChangeValue={(text) => {
                                setNotes(text);
                                measureNotes();
                            }}
                            ref={notesRef}
                        />
                    </label>
                </article>
            </div>
        </Scenario>
    );
}
