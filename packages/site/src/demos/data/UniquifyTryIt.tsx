import InputText from '@acusti/input-text';
import { Style } from '@acusti/styling';
import uniquify from '@acusti/uniquify';
import { type SubmitEvent, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import DemoFrame from '../DemoFrame.js';
import dataSheet from './data.css?sheet';
import Outputs from './Outputs.js';

export const INITIAL_ITEMS: ReadonlyArray<string> = [
    'Untitled',
    'Untitled 2',
    'Poster',
    'Poster copy',
];

export default function UniquifyTryIt() {
    const id = useId();
    const [items, setItems] = useState(INITIAL_ITEMS);
    const [value, setValue] = useState('Untitled');
    const [suffix, setSuffix] = useState('');
    const [latest, setLatest] = useState<null | string>(null);
    // what the status region last said, for screen readers
    const [announcement, setAnnouncement] = useState('');
    const listRef = useRef<HTMLUListElement>(null);
    const result = uniquify({ items, suffix, value });
    const call =
        suffix === ''
            ? `uniquify({ items, value: ${JSON.stringify(value)} })`
            : `uniquify({ items, suffix: ${JSON.stringify(suffix)}, value: ${JSON.stringify(value)} })`;

    const handleAdd = (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (result.trim() === '') return;
        setItems((current) => [...current, result]);
        setLatest(result);
        setAnnouncement(`Added ${result}`);
    };

    const handleRemove = (index: number) => {
        const item = items[index];
        // committed before focus moves, so the neighbour’s button is in place
        flushSync(() => {
            setItems((current) => current.filter((_, other) => other !== index));
            if (item === latest) setLatest(null);
            setAnnouncement(`Removed ${item}`);
        });
        // the removed button took focus with it: hand it to the next item’s
        // button, the previous one’s at the end, or the value field
        const buttons = listRef.current?.querySelectorAll('button') ?? [];
        const next = buttons[Math.min(index, buttons.length - 1)];
        if (next == null) document.getElementById(`${id}-value`)?.focus();
        else next.focus();
    };

    const handleReset = () => {
        setItems(INITIAL_ITEMS);
        setLatest(null);
        setAnnouncement('');
    };

    return (
        <DemoFrame
            actions={
                <>
                    <button
                        className="playground-button"
                        form={`${id}-form`}
                        type="submit"
                    >
                        Add
                    </button>
                    <button
                        className="playground-button"
                        onClick={handleReset}
                        type="button"
                    >
                        Reset
                    </button>
                </>
            }
            lede="Add a name more than once, or try a suffix such as “copy”."
            title="Try it"
        >
            <Style sheet={dataSheet} />
            {/* Enter in either field submits it (InputText’s submitOnEnter), adding
                the name as the Add button does */}
            <form className="data-controls" id={`${id}-form`} onSubmit={handleAdd}>
                <div className="demo-field">
                    <label className="demo-field-label" htmlFor={`${id}-value`}>
                        value
                    </label>
                    <InputText
                        id={`${id}-value`}
                        initialValue={value}
                        maxLength={80}
                        keepFocusOnSubmit
                        onChangeValue={setValue}
                        submitOnEnter
                    />
                </div>
                <div className="demo-field">
                    <label className="demo-field-label" htmlFor={`${id}-suffix`}>
                        suffix (optional)
                    </label>
                    <InputText
                        id={`${id}-suffix`}
                        initialValue={suffix}
                        maxLength={40}
                        keepFocusOnSubmit
                        onChangeValue={setSuffix}
                        submitOnEnter
                    />
                </div>
            </form>
            <Outputs label="What uniquify returns" rows={[[call, result]]} />
            <h4 className="playground-label data-label-ruled" id={`${id}-items`}>
                items
            </h4>
            <ul aria-labelledby={`${id}-items`} className="data-list" ref={listRef}>
                {items.map((item, index) => (
                    <li
                        className="data-chip"
                        data-latest={item === latest ? true : undefined}
                        // each is unique: only uniquify’s results are added
                        key={item}
                    >
                        {item}
                        {item === latest ? (
                            <span className="visually-hidden">, just added</span>
                        ) : null}
                        <button
                            aria-label={`Remove ${item}`}
                            className="data-chip-remove"
                            onClick={() => handleRemove(index)}
                            type="button"
                        >
                            ×
                        </button>
                    </li>
                ))}
            </ul>
            <p className="visually-hidden" role="status">
                {announcement}
            </p>
        </DemoFrame>
    );
}
