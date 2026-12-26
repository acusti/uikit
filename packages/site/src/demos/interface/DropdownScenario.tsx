// Dropdown’s scenario: a trigger you can drag anywhere on the page, into the
// window’s corners, and scroll with the page, to watch its panel reflow. The
// panel is placed with CSS anchor positioning and its fallbacks, with no
// measuring in JavaScript; the placement readout here only reports where it
// landed.
import Dropdown from '@acusti/dropdown';
import { Style } from '@acusti/sheets';
import type { JsonValue } from '@acusti/uikit-stage';
import {
    type KeyboardEvent,
    type PointerEvent,
    useEffect,
    useId,
    useRef,
    useState,
} from 'react';

import type { ControlsSchema } from '../../playground/controls.js';
import { dropdownControls } from '../../playground/entries/dropdownControls.js';
import PropsPanel from '../../playground/PropsPanel.js';
import type { ControlValues } from '../../playground/registry.js';
import { DROPDOWN_SCENARIO_ID } from '../ids.js';
import dropdownSheet from './dropdown.css?sheet';
import Scenario, { PanelSection } from './Scenario.js';

type Point = { x: number; y: number };

const CITIES: ReadonlyArray<{ label: string; value: string }> = [
    { label: 'Auckland', value: 'Pacific/Auckland' },
    { label: 'Sydney', value: 'Australia/Sydney' },
    { label: 'Tokyo', value: 'Asia/Tokyo' },
    { label: 'Seoul', value: 'Asia/Seoul' },
    { label: 'Shanghai', value: 'Asia/Shanghai' },
    { label: 'Singapore', value: 'Asia/Singapore' },
    { label: 'Kolkata', value: 'Asia/Kolkata' },
    { label: 'Dubai', value: 'Asia/Dubai' },
    { label: 'Nairobi', value: 'Africa/Nairobi' },
    { label: 'Istanbul', value: 'Europe/Istanbul' },
    { label: 'Berlin', value: 'Europe/Berlin' },
    { label: 'Lagos', value: 'Africa/Lagos' },
    { label: 'London', value: 'Europe/London' },
    { label: 'Reykjavík', value: 'Atlantic/Reykjavik' },
    { label: 'São Paulo', value: 'America/Sao_Paulo' },
    { label: 'New York', value: 'America/New_York' },
    { label: 'Chicago', value: 'America/Chicago' },
    { label: 'Mexico City', value: 'America/Mexico_City' },
    { label: 'Vancouver', value: 'America/Vancouver' },
    { label: 'Honolulu', value: 'Pacific/Honolulu' },
];

const TOGGLES = [
    'isSearchable',
    'allowCreate',
    'keepOpenOnSubmit',
    'openOnHover',
] as const;

// the Playground’s own controls for these props, with descriptions for this
// scenario
const controls: ControlsSchema = {
    ...Object.fromEntries(TOGGLES.map((name) => [name, dropdownControls[name]])),
    allowCreate: {
        ...dropdownControls.allowCreate,
        description: 'With Searchable: submit a city that isn’t on the list.',
    },
    keepOpenOnSubmit: {
        ...dropdownControls.keepOpenOnSubmit,
        description: 'Pick one city after another without reopening it.',
    },
};

/** how far an arrow key moves the trigger, and with Shift */
const STEP = 8;
const SHIFT_STEP = 64;

export default function DropdownScenario() {
    const id = useId();
    // The trigger starts docked in the stage, where the prerendered page puts
    // it; once moved, it floats over the page, at a position measured from
    // the stage’s top left
    const [isFloating, setIsFloating] = useState(false);
    const [position, setPosition] = useState<Point>({ x: 0, y: 0 });
    const [values, setValues] = useState<ControlValues>({});
    const [picked, setPicked] = useState<{ label: string; value: string } | null>(null);
    const [isOpen, setIsOpen] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    // a corner button or an arrow key moved it: it slides there, while a drag
    // follows the pointer and floating or docking it doesn’t move it
    const [isSliding, setIsSliding] = useState(false);
    const [placement, setPlacement] = useState<null | string>(null);
    const stageRef = useRef<HTMLDivElement>(null);
    const puckRef = useRef<HTMLDivElement>(null);
    const dragRef = useRef<{ origin: Point; pointer: Point } | null>(null);

    /** where the stage’s top left is in the window */
    const getOrigin = (): Point => {
        const stage = stageRef.current?.getBoundingClientRect();
        return { x: stage?.left ?? 0, y: stage?.top ?? 0 };
    };

    /** a point in the window, measured from the stage’s top left */
    const fromWindow = ({ x, y }: Point): Point => {
        const origin = getOrigin();
        return { x: x - origin.x, y: y - origin.y };
    };

    /** keeps a position, from the stage’s top left, inside the window */
    const clamp = ({ x, y }: Point): Point => {
        const puck = puckRef.current;
        const origin = getOrigin();
        const { clientHeight, clientWidth } = document.documentElement;
        const limit = {
            x: clientWidth - (puck?.offsetWidth ?? 0) - origin.x,
            y: clientHeight - (puck?.offsetHeight ?? 0) - origin.y,
        };
        return {
            x: Math.round(Math.max(-origin.x, Math.min(x, limit.x))),
            y: Math.round(Math.max(-origin.y, Math.min(y, limit.y))),
        };
    };

    // floating, a narrower window would leave it past the page’s right edge:
    // keep it inside across, and leave it where it is down the page
    useEffect(() => {
        if (!isFloating) return;
        const handleResize = () =>
            setPosition((current) => ({ ...current, x: clamp(current).x }));
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    });

    // While the panel is open, report where it landed against the trigger,
    // each frame, since dragging or scrolling the page can flip it
    useEffect(() => {
        if (!isOpen) return;
        let frame = 0;
        const measure = () => {
            const puck = puckRef.current;
            const body = puck?.querySelector('.uktdropdown-body');
            const trigger = puck?.querySelector('.uktdropdown-trigger');
            if (body != null && trigger != null && body.matches(':popover-open')) {
                // the fill fallbacks cut the panel short and scroll its list
                const content = body.querySelector('.uktdropdown-content') ?? body;
                const next = describePlacement(
                    body.getBoundingClientRect(),
                    trigger.getBoundingClientRect(),
                    content.scrollHeight > content.clientHeight + 1,
                );
                setPlacement((current) => (current === next ? current : next));
            }
            frame = requestAnimationFrame(measure);
        };
        frame = requestAnimationFrame(measure);
        return () => cancelAnimationFrame(frame);
    }, [isOpen]);

    /** floats it where it is, so it doesn’t jump; returns where that is */
    const float = (): Point => {
        if (isFloating) return position;
        const rect = puckRef.current?.getBoundingClientRect();
        const next = clamp(fromWindow({ x: rect?.left ?? 0, y: rect?.top ?? 0 }));
        setIsSliding(false);
        setPosition(next);
        setIsFloating(true);
        return next;
    };

    const dock = () => {
        setIsSliding(false);
        setIsFloating(false);
    };

    /** slides it to a position, once it is floating where it was */
    const slideTo = (next: Point) => {
        const wasFloating = isFloating;
        float();
        const slide = () => {
            setIsSliding(true);
            setPosition(clamp(next));
        };
        // from the stage, it starts to slide once it is floating in place
        if (wasFloating) slide();
        else requestAnimationFrame(slide);
    };

    const moveTo = (
        corner: 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right',
    ) => {
        const { clientHeight, clientWidth } = document.documentElement;
        slideTo(
            fromWindow({
                x: corner.endsWith('left') ? 0 : clientWidth,
                y: corner.startsWith('top') ? 0 : clientHeight,
            }),
        );
    };

    const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
        if (event.button !== 0) return;
        // No mousedown follows, so an open panel stays open (Dropdown closes
        // on a mousedown outside it) and the focus stays where it is
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        dragRef.current = {
            origin: float(),
            pointer: { x: event.clientX, y: event.clientY },
        };
        setIsSliding(false);
        setIsDragging(true);
    };

    const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
        const drag = dragRef.current;
        if (drag == null) return;
        setPosition(
            clamp({
                x: drag.origin.x + event.clientX - drag.pointer.x,
                y: drag.origin.y + event.clientY - drag.pointer.y,
            }),
        );
    };

    const handlePointerUp = (event: PointerEvent<HTMLButtonElement>) => {
        dragRef.current = null;
        setIsDragging(false);
        // let go over the stage: back in its place there
        const stage = stageRef.current?.getBoundingClientRect();
        if (
            stage != null &&
            event.clientX >= stage.left &&
            event.clientX <= stage.right &&
            event.clientY >= stage.top &&
            event.clientY <= stage.bottom
        ) {
            dock();
        }
    };

    const handlePointerCancel = () => {
        dragRef.current = null;
        setIsDragging(false);
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
        const step = event.shiftKey ? SHIFT_STEP : STEP;
        const delta: Partial<Record<string, Point>> = {
            ArrowDown: { x: 0, y: step },
            ArrowLeft: { x: -step, y: 0 },
            ArrowRight: { x: step, y: 0 },
            ArrowUp: { x: 0, y: -step },
        };
        const move = delta[event.key];
        if (move == null) return;
        event.preventDefault();
        const from = isFloating ? position : float();
        slideTo({ x: from.x + move.x, y: from.y + move.y });
    };

    const handleChange = (name: string, value: JsonValue | undefined) =>
        setValues((current) => ({ ...current, [name]: value }));

    const isSearchable = values.isSearchable === true;
    const body = (
        <ul>
            {CITIES.map((city) => (
                <li data-ukt-value={city.value} key={city.value}>
                    {city.label}
                </li>
            ))}
        </ul>
    );
    const dropdownProps = {
        allowCreate: values.allowCreate === true,
        isSearchable,
        keepOpenOnSubmit: values.keepOpenOnSubmit === true,
        label: 'Time zone',
        onClose: () => setIsOpen(false),
        onOpen: () => {
            setPlacement(null);
            setIsOpen(true);
        },
        onSubmitItem: ({ label, value }: { label: string; value: string }) =>
            setPicked({ label, value }),
        openOnHover: values.openOnHover === true,
        placeholder: 'Search cities…',
        value: picked?.value,
    };

    const hintId = `${id}-hint`;
    return (
        <Scenario
            id={DROPDOWN_SCENARIO_ID}
            lede="Drag the trigger by its handle anywhere on the page, into a corner of the window if you like, then open it and scroll. The panel flips and shifts to stay on screen, with CSS anchor positioning and no JavaScript measuring."
            panel={
                <>
                    <Style sheet={dropdownSheet} />
                    <PanelSection title="Move it">
                        <div
                            aria-label="Move to a corner of the window"
                            className="scenario-buttons dropdown-scenario-corners"
                            role="group"
                        >
                            <button
                                className="scenario-button"
                                onClick={() => moveTo('top-left')}
                                type="button"
                            >
                                Top left
                            </button>
                            <button
                                className="scenario-button"
                                onClick={() => moveTo('top-right')}
                                type="button"
                            >
                                Top right
                            </button>
                            <button
                                className="scenario-button"
                                onClick={() => moveTo('bottom-left')}
                                type="button"
                            >
                                Bottom left
                            </button>
                            <button
                                className="scenario-button"
                                onClick={() => moveTo('bottom-right')}
                                type="button"
                            >
                                Bottom right
                            </button>
                        </div>
                        <div className="scenario-buttons">
                            <button
                                className="scenario-button dropdown-scenario-where"
                                onClick={isFloating ? dock : () => float()}
                                type="button"
                            >
                                {isFloating ? 'Put it back' : 'Take it onto the page'}
                            </button>
                        </div>
                        <p className="scenario-note" id={hintId}>
                            Drop it back on the demo to put it back. Or focus the handle
                            and use the arrow keys; hold <kbd>Shift</kbd> to move further.
                        </p>
                    </PanelSection>
                    <PanelSection title="Props">
                        <PropsPanel
                            controls={controls}
                            fields={{}}
                            onChange={handleChange}
                            values={values}
                        />
                    </PanelSection>
                    <PanelSection title="What happened">
                        <dl className="scenario-readout">
                            <dt>Panel</dt>
                            <dd>
                                {isOpen
                                    ? (placement ?? 'Opening…')
                                    : 'Closed. Open it to see where it lands.'}
                            </dd>
                            <dt>Picked</dt>
                            <dd>
                                {picked == null ? (
                                    'Nothing yet'
                                ) : (
                                    <>
                                        {picked.label}
                                        {picked.value === picked.label ? null : (
                                            <>
                                                {' '}
                                                <code>{picked.value}</code>
                                            </>
                                        )}
                                    </>
                                )}
                            </dd>
                        </dl>
                    </PanelSection>
                </>
            }
            title="Drag it anywhere"
        >
            <div className="dropdown-stage" ref={stageRef}>
                {isFloating ? (
                    <p className="dropdown-scenario-away">
                        The trigger is out on the page. Drop it back here, or{' '}
                        <button className="scenario-button" onClick={dock} type="button">
                            put it back
                        </button>
                    </p>
                ) : null}
                <div
                    className={[
                        'dropdown-scenario-puck',
                        isFloating ? 'is-floating' : '',
                        isDragging ? 'is-dragging' : '',
                        isSliding ? 'is-sliding' : '',
                    ]
                        .filter(Boolean)
                        .join(' ')}
                    ref={puckRef}
                    style={
                        isFloating
                            ? { translate: `${position.x}px ${position.y}px` }
                            : undefined
                    }
                >
                    <button
                        aria-describedby={hintId}
                        aria-label="Move the time zone dropdown"
                        className="dropdown-scenario-grip"
                        onKeyDown={handleKeyDown}
                        onLostPointerCapture={handlePointerCancel}
                        onPointerCancel={handlePointerCancel}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        type="button"
                    />
                    {isSearchable ? (
                        <Dropdown {...dropdownProps} key="searchable">
                            {body}
                        </Dropdown>
                    ) : (
                        <Dropdown {...dropdownProps} key="button">
                            <button
                                className="uktdropdown-trigger dropdown-scenario-trigger"
                                type="button"
                            >
                                {picked?.label ?? 'Choose a city'}
                            </button>
                            {body}
                        </Dropdown>
                    )}
                </div>
            </div>
        </Scenario>
    );
}

/** where the panel sits against the trigger, in words */
export function describePlacement(
    body: Pick<DOMRect, 'bottom' | 'left' | 'right' | 'top'>,
    trigger: Pick<DOMRect, 'bottom' | 'left' | 'right' | 'top'>,
    isCut = false,
) {
    // within a pixel or two, for subpixel layout
    const near = (a: number, b: number) => Math.abs(a - b) < 2;
    const side =
        body.top >= trigger.bottom - 1
            ? 'Below the trigger'
            : body.bottom <= trigger.top + 1
              ? 'Above the trigger'
              : 'Over the trigger';
    const alignment = near(body.left, trigger.left)
        ? 'lined up with its left edge'
        : near(body.right, trigger.right)
          ? 'lined up with its right edge'
          : near((body.left + body.right) / 2, (trigger.left + trigger.right) / 2)
            ? 'centred on it'
            : 'shifted to fit the window';
    return `${side}, ${alignment}${isCut ? ', cut short to fit, its list scrolling' : ''}`;
}
