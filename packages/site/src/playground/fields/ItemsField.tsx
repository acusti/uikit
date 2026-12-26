import InputText from '@acusti/input-text';
import uniquify from '@acusti/uniquify';

import { type ItemsControl, type ItemValue, MAX_STRING_LENGTH } from '../controls.js';
import type { FieldProps } from './types.js';

export default function ItemsField({
    control,
    description,
    onChange,
    value: controlValue,
}: FieldProps<ItemsControl>) {
    const value = Array.isArray(controlValue) ? (controlValue as Array<ItemValue>) : [];
    const update = (index: number, change: Partial<ItemValue>) =>
        onChange(value.map((item, i) => (i === index ? { ...item, ...change } : item)));
    return (
        <fieldset className="playground-control playground-control-items">
            <legend className="playground-control-label">{control.label}</legend>
            <ol className="playground-control-items-list">
                {value.map((item, index) => (
                    // an item has no id of its own; its place in the list is it
                    // oxlint-disable-next-line react/no-array-index-key
                    <li className="playground-control-item" key={index}>
                        <InputText
                            aria-label={`Item ${index + 1} label`}
                            className="playground-control-input"
                            initialValue={item.label}
                            maxLength={MAX_STRING_LENGTH}
                            onChangeValue={(text) => update(index, { label: text })}
                        />
                        <InputText
                            aria-label={`Item ${index + 1} value`}
                            className="playground-control-input playground-control-input-mono"
                            initialValue={item.value}
                            maxLength={MAX_STRING_LENGTH}
                            onChangeValue={(text) => update(index, { value: text })}
                        />
                        <button
                            aria-label={`Remove item ${index + 1}, ${item.label}`}
                            className="playground-control-button"
                            onClick={() => onChange(value.filter((_, i) => i !== index))}
                            type="button"
                        >
                            ×
                        </button>
                    </li>
                ))}
            </ol>
            <button
                className="playground-control-button"
                disabled={control.maxItems != null && value.length >= control.maxItems}
                onClick={() => {
                    // the next number, made unique among the items there are
                    // (after a removal, Item 5 may already exist)
                    const number = value.length + 1;
                    const itemLabel = uniquify({
                        items: value.map((item) => item.label),
                        value: `Item ${number}`,
                    });
                    const itemValue = uniquify({
                        items: value.map((item) => item.value),
                        separator: '-',
                        value: `item-${number}`,
                    });
                    onChange([...value, { label: itemLabel, value: itemValue }]);
                }}
                type="button"
            >
                Add item
            </button>
            {description}
        </fieldset>
    );
}
