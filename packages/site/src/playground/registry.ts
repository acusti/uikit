// The component registry: every component a Playground (and later the
// Stage) can render, keyed by the `type` a NodeSpec names. An entry declares
// the props a spec may set: its controls schema, plus the callbacks that can
// carry actions and the JSON payload each one hands an action. Nothing else
// reaches the component, so a spec from a share link can’t set
// dangerouslySetInnerHTML, a style with a url(), or anything else no entry
// declares.
import {
    type ActionSpec,
    type EventPayload,
    isActionSpec,
    type JsonValue,
    type NodeSpec,
    type PropValue,
} from '@acusti/uikit-stage';
import type { ReactNode } from 'react';

import {
    type Control,
    type ControlsSchema,
    getShapeError,
    getValueError,
    isDefaultValue,
} from './controls.js';
import type { Fields } from './fields/types.js';
import {
    type JSXElement,
    type JSXModule,
    type ModuleImport,
    printModule,
} from './jsx.js';

export type CallbackDeclaration = {
    /** when the component calls it, for the props panel and the Stage */
    description: string;
    /**
     * Props a Playground updates from the payload, so that the instance and
     * its code follow what the visitor does with it (e.g. a dropdown’s value
     * after they pick an item). An undefined value unsets the prop.
     */
    syncProps?: (
        payload: EventPayload,
    ) => Readonly<Record<string, JsonValue | undefined>>;
    /**
     * Turns the arguments the component calls it with into the JSON an
     * action reads as $item and $value. Only JSON leaves here: never the DOM
     * element or the event.
     */
    // oxlint-disable-next-line typescript/no-explicit-any -- each entry types its own arguments
    toPayload: (...args: Array<any>) => EventPayload;
};

/** a spec’s prop values that have passed their controls (absent means unset) */
export type ControlValues = Readonly<Partial<Record<string, JsonValue>>>;

/** the function a component receives for each declared callback */
// oxlint-disable-next-line typescript/no-explicit-any -- called by the component with its own arguments
export type BoundCallback = (...args: Array<any>) => void;

export type PropError = {
    /** the id of the node the error is in */
    node?: string;
    /** the prop at fault, unless the error is about the node */
    prop?: string;
    message: string;
};

export type Registry = ReadonlyMap<string, RegistryEntry>;

export type RegistryEntry = {
    /** callbacks that can carry actions, by prop name */
    callbacks: Readonly<Record<string, CallbackDeclaration>>;
    /** the editable props, by prop name */
    controls: ControlsSchema;
    /** the props of the package page’s Playground */
    example: ControlValues;
    /** the props panel’s field for each kind of control but boolean */
    fields: Fields;
    /** how the code view imports the component */
    import: ModuleImport;
    /** the npm package the component comes from, e.g. @acusti/dropdown */
    packageName: string;
    /**
     * Renders the component from values that passed their controls, with a
     * function for every declared callback. It maps props that aren’t the
     * component’s own (such as a dropdown’s items) to what it takes.
     */
    render: (
        values: ControlValues,
        callbacks: Record<string, BoundCallback>,
    ) => ReactNode;
    /**
     * The JSX the code view prints, when it differs from the component with
     * its non-default props (e.g. items printed as children)
     */
    toJSX?: (
        props: ReadonlyArray<readonly [string, JsonValue]>,
    ) => JSXElement | JSXModule;
    /** the key a NodeSpec’s `type` names */
    type: string;
};

/** a spec’s props that render: declared, and valid for their control or callback */
export type SanitizedProps = {
    /** declared callbacks whose value is an action, for the Stage to bind */
    actions: Readonly<Record<string, ActionSpec>>;
    values: ControlValues;
};

export function createRegistry(entries: ReadonlyArray<RegistryEntry>): Registry {
    const registry = new Map<string, RegistryEntry>();
    for (const entry of entries) {
        if (registry.has(entry.type)) {
            throw new Error(`Two registry entries have the type ${entry.type}`);
        }
        for (const name of Object.keys(entry.callbacks)) {
            if (Object.hasOwn(entry.controls, name)) {
                throw new Error(`${entry.type}.${name} is both a control and a callback`);
            }
        }
        for (const [name, { kind }] of Object.entries(entry.controls)) {
            if (kind !== 'boolean' && entry.fields[kind] == null) {
                throw new Error(
                    `${entry.type}.${name} needs a field for ${kind} controls`,
                );
            }
        }
        const errors = validateProps(entry, entry.example);
        if (errors.length > 0) {
            throw new Error(
                `${entry.type}’s example is invalid: ${errors.map(formatError).join('; ')}`,
            );
        }
        registry.set(entry.type, entry);
    }
    return registry;
}

/**
 * An entry whose control, callback and example names are checked against
 * the component’s props, plus the extra names its render maps (such as a
 * dropdown’s items), so a misspelt name fails to compile rather than
 * quietly doing nothing
 */
export function defineEntry<ComponentProps, Extra extends string = never>(
    entry: Omit<RegistryEntry, 'callbacks' | 'controls' | 'example'> & {
        callbacks: {
            readonly [
                Name in Extract<keyof ComponentProps, string>
            ]?: CallbackDeclaration;
        };
        controls: {
            readonly [Name in Extract<keyof ComponentProps, string> | Extra]?: Control;
        };
        example: {
            readonly [Name in Extract<keyof ComponentProps, string> | Extra]?: JsonValue;
        };
    },
): RegistryEntry {
    return entry as RegistryEntry;
}

export function formatError(error: PropError) {
    const location = [error.node, error.prop].filter(Boolean).join('.');
    return location === '' ? error.message : `${location}: ${error.message}`;
}

/**
 * The props of a spec that render. Anything the entry doesn’t declare is
 * dropped, as is a value its component can’t take (which falls back to the
 * component’s default) or a callback that isn’t an action. Use it every
 * time a spec renders, whatever its source.
 */
export function sanitizeProps(
    entry: RegistryEntry,
    props: Readonly<Record<string, PropValue | undefined>>,
): SanitizedProps {
    const values: Record<string, JsonValue> = {};
    const actions: Record<string, ActionSpec> = {};
    for (const [name, value] of Object.entries(props)) {
        if (value === undefined) continue;
        const control = Object.hasOwn(entry.controls, name)
            ? entry.controls[name]
            : undefined;
        if (control != null) {
            if (!isActionSpec(value) && getShapeError(control, value) == null) {
                values[name] = value;
            }
        } else if (Object.hasOwn(entry.callbacks, name) && isActionSpec(value)) {
            actions[name] = value;
        }
    }
    return { actions, values };
}

/**
 * Every reason the props can’t load: a prop the entry doesn’t declare (or
 * one starting with `$`, which the Stage reserves), a value that doesn’t fit
 * its control’s kind, or a callback that isn’t an action. Use it when a spec
 * arrives from outside, such as a share link (shareLink.ts), and reject the
 * spec if it returns any.
 */
export function validateProps(
    entry: RegistryEntry,
    props: Readonly<Record<string, PropValue | undefined>>,
): Array<PropError> {
    const errors: Array<PropError> = [];
    for (const [prop, value] of Object.entries(props)) {
        if (prop.startsWith('$')) {
            errors.push({ message: 'is reserved for the Stage', prop });
            continue;
        }
        if (Object.hasOwn(entry.callbacks, prop)) {
            if (!isActionSpec(value)) errors.push({ message: 'must be an action', prop });
            continue;
        }
        if (!Object.hasOwn(entry.controls, prop)) {
            errors.push({ message: `isn’t a prop ${entry.type} declares`, prop });
            continue;
        }
        if (value === undefined) {
            errors.push({ message: 'must have a value, or be left out', prop });
            continue;
        }
        if (isActionSpec(value)) {
            errors.push({ message: 'isn’t a callback, so it can’t be an action', prop });
            continue;
        }
        const message = getValueError(entry.controls[prop], value);
        if (message != null) errors.push({ message, prop });
    }
    return errors;
}

/**
 * Every reason a node can’t load: an unknown type, a reserved id, any
 * children (registered components take their content through props, so
 * their children aren’t checked further) and each prop validateProps
 * rejects
 */
export function validateNode(registry: Registry, node: NodeSpec): Array<PropError> {
    const errors: Array<PropError> = [];
    if (node.id.startsWith('$')) {
        errors.push({ message: 'has an id the Stage reserves', node: node.id });
    }
    const entry = registry.get(node.type);
    if (entry == null) {
        errors.push({ message: `has an unknown type, ${node.type}`, node: node.id });
        return errors;
    }
    if (node.children != null && node.children.length > 0) {
        errors.push({
            message: `${entry.type} takes no children; its content goes through props`,
            node: node.id,
        });
    }
    for (const error of validateProps(entry, node.props)) {
        errors.push({ ...error, node: node.id });
    }
    return errors;
}

/**
 * The props the code view prints: each value set to something other than
 * its control’s default, and each action, sorted by name in code-unit order
 * (not by locale, which would make the order, and the prerendered page,
 * depend on the reader’s language)
 */
export function getCodeProps(
    entry: RegistryEntry,
    { actions, values }: SanitizedProps,
): Array<readonly [string, JsonValue]> {
    const props: Array<readonly [string, JsonValue]> = [];
    for (const [name, value] of Object.entries(values)) {
        if (value === undefined || isDefaultValue(entry.controls[name], value)) continue;
        props.push([name, value]);
    }
    for (const [name, action] of Object.entries(actions)) {
        props.push([name, action as JsonValue]);
    }
    return props.toSorted(([first], [second]) => (first < second ? -1 : 1));
}

/** the module the code view shows for a spec’s props, and “Edit code” forks */
export function getCode(entry: RegistryEntry, sanitized: SanitizedProps) {
    const { element, imports = [], statements } = getModule(entry, sanitized);
    return printModule(element, [entry.import, ...imports], statements);
}

/** the JSX the code view prints for a spec’s props */
export function getJSX(entry: RegistryEntry, sanitized: SanitizedProps): JSXElement {
    return getModule(entry, sanitized).element;
}

function getModule(entry: RegistryEntry, sanitized: SanitizedProps): JSXModule {
    const props = getCodeProps(entry, sanitized);
    const printed = entry.toJSX?.(props) ?? { name: entry.import.localName, props };
    return 'element' in printed ? printed : { element: printed };
}

/** binds each declared callback to report its payload, by prop name */
export function bindCallbacks(
    entry: RegistryEntry,
    onCallback: (name: string, payload: EventPayload) => void,
): Record<string, BoundCallback> {
    const callbacks: Record<string, BoundCallback> = {};
    for (const [name, declaration] of Object.entries(entry.callbacks)) {
        callbacks[name] = (...args) => onCallback(name, declaration.toPayload(...args));
    }
    return callbacks;
}
