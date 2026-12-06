type GenericObject = Record<string, unknown>;
type Items =
    | ReadonlyArray<GenericObject | null | undefined>
    | ReadonlyArray<null | string | undefined>;
type StringKeyPath = ReadonlyArray<string>;

/**
 * Escapes the RegExp special characters "^", "$", "\\", ".", "*", "+", "?", "(", ")", "[", "]", "{", "}", and "|" in `str`.
 *
 * @param {string} str The string to escape.
 * @returns {string} Returns the escaped string.
 *
 * @example
 * escapeRegExp('[uniquify](https://github.com/acusti/uikit/tree/main/packages/uniquify)'); // returns '\[uniquify\]\(https://github\.com/acusti/uikit/tree/main/packages/uniquify\)'
 */
export const escapeRegExp = (str: string): string =>
    str.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');

const getIn = (item: unknown, path: ReadonlyArray<string>) => {
    let value = item;
    for (let i = 0; i < path.length && value != null; i++) {
        value = (value as GenericObject)[path[i]];
    }
    return value;
};

const propertyValueExists = ({
    caseSensitive,
    items,
    propertyPath,
    propertyPathAlternate,
    value,
}: {
    caseSensitive: boolean;
    items: Items;
    propertyPath: StringKeyPath | undefined;
    propertyPathAlternate: StringKeyPath | undefined;
    value: string;
}) => {
    value = caseSensitive ? value : value.toLowerCase();
    return items.some((item) => {
        if (item == null) return false;

        let itemPropertyValue = propertyPath ? getIn(item, propertyPath) : item;

        if (itemPropertyValue == null && propertyPathAlternate) {
            itemPropertyValue = getIn(item, propertyPathAlternate);
        }

        if (typeof itemPropertyValue !== 'string') {
            return false;
        }

        if (caseSensitive) {
            return itemPropertyValue === value;
        }

        return itemPropertyValue.toLowerCase() === value;
    });
};

// A trailing number is recognized as a counter only from 2 to 99, both in the
// value passed in and in the items checked for its siblings; with
// identify1AsCounter, the value passed in also counts 1 (and its siblings
// aren’t checked). A longer number is content. The counters uniquify appends
// have no such limit.
const counterRegexString = '(?:[1-9][0-9]|[2-9])';
const counterFromOneRegexString = '(?:[1-9][0-9]|[1-9])';

const otherInstanceExists = ({
    caseSensitive,
    items,
    propertyPath,
    propertyPathAlternate,
    separator,
    value,
    valueStem,
}: {
    caseSensitive: boolean;
    items: Items;
    propertyPath: StringKeyPath | undefined;
    propertyPathAlternate: StringKeyPath | undefined;
    separator: string;
    value: string;
    valueStem: string;
}) => {
    const existingRegexString = `^${escapeRegExp(
        valueStem,
    )}(?:${escapeRegExp(separator)}${counterRegexString})?$`;
    const existingRegex = caseSensitive
        ? new RegExp(existingRegexString)
        : new RegExp(existingRegexString, 'i');
    // normalized as propertyValueExists normalizes it, to find the same item
    const comparableValue = caseSensitive ? value : value.toLowerCase();

    return items.some((item) => {
        if (item == null) return false;

        let itemPropertyValue = propertyPath ? getIn(item, propertyPath) : item;

        if (itemPropertyValue == null && propertyPathAlternate) {
            itemPropertyValue = getIn(item, propertyPathAlternate);
        }

        if (typeof itemPropertyValue !== 'string') {
            return false;
        }

        // Skip the value’s own item, matched as propertyValueExists matches it,
        // so only other items count as siblings
        const comparableItemValue = caseSensitive
            ? itemPropertyValue
            : itemPropertyValue.toLowerCase();
        if (comparableItemValue === comparableValue) return false;

        return existingRegex.test(itemPropertyValue);
    });
};

const uniquify = ({
    caseSensitive = false,
    identify1AsCounter = false,
    isSuffixOptional = false,
    items,
    propertyPath,
    propertyPathAlternate,
    separator = ' ',
    suffix = '',
    value,
}: {
    caseSensitive?: boolean;
    identify1AsCounter?: boolean;
    isSuffixOptional?: boolean;
    items: Items;
    propertyPath?: StringKeyPath;
    propertyPathAlternate?: StringKeyPath;
    separator?: string;
    suffix?: string;
    value: string;
}) => {
    const separatorRegexString = escapeRegExp(separator);
    const valueIdxRegexString = `${separatorRegexString}${
        identify1AsCounter ? counterFromOneRegexString : counterRegexString
    }$`;
    const valueIdxRegex = caseSensitive
        ? new RegExp(valueIdxRegexString)
        : new RegExp(valueIdxRegexString, 'i');

    let suffixRegexString = '';
    let suffixRegex = null;
    if (suffix) {
        const optionalValueIdxRegexString = `(?:${valueIdxRegexString.slice(0, -1)})?$`;
        suffixRegexString = `${separatorRegexString}${escapeRegExp(
            suffix,
        )}${optionalValueIdxRegexString}`;
        suffixRegex = caseSensitive
            ? new RegExp(suffixRegexString)
            : new RegExp(suffixRegexString, 'i');

        // If there is no number counter at end of value, append suffix
        if (!suffixRegex.test(value) && !valueIdxRegex.test(value)) {
            // If suffix is optional, first try the value as is
            if (
                isSuffixOptional &&
                !propertyValueExists({
                    caseSensitive,
                    items,
                    propertyPath,
                    propertyPathAlternate,
                    value,
                })
            ) {
                return value;
            }

            value += `${separator}${suffix}`;
        }
    }

    // Counter starts at 2, but will be incremented first
    let valueIdx = 1;
    // The value without its counter, set on the first pass. Later passes build
    // on it rather than strip the counter they appended, because a counter
    // past 99 no longer matches valueIdxRegex.
    let counterStem: string | undefined;
    while (
        propertyValueExists({
            caseSensitive,
            items,
            propertyPath,
            propertyPathAlternate,
            value,
        })
    ) {
        if (valueIdx === 1) {
            const existingValueMatch = value.match(valueIdxRegex);
            if (existingValueMatch) {
                const existingValueIdx = parseInt(
                    existingValueMatch[0].substring(separator.length),
                    10,
                );

                // a number right after the suffix is in the shape uniquify
                // returns, so it’s a counter even with no siblings
                if (identify1AsCounter || suffixRegex?.test(value)) {
                    valueIdx = existingValueIdx;
                } else {
                    // Try to determine if existing value is content or counter by
                    // Checking for other matching values with a counter or just the stem
                    const valueStem = value.replace(valueIdxRegex, '');
                    if (
                        otherInstanceExists({
                            caseSensitive,
                            items,
                            propertyPath,
                            propertyPathAlternate,
                            separator,
                            value,
                            valueStem,
                        })
                    ) {
                        valueIdx = existingValueIdx;
                    } else {
                        // If existing value seems to be content, it should be preserved
                        // Add a placeholder counter to value to ensure that is the case
                        value += `${separator}2`;
                    }
                }
            }

            // If a suffix was passed and the value doesn’t yet have it, add it here
            if (suffix && suffixRegex && !suffixRegex.test(value)) {
                // a function, so $ in the separator or suffix isn’t a pattern
                value = value.replace(
                    valueIdxRegex,
                    (counter) => `${separator}${suffix}${counter}`,
                );
            }
        }

        counterStem ??= value.replace(valueIdxRegex, '');
        valueIdx++;
        value = `${counterStem}${separator}${valueIdx}`;
    }
    return value;
};

export default uniquify;
