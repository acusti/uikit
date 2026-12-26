import type { JsonValue } from '@acusti/uikit-stage';

import { type ItemValue, toLocalDate } from '../controls.js';

export function asItems(value: JsonValue | undefined) {
    return Array.isArray(value) ? (value as Array<ItemValue>) : [];
}

// a date-only value as that calendar day wherever the reader is
export function asDate(value: JsonValue | undefined) {
    return typeof value === 'string' ? toLocalDate(value) : undefined;
}

export function asString(value: JsonValue | undefined) {
    return typeof value === 'string' ? value : undefined;
}
