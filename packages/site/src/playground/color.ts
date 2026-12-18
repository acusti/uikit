// Native <input type="color"> conversion: Safari with `alpha` emits and
// accepts CSS colour functions such as `color(srgb r g b [/ a])`, while
// other browsers only speak `#rrggbb`.
const HEX_COLOR = /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i;
const RGB_OR_SRGB = /^(color\(\s*srgb\s+|rgba?\(\s*)([^)]+)\)$/i;
const ZERO_ALPHA = /^0(?:\.0+)?%?$/;

/** whether a CSS colour has a 0 alpha channel (e.g. Safari’s “No Color” swatch) */
export function isTransparentColor(value: string): boolean {
    const lower = value.trim().toLowerCase();
    if (lower === 'transparent') return true;
    if (HEX_COLOR.test(lower)) {
        return (
            (lower.length === 5 && lower.endsWith('0')) ||
            (lower.length === 9 && lower.endsWith('00'))
        );
    }
    const open = lower.indexOf('(');
    if (open < 1 || !lower.endsWith(')')) return false;
    const args = lower.slice(open + 1, -1).trim();
    const slash = args.indexOf('/');
    if (slash >= 0) return ZERO_ALPHA.test(args.slice(slash + 1).trim());
    const commas = args.split(',');
    return commas.length === 4 && ZERO_ALPHA.test(commas[3].trim());
}

/**
 * Normalises a native <input type="color"> value to lowercase #rrggbb (or
 * #rrggbbaa when translucent), or null when empty / 0-alpha. Safari with
 * `alpha` emits `color(srgb r g b [/ a])`.
 */
export function fromPickerColor(value: string): null | string {
    const trimmed = value.trim();
    const lower = trimmed.toLowerCase();
    if (lower === '' || isTransparentColor(lower)) return null;
    if (HEX_COLOR.test(lower)) {
        const hex = lower.slice(1);
        const full = hex.length <= 4 ? hex.replace(/./g, '$&$&') : hex;
        return `#${full.length === 8 && full.endsWith('ff') ? full.slice(0, 6) : full}`;
    }
    const match = RGB_OR_SRGB.exec(lower);
    if (match == null) return trimmed;
    const max = match[1][0] === 'c' ? 1 : 255;
    const parts = match[2].trim().split(/[\s,/]+/);
    if (parts.length < 3 || parts.length > 4) return trimmed;
    const bytes = parts.map((part, i) => {
        const raw =
            part === 'none'
                ? 0
                : part.endsWith('%')
                  ? Number(part.slice(0, -1)) / 100
                  : Number(part) / (i === 3 ? 1 : max);
        return Number.isFinite(raw)
            ? Math.round(Math.min(1, Math.max(0, raw)) * 255)
                  .toString(16)
                  .padStart(2, '0')
            : null;
    });
    if (bytes.includes(null)) return trimmed;
    const [r, g, b, a = 'ff'] = bytes;
    if (a === '00') return null;
    return a === 'ff' ? `#${r}${g}${b}` : `#${r}${g}${b}${a}`;
}

/** a hex value a native <input type="color"> can show, or null when unrepresentable */
export function toPickerHex(value: string, supportsAlpha: boolean): null | string {
    const normalized = fromPickerColor(value);
    if (normalized == null || !HEX_COLOR.test(normalized)) return null;
    return supportsAlpha ? normalized : normalized.slice(0, 7);
}

/** contrasting ink or paper colour for currentColor on a background (composited over paper) */
export function getContrastInk(background: string): string {
    const hex = toPickerHex(background, true);
    if (hex == null) return '#141414';
    const alpha = hex.length === 9 ? Number.parseInt(hex.slice(7, 9), 16) / 255 : 1;
    const blend = (channel: number) => channel * alpha + 255 * (1 - alpha);
    const r = blend(Number.parseInt(hex.slice(1, 3), 16));
    const g = blend(Number.parseInt(hex.slice(3, 5), 16));
    const b = blend(Number.parseInt(hex.slice(5, 7), 16));
    return (r * 299 + g * 587 + b * 114) / 1000 < 128 ? '#ffffff' : '#141414';
}
