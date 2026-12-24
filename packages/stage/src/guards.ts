import type { ActionSpec } from './types.js';

/** whether a prop value is an action (an object with an own `$action` key) */
export function isActionSpec(value: unknown): value is ActionSpec {
    return isRecord(value) && Object.hasOwn(value, '$action');
}

export function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
