import type { ColorControl, StringControl } from '../controls.js';

/**
 * a field’s text as its control’s value: unset when it is emptied, unless the
 * control’s default is a string to go back to
 */
export default function toStringValue(
    control: ColorControl | StringControl,
    text: string,
) {
    return text === '' && control.default === undefined ? undefined : text;
}
