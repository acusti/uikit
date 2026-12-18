import { fromPickerColor, toPickerHex } from './color.js';

export type ColorSwatchProps = {
    /** keep transparent / “No Color” on alpha-capable pickers instead of snapping to fallback */
    allowTransparent?: boolean;
    'aria-describedby'?: string;
    'aria-label': string;
    fallback: string;
    onPick: (color: null | string) => void;
    title?: string;
    value: string;
};

/**
 * Native <input type="color"> with HTML `alpha` enabled where supported
 * (e.g. Safari 18.4+). Syncs via a ref rather than a controlled `value` prop
 * so Safari’s `color(srgb …)` readback doesn’t make React overwrite the open
 * colour panel.
 */
export default function ColorSwatch({
    allowTransparent = false,
    'aria-describedby': ariaDescribedBy,
    'aria-label': ariaLabel,
    fallback,
    onPick,
    title,
    value,
}: ColorSwatchProps) {
    const hex = toPickerHex(value, false);
    const isUnset =
        value.trim().toLowerCase() === 'none' || fromPickerColor(value) == null;
    // non-hex/sRGB CSS colours (e.g. hsl(), named colours) show as indeterminate
    const isIndeterminate = isUnset || hex == null;

    return (
        <input
            aria-describedby={ariaDescribedBy}
            aria-label={ariaLabel}
            className="playground-control-swatch"
            data-unset={isIndeterminate ? 'true' : undefined}
            defaultValue={hex ?? fallback}
            onChange={(event) => {
                const picked = fromPickerColor(event.currentTarget.value);
                if (picked == null && !allowTransparent) {
                    event.currentTarget.value = fallback;
                }
                onPick(picked);
            }}
            // inline ref runs on every commit on purpose to sync external value changes
            ref={(element) => {
                if (element == null) return;
                const hasAlpha = 'alpha' in element;
                if (hasAlpha) {
                    (element as HTMLInputElement & { alpha: boolean }).alpha = true;
                }
                const target =
                    isUnset && allowTransparent && hasAlpha
                        ? 'transparent'
                        : (toPickerHex(value, hasAlpha) ?? fallback);
                if (fromPickerColor(element.value) !== fromPickerColor(target)) {
                    element.value = target;
                }
            }}
            title={title}
            type="color"
        />
    );
}
