// useKeyboardEvents’s scenario: three layers (a page, a panel over it and
// a modal over both) that each claim keys through the hook. Each keypress
// is logged with what every open layer did with it, so priority, a handler
// that returns false and ignoreUsedKeyboardEvents can be watched deciding
// which layer handles a key.
import { Style } from '@acusti/sheets';
import type { JsonValue } from '@acusti/uikit-stage';
import useKeyboardEvents, {
    isEventTargetUsingKeyEvent,
} from '@acusti/use-keyboard-events';
import { type FocusEvent, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { getPackage } from '../../catalog.js';
import type { ControlsSchema } from '../../playground/controls.js';
import NumberField from '../../playground/fields/NumberField.js';
import PropsPanel from '../../playground/PropsPanel.js';
import { getPackagePath } from '../../router.js';
import { DROPDOWN_SCENARIO_ID } from '../ids.js';
import keyboardEventsSheet from './keyboard-events.css?sheet';
import Scenario, { PanelSection, ScenarioCode } from './Scenario.js';

type LayerConfig = {
    ignoreUsedKeyboardEvents: boolean;
    isOpen: boolean;
    priority: number;
    /** whether the handler returns false after handling a key */
    stops: boolean;
};

type LayerId = 'modal' | 'page' | 'panel';

/** what a layer did with a keypress */
export type Outcome = 'handled' | 'ignored' | 'not reached' | 'passed' | 'stopped';

type LogEntry = {
    id: number;
    key: string;
    outcomes: ReadonlyArray<{ layer: LayerId; outcome: Outcome }>;
    /** the field the key was pressed in, if one uses keys */
    target: null | string;
};

/** a handler’s call for one event: whether its layer claimed the key */
type Call = { claimed: boolean; layer: LayerId; stopped: boolean };

const LAYER_IDS: ReadonlyArray<LayerId> = ['modal', 'panel', 'page'];

const LAYERS: Readonly<
    Record<LayerId, { keys: ReadonlyArray<string>; name: string; uses: string }>
> = {
    modal: {
        keys: ['Enter', 'Escape'],
        name: 'Modal',
        uses: 'Enter saves, Escape closes',
    },
    page: {
        keys: ['ArrowDown', 'ArrowUp', 'Escape'],
        name: 'Page',
        uses: '↑ ↓ pick a row, Escape clears it',
    },
    panel: {
        keys: ['ArrowDown', 'ArrowUp', 'Escape'],
        name: 'Panel',
        uses: '↑ ↓ pick a swatch, Escape closes',
    },
};

const START: Readonly<Record<LayerId, LayerConfig>> = {
    modal: { ignoreUsedKeyboardEvents: false, isOpen: true, priority: 20, stops: true },
    page: { ignoreUsedKeyboardEvents: true, isOpen: true, priority: 0, stops: false },
    panel: { ignoreUsedKeyboardEvents: true, isOpen: true, priority: 10, stops: true },
};

// keys left out of the log: modifiers alone, and Tab, which moves between the layers
const UNLOGGED_KEYS = new Set(['Alt', 'CapsLock', 'Control', 'Meta', 'Shift', 'Tab']);
const ROWS = ['Proofs', 'Plates', 'Press check', 'Bindery'];
const SWATCHES = ['Cyan', 'Magenta', 'Yellow', 'Key'];
/** each keypress’s handler calls, until the window’s listener logs them */
const callsByEvent = new WeakMap<Event, ReadonlyArray<Call>>();

/** how many keypresses the log keeps */
const LOG_LENGTH = 6;

const getControls = (layer: LayerId): ControlsSchema => ({
    ...(layer === 'page'
        ? {}
        : { isOpen: { default: false, kind: 'boolean', label: 'Open' } }),
    ignoreUsedKeyboardEvents: {
        default: true,
        description: 'Skip keys a focused text field uses.',
        kind: 'boolean',
        label: 'ignoreUsedKeyboardEvents',
    },
    priority: {
        description: 'From −50 to 50: higher runs first.',
        integer: true,
        kind: 'number',
        label: 'priority',
        max: 50,
        min: -50,
    },
    stops: {
        default: false,
        description: 'After handling one of its keys, so lower layers don’t get it.',
        kind: 'boolean',
        label: 'Return false',
    },
});

/**
 * What each open layer did with a keypress: the layers that were called, in
 * the order they were, then those that weren’t, highest priority first
 */
export function getOutcomes(
    calls: ReadonlyArray<Call>,
    configs: Readonly<Record<LayerId, LayerConfig>>,
    targetUsesKey: boolean,
): LogEntry['outcomes'] {
    const called = calls.map(({ claimed, layer, stopped }) => ({
        layer,
        outcome: (stopped ? 'stopped' : claimed ? 'handled' : 'passed') as Outcome,
    }));
    // the hook goes no further than a handler that returned false
    const stopper = calls.find((call) => call.stopped);
    const uncalled = LAYER_IDS.filter(
        (layer) => configs[layer].isOpen && !calls.some((call) => call.layer === layer),
    )
        .toSorted((first, second) => configs[second].priority - configs[first].priority)
        .map((layer) => {
            let outcome: Outcome = 'passed';
            if (
                stopper != null &&
                configs[layer].priority <= configs[stopper.layer].priority
            ) {
                outcome = 'not reached';
            } else if (targetUsesKey && configs[layer].ignoreUsedKeyboardEvents) {
                outcome = 'ignored';
            }
            return { layer, outcome };
        });
    return [...called, ...uncalled];
}

const OUTCOME_TEXT: Readonly<Record<Outcome, string>> = {
    handled: 'handled it',
    ignored: 'ignored it: a text field uses it',
    'not reached': 'not reached',
    passed: 'passed',
    stopped: 'handled it and returned false',
};

const FIELDS = { number: NumberField };

export default function KeyboardEventsScenario() {
    const [configs, setConfigs] = useState(START);
    const [isArmed, setIsArmed] = useState(false);
    const [pageRow, setPageRow] = useState<null | number>(0);
    const [swatch, setSwatch] = useState(0);
    const [name, setName] = useState('Spring catalogue');
    const [saved, setSaved] = useState<null | string>(null);
    const [log, setLog] = useState<ReadonlyArray<LogEntry>>([]);
    const stageRef = useRef<HTMLDivElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const modalRef = useRef<HTMLDivElement>(null);
    const modalFieldRef = useRef<HTMLInputElement>(null);

    const setConfig = (layer: LayerId, change: Partial<LayerConfig>) =>
        setConfigs((current) => ({
            ...current,
            [layer]: { ...current[layer], ...change },
        }));

    /** closes a layer, first moving the focus out of it if it is inside */
    const close = (layer: 'modal' | 'panel') => {
        const element = (layer === 'modal' ? modalRef : panelRef).current;
        if (element?.contains(document.activeElement)) stageRef.current?.focus();
        setConfig(layer, { isOpen: false });
    };

    /**
     * Opens a layer and moves the focus into it, as a modal would: the button
     * that opened it disables itself, which would drop the focus to the body
     * and stop the layers listening
     */
    const open = (layer: 'modal' | 'panel') => {
        flushSync(() => setConfig(layer, { isOpen: true }));
        (layer === 'modal' ? modalFieldRef : panelRef).current?.focus();
    };

    /** what a layer does with one of its keys */
    const act = (layer: LayerId, key: string) => {
        const step = key === 'ArrowUp' ? -1 : 1;
        if (layer === 'modal') {
            if (key === 'Enter') setSaved(name);
            close('modal');
        } else if (key === 'Escape') {
            if (layer === 'page') setPageRow(null);
            else close('panel');
        } else if (layer === 'page') {
            setPageRow((row) =>
                Math.max(0, Math.min(ROWS.length - 1, (row ?? -1) + step)),
            );
        } else {
            setSwatch((current) =>
                Math.max(0, Math.min(SWATCHES.length - 1, current + step)),
            );
        }
    };

    /** a layer’s keydown handler: it claims its keys and passes the rest */
    const handleKey = (layer: LayerId, event: KeyboardEvent) => {
        const claimed = LAYERS[layer].keys.includes(event.key);
        const stopped = claimed && configs[layer].stops;
        const calls = callsByEvent.get(event) ?? [];
        callsByEvent.set(event, [...calls, { claimed, layer, stopped }]);
        if (!claimed) return undefined;
        // arrows would scroll the page, Enter would submit
        event.preventDefault();
        act(layer, event.key);
        // false keeps the lower layers from getting it
        return stopped ? false : undefined;
    };

    useKeyboardEvents({
        ignoreUsedKeyboardEvents: configs.page.ignoreUsedKeyboardEvents,
        onKeyDown: isArmed ? (event) => handleKey('page', event) : undefined,
        priority: configs.page.priority,
    });

    useKeyboardEvents({
        ignoreUsedKeyboardEvents: configs.panel.ignoreUsedKeyboardEvents,
        onKeyDown:
            isArmed && configs.panel.isOpen
                ? (event) => handleKey('panel', event)
                : undefined,
        priority: configs.panel.priority,
    });

    useKeyboardEvents({
        ignoreUsedKeyboardEvents: configs.modal.ignoreUsedKeyboardEvents,
        onKeyDown:
            isArmed && configs.modal.isOpen
                ? (event) => handleKey('modal', event)
                : undefined,
        priority: configs.modal.priority,
    });

    // After the hook’s listener on the document has called every handler,
    // this one on the window logs what each layer did
    useEffect(() => {
        if (!isArmed) return;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (UNLOGGED_KEYS.has(event.key)) return;
            const target = event.target as HTMLInputElement;
            const usesKey = isEventTargetUsingKeyEvent(event);
            const entry = {
                key: event.key === ' ' ? 'Space' : event.key,
                outcomes: getOutcomes(callsByEvent.get(event) ?? [], configs, usesKey),
                target: usesKey
                    ? (target.getAttribute('aria-label') ??
                      // a field that closed with its layer has left the document, and
                      // its labels with it, but it is still inside its <label>
                      target.closest('label')?.textContent ??
                      null)
                    : null,
            };
            setLog((current) => [
                { ...entry, id: (current[0]?.id ?? 0) + 1 },
                ...current.slice(0, LOG_LENGTH - 1),
            ]);
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [configs, isArmed]);

    // the layers listen while the focus is among them
    const handleFocus = () => setIsArmed(true);
    const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setIsArmed(false);
    };

    const handleChange =
        (layer: LayerId) => (prop: string, value: JsonValue | undefined) => {
            const defaults: LayerConfig = {
                ignoreUsedKeyboardEvents: true,
                isOpen: false,
                priority: 0,
                stops: false,
            };
            setConfig(layer, {
                [prop]: value ?? defaults[prop as keyof LayerConfig],
            } as Partial<LayerConfig>);
        };

    const lastHandled = log[0]?.outcomes.find(
        ({ outcome }) => outcome === 'handled' || outcome === 'stopped',
    )?.layer;

    const layerHeader = (layer: LayerId) => (
        <header className="keys-scenario-layer-header">
            <h4 className="keys-scenario-layer-name">{LAYERS[layer].name}</h4>
            <p className="keys-scenario-layer-meta">
                priority {configs[layer].priority}
                {lastHandled === layer ? (
                    <span className="keys-scenario-layer-flag">
                        {' '}
                        · handled the last key
                    </span>
                ) : null}
            </p>
            <p className="keys-scenario-layer-uses">{LAYERS[layer].uses}</p>
        </header>
    );

    const layerClassName = (layer: LayerId) =>
        [
            'keys-scenario-layer',
            `is-${layer}`,
            lastHandled === layer ? 'is-last-handler' : '',
        ]
            .filter(Boolean)
            .join(' ');

    return (
        <Scenario
            id="use-keyboard-events-scenario"
            lede={
                <>
                    A page, a panel over it and a modal over both, each listening to the
                    document with useKeyboardEvents. Click or Tab into the layers, then
                    press ↑, ↓, Escape and Enter, in and out of the text fields. The log
                    shows which layer got each key. The{' '}
                    <a
                        href={`${getPackagePath(getPackage('dropdown')!)}#${DROPDOWN_SCENARIO_ID}`}
                    >
                        dropdown demo
                    </a>{' '}
                    runs on the same hook.
                </>
            }
            panel={
                <>
                    <Style sheet={keyboardEventsSheet} />
                    {LAYER_IDS.map((layer) => (
                        <PanelSection key={layer} title={`${LAYERS[layer].name} layer`}>
                            <PropsPanel
                                controls={getControls(layer)}
                                fields={FIELDS}
                                onChange={handleChange(layer)}
                                values={configs[layer]}
                            />
                        </PanelSection>
                    ))}
                    <div className="scenario-buttons">
                        <button
                            className="scenario-button"
                            onClick={() => {
                                setConfigs(START);
                                setLog([]);
                            }}
                            type="button"
                        >
                            Reset the layers
                        </button>
                    </div>
                </>
            }
            title="Layers of keys"
        >
            {/* focus and blur only track whether the focus is among the layers */}
            {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
            <div
                aria-describedby="key-layers-status"
                aria-label="Layers"
                className={['keys-scenario-stage', isArmed ? 'is-armed' : '']
                    .filter(Boolean)
                    .join(' ')}
                onBlur={handleBlur}
                onFocus={handleFocus}
                ref={stageRef}
                role="group"
                // focusable, so the keys can be pressed with nothing else focused
                // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
                tabIndex={0}
            >
                <p className="keys-scenario-status" id="key-layers-status">
                    {isArmed
                        ? 'Listening: press keys.'
                        : 'Not listening. Click or Tab in here to try keys.'}
                </p>
                <div className={layerClassName('page')}>
                    {layerHeader('page')}
                    <ol aria-label="Print run" className="keys-scenario-rows">
                        {ROWS.map((row, index) => (
                            <li
                                aria-current={pageRow === index ? 'true' : undefined}
                                className="keys-scenario-row"
                                key={row}
                            >
                                {row}
                            </li>
                        ))}
                    </ol>
                    {saved == null ? null : (
                        <p className="keys-scenario-saved">Saved as “{saved}”.</p>
                    )}
                    <input
                        aria-label="Search the run"
                        className="keys-scenario-field"
                        placeholder="Search the run"
                        type="search"
                    />
                    <div className="keys-scenario-actions">
                        <button
                            className="scenario-button"
                            disabled={configs.panel.isOpen}
                            onClick={() => open('panel')}
                            type="button"
                        >
                            Open the panel
                        </button>
                        <button
                            className="scenario-button"
                            disabled={configs.modal.isOpen}
                            onClick={() => open('modal')}
                            type="button"
                        >
                            Open the modal
                        </button>
                    </div>
                </div>
                {configs.panel.isOpen ? (
                    <div
                        aria-label="Panel"
                        className={layerClassName('panel')}
                        ref={panelRef}
                        role="group"
                        // takes the focus when it opens
                        tabIndex={-1}
                    >
                        {layerHeader('panel')}
                        <ol aria-label="Swatches" className="keys-scenario-rows">
                            {SWATCHES.map((label, index) => (
                                <li
                                    aria-current={swatch === index ? 'true' : undefined}
                                    className="keys-scenario-row"
                                    key={label}
                                >
                                    {label}
                                </li>
                            ))}
                        </ol>
                    </div>
                ) : null}
                {configs.modal.isOpen ? (
                    <div className={layerClassName('modal')} ref={modalRef}>
                        {layerHeader('modal')}
                        <label className="keys-scenario-label">
                            Save as
                            <input
                                className="keys-scenario-field"
                                onChange={(event) => setName(event.currentTarget.value)}
                                ref={modalFieldRef}
                                value={name}
                            />
                        </label>
                    </div>
                ) : null}
            </div>
            <div className="keys-scenario-log-cell">
                <h4 className="playground-label">Key log</h4>
                {log.length === 0 ? (
                    <p className="scenario-note">Nothing pressed yet.</p>
                ) : null}
                {/* mounted while empty, so its first entry is announced; the
                    role is on a div because a list can’t take it */}
                <div aria-label="Latest keys" role="log">
                    <ol className="keys-scenario-log">
                        {log.map((entry) => (
                            <li className="keys-scenario-entry" key={entry.id}>
                                <p className="keys-scenario-key">
                                    <kbd>{entry.key}</kbd>
                                    {entry.target == null ? null : (
                                        <> in “{entry.target}”</>
                                    )}
                                </p>
                                <ul className="keys-scenario-outcomes">
                                    {entry.outcomes.map(({ layer, outcome }) => (
                                        <li
                                            className={`keys-scenario-outcome is-${outcome.replace(' ', '-')}`}
                                            key={layer}
                                        >
                                            {LAYERS[layer].name}: {OUTCOME_TEXT[outcome]}
                                        </li>
                                    ))}
                                </ul>
                            </li>
                        ))}
                    </ol>
                </div>
            </div>
            <ScenarioCode label="Code">{printHooks(configs)}</ScenarioCode>
        </Scenario>
    );
}

/** the three layers’ hook calls, as the visitor has set them */
export function printHooks(configs: Readonly<Record<LayerId, LayerConfig>>) {
    const lines = ["import useKeyboardEvents from '@acusti/use-keyboard-events';", ''];
    for (const layer of [...LAYER_IDS].reverse()) {
        const config = configs[layer];
        const name = LAYERS[layer].name;
        lines.push(
            `// ${name}${config.stops ? ': returns false once it handles a key' : ''}`,
        );
        const props = [
            ...(config.ignoreUsedKeyboardEvents
                ? []
                : ['ignoreUsedKeyboardEvents: false']),
            // a closed layer passes no handler, so it isn’t called
            layer === 'page'
                ? `onKeyDown: handle${name}Keys`
                : `onKeyDown: is${name}Open ? handle${name}Keys : undefined`,
            ...(config.priority === 0 ? [] : [`priority: ${config.priority}`]),
        ];
        const call = `useKeyboardEvents({ ${props.join(', ')} });`;
        // one prop a line, as the formatter would, past 90 columns
        lines.push(
            call.length <= 90
                ? call
                : [
                      'useKeyboardEvents({',
                      ...props.map((prop) => `    ${prop},`),
                      '});',
                  ].join('\n'),
            '',
        );
    }
    return lines.join('\n').trimEnd();
}
