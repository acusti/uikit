// A Playground: a live component instance, the props panel that edits it
// and the code that renders it. Its source of truth is a NodeSpec, the same
// serializable document the Stage is made of, so an instance can move
// between the two; the code is generated from the spec, never parsed back.
import { Style } from '@acusti/sheets';
import type { EventPayload, JsonValue, NodeSpec, PropValue } from '@acusti/uikit-stage';
import {
    type ComponentType,
    type CSSProperties,
    type ReactNode,
    type Ref,
    useId,
    useState,
} from 'react';

import Highlighted from '../Highlighted.js';
import type { ColorSwatchProps } from './ColorSwatch.js';
import { getShapeError } from './controls.js';
import frameSheet from './frame.css?sheet';
import kitThemeSheet from './kit-theme.css?sheet';
import playgroundSheet from './playground.css?sheet';
import PropsPanel from './PropsPanel.js';
import {
    bindCallbacks,
    type ControlValues,
    getCode,
    type RegistryEntry,
    sanitizeProps,
} from './registry.js';
import { tokenize } from './tokenize.js';

/**
 * 'spec': the props panel edits the instance and the code follows it.
 * 'forked': the visitor is editing the code (W4’s “Edit code”), so the
 * panel is disabled and `forked` renders in place of the instance and code.
 */
export type PlaygroundMode = 'forked' | 'spec';

/** a callback the instance called, with the payload an action would read */
type CallbackEvent = { id: number; name: string; payload: EventPayload };

/** how many callbacks the log keeps */
const EVENT_LOG_LENGTH = 4;

type Props = {
    /**
     * Native colour-picker swatch, forwarded to PropsPanel. Pages that declare
     * `kind: 'color'` controls must pass `ColorSwatch` here; injecting it keeps
     * the picker code out of pages without colour controls (such as `/`).
     */
    colorSwatch?: ComponentType<ColorSwatchProps>;
    entry: RegistryEntry;
    /** what renders while forked: the code editor and its output */
    forked?: ReactNode;
    /**
     * A spec from a share link, once its owner has loaded and checked it. Each
     * new one replaces the props; Reset still returns to `spec`.
     */
    linkedSpec?: NodeSpec | null;
    mode?: PlaygroundMode;
    /**
     * Called with the generated code when the visitor asks to edit it; the
     * “Edit code” button shows only when this is set
     */
    onEditCode?: (code: string) => void;
    /**
     * Called when the visitor points at or focuses “Edit code”, before they
     * click it: an owner that loads the editor lazily can start here
     */
    onEditCodeIntent?: () => void;
    /**
     * Called when the visitor resets the Playground, after its spec returns
     * to the start: an owner that forked it goes back to mode 'spec' here
     */
    onReset?: () => void;
    /** optional panel rendered beside the live preview (stacks below on narrow screens) */
    previewAside?: ReactNode;
    /** optional inline styles for the live preview canvas (e.g. background colour) */
    previewStyle?: CSSProperties;
    ref?: Ref<HTMLElement>;
    /** renders the first of the header’s actions, given the current props */
    renderCopyLink?: (values: ControlValues) => ReactNode;
    /** the spec to start from: the entry’s example if left out */
    spec?: NodeSpec;
    /** short provenance line shown beside the title (e.g. a source file) */
    subtitle?: ReactNode;
};

export function createExampleSpec(entry: RegistryEntry, id: string): NodeSpec {
    return {
        id,
        props: { ...entry.example } as Record<string, PropValue>,
        type: entry.type,
    };
}

export default function Playground({
    colorSwatch,
    entry,
    forked,
    linkedSpec = null,
    mode = 'spec',
    onEditCode,
    onEditCodeIntent,
    onReset,
    previewAside,
    previewStyle,
    ref,
    renderCopyLink,
    spec: initialSpec,
    subtitle,
}: Props) {
    const id = useId();
    const [initial] = useState(() => initialSpec ?? createExampleSpec(entry, id));
    const [spec, setSpec] = useState(initial);
    // bumped when the panel changes a prop the component reads only on mount
    const [revision, setRevision] = useState(0);
    const [events, setEvents] = useState<ReadonlyArray<CallbackEvent>>([]);
    const [appliedSpec, setAppliedSpec] = useState<NodeSpec | null>(null);
    const isForked = mode === 'forked';

    if (linkedSpec !== appliedSpec) {
        setAppliedSpec(linkedSpec);
        if (linkedSpec != null) {
            setSpec(linkedSpec);
            setEvents([]);
            setRevision((count) => count + 1);
        }
    }

    const sanitized = sanitizeProps(entry, spec.props);
    const code = getCode(entry, sanitized);
    const segments = tokenize(code);

    // a change its component can’t take is skipped, so the prop keeps its
    // last value rather than reading as unset once sanitizeProps drops it
    const updateProps = (changes: Readonly<Record<string, JsonValue | undefined>>) => {
        const valid = Object.fromEntries(
            Object.entries(changes).filter(([name, value]) => {
                if (value === undefined) return true;
                if (!Object.hasOwn(entry.controls, name)) return false;
                return getShapeError(entry.controls[name], value) == null;
            }),
        );
        setSpec((current) => ({ ...current, props: applyProps(current.props, valid) }));
    };

    const callbacks = bindCallbacks(entry, (name, payload) => {
        // newest first; a submit is often followed straight away by a close
        setEvents((current) => [
            { id: (current[0]?.id ?? 0) + 1, name, payload },
            ...current.slice(0, EVENT_LOG_LENGTH - 1),
        ]);
        const changes = entry.callbacks[name].syncProps?.(payload);
        if (changes != null) updateProps(changes);
    });

    const handleChange = (name: string, value: JsonValue | undefined) => {
        updateProps({ [name]: value });
        if (entry.controls[name].remount) setRevision((count) => count + 1);
    };

    const handleReset = () => {
        setSpec(initial);
        setEvents([]);
        setRevision((count) => count + 1);
        onReset?.();
    };

    const titleId = `${id}-title`;
    return (
        <section
            aria-labelledby={titleId}
            className="playground kit-theme"
            data-mode={mode}
            ref={ref}
        >
            <Style sheet={frameSheet} />
            <Style sheet={kitThemeSheet} />
            <Style sheet={playgroundSheet} />
            <header className="playground-header">
                <div className="playground-heading">
                    <h3 className="playground-title" id={titleId}>
                        {entry.type}
                    </h3>
                    {subtitle == null ? null : (
                        <p className="playground-subtitle">{subtitle}</p>
                    )}
                </div>
                <div className="playground-actions">
                    {renderCopyLink?.(sanitized.values)}
                    {onEditCode == null ? null : (
                        <button
                            className="playground-button"
                            disabled={isForked}
                            onClick={() => onEditCode(code)}
                            onFocus={onEditCodeIntent}
                            onPointerEnter={onEditCodeIntent}
                            type="button"
                        >
                            Edit code
                        </button>
                    )}
                    <button
                        className="playground-button"
                        onClick={handleReset}
                        type="button"
                    >
                        Reset
                    </button>
                </div>
            </header>
            {isForked ? (
                <div className="playground-forked">{forked}</div>
            ) : (
                <>
                    <div className="playground-preview-cell">
                        <div
                            aria-label={`${entry.type}, live`}
                            className="playground-preview"
                            role="group"
                            style={previewStyle}
                        >
                            <div className="playground-instance" key={revision}>
                                {entry.render(sanitized.values, callbacks)}
                            </div>
                        </div>
                        {previewAside == null ? null : (
                            <div className="playground-preview-aside">{previewAside}</div>
                        )}
                    </div>
                    <div className="playground-code-cell">
                        <h4 className="playground-label" id={`${id}-code`}>
                            Code
                        </h4>
                        <Highlighted
                            aria-labelledby={`${id}-code`}
                            className="playground-code"
                            segments={segments}
                        />
                    </div>
                </>
            )}
            <div className="playground-panel">
                <h4 className="playground-label">Props</h4>
                <PropsPanel
                    colorSwatch={colorSwatch}
                    controls={entry.controls}
                    disabled={isForked}
                    onChange={handleChange}
                    values={sanitized.values}
                />
                {/* a component with no callbacks has nothing to log */}
                {Object.keys(entry.callbacks).length > 0 ? (
                    <EventLog entry={entry} events={events} />
                ) : null}
            </div>
        </section>
    );
}

function applyProps(
    props: Readonly<Record<string, PropValue>>,
    changes: Readonly<Record<string, JsonValue | undefined>>,
) {
    const next = { ...props };
    for (const [name, value] of Object.entries(changes)) {
        if (value === undefined) delete next[name];
        else next[name] = value;
    }
    return next;
}

function EventLog({
    entry,
    events,
}: {
    entry: RegistryEntry;
    events: ReadonlyArray<CallbackEvent>;
}) {
    return (
        <div className="playground-events">
            <h4 className="playground-label">Callbacks</h4>
            <dl className="playground-callbacks">
                {Object.entries(entry.callbacks).map(([name, declaration]) => (
                    <div className="playground-callback" key={name}>
                        <dt>
                            <code>{name}</code>
                        </dt>
                        <dd>{declaration.description}</dd>
                    </div>
                ))}
            </dl>
            {events.length === 0 ? (
                <p className="playground-event-hint">
                    Use the component to see the JSON each callback hands an action.
                </p>
            ) : (
                // A log, but not a live region: hovering a menu calls
                // onActiveItem for every item it passes, too often to announce.
                // The role is on a div because a list can’t take it.
                <div aria-label="Latest callbacks" aria-live="off" role="log">
                    <ol className="playground-event-log">
                        {events.map((event) => (
                            <li className="playground-event" key={event.id}>
                                <code className="playground-event-name">
                                    {event.name}
                                </code>
                                <code className="playground-event-payload">
                                    {JSON.stringify(event.payload, null, 2)}
                                </code>
                            </li>
                        ))}
                    </ol>
                </div>
            )}
        </div>
    );
}
