import {
    type CSSValueType,
    DEFAULT_CSS_VALUE_TYPE,
    DEFAULT_UNIT_BY_CSS_VALUE_TYPE,
    getCSSValueAsNumber,
    getCSSValueWithUnit,
    getUnitFromCSSValue,
    roundToPrecision,
} from '@acusti/css-values';
import InputText, { type InputElement, isIMEKeyEvent } from '@acusti/input-text';
import clsx from 'clsx';
import {
    type AriaAttributes,
    type AriaRole,
    type ChangeEvent,
    type FocusEvent,
    type KeyboardEvent,
    type ReactNode,
    type Ref,
    type SyntheticEvent,
    useLayoutEffect,
    useRef,
} from 'react';

/**
 * Every aria-* attribute (and role) is forwarded as-is to the underlying
 * input. An aria-label passed here names the input and takes precedence over
 * the name it would otherwise get from props.label or props.title.
 */
export type Props = AriaAttributes & {
    /**
     * Boolean indicating if the user can submit an empty value (i.e. clear
     * the value). Defaults to true.
     */
    allowEmpty?: boolean;
    className?: string;
    cssValueType?: CSSValueType;
    disabled?: boolean;
    /**
     * Function that receives a value and converts it to its numerical equivalent
     * (i.e. '12px' → 12). Defaults to parseFloat().
     */
    getValueAsNumber?: (value: number | string) => number;
    icon?: ReactNode;
    label?: string;
    max?: number;
    min?: number;
    name?: string;
    onBlur?: (event: FocusEvent<InputElement>) => unknown;
    onChange?: (event: ChangeEvent<InputElement>) => unknown;
    onFocus?: (event: FocusEvent<InputElement>) => unknown;
    onKeyDown?: (event: KeyboardEvent<InputElement>) => unknown;
    onKeyUp?: (event: KeyboardEvent<InputElement>) => unknown;
    /**
     * Called when the user submits a value via Enter, blur (unless the text is
     * invalid), or releasing ↑/↓ after stepping. Pressing Escape restores the
     * last submitted value (or `value` prop) and blurs the input.
     */
    onSubmitValue: (value: string) => unknown;
    placeholder?: string;
    ref?: Ref<HTMLInputElement>;
    role?: AriaRole;
    step?: number;
    tabIndex?: number;
    title?: string;
    unit?: string;
    /** Regex or validator function to validate non-numeric values */
    validator?: ((value: string) => boolean) | RegExp;
    value?: string;
};

const ROOT_CLASS_NAME = 'cssvalueinput';

export default function CSSValueInput({
    allowEmpty = true,
    className,
    cssValueType = DEFAULT_CSS_VALUE_TYPE,
    disabled,
    getValueAsNumber = getCSSValueAsNumber,
    icon,
    label,
    max,
    min,
    name,
    onBlur,
    onChange,
    onFocus,
    onKeyDown,
    onKeyUp,
    onSubmitValue,
    placeholder,
    ref,
    step = 1,
    tabIndex,
    title,
    unit = DEFAULT_UNIT_BY_CSS_VALUE_TYPE[cssValueType],
    validator,
    value: valueFromProps,
    ...restProps
}: Props) {
    // props.value should be a string; if it’s a number, convert it here
    const value =
        typeof valueFromProps === 'number' && Number.isFinite(valueFromProps)
            ? String(valueFromProps)
            : (valueFromProps ?? '');
    const appliedValueRef = useRef(value);
    const submittedValueRef = useRef(value);
    const hasPendingStepRef = useRef(false);

    // A layout effect, like InputText’s for initialValue, so Escape reverts to a
    // new props.value from the moment the input shows it. The guard keeps a
    // re-run for an unchanged value (an <Activity> shown again, StrictMode) from
    // discarding steps submitted since.
    useLayoutEffect(() => {
        if (appliedValueRef.current === value) return;
        appliedValueRef.current = value;
        submittedValueRef.current = value;
        hasPendingStepRef.current = false;
    }, [value]);

    const handleSubmitValue = (event: SyntheticEvent<InputElement>) => {
        hasPendingStepRef.current = false;
        // store last submitted value (used to reset on Escape and invalid input)
        submittedValueRef.current = event.currentTarget.value;
        onSubmitValue(event.currentTarget.value);
    };

    const handleChange = (event: ChangeEvent<InputElement>) => {
        hasPendingStepRef.current = false;
        if (onChange) onChange(event);
    };

    const handleBlur = (event: FocusEvent<InputElement>) => {
        hasPendingStepRef.current = false;
        const input = event.currentTarget;
        if (onBlur) onBlur(event);

        const currentValue = input.value.trim();

        // If allowEmpty and value is empty, skip all validation + normalization
        if (allowEmpty && !currentValue) {
            handleSubmitValue(event);
            return;
        }

        const currentValueAsNumber = getValueAsNumber(currentValue);
        const isCurrentValueFinite = Number.isFinite(currentValueAsNumber);
        // Inherit unit from last submitted value unless default is unitless;
        // ensures that submitting a new value with no unit doesn’t add a unit
        const defaultUnit = unit
            ? getUnitFromCSSValue({
                  cssValueType,
                  defaultUnit: unit,
                  value: submittedValueRef.current,
              })
            : '';

        if (!isCurrentValueFinite) {
            let isValid = false;
            if (validator instanceof RegExp) {
                isValid = validator.test(currentValue);
            } else if (validator) {
                isValid = validator(currentValue);
            }

            if (isValid) {
                handleSubmitValue(event);
            } else {
                // If current value isn’t valid, revert to last submitted value
                input.value = submittedValueRef.current;
            }

            return;
        }

        // Normalize value by applying min/max and integer constraints
        let normalizedValueAsNumber = currentValueAsNumber;

        if (isCurrentValueFinite) {
            if (min != null && currentValueAsNumber < min) {
                normalizedValueAsNumber = min;
            } else if (max != null && currentValueAsNumber > max) {
                normalizedValueAsNumber = max;
            } else if (cssValueType === 'integer') {
                normalizedValueAsNumber = Math.floor(currentValueAsNumber);
            }
        }

        if (normalizedValueAsNumber !== currentValueAsNumber) {
            const currentUnit = getUnitFromCSSValue({
                cssValueType,
                defaultUnit,
                value: currentValue,
            });
            input.value = normalizedValueAsNumber + currentUnit;
        } else {
            input.value = getCSSValueWithUnit({
                cssValueType,
                defaultUnit,
                value: currentValue,
            });
        }

        handleSubmitValue(event);
    };

    const getNextValue = ({
        currentValue,
        multiplier = 1,
        signum = 1,
    }: {
        currentValue: number | string;
        multiplier?: number;
        signum?: number;
    }) => {
        const modifier = multiplier * step * signum;
        const currentValueAsNumber = getValueAsNumber(currentValue);
        // If currentValue isn’t numeric, don’t try to increment/decrement it
        if (typeof currentValue === 'string' && Number.isNaN(currentValueAsNumber)) {
            return currentValue;
        }

        let nextValue = currentValueAsNumber + modifier;
        if (cssValueType === 'integer') {
            nextValue = Math.floor(nextValue);
        } else {
            nextValue = roundToPrecision(nextValue, 5);
        }

        if (typeof max === 'number' && Number.isFinite(max)) {
            nextValue = Math.min(max, nextValue);
        }

        if (typeof min === 'number' && Number.isFinite(min)) {
            nextValue = Math.max(min, nextValue);
        }

        const nextUnit = getUnitFromCSSValue({
            cssValueType,
            defaultUnit: unit,
            value: currentValue,
        });
        return `${nextValue}${nextUnit}`;
    };

    const handleKeyDown = (event: KeyboardEvent<InputElement>) => {
        const input = event.currentTarget;
        if (onKeyDown) onKeyDown(event);
        // a key that an IME is taking (the arrows that move through its
        // candidates, the Escape that cancels it) is the IME’s
        if (isIMEKeyEvent(event)) return;
        if (event.key === 'Escape') {
            // handled here rather than via InputText’s discardOnEscape so
            // Escape reverts to the last submitted value, including arrow steps
            if (input.value !== submittedValueRef.current) {
                input.value = submittedValueRef.current;
                if (onChange) {
                    onChange(event as unknown as ChangeEvent<InputElement>);
                }
            }
            input.blur();
            return;
        }
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;

        const currentValue = input.value || (placeholder ?? `0${unit}`);
        const nextValue = getNextValue({
            currentValue,
            multiplier: event.shiftKey ? 10 : 1,
            signum: event.key === 'ArrowUp' ? 1 : -1,
        });

        if (nextValue === currentValue) return;

        event.stopPropagation();
        event.preventDefault();

        input.value = nextValue;
        hasPendingStepRef.current = true;
    };

    const handleKeyUp = (event: KeyboardEvent<InputElement>) => {
        if (onKeyUp) onKeyUp(event);
        // a keyup has no keyCode 229, so only isComposing marks one as an IME’s.
        // It is already false on the keyup of a key that ended the composition
        // (MDN, “keyup event”), which this takes for a plain key
        if (isIMEKeyEvent(event)) return;
        // only submit on ↑/↓ keyup when a keydown actually stepped the value
        if (
            hasPendingStepRef.current &&
            (event.key === 'ArrowUp' || event.key === 'ArrowDown')
        ) {
            handleSubmitValue(event);
        }
    };

    return (
        <label
            aria-label={label ? undefined : title}
            className={clsx(ROOT_CLASS_NAME, className, { disabled })}
            title={title}
        >
            {icon == null ? null : (
                <div className={`${ROOT_CLASS_NAME}-icon`}>{icon}</div>
            )}
            {label ? (
                <div className={`${ROOT_CLASS_NAME}-label`}>
                    <p className={`${ROOT_CLASS_NAME}-label-text`}>{label}</p>
                </div>
            ) : null}
            <div className={`${ROOT_CLASS_NAME}-value`}>
                <InputText
                    {...restProps}
                    disabled={disabled}
                    initialValue={value}
                    name={name}
                    onBlur={handleBlur}
                    onChange={handleChange}
                    onFocus={onFocus}
                    onKeyDown={handleKeyDown}
                    onKeyUp={handleKeyUp}
                    placeholder={placeholder}
                    ref={ref}
                    selectTextOnFocus
                    submitOnEnter
                    tabIndex={tabIndex}
                />
            </div>
        </label>
    );
}
