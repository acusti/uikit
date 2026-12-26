import Dropdown from '@acusti/dropdown';

import type { EnumControl } from '../controls.js';
import type { FieldProps } from './types.js';

export default function EnumField({
    control,
    describedBy,
    description,
    id,
    onChange,
    value,
}: FieldProps<EnumControl>) {
    const current = typeof value === 'string' ? value : control.default;
    return (
        <div className="playground-control">
            <span className="playground-control-label" id={`${id}-label`}>
                {control.label}
            </span>
            <Dropdown
                className="playground-control-dropdown"
                onSubmitItem={(item) => onChange(item.value)}
                value={current}
            >
                <button
                    aria-describedby={describedBy}
                    aria-labelledby={`${id}-label ${id}`}
                    className="playground-control-trigger"
                    id={id}
                    type="button"
                >
                    {current ?? '—'}
                </button>
                <ul>
                    {control.options.map((option) => (
                        <li data-ukt-value={option} key={option}>
                            {option}
                        </li>
                    ))}
                </ul>
            </Dropdown>
            {description}
        </div>
    );
}
