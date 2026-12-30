/* eslint-disable jsx-a11y/click-events-have-key-events, jsx-a11y/mouse-events-have-key-events, jsx-a11y/no-static-element-interactions */
import useKeyboardEvents, {
    isEventTargetUsingKeyEvent,
    NON_TEXT_INPUT_TYPES,
} from '@acusti/use-keyboard-events';
import clsx from 'clsx';
import {
    type ChangeEvent,
    Children,
    cloneElement,
    type CSSProperties,
    Fragment,
    isValidElement,
    type MouseEvent as ReactMouseEvent,
    type PointerEvent as ReactPointerEvent,
    type ReactElement,
    type ReactNode,
    type SyntheticEvent,
    useContext,
    useEffect,
    useEffectEvent,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { flushSync } from 'react-dom';

import {
    DropdownContext,
    type DropdownContextValue,
    MenubarContext,
    type SubmenuRegistration,
} from './context.js';
import styles from './Dropdown.css?inline';
import {
    annotateSubtree,
    BODY_SELECTOR,
    clearActiveItems,
    collapseItem,
    collapseItemsOutsidePath,
    expandItem,
    getActiveItemElement,
    getDeepestExpandedItem,
    getFocusHolder,
    getItemElements,
    getItemForTarget,
    getItemPath,
    getLabelFromChildren,
    getLevelRoot,
    getParentItem,
    getSubmenuOfItem,
    getTriggerElement,
    isFormlessTextInput,
    isIMEKeyEvent,
    isInOwnBody,
    isItemExpanded,
    isMultilineTextField,
    isPointInTriangle,
    isPopupFocusHolder,
    isSubmitKey,
    LIST_CONTAINER_SELECTOR,
    type Point,
    setActiveItem,
    syncActiveDescendant,
} from './helpers.js';

export type Item = {
    /**
     * The item element. Null when the submitted value came from a text
     * input rather than an item (a created value with allowCreate, or an
     * empty value with allowEmpty).
     */
    element: MaybeHTMLElement;
    /** The mouse, keyboard, or input event that activated or submitted the item. */
    event: Event | SyntheticEvent<HTMLElement>;
    /** The item’s visible text (or the input’s text when element is null). */
    label: string;
    /**
     * Ancestor parent items from the root level down to the item’s
     * immediate parent. Empty for top-level items.
     */
    path: Array<ItemValue>;
    /** The item’s data-ukt-value, or its label if it has none. */
    value: string;
};

/**
 * A { label, value } pair naming an item: `value` is the stored value (the
 * item’s data-ukt-value) and `label` is its displayed text. Accepted by the
 * value prop when an item’s value and label differ; also the shape of an
 * Item’s path entries.
 */
export type ItemValue = { label: string; value: string };

export type Props = {
    /**
     * Boolean indicating if the user can submit a value not already in the
     * dropdown.
     */
    allowCreate?: boolean;
    /**
     * Boolean indicating if submitting with no item active emits an empty
     * value (i.e. clears the value). Only has an effect when the dropdown has a
     * text input to source that value from — a searchable dropdown’s search
     * input, or a text input inside a custom trigger. With no such input there
     * is no value to submit, so submitting with nothing selected is a no-op
     * regardless; clear such a dropdown with an explicit empty-valued item
     * instead. Defaults to true.
     */
    allowEmpty?: boolean;
    /**
     * Either a single React element (the dropdown body; the trigger is a
     * generated button, or a generated search input when isSearchable) or
     * exactly two renderable children: the trigger, then the body.
     */
    children: ChildrenTuple | ReactElement;
    /**
     * Applied to the dropdown root element. For a nested (submenu) Dropdown,
     * applied to its item element instead.
     */
    className?: string;
    /**
     * Prevents the dropdown from opening via user interaction: pointer,
     * Enter/Space, hover (props.openOnHover), typing in a custom trigger’s
     * text input, and Menubar navigation onto it alike. The generated trigger
     * carries the native disabled attribute; a custom trigger can be any
     * element, so it receives aria-disabled instead. Inside a Menubar the
     * member is skipped. A dropdown disabled while already open still closes
     * normally (as does one started open with props.isOpenOnMount, which
     * disabled doesn't override).
     */
    disabled?: boolean;
    /**
     * Whether the body is a list of selectable items (the default) or
     * arbitrary interactive content such as a form. hasItems={false} turns
     * off item selection and item keyboard navigation, gives the popup
     * role="dialog" (unless isSearchable), keeps it open on clicks inside
     * the body, and leaves Space and Enter pressed in the body to the
     * controls there. Defaults to true and isn’t inferred from the children.
     */
    hasItems?: boolean;
    /**
     * Renders the dropdown already open on mount. Uncontrolled: it sets only
     * the initial state.
     */
    isOpenOnMount?: boolean;
    /**
     * Renders the trigger as a text input (a combobox) that filters the items
     * as the user types, and the popup as a listbox.
     */
    isSearchable?: boolean;
    /**
     * For a nested (submenu) Dropdown, its item element. When unset, it is
     * an <li> inside a <ul>, <ol>, or <menu> and a <div> anywhere else,
     * decided by checking its container once it’s in the DOM. Setting this
     * skips that check, so the item mounts once and server output matches
     * the client; recommended for a body that isn’t a list, which otherwise
     * pays for the check on every open. Only a submenu Dropdown (one nested
     * in a dropdown where hasItems is true) reads it; anywhere else it is
     * ignored, with a warning.
     */
    itemAs?: 'div' | 'li';
    /**
     * Whether the dropdown stays open after an item is submitted, e.g. for a
     * multi-select. Defaults to !hasItems: a menu closes on submit, while a
     * hasItems={false} dialog stays open. In a hasItems={false} dropdown, a
     * submit is a form in the body being submitted, or Enter in a
     * single-line input that appears in the body with no form or in the
     * trigger.
     */
    keepOpenOnSubmit?: boolean;
    /**
     * A top-level Dropdown renders this as the text of a <label> next to the
     * trigger, not inside it. It also names the trigger and the popup. To put
     * a title inside the trigger, use two children, e.g.
     * <Dropdown>File<ul>…</ul></Dropdown>. With single child syntax, the
     * generated trigger is an empty button (a text input if isSearchable).
     * For a nested (submenu) Dropdown, this is the parent item’s content,
     * unless two children are passed, in which case the first child is used
     * instead.
     */
    label?: ReactNode;
    /**
     * The generated search input’s name. Only used when isSearchable is true.
     */
    name?: string;
    /**
     * Called whenever the highlighted item changes, with the same payload as
     * onSubmitItem.
     */
    onActiveItem?: (payload: Item) => void;
    /**
     * Applied to the dropdown root element. Ignored on a nested (submenu)
     * Dropdown, which has no root element of its own.
     */
    onClick?: (event: ReactMouseEvent<HTMLElement>) => unknown;
    /**
     * Called after the dropdown closes. For a nested (submenu) Dropdown,
     * called when its submenu closes.
     */
    onClose?: () => unknown;
    /**
     * Applied to the dropdown root element. Ignored on a nested (submenu)
     * Dropdown, which has no root element of its own.
     */
    onMouseDown?: (event: ReactMouseEvent<HTMLElement>) => unknown;
    /**
     * Applied to the dropdown root element. Ignored on a nested (submenu)
     * Dropdown, which has no root element of its own.
     */
    onMouseUp?: (event: ReactMouseEvent<HTMLElement>) => unknown;
    /**
     * Called after the dropdown opens (on mount, when isOpenOnMount). For a
     * nested (submenu) Dropdown, called when its submenu opens.
     */
    onOpen?: () => unknown;
    /**
     * Called when an item is submitted (click, Enter, or Space). Parent items
     * (submenus) disclose rather than submit, so this fires for leaf items
     * only. A submit closes the dropdown 90ms later (unless the root dropdown
     * sets keepOpenOnSubmit), and the dropdown ignores any other submit in
     * that time, so this isn’t called twice for a double press. A press
     * released on an item submits from the click that ends the press (or a
     * task later if no click follows), so a popover="auto" shown from here
     * isn’t light-dismissed by that click; the payload’s event is the press’s
     * mouseup, which has finished dispatching by then. For a nested (submenu)
     * Dropdown, fires for submissions within its subtree only.
     */
    onSubmitItem?: (payload: Item) => void;
    /**
     * Opens the dropdown when the pointer hovers the trigger, and closes it a
     * short moment after the pointer leaves the trigger and body entirely (the
     * close is delayed so crossing the gap between them, or pausing over
     * either, doesn’t flicker-close it). Click and keyboard opening keep
     * working as usual alongside it.
     */
    openOnHover?: boolean;
    /**
     * The generated search input’s placeholder. Only used when isSearchable is true.
     */
    placeholder?: string;
    /**
     * Applied to the dropdown root element (for a nested (submenu) Dropdown,
     * its item element). Also accepts the component’s CSS custom
     * properties (e.g. `--uktdd-body-min-width`).
     */
    style?: StyleWithCustomProperties;
    /**
     * The generated search input’s tabIndex. Only used when isSearchable is true.
     */
    tabIndex?: number;
    /**
     * The dropdown’s controlled value. Pass a bare identifier when an item’s
     * stored value and its displayed label are the same, or a { label, value }
     * pair when they differ (e.g. a human-readable label shown for a stored
     * id) — the same { label, value } shape onSubmitItem reports back. The
     * value is used for change detection (skipping onSubmitItem when the
     * already-selected item is re-submitted); the label is shown as the search
     * input’s value when isSearchable is true. A bare identifier is resolved
     * to its label from the matching child’s data-ukt-value in the body — so
     * children whose value and label differ need no explicit label; a
     * { label, value } pair states it.
     */
    value?: ItemValue | string;
};

/** Alias of Props named to pair with MenubarProps. */
export type DropdownProps = Props;

/**
 * A style object that also accepts the component’s CSS custom properties
 * (e.g. `--uktdd-body-min-width`), which plain `CSSProperties` rejects.
 */
export type StyleWithCustomProperties = CSSProperties &
    Record<`--${string}`, number | string | undefined>;

type ChildrenTuple = [ReactNode, ReactNode] | readonly [ReactNode, ReactNode];

type MaybeHTMLElement = HTMLElement | null;

type MousePosition = { clientX: number; clientY: number };

type TimeoutID = ReturnType<typeof setTimeout>;

const CHILDREN_ERROR =
    'Dropdown requires either 1 child (the dropdown body) or 2 children: the dropdown trigger and the dropdown body.';
const CLICKABLE_SELECTOR = 'button, a[href], input[type="button"], input[type="submit"]';
// Any input that isn’t one of the non-text types, plus textarea. Derived from
// the same list that drives use-keyboard-events’ isEventTargetUsingKeyEvent, so
// the two can’t disagree about what counts as a text input.
const TEXT_INPUT_SELECTOR = `input${NON_TEXT_INPUT_TYPES.map(
    (type) => `:not([type=${type}])`,
).join('')},textarea`;

// Matches macOS: quick, natural arrowing past parent items never flashes
// their submenus, but a brief pause discloses. Frame-stepping macOS menus
// puts its delay around 200–250ms; anything much shorter flashes
const SUBMENU_DISCLOSURE_DELAY = 200;

// How long the pointer can dwell inside the safe area (heading toward an open
// submenu) before we give up and switch to whatever it’s actually over. Reset
// on every move, so it only fires on a pause — motion keeps the submenu open
const SAFE_AREA_TIMEOUT = 300;

// props.openOnHover opens immediately on hover, but closing waits a beat so
// that crossing the trigger/body gap (or a placement fallback moving the body
// somewhere the pointer briefly leaves) doesn’t flicker-close it
const HOVER_CLOSE_DELAY = 150;

// Whether a custom trigger element is itself a text input — one aria-labelledby
// would resolve to its value rather than to a name (see bodyLabelledBy). Only
// the element itself is checked: a text input nested inside a custom trigger
// leaks its value the same way, but that isn’t knowable from the element alone,
// and props.label is the documented answer for both.
const isTextInputElement = (element: ReactElement) => {
    if (element.type === 'textarea') return true;
    if (element.type !== 'input') return false;
    const { type } = element.props as { type?: string };
    return type == null || !NON_TEXT_INPUT_TYPES.includes(type);
};

// Misuse feedback: the first render with a message logs it, once per mount.
const useWarnOnce = (message: null | string) => {
    const warnedRef = useRef(false);
    useEffect(() => {
        if (warnedRef.current || message == null) return;
        warnedRef.current = true;
        console.warn(`@acusti/dropdown: ${message}`);
    }, [message]);
};

export default function Dropdown(props: Props) {
    const parentDropdown = useContext(DropdownContext);
    // A Dropdown nested inside a menu dropdown’s body renders as a submenu
    // (a parent item delegating to the root engine). A hasItems={false}
    // dropdown provides no submenu context, so a Dropdown nested inside one —
    // or a hasItems={false} Dropdown anywhere — renders independently instead.
    if (parentDropdown && props.hasItems !== false) {
        return <SubmenuDropdown {...props} parentDropdown={parentDropdown} />;
    }
    return <RootDropdown {...props} />;
}

function RootDropdown({
    allowCreate,
    allowEmpty = true,
    children,
    className,
    disabled,
    hasItems = true,
    isOpenOnMount,
    isSearchable,
    itemAs: itemElementName,
    keepOpenOnSubmit = !hasItems,
    label,
    name,
    onActiveItem,
    onClick,
    onClose,
    onMouseDown,
    onMouseUp,
    onOpen,
    onSubmitItem,
    openOnHover,
    placeholder,
    style: styleFromProps,
    tabIndex,
    value,
}: Props) {
    const childrenCount = Children.count(children);
    if (childrenCount === 0) {
        throw new Error(`@acusti/dropdown: ${CHILDREN_ERROR} Received no children.`);
    }
    useWarnOnce(
        childrenCount > 2
            ? `${CHILDREN_ERROR} Received ${childrenCount} children.`
            : null,
    );

    let trigger: React.ReactNode;
    if (childrenCount > 1) {
        trigger = (children as ChildrenTuple)[0];
    }
    // The body is the node rendered inside .uktdropdown-body: the second of
    // two children, or the only child.
    const body = childrenCount > 1 ? (children as ChildrenTuple)[1] : children;

    // The value prop is either a bare identifier (its stored value and its
    // displayed label are the same) or a { label, value } pair when they
    // differ. valueIdentity drives change detection / no-op matching against an
    // item’s data-ukt-value; valueLabel is what a searchable dropdown shows in
    // its input. For a bare identifier, the label is resolved from the matching
    // child (data-ukt-value in the body — derivation walks the same node the
    // body renders, so a data-ukt-value in a custom trigger can’t match), so
    // children with distinct values and labels need no separate label; a
    // { label, value } pair states it explicitly. A bare value that matches no
    // child has no known label — a value is an identity, not display text — so
    // it falls back to the placeholder (an empty input), not to the raw
    // identifier. The exception is allowCreate, where an unmatched value is an
    // entry the user created (a typed value not among the items) and must still
    // show as typed. Only a searchable dropdown displays the label, so skip the
    // per-render walk entirely for anything else.
    const valueIdentity = typeof value === 'string' ? value : value?.value;
    const valueLabel = !isSearchable
        ? undefined
        : typeof value !== 'string'
          ? value?.label
          : (getLabelFromChildren(body, value) ?? (allowCreate ? value : undefined));

    const [isOpen, setIsOpen] = useState<boolean>(isOpenOnMount ?? false);
    const [dropdownElement, setDropdownElement] = useState<MaybeHTMLElement>(null);
    const bodyId = useId();
    // Everything this component needs an id for hangs off the one useId, with
    // a suffix naming its role. useId is unique per Dropdown instance, so the
    // suffixed ids are collision-free without a module-level counter.
    const triggerId = `${bodyId}-trigger`;
    const labelId = `${bodyId}-label`;
    const popupRole = isSearchable ? 'listbox' : hasItems ? 'menu' : 'dialog';
    const menubar = useContext(MenubarContext);
    // Every member’s wrapper elements are neutralized, so the bar owns the
    // controls themselves rather than the generic divs (and label) around
    // them — a generic in between leaves the menubar owning no menu items at
    // all. This applies to any member, including a searchable one.
    const isMenubarMember = menubar != null;
    // Only a member whose popup is a menu joins the roving tabindex, and takes
    // role=menuitem unless the trigger declares its own. A searchable member is
    // a combobox, which is neither a valid menubar child nor part of the bar’s
    // tab stop, so it keeps its own semantics.
    const isMenubarItem = isMenubarMember && popupRole === 'menu';
    // The bar keeps a single tab stop (APG roving tabindex); the members that
    // don’t hold it stay reachable with ←/→.
    //
    // Before registration both sides are null, so every member renders
    // tabbable on the first render to ensure the UI works without JS. Members
    // proceed to register in their effects, so the bar settles to one stop as
    // soon as those run.
    const menubarTabIndex = !isMenubarItem
        ? undefined
        : menubar.tabbableElement === dropdownElement
          ? 0
          : -1;
    const inputElementRef = useRef<HTMLInputElement | null>(null);
    // A searchable dropdown with no custom trigger renders its own input,
    // which takes its text from valueLabel. A custom trigger’s input is the
    // consumer’s to fill, so this only ever writes to the generated one.
    const hasGeneratedInput = isSearchable && !isValidElement(trigger);
    // The value and label last applied to the input (by defaultValue on
    // mount). A layout effect runs again when a <Suspense> boundary shows its
    // content after its fallback, so comparing against this, not running on
    // every effect run, keeps such a re-run from overwriting what was typed
    // since. The label stays undefined while unresolved, so that an item
    // that renders later with no text still counts as a change.
    const appliedValueRef = useRef({ identity: valueIdentity, label: valueLabel });

    // When the value or its label changes (a new value from the parent, even
    // one with the same label, or a label that resolves once its item
    // renders), the generated input shows the label, replacing any text that
    // was typed or picked since, the way a native <select> follows its value.
    // Any other re-render leaves the input’s text alone. A layout effect, so
    // the input shows the new label in the same commit as the render that
    // sets it.
    useLayoutEffect(() => {
        const applied = appliedValueRef.current;
        if (applied.identity === valueIdentity && applied.label === valueLabel) return;
        appliedValueRef.current = { identity: valueIdentity, label: valueLabel };
        const inputElement = inputElementRef.current;
        if (!hasGeneratedInput || !inputElement) return;
        const inputText = valueLabel ?? '';
        // Writing a value the input already has moves the caret to the end
        // and ends an IME composition in Safari, so skip it
        if (inputElement.value === inputText) return;
        // A pick leaves the focused input’s text selected, so that typing
        // replaces it; keep it that way when the parent’s label for the
        // picked value differs from the item’s text
        const isAllSelected =
            inputElement.ownerDocument.activeElement === inputElement &&
            inputElement.value.length > 0 &&
            inputElement.selectionStart === 0 &&
            inputElement.selectionEnd === inputElement.value.length;
        inputElement.value = inputText;
        if (isAllSelected) inputElement.select();
    }, [hasGeneratedInput, valueIdentity, valueLabel]);

    // Whether the consumer authors aria-selected in the body themselves, in
    // which case this component’s aria-selected fill-ins stand down (set per
    // open in handleBodyRef)
    const consumerOwnsARIASelectedRef = useRef(false);
    // Elements already annotated this open: each open’s body (see
    // handleBodyRef) and each nested Dropdown’s parent item (see registerSubmenu)
    const annotatedElementsRef = useRef<WeakSet<HTMLElement>>(new WeakSet());
    const closingTimerRef = useRef<null | TimeoutID>(null);
    // Withdraws the submit of a press released on an item, which waits for the
    // click that ends the press (see submitOnGestureClick)
    const cancelPendingSubmitRef = useRef<null | (() => void)>(null);
    // Whether the press that opened the dropdown is still in progress, so its
    // mouseup neither closes nor submits. Never rendered, so a ref, not state
    const isOpeningRef = useRef(false);
    const isOpeningTimerRef = useRef<null | TimeoutID>(null);
    const currentInputMethodRef = useRef<'keyboard' | 'mouse'>('mouse');
    // the pointer type of the latest press in the dropdown, read in the capture
    // phase so an item can’t hide it, so a pick by touch or stylus can leave the
    // input unfocused (see handleSubmitItem); a key the dropdown handles
    // clears it
    const pressPointerTypeRef = useRef('');
    const clearEnteredCharactersTimerRef = useRef<null | TimeoutID>(null);
    const enteredCharactersRef = useRef<string>('');
    const mouseDownPositionRef = useRef<MousePosition | null>(null);
    const disclosureTimerRef = useRef<null | TimeoutID>(null);
    const pendingDisclosureItemRef = useRef<MaybeHTMLElement>(null);
    const submenuRegistrationsRef = useRef<Set<SubmenuRegistration>>(new Set());
    const pointerRef = useRef<Point | null>(null);
    const lastMouseEventRef = useRef<MouseEvent | null>(null);
    const safeAreaRef = useRef<{ apex: Point; parent: HTMLElement } | null>(null);
    const safeAreaTimerRef = useRef<null | TimeoutID>(null);
    const wasInSafeAreaRef = useRef<boolean>(false);
    const hoverCloseTimerRef = useRef<null | TimeoutID>(null);
    // Whether the open in progress came from a press, a key, or the menubar
    // with the focus in the bar, and so moves the focus into a popup that
    // holds it (see handleBodyRef). Opening on mount or on hover leaves the
    // focus where it is until the menu’s first key (see focusPopupForKeyboard).
    const shouldFocusPopupRef = useRef(false);
    // Whether the latest press in the dropdown opened a menu that takes the
    // focus, read twice: the click ending the press mustn’t activate the label
    // (see handleLabelClick), and the menu takes the focus without a ring (see
    // handleBodyRef). Every close clears it.
    const isPopupOpeningPressRef = useRef(false);

    // isOpen is read outside render by this component’s pointer handlers, the
    // document-level listeners attached in handleRef, the keydown handler
    // useKeyboardEvents registers, and the menubar’s isOpen(). useLayoutEffect
    // over useEffect so the ref changes in the same commit as the DOM: a
    // passive effect runs a task later whenever the close comes from a timer
    // (the delayed close after a pick, the hover-close), and handleMouseDown
    // and handleDropdownMouseEnter would ignore a press or a re-entry landing
    // in that gap.
    const isOpenRef = useRef(isOpen);

    useLayoutEffect(() => {
        isOpenRef.current = isOpen;
    }, [isOpen]);

    // A consumer filtering or async-loading the body can drop or shift the
    // highlighted item without us seeing the change. Deliberately dep-less:
    // every render while open may have rearranged the items. useLayoutEffect
    // over useEffect so the id and reference to it are always committed
    // together: a passive effect would leave a window where the a11y tree has
    // the focus holder pointing at an item that is no longer in the document.
    useLayoutEffect(() => {
        if (isOpen) syncActiveDescendant(dropdownElement);
    });

    useWarnOnce(
        itemElementName === undefined
            ? null
            : 'itemAs only applies to a submenu Dropdown (one nested in a dropdown where hasItems is true) and is ignored anywhere else.',
    );

    const handleOpenChange = useEffectEvent((nextIsOpen: boolean) => {
        if (nextIsOpen) onOpen?.();
        else onClose?.();
    });

    // Call onOpen/onClose on transitions only, counting a mount with
    // isOpenOnMount as an open. Comparing against the last state reported,
    // rather than tracking whether this is the mount, keeps an effect that
    // re-runs without a change (Activity, StrictMode) from reporting one.
    const reportedIsOpenRef = useRef(false);

    useEffect(() => {
        if (reportedIsOpenRef.current === isOpen) return;
        reportedIsOpenRef.current = isOpen;
        handleOpenChange(isOpen);
    }, [isOpen]);

    // Nested (submenu) Dropdowns register here so their scoped callbacks
    // (onActiveItem/onOpen/onClose/onSubmitItem) can be dispatched to them
    const dropdownContextValue: DropdownContextValue = useMemo(
        () => ({
            registerSubmenu(registration: SubmenuRegistration) {
                submenuRegistrationsRef.current.add(registration);
                // A parent item registers each time its element is added to
                // the DOM, and again whenever a callback prop changes
                // identity. Refs attach children first, so on a normal open
                // this runs before handleBodyRef’s pass over the whole body,
                // which is about to cover this subtree anyway. The walk here
                // is for elements that pass never sees: a nested Dropdown
                // that swapped its element after it ran, or one rendered into
                // an already-open body. Both arrive after the body is
                // latched, so that latch is the signal. The element is
                // latched on its first registration either way, so a
                // re-registration never walks its subtree. The body pass
                // still walks an <li> that is about to be swapped for a
                // <div>, burning a submenu id on it; the <div> is walked
                // afresh when it registers.
                const { element } = registration;
                if (!annotatedElementsRef.current.has(element)) {
                    annotatedElementsRef.current.add(element);
                    const bodyElement = element.closest(
                        BODY_SELECTOR,
                    ) as HTMLElement | null;
                    if (bodyElement && annotatedElementsRef.current.has(bodyElement)) {
                        annotateSubtree(element, popupRole);
                    }
                }
                return () => {
                    submenuRegistrationsRef.current.delete(registration);
                };
            },
        }),
        [popupRole],
    );

    const dispatchToSubmenus = (key: 'onActiveItem' | 'onSubmitItem', payload: Item) => {
        if (!payload.element) return;
        for (const registration of submenuRegistrationsRef.current) {
            if (registration.element.contains(payload.element)) {
                registration[key]?.(payload);
            }
        }
    };

    const handleActiveItem = (payload: Item) => {
        onActiveItem?.(payload);
        dispatchToSubmenus('onActiveItem', payload);
    };

    const handleToggleSubmenu = (item: HTMLElement, isExpanded: boolean) => {
        // Show/hide the submenu in the top layer (popover="manual"), like the
        // body, so no ancestor can become its containing block and shift its
        // anchor placement. Gate on the current state so a redundant toggle is
        // a no-op instead of a showPopover/hidePopover that throws.
        const submenu = getSubmenuOfItem(item);
        if (submenu) {
            const isShown = submenu.matches(':popover-open');
            if (isExpanded && !isShown) submenu.showPopover();
            else if (!isExpanded && isShown) submenu.hidePopover();
        }
        for (const registration of submenuRegistrationsRef.current) {
            if (registration.element === item) {
                (isExpanded ? registration.onOpen : registration.onClose)?.();
            }
        }
    };

    const clearDisclosureTimer = () => {
        if (disclosureTimerRef.current != null) {
            clearTimeout(disclosureTimerRef.current);
            disclosureTimerRef.current = null;
        }
        pendingDisclosureItemRef.current = null;
    };

    // Clear the disclosure intent timer on unmount so it can’t fire against
    // unmounted DOM or dispatch submenu callbacks after teardown. Deliberately
    // unmount-only: clearDisclosureTimer only touches refs, so leaving it out
    // of deps is safe and re-running it on every render is not desired.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
    useEffect(() => clearDisclosureTimer, []);

    // A parent item discloses its submenu after a short intent delay whenever
    // it becomes (and stays) the deepest active item, for pointer and keyboard
    // alike; submenus off the active path collapse immediately
    const syncSubmenuDisclosure = () => {
        if (!dropdownElement) return;
        const activeElement = getActiveItemElement(dropdownElement);
        collapseItemsOutsidePath(dropdownElement, activeElement, handleToggleSubmenu);
        const submenu = activeElement ? getSubmenuOfItem(activeElement) : null;
        if (activeElement && submenu && !isItemExpanded(activeElement)) {
            // A timer already pending for this item keeps its original start time
            if (pendingDisclosureItemRef.current === activeElement) return;
            clearDisclosureTimer();
            pendingDisclosureItemRef.current = activeElement;
            disclosureTimerRef.current = setTimeout(() => {
                disclosureTimerRef.current = null;
                pendingDisclosureItemRef.current = null;
                if (!activeElement.hasAttribute('data-ukt-active')) return;
                expandItem(activeElement, handleToggleSubmenu);
            }, SUBMENU_DISCLOSURE_DELAY);
            return;
        }
        clearDisclosureTimer();
    };

    const clearSafeAreaTimer = () => {
        if (safeAreaTimerRef.current != null) {
            clearTimeout(safeAreaTimerRef.current);
            safeAreaTimerRef.current = null;
        }
    };

    // Clear the safe-area give-up timer on unmount so it can’t fire against
    // unmounted DOM. Deliberately unmount-only, see clearDisclosureTimer above.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
    useEffect(() => clearSafeAreaTimer, []);

    // The safe area is the triangle from where the pointer last sat on the
    // open submenu’s parent (the apex) to that submenu’s two near corners.
    // While the pointer is inside it, it’s traveling toward the submenu, so the
    // submenu stays open even as the pointer crosses sibling items — the macOS
    // diagonal behavior
    const isPointerInSafeArea = (x: number, y: number): boolean => {
        const safeArea = safeAreaRef.current;
        if (!safeArea || !isItemExpanded(safeArea.parent)) return false;
        const submenu = getSubmenuOfItem(safeArea.parent);
        if (!submenu) return false;
        const submenuRect = submenu.getBoundingClientRect();
        const parentRect = safeArea.parent.getBoundingClientRect();
        // Submenus can open to either side; the near edge is the one facing
        // the parent item
        const nearX =
            submenuRect.left >= parentRect.right - 1
                ? submenuRect.left
                : submenuRect.right;
        return isPointInTriangle(
            { x, y },
            safeArea.apex,
            { x: nearX, y: submenuRect.top },
            { x: nearX, y: submenuRect.bottom },
        );
    };

    // The pointer left the safe area (or paused in it without reaching the
    // submenu): stop protecting the submenu and switch to whatever the pointer
    // is over now. Passing the target avoids an elementFromPoint read; the
    // give-up timer has no event, so it falls back to hit-testing the pointer
    const commitPointerTarget = (targetElement?: MaybeHTMLElement) => {
        clearSafeAreaTimer();
        safeAreaRef.current = null;
        wasInSafeAreaRef.current = false;
        const pointer = pointerRef.current;
        const target =
            targetElement ??
            (pointer
                ? (dropdownElement?.ownerDocument.elementFromPoint(
                      pointer.x,
                      pointer.y,
                  ) as MaybeHTMLElement)
                : null);
        if (!dropdownElement || !target || !dropdownElement.contains(target)) return;
        const item = getItemForTarget(dropdownElement, target);
        const event = lastMouseEventRef.current;
        // Only reachable via mouse events, so a real mouse event is on hand
        if (item && event) {
            setActiveItem({
                dropdownElement,
                element: item,
                event,
                onActiveItem: handleActiveItem,
            });
        }
        syncSubmenuDisclosure();
    };

    // Track the pointer against the open submenu’s safe area: anchor the apex
    // while over the parent item, and (re)arm the give-up timer while traveling
    // toward the submenu so only a pause — not motion — ends the protection
    const trackSafeArea = (event: ReactMouseEvent<HTMLElement>) => {
        // Safe-area intent only applies to an open menu with items; skip the
        // per-move DOM query otherwise (mousemove is a hot path)
        if (!dropdownElement || !isOpenRef.current || !hasItems) return;
        const pointer = { x: event.clientX, y: event.clientY };
        pointerRef.current = pointer;
        lastMouseEventRef.current = event.nativeEvent;
        const parent = getDeepestExpandedItem(dropdownElement);
        if (!parent) {
            safeAreaRef.current = null;
            wasInSafeAreaRef.current = false;
            clearSafeAreaTimer();
            return;
        }
        const target = event.target as HTMLElement;
        const submenu = getSubmenuOfItem(parent);
        const isOverParent =
            parent.contains(target) && !(submenu?.contains(target) ?? false);
        if (isOverParent) {
            safeAreaRef.current = { apex: pointer, parent };
            wasInSafeAreaRef.current = false;
            clearSafeAreaTimer();
            return;
        }
        // A newly-open submenu we haven’t anchored an apex for yet
        if (safeAreaRef.current?.parent !== parent) {
            safeAreaRef.current = null;
        }
        clearSafeAreaTimer();
        if (isPointerInSafeArea(pointer.x, pointer.y)) {
            wasInSafeAreaRef.current = true;
            safeAreaTimerRef.current = setTimeout(commitPointerTarget, SAFE_AREA_TIMEOUT);
        } else if (wasInSafeAreaRef.current) {
            // Just crossed out of the triangle. The pointer may still be over
            // the same sibling it entered while protected, so no mouseover will
            // fire — re-evaluate and activate whatever it’s on now
            commitPointerTarget(target);
        }
    };

    const clearHoverCloseTimer = () => {
        if (hoverCloseTimerRef.current != null) {
            clearTimeout(hoverCloseTimerRef.current);
            hoverCloseTimerRef.current = null;
        }
    };

    const clearClosingTimer = () => {
        if (closingTimerRef.current == null) return;
        clearTimeout(closingTimerRef.current);
        closingTimerRef.current = null;
    };

    const cancelPendingSubmit = () => {
        cancelPendingSubmitRef.current?.();
        cancelPendingSubmitRef.current = null;
    };

    // End the press that opened the dropdown along with its 1s timer. A timer
    // left running would end a later open’s press partway through, and that
    // press’s mouseup would then close the menu it had just opened.
    const endOpeningPress = () => {
        isOpeningRef.current = false;
        if (isOpeningTimerRef.current != null) {
            clearTimeout(isOpeningTimerRef.current);
            isOpeningTimerRef.current = null;
        }
    };

    const focusTrigger = () => {
        getTriggerElement(dropdownElement)?.focus();
    };

    // whether the popup takes the focus while open (see isPopupFocusHolder)
    const canPopupHoldFocus = () => hasItems && !inputElementRef.current;

    const closeDropdown = (options?: {
        keepFocus?: boolean;
        keepMenubarEngaged?: boolean;
    }) => {
        // The body unmounts on close, taking the focus with it if it’s there
        // (in a menu that holds it, or in a hasItems={false} body’s controls),
        // so hand it to the trigger, as Escape does. An outside mousedown
        // passes keepFocus, since it moves the focus itself.
        const activeElement = dropdownElement?.ownerDocument.activeElement;
        if (
            !options?.keepFocus &&
            activeElement &&
            isInOwnBody(dropdownElement, activeElement)
        ) {
            focusTrigger();
        }
        // the body (and its items) unmount on close, so a trigger holding
        // the focus would otherwise keep pointing at an id that no longer exists
        getFocusHolder(dropdownElement)?.removeAttribute('aria-activedescendant');
        shouldFocusPopupRef.current = false;
        // an Escape, Tab or outside close ends a press-opened menu without the
        // label click that would clear this, which would leave the next keyboard
        // open focused as if by the pointer, with no ring
        isPopupOpeningPressRef.current = false;
        setIsOpen(false);
        endOpeningPress();
        mouseDownPositionRef.current = null;
        clearDisclosureTimer();
        clearSafeAreaTimer();
        clearHoverCloseTimer();
        safeAreaRef.current = null;
        wasInSafeAreaRef.current = false;
        clearClosingTimer();
        cancelPendingSubmit();
        // A self-dismissal — Escape, an outside click, or an item selection —
        // takes an enclosing menubar out of menu-mode. Switching menus,
        // clearing the open menu on hover, and focus changes pass
        // keepMenubarEngaged to stay in menu-mode.
        if (menubar && dropdownElement && !options?.keepMenubarEngaged) {
            menubar.notifyClosed(dropdownElement);
        }
    };

    // A submit closes the dropdown 90ms later, a press released on an item
    // submits at the click that ends it, and props.openOnHover closes it 150ms
    // after the pointer leaves. If it unmounts in any of those windows, close
    // it now so nothing fires against unmounted DOM, and if <Activity> hides
    // it, so it isn’t shown again still open.
    const flushPendingClose = useEffectEvent(() => {
        if (
            closingTimerRef.current != null ||
            cancelPendingSubmitRef.current != null ||
            hoverCloseTimerRef.current != null
        ) {
            closeDropdown();
        }
    });
    useEffect(() => () => flushPendingClose(), []);

    // The pointer entered the trigger or (if open) the body: cancel any
    // pending close and, if props.openOnHover and not already open, open now
    const handleDropdownMouseEnter = () => {
        clearHoverCloseTimer();
        if (disabled || !openOnHover || isOpenRef.current) return;
        setIsOpen(true);
        endOpeningPress();
    };

    // The pointer left the trigger and body entirely: if open, arm the
    // close-intent timer (a re-entry before it fires cancels it above, so
    // crossing the trigger/body gap doesn’t flicker)
    const handleDropdownMouseLeave = () => {
        if (!openOnHover || !isOpenRef.current || hoverCloseTimerRef.current != null) {
            return;
        }
        hoverCloseTimerRef.current = setTimeout(() => {
            hoverCloseTimerRef.current = null;
            closeDropdown();
        }, HOVER_CLOSE_DELAY);
    };

    // Register with an enclosing Menubar (one open menu at a time, ←/→
    // moves between menus, hover-to-switch once any menu is open). Closing
    // goes through closeDropdown so pending timers (submenu disclosure,
    // close delay) can’t fire against a menu the menubar already closed.
    useEffect(() => {
        if (!menubar || !dropdownElement) return;
        return menubar.registerMember({
            close: () => closeDropdown({ keepMenubarEngaged: true }),
            element: dropdownElement,
            focusTrigger,
            isDisabled: () => Boolean(disabled),
            // Only a member whose popup is a menu takes part in the bar’s
            // roving tabindex
            isMenuPopup: () => isMenubarItem,
            isOpen: () => isOpenRef.current,
            // Gated as well as skipped by the menubar: open() is the one
            // opening path that doesn’t go through this component’s own
            // pointer/key handlers, so it enforces props.disabled itself
            open: () => {
                if (disabled) return;
                // The menu takes the focus only from inside the bar (an open
                // menu or a trigger). A hover can switch menus while the focus
                // is somewhere else entirely, such as a text field, and it
                // stays there.
                const { activeElement } = dropdownElement.ownerDocument;
                shouldFocusPopupRef.current = Boolean(
                    activeElement &&
                    dropdownElement.closest('[role="menubar"]')?.contains(activeElement),
                );
                setIsOpen(true);
            },
        });
    });

    useEffect(() => {
        if (isOpen && menubar && dropdownElement) {
            menubar.notifyOpened(dropdownElement);
        }
    }, [dropdownElement, isOpen, menubar]);

    // clickTarget is the target of the browser’s own click for this press
    // (event.target when there’s none): a button that holds it has had that
    // click already, so the forwarded click below leaves it alone
    const handleSubmitItem = (
        event: Event | React.SyntheticEvent<HTMLElement>,
        clickTarget?: EventTarget | null,
    ) => {
        // An earlier submit is closing the dropdown, 90ms after it was made.
        // One more before then is a repeat of it: a double press of Enter
        // or a form submitted twice. handleMouseUp stands down the same way.
        // Only a submit that closes arms the timer, so with keepOpenOnSubmit
        // every submit still goes through
        if (closingTimerRef.current != null) return;

        const element = hasItems ? getActiveItemElement(dropdownElement) : null;

        const submenuOfActive = element ? getSubmenuOfItem(element) : null;
        if (element && submenuOfActive) {
            // Parent items disclose; they never submit
            clearDisclosureTimer();
            expandItem(element, handleToggleSubmenu);
            if (currentInputMethodRef.current === 'keyboard' && dropdownElement) {
                const firstItem = getItemElements(dropdownElement, submenuOfActive)?.[0];
                if (firstItem) {
                    setActiveItem({
                        dropdownElement,
                        element: firstItem,
                        event,
                        onActiveItem: handleActiveItem,
                    });
                }
            }
            return;
        }

        if (isOpenRef.current && !keepOpenOnSubmit) {
            // A short timeout before closing is better UX when user selects an item so dropdown
            // doesn’t close before expected. It also enables using <Link />s in the dropdown body.
            closingTimerRef.current = setTimeout(() => {
                closeDropdown();
            }, 90);
        }

        if (!hasItems) return;

        if (!element) {
            // With nothing selected, the only possible value comes from a text
            // input (a searchable dropdown’s input, or one inside a custom
            // trigger). No input means there’s no value to submit at all, so
            // bail regardless of allowCreate/allowEmpty instead of firing an
            // empty-valued onSubmitItem consumers have to defend against. (To
            // let such a dropdown clear its value, give it an explicit
            // empty-valued item, which submits as a normal active selection.)
            if (!inputElementRef.current) return;
            if (inputElementRef.current.value) {
                // Non-empty text matching no item is a created value
                if (!allowCreate) return;
            } else if (!allowEmpty) {
                // A cleared input is an empty (clearing) submit, which
                // allowEmpty gates even when allowCreate is set — “creating”
                // an empty value is clearing, not creating
                return;
            }
        }

        let itemLabel = element?.innerText ?? '';
        const inputElement = inputElementRef.current;
        if (inputElement) {
            if (!element) {
                itemLabel = inputElement.value;
            } else {
                inputElement.value = itemLabel;
            }

            // Keep the focus in the input with the submitted value selected,
            // so that it reads as committed, typing replaces it, ↑/↓/Enter
            // reopen the dropdown, and Tab moves on from the field. A press on
            // an item takes the focus first: to a button in the item, or to
            // the closest focusable ancestor (the page, or a container with a
            // tabindex). Bring it back from those, but not from another
            // control, in the trigger or elsewhere on the page. This runs
            // before onSubmitItem, so focus that a handler moves stays moved.
            const { activeElement } = inputElement.ownerDocument;
            const isFocusOnPickPath =
                activeElement == null ||
                activeElement === inputElement ||
                activeElement.contains(dropdownElement) ||
                isInOwnBody(dropdownElement, activeElement);
            const pressPointerType = pressPointerTypeRef.current;
            if (pressPointerType === 'touch' || pressPointerType === 'pen') {
                // A focused input brings an on-screen keyboard back up, so a
                // pick by touch or stylus leaves it unfocused, where Tab order
                // matters little. Two cases put the focus where it would end
                // up back in the input:
                // 1. In the input: a tap on content that can’t take the focus
                //    can leave it there (iOS Safari does).
                // 2. In the body: a tap focuses a button item or a button in
                //    an item, and closing hands the focus from the body back
                //    to the trigger.
                if (
                    activeElement === inputElement ||
                    (activeElement != null && isInOwnBody(dropdownElement, activeElement))
                ) {
                    (activeElement as HTMLElement).blur();
                }
            } else if (isFocusOnPickPath) {
                inputElement.focus();
                inputElement.select();
            }
        }

        const nextValue = element?.dataset.uktValue ?? itemLabel;
        // If parent is controlling Dropdown via props.value and nextValue is the same, do nothing
        if (valueIdentity && valueIdentity === nextValue) return;

        // When the body stays open after submit (keepOpenOnSubmit), move
        // aria-selected to the submitted option so the open-time annotation
        // doesn’t go stale; a closing body unmounts, so reopening re-derives
        // it from props.value. Listbox only — aria-selected isn’t valid on a
        // menuitem — scoped to the popup body (never a custom trigger’s own
        // aria-selected), and skipped entirely when the consumer authors
        // aria-selected themselves.
        if (
            element &&
            keepOpenOnSubmit &&
            popupRole === 'listbox' &&
            !consumerOwnsARIASelectedRef.current
        ) {
            const bodyElement = element.closest(BODY_SELECTOR);
            for (const selected of Array.from(
                bodyElement?.querySelectorAll('[aria-selected="true"]') ?? [],
            )) {
                selected.removeAttribute('aria-selected');
            }
            element.setAttribute('aria-selected', 'true');
        }

        // If the item is clickable or contains exactly one clickable element, invoke it
        // (but only if the browser’s own click didn’t already reach that element)
        if (element) {
            const clickedNode = (clickTarget ?? event.target) as Node | null;

            if (element.matches(CLICKABLE_SELECTOR)) {
                // The item element itself is clickable (e.g., <button data-ukt-value="…">)
                if (!element.contains(clickedNode)) {
                    element.click();
                }
            } else {
                // Check if item contains exactly one clickable child element
                const clickableElements = element.querySelectorAll(CLICKABLE_SELECTOR);
                if (clickableElements.length === 1) {
                    const clickableElement = clickableElements[0] as HTMLElement;
                    if (!clickableElement.contains(clickedNode)) {
                        clickableElement.click();
                    }
                }
            }
        }

        const payload: Item = {
            element,
            event,
            label: itemLabel,
            path: getItemPath(element),
            value: nextValue,
        };
        onSubmitItem?.(payload);
        dispatchToSubmenus('onSubmitItem', payload);
    };

    // A press released on an item submits from the click that ends the press,
    // not from its mouseup.
    //
    // 1. Why: browsers that run popover light dismiss on click
    //    (whatwg/html#11536; Chromium’s LightDismissFromClick, on in Chrome
    //    158) do it as they dispatch that click, so a popover="auto" that
    //    onSubmitItem (or an item’s own popovertarget button) shows during
    //    the mouseup would close again at once.
    // 2. The click: it comes in the same task as the mouseup, so a listener
    //    on the document gets it before the timer runs. It lands on the item,
    //    or, for a press that began elsewhere, on the nearest element holding
    //    both ends of the press, which is why handleSubmitItem decides from
    //    its target whether a button in the item still needs clicking.
    // 3. The timer: it submits a release no click follows (a pressed element
    //    that left the page, a mouseup dispatched alone) and disarms the
    //    listener, so it can’t submit on some later, unrelated click.
    const submitOnGestureClick = (event: ReactMouseEvent<HTMLElement>) => {
        const ownerDocument = dropdownElement?.ownerDocument ?? document;
        const submit = (clickEvent?: MouseEvent) => {
            cancelPendingSubmit();
            // with no click (the timer), the mouseup’s target stands in for it
            handleSubmitItem(event, clickEvent?.target);
        };
        // capture, so the submit still runs before the item’s own handlers
        ownerDocument.addEventListener('click', submit, true);
        const timer = setTimeout(() => submit(), 0);
        cancelPendingSubmitRef.current = () => {
            ownerDocument.removeEventListener('click', submit, true);
            clearTimeout(timer);
        };
    };

    const handlePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
        pressPointerTypeRef.current = event.pointerType;
    };

    const handleMouseMove = (event: ReactMouseEvent<HTMLElement>) => {
        const { clientX, clientY } = event;
        currentInputMethodRef.current = 'mouse';
        trackSafeArea(event);
        const initialPosition = mouseDownPositionRef.current;
        if (!initialPosition) return;
        if (
            Math.abs(initialPosition.clientX - clientX) < 12 &&
            Math.abs(initialPosition.clientY - clientY) < 12
        ) {
            return;
        }
        endOpeningPress();
    };

    const handleMouseOver = (event: ReactMouseEvent<HTMLElement>) => {
        if (!hasItems) return;

        // If user isn’t currently using the mouse to navigate the dropdown, do nothing
        if (currentInputMethodRef.current !== 'mouse') return;

        // Ensure we have the dropdown root HTMLElement
        if (!dropdownElement) return;

        const eventTarget = event.target as HTMLElement;
        if (!eventTarget.closest(BODY_SELECTOR)) return;

        // Hover inside an open nested dropdown belongs to that dropdown
        const hoveredRoot = eventTarget.closest('.uktdropdown');
        if (
            hoveredRoot !== dropdownElement &&
            hoveredRoot?.classList.contains('is-open')
        ) {
            return;
        }

        // Heading toward an open submenu: keep it open even over sibling items
        if (isPointerInSafeArea(event.clientX, event.clientY)) return;

        const item = getItemForTarget(dropdownElement, eventTarget);
        if (!item) return;

        setActiveItem({
            dropdownElement,
            element: item,
            event,
            onActiveItem: handleActiveItem,
        });
        syncSubmenuDisclosure();
    };

    const handleMouseOut = (event: ReactMouseEvent<HTMLElement>) => {
        if (!hasItems) return;
        // The pointer left the dropdown entirely: drop the safe area so its
        // give-up timer can’t later fire on a stale position, and fall through
        // to the normal collapse (mousemove has stopped, so nothing else will)
        const relatedTarget = event.relatedTarget as Node | null;
        const isLeavingDropdown = !dropdownElement?.contains(relatedTarget);
        if (isLeavingDropdown) {
            clearSafeAreaTimer();
            safeAreaRef.current = null;
            wasInSafeAreaRef.current = false;
        }
        // Heading toward an open submenu: don’t clear the active item / collapse
        if (isPointerInSafeArea(event.clientX, event.clientY)) return;
        const activeItem = getActiveItemElement(dropdownElement);
        if (!activeItem) return;
        const eventRelatedTarget = event.relatedTarget as HTMLElement;
        if (activeItem !== event.target || activeItem.contains(eventRelatedTarget)) {
            return;
        }
        // If user moused out of activeItem (not into a descendant), it’s no longer active
        clearActiveItems(dropdownElement, activeItem);
        syncSubmenuDisclosure();
    };

    // Only the primary button opens the dropdown or chooses an item: a right
    // press opens the page’s context menu, and a middle press scrolls or opens
    // a link in a new tab
    const handleMouseDown = (event: ReactMouseEvent<HTMLElement>) => {
        if (onMouseDown) onMouseDown(event);
        isPopupOpeningPressRef.current = false;
        if (disabled || isOpenRef.current || event.button !== 0) return;

        // The body mounts and takes the focus before this press’s default
        // action, which would then move the focus onto the trigger. A trigger
        // with a text input keeps the focus, so it keeps that default too.
        if (canPopupHoldFocus()) {
            event.preventDefault();
            isPopupOpeningPressRef.current = true;
        }
        shouldFocusPopupRef.current = true;
        setIsOpen(true);
        isOpeningRef.current = true;
        mouseDownPositionRef.current = {
            clientX: event.clientX,
            clientY: event.clientY,
        };
        isOpeningTimerRef.current = setTimeout(() => {
            isOpeningRef.current = false;
            isOpeningTimerRef.current = null;
        }, 1000);
    };

    const handleMouseUp = (event: ReactMouseEvent<HTMLElement>) => {
        if (onMouseUp) onMouseUp(event);
        // If the release isn’t the primary button’s, the dropdown is still
        // opening or isn’t open, is closing, or has a submit waiting on its
        // click, do nothing
        if (
            event.button !== 0 ||
            isOpeningRef.current ||
            !isOpenRef.current ||
            closingTimerRef.current != null ||
            cancelPendingSubmitRef.current != null
        ) {
            return;
        }

        const eventTarget = event.target as HTMLElement;

        // Clicks inside an open nested dropdown belong to that dropdown
        const clickedRoot = eventTarget.closest('.uktdropdown');
        if (
            clickedRoot !== dropdownElement &&
            clickedRoot?.classList.contains('is-open') &&
            dropdownElement?.contains(clickedRoot)
        ) {
            return;
        }

        // If click was outside dropdown body, don’t trigger submit
        if (!isInOwnBody(dropdownElement, eventTarget)) {
            // Don’t close dropdown if search input is focused
            if (inputElementRef.current !== eventTarget.ownerDocument.activeElement) {
                closeDropdown();
            }
            return;
        }

        // If dropdown has no items and click was within dropdown body, do nothing
        if (!hasItems) return;

        if (dropdownElement) {
            const clickedItem = getItemForTarget(dropdownElement, eventTarget);
            if (clickedItem) {
                // Submit the item the click actually landed on: sync the
                // active item to it in case they diverge (e.g. active was
                // set via keyboard, then user clicked elsewhere)
                setActiveItem({
                    dropdownElement,
                    element: clickedItem,
                    event,
                    onActiveItem: handleActiveItem,
                });
            } else if (getActiveItemElement(dropdownElement)) {
                // A click that doesn’t land on an item — body padding, a
                // separator, or a disabled item (pointer-events: none
                // retargets its clicks to the container) — must not submit
                // the previously active item: like macOS, it does nothing.
                // With no active item it falls through, so a body click
                // can still submit an input-sourced value
                return;
            }
        }

        submitOnGestureClick(event);
    };

    // An open on mount or on hover leaves the focus where it is, so the popup
    // carries aria-activedescendant without the focus, and a screen reader
    // announces none of the highlight’s moves. The first key the open menu
    // handles brings the focus in, but only from its trigger or from nowhere
    // (the document body): a text field elsewhere that the keys reach keeps
    // it.
    const focusPopupForKeyboard = () => {
        const focusHolder = getFocusHolder(dropdownElement);
        // the holder is the trigger when the body isn’t marked, and a trigger
        // can carry tabindex="-1" too, so it has to be the body itself
        if (
            !dropdownElement ||
            !focusHolder?.matches(BODY_SELECTOR) ||
            !isPopupFocusHolder(focusHolder)
        ) {
            return;
        }
        const { activeElement, body: documentBody } = dropdownElement.ownerDocument;
        if (activeElement && focusHolder.contains(activeElement)) return;
        if (
            activeElement == null ||
            activeElement === documentBody ||
            dropdownElement.contains(activeElement)
        ) {
            focusHolder.focus({ preventScroll: true });
        }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
        const { altKey, ctrlKey, key, metaKey } = event;
        const eventTarget = event.target as HTMLElement;
        if (!dropdownElement) return;
        // A key that an IME is taking is the IME’s alone, whether the
        // dropdown is open or closed: the Enter that commits a composition
        // submits nothing, and the arrows that move through its candidates
        // leave the highlight where it is
        if (isIMEKeyEvent(event)) return;

        const onEventHandled = () => {
            event.stopPropagation();
            event.preventDefault();
            currentInputMethodRef.current = 'keyboard';
            pressPointerTypeRef.current = '';
            if (isOpenRef.current) focusPopupForKeyboard();
        };

        const isEventTargetingDropdown = dropdownElement.contains(eventTarget);

        // Key events originating inside an open nested dropdown are that
        // dropdown’s business (e.g. an info popover nested in this body)
        const nestedRoot = eventTarget.closest?.('.uktdropdown');
        if (
            nestedRoot &&
            nestedRoot !== dropdownElement &&
            dropdownElement.contains(nestedRoot) &&
            nestedRoot.classList.contains('is-open')
        ) {
            return;
        }

        if (!isOpenRef.current) {
            // If dropdown is closed, don’t handle key events if event target isn’t within dropdown
            if (!isEventTargetingDropdown) return;
            // A disabled dropdown never opens. The generated trigger carries the
            // native disabled attribute, but a custom trigger can be any element
            // (and .uktdropdown.is-disabled’s pointer-events only stops the mouse),
            // so the key path has to enforce it too. Only opening is gated —
            // a dropdown disabled while already open still closes on Escape.
            if (disabled) return;
            // in the trigger’s text input, Space opens the dropdown without
            // being taken from the input: one that can take a space types it,
            // and handleChange then highlights the match for the text typed,
            // while one that can’t (read-only, or a date input) only opens
            if (key === ' ' && eventTarget === inputElementRef.current) {
                currentInputMethodRef.current = 'keyboard';
                // on the press, not on the repeats of a held key
                if (!event.repeat) setIsOpen(true);
                return;
            }
            // Open the dropdown on spacebar, enter, or if isSearchable and user hits the ↑/↓ arrows
            if (
                key === ' ' ||
                key === 'Enter' ||
                (hasItems && (key === 'ArrowUp' || key === 'ArrowDown'))
            ) {
                onEventHandled();
                // On the press, not on the repeats of a held key, or the key
                // that closed the dropdown from its trigger would open it
                // again, and close it again, for as long as it is held
                if (!event.repeat) {
                    shouldFocusPopupRef.current = true;
                    setIsOpen(true);
                }
            }
            return;
        }

        const isTargetUsingKeyEvents = isEventTargetUsingKeyEvent(event);

        // If dropdown isOpen + hasItems & eventTargetNotUsingKeyEvents, handle characters
        if (hasItems && !isTargetUsingKeyEvents) {
            let isEditingCharacters = !ctrlKey && !metaKey && /^[A-Za-z0-9]$/.test(key);
            // User could also be editing characters if there are already characters entered
            // and they are hitting delete or spacebar
            if (!isEditingCharacters && enteredCharactersRef.current) {
                isEditingCharacters = key === ' ' || key === 'Backspace';
            }

            if (isEditingCharacters) {
                onEventHandled();
                if (key === 'Backspace') {
                    enteredCharactersRef.current = enteredCharactersRef.current.slice(
                        0,
                        -1,
                    );
                } else {
                    enteredCharactersRef.current += key;
                }

                setActiveItem({
                    dropdownElement,
                    event,
                    // If props.allowCreate, only override the input’s value with an
                    // exact text match so user can enter a value not in items
                    isExactMatch: allowCreate,
                    onActiveItem: handleActiveItem,
                    text: enteredCharactersRef.current,
                });
                syncSubmenuDisclosure();

                if (clearEnteredCharactersTimerRef.current != null) {
                    clearTimeout(clearEnteredCharactersTimerRef.current);
                }

                clearEnteredCharactersTimerRef.current = setTimeout(() => {
                    enteredCharactersRef.current = '';
                    clearEnteredCharactersTimerRef.current = null;
                }, 1500);

                return;
            }
        }

        // Tab leaves a menu that holds the focus, as it would leave the
        // trigger. Closing hands the focus back to the trigger, so Tab moves
        // on from there, and Shift+Tab, which would otherwise land on the
        // trigger and leave the menu open, stays on it. From a control in the
        // menu’s body, Tab moves between controls as usual.
        if (
            key === 'Tab' &&
            isInOwnBody(dropdownElement, eventTarget) &&
            eventTarget.matches(BODY_SELECTOR) &&
            isPopupFocusHolder(eventTarget)
        ) {
            if (event.shiftKey) event.preventDefault();
            closeDropdown();
            return;
        }

        // A hasItems={false} dropdown has no item for Enter and Space to
        // submit, so they belong to whatever has focus: a control in its body
        // or one outside it (beside a nested popover that opened on hover,
        // say), where a text field types them and a button is pressed. They
        // are the dropdown’s own on its trigger, where they close it, and
        // with nothing focused, when the target is an ancestor of the
        // dropdown (the document body) and not an editable element that the
        // dropdown sits in
        if (!hasItems && (key === 'Enter' || key === ' ')) {
            if (isEventTargetingDropdown) {
                if (isInOwnBody(dropdownElement, eventTarget)) {
                    // The key stays the target’s, but Enter in a body input
                    // with no form to submit is itself the submit
                    // (handleBodySubmit answers a form’s). The input has to be
                    // this dropdown’s own: a nested dropdown’s trigger sits in
                    // this body too, and Enter there is that dropdown’s
                    if (
                        isSubmitKey(event) &&
                        eventTarget.closest('.uktdropdown') === dropdownElement &&
                        isFormlessTextInput(eventTarget)
                    ) {
                        handleSubmitItem(event);
                    }
                    return;
                }
                // On the trigger, the keys that opened the dropdown close it,
                // as a press there does. A control in the trigger that uses
                // them itself keeps Space (a text field types it, a checkbox
                // is toggled by it), and Enter too where it breaks a line.
                // Only an Enter that no handler has prevented, as a combobox
                // does to pick its highlighted option, goes on to the submit
                // below. A button input uses both keys too, but as a button
                // does
                if (!isTargetUsingKeyEvents || eventTarget.matches(CLICKABLE_SELECTOR)) {
                    onEventHandled();
                    // on the press, not on the repeats of a held key
                    if (!event.repeat) closeDropdown();
                    return;
                }
                if (isMultilineTextField(eventTarget) || !isSubmitKey(event)) return;
            } else if (isTargetUsingKeyEvents || !eventTarget.contains(dropdownElement)) {
                return;
            }
        }

        // If dropdown isOpen, handle submitting the value
        if (key === 'Enter' || (key === ' ' && !inputElementRef.current)) {
            onEventHandled();
            // On the press, not on the repeats of a held key: they would
            // submit the active item again each time, and with none active
            // would close the menu that the same key just opened
            if (!event.repeat) handleSubmitItem(event);
            return;
        }

        // If dropdown isOpen, handle closing it on escape
        if (key === 'Escape') {
            // Close dropdown if hasItems or event target not using key events
            if (hasItems || !isTargetUsingKeyEvents) {
                // Escape closes the whole menu — submenus included — and
                // returns focus to the element that opened it. Focus before
                // closing: a searchable trigger input opens the dropdown on
                // focus, so its synchronous onFocus must land before the
                // close state update for the close to win the batch
                focusTrigger();
                closeDropdown();
            }
            return;
        }

        // Handle arrow keys
        if (hasItems) {
            if (key === 'ArrowUp') {
                onEventHandled();
                if (altKey || metaKey) {
                    setActiveItem({
                        dropdownElement,
                        event,
                        index: 0,
                        onActiveItem: handleActiveItem,
                    });
                } else {
                    setActiveItem({
                        dropdownElement,
                        event,
                        indexAddend: -1,
                        onActiveItem: handleActiveItem,
                    });
                }
                syncSubmenuDisclosure();
                return;
            }
            if (key === 'ArrowDown') {
                onEventHandled();
                if (altKey || metaKey) {
                    // Using a negative index counts back from the end
                    setActiveItem({
                        dropdownElement,
                        event,
                        index: -1,
                        onActiveItem: handleActiveItem,
                    });
                } else {
                    setActiveItem({
                        dropdownElement,
                        event,
                        indexAddend: 1,
                        onActiveItem: handleActiveItem,
                    });
                }
                syncSubmenuDisclosure();
                return;
            }
            // Home/End jump to the ends of the current level, the same targets
            // as ⌥/⌘ + ↑/↓ above. Like ←/→ they stand down when a text input
            // has focus (a searchable dropdown’s own input, or one inside a
            // custom trigger), where they’re caret movement instead
            if (!isTargetUsingKeyEvents && (key === 'Home' || key === 'End')) {
                onEventHandled();
                setActiveItem({
                    dropdownElement,
                    event,
                    // Using a negative index counts back from the end
                    index: key === 'Home' ? 0 : -1,
                    onActiveItem: handleActiveItem,
                });
                syncSubmenuDisclosure();
                return;
            }
            // ←/→ dive into and surface out of submenus (and move between
            // menus in a menubar); leave them alone when a text input has focus
            if (!isTargetUsingKeyEvents) {
                if (key === 'ArrowRight') {
                    const activeElement = getActiveItemElement(dropdownElement);
                    const submenu = activeElement
                        ? getSubmenuOfItem(activeElement)
                        : null;
                    if (activeElement && submenu) {
                        onEventHandled();
                        clearDisclosureTimer();
                        expandItem(activeElement, handleToggleSubmenu);
                        const firstItem = getItemElements(dropdownElement, submenu)?.[0];
                        if (firstItem) {
                            setActiveItem({
                                dropdownElement,
                                element: firstItem,
                                event,
                                onActiveItem: handleActiveItem,
                            });
                        }
                        return;
                    }
                    if (menubar) {
                        onEventHandled();
                        menubar.moveOpen(dropdownElement, 1);
                    }
                    return;
                }
                if (key === 'ArrowLeft') {
                    const activeElement = getActiveItemElement(dropdownElement);
                    const levelRoot = activeElement ? getLevelRoot(activeElement) : null;
                    if (levelRoot) {
                        onEventHandled();
                        clearDisclosureTimer();
                        const parentItem = getParentItem(levelRoot);
                        if (parentItem) {
                            collapseItem(parentItem, handleToggleSubmenu);
                        }
                        return;
                    }
                    if (menubar) {
                        onEventHandled();
                        menubar.moveOpen(dropdownElement, -1);
                    }
                    return;
                }
            }
        }
    };

    useKeyboardEvents({ ignoreUsedKeyboardEvents: false, onKeyDown: handleKeyDown });

    // A form submitted in a hasItems={false} body is that dropdown’s submit,
    // however it came about: Enter in one of its inputs, or its submit button
    // pressed or clicked. The event only fires once the form’s own validation
    // passes, so the dropdown stays open over a form that still has to be
    // fixed. A form in a nested dropdown’s body is that dropdown’s to answer
    const handleBodySubmit = (event: SyntheticEvent<HTMLElement>) => {
        if (hasItems || !isInOwnBody(dropdownElement, event.target as Element)) return;
        handleSubmitItem(event);
    };

    // A click on the label’s text focuses the trigger (the label’s activation
    // behavior), which would take the focus from the menu that the click’s
    // press just opened, so that click doesn’t activate the label. Any other
    // click does: a press that closes the menu from the label text has
    // already blurred it, and the activation puts the focus on the trigger.
    // A trigger with a text input keeps the focus, so it’s never cancelled.
    const handleLabelClick = (event: ReactMouseEvent<HTMLLabelElement>) => {
        const isPopupOpeningPress = isPopupOpeningPressRef.current;
        isPopupOpeningPressRef.current = false;
        if (!isPopupOpeningPress) return;
        if (getTriggerElement(dropdownElement)?.contains(event.target as Node)) return;
        event.preventDefault();
    };

    // Typing in the trigger’s text input opens the dropdown at the match for
    // the text typed. This is the root’s onChange rather than a native input
    // listener so that it runs after the input’s own onChange: opening
    // re-renders the trigger, and a controlled input that hasn’t yet taken
    // the new value would have the old one written back over the keystroke.
    // (React dispatches every onInput before any onChange, so onInput here
    // would still run first.)
    const handleChange = (event: ChangeEvent<HTMLElement>) => {
        const input = event.target as HTMLInputElement;
        if (input !== inputElementRef.current || !dropdownElement) return;
        // A custom trigger’s text input stays editable when disabled —
        // aria-disabled doesn’t make an input inert the way the native
        // attribute on the generated trigger does — so typing in one must
        // not open the dropdown either
        if (disabled) return;
        // Mount the body now, so the text typed into a closed dropdown
        // highlights its match below
        if (!isOpenRef.current) flushSync(() => setIsOpen(true));

        const isDeleting = enteredCharactersRef.current.length > input.value.length;
        enteredCharactersRef.current = input.value;
        // When deleting text, if there’s already an active item and
        // input isn’t empty, preserve the active item, else update it
        if (isDeleting && input.value.length && getActiveItemElement(dropdownElement)) {
            return;
        }

        setActiveItem({
            dropdownElement,
            event: event.nativeEvent,
            // If props.allowCreate, only override the input’s value with an
            // exact text match so user can enter a value not in items
            isExactMatch: allowCreate,
            onActiveItem: handleActiveItem,
            text: enteredCharactersRef.current,
        });
    };

    const handleRef = (ref: HTMLDivElement | null): (() => void) | undefined => {
        setDropdownElement(ref);
        if (!ref) return;

        const { ownerDocument } = ref;
        let inputElement = inputElementRef.current;
        // Check if trigger is a textual input or textarea element
        if (!inputElement && ref.firstElementChild) {
            if (ref.firstElementChild.matches(TEXT_INPUT_SELECTOR)) {
                inputElement = ref.firstElementChild as HTMLInputElement;
            } else {
                inputElement = ref.firstElementChild.querySelector(TEXT_INPUT_SELECTOR);
            }
            inputElementRef.current = inputElement;
        }

        const handleGlobalMouseDown = ({ target }: MouseEvent) => {
            const eventTarget = target as HTMLElement;
            if (!ref.contains(eventTarget)) {
                // Close dropdown on an outside click
                closeDropdown({ keepFocus: true });
            }
        };

        const handleGlobalMouseUp = ({ target }: MouseEvent) => {
            if (!isOpenRef.current || closingTimerRef.current != null) return;

            // If the press that opened the dropdown is still in progress (its
            // timer ends it 1s after the open), this mouseup ends it
            if (isOpeningRef.current) {
                endOpeningPress();
                return;
            }

            const eventTarget = target as HTMLElement;
            // Only handle mouseup events from outside the dropdown here
            if (!ref.contains(eventTarget)) {
                closeDropdown();
            }
        };

        // Close dropdown if any element is focused outside of this dropdown
        const handleGlobalFocusIn = ({ target }: Event) => {
            if (!isOpenRef.current) return;

            const eventTarget = target as HTMLElement;
            // If focused element is a descendant or a parent of the dropdown, do nothing
            if (ref.contains(eventTarget) || eventTarget.contains(ref)) {
                return;
            }

            // Losing focus — including the focus shift when the body unmounts
            // on close — doesn’t end a menubar’s menu-mode; that takes a
            // deliberate dismissal (Escape, outside click, item select).
            closeDropdown({ keepMenubarEngaged: true });
        };

        document.addEventListener('focusin', handleGlobalFocusIn);
        document.addEventListener('mousedown', handleGlobalMouseDown);
        document.addEventListener('mouseup', handleGlobalMouseUp);

        if (ownerDocument !== document) {
            ownerDocument.addEventListener('focusin', handleGlobalFocusIn);
            ownerDocument.addEventListener('mousedown', handleGlobalMouseDown);
            ownerDocument.addEventListener('mouseup', handleGlobalMouseUp);
        }

        return () => {
            document.removeEventListener('focusin', handleGlobalFocusIn);
            document.removeEventListener('mousedown', handleGlobalMouseDown);
            document.removeEventListener('mouseup', handleGlobalMouseUp);

            if (ownerDocument !== document) {
                ownerDocument.removeEventListener('focusin', handleGlobalFocusIn);
                ownerDocument.removeEventListener('mousedown', handleGlobalMouseDown);
                ownerDocument.removeEventListener('mouseup', handleGlobalMouseUp);
            }
        };
    };

    // When the body mounts (open): fill in parent-item/submenu ARIA, and
    // render it in the top layer via popover so an ancestor’s transform /
    // filter / contain can’t become the containing block for the fixed body
    // and break its anchor positioning + fallbacks. popover="manual" keeps
    // dismissal under this component’s own listeners (see handleRef), which
    // preserves iframe support and searchable/text-input triggers that native
    // light-dismiss would close on any outside pointerdown.
    // These annotations run once per open (the body unmounts on close and is
    // annotated fresh each time); items rendered into an already-open body —
    // async-loaded or consumer-filtered — aren’t annotated until the next
    // open, except for nested Dropdowns, which annotate their own subtree
    // when they register (see registerSubmenu). Other custom implementations
    // should set their own ARIA roles.
    const handleBodyRef = (ref: HTMLDivElement | null) => {
        if (!ref) return;
        // Everything below must run exactly once per open: showPopover() throws
        // on an already-shown popover, and the ownership check would read the
        // reveal’s own aria-selected annotation back as consumer-authored.
        // React re-attaches this ref to the same body element every time it
        // re-renders with a new callback identity — three runs for a mount plus
        // one prop change — so the latch is what makes “once per open” true.
        // Keyed on the element, since each open mounts a fresh one, in a
        // WeakSet so it holds no unmounted bodies alive.
        if (annotatedElementsRef.current.has(ref)) return;
        annotatedElementsRef.current.add(ref);
        // A consumer-authored aria-selected anywhere in the just-mounted body
        // (whether "true" or "false") means the consumer manages selection
        // ARIA themselves: the reveal below and the keepOpenOnSubmit move in
        // handleSubmitItem both stand down, so a single-select listbox never
        // ends up with two selected options (the usual your-values-win rule).
        consumerOwnsARIASelectedRef.current =
            ref.querySelector('[aria-selected]') != null;
        annotateSubtree(ref, popupRole);
        // a menu whose trigger has no text input holds the focus while open
        // (see isPopupFocusHolder), so it has to be focusable, and it’s
        // marked before the reveal below points it at the current value
        const isFocusHolder = canPopupHoldFocus();
        if (isFocusHolder) ref.tabIndex = -1;
        // The Popover API is Baseline 2024, so showPopover() needs no feature
        // detection; the latch above is what keeps it off an already-shown
        // popover, which would throw.
        ref.showPopover();
        // Reveal the current value on open: mark the matching option
        // aria-selected (listbox only — aria-selected isn’t valid on a
        // menuitem), make it the active item (so keyboard navigation starts
        // there), and scroll it into view — so a controlled dropdown opens
        // showing (and at) its current selection. The lookup is deliberately
        // top-level only (getItemElements filters to the root level):
        // search/typeahead also match per level, and no native menu opens
        // with submenus pre-expanded, so a value matching only a submenu
        // item is a graceful no-op, like a value matching nothing.
        if (valueIdentity != null && dropdownElement) {
            const selectedItem = getItemElements(dropdownElement)?.find(
                (item) => item.dataset.uktValue === valueIdentity,
            );
            if (selectedItem) {
                if (popupRole === 'listbox' && !consumerOwnsARIASelectedRef.current) {
                    selectedItem.setAttribute('aria-selected', 'true');
                }
                setActiveItem({ dropdownElement, element: selectedItem });
            }
        }
        if (isFocusHolder && shouldFocusPopupRef.current) {
            // The opening press’s mousedown is prevented, so this is the first
            // focus after it, and Chromium’s :focus-visible heuristic would
            // ring the menu whenever nothing, or something focused by keyboard,
            // had focus before the click. focusVisible: false says it’s a
            // pointer open; a browser without the option ignores it.
            ref.focus(
                isPopupOpeningPressRef.current
                    ? { focusVisible: false, preventScroll: true }
                    : { preventScroll: true },
            );
        }
        shouldFocusPopupRef.current = false;
    };

    // The popup body is named by whatever names the trigger. props.label is
    // the best source when it’s there — it’s always text, and it’s the same
    // name the trigger itself takes — so it wins; otherwise the body points at
    // the trigger element and inherits its accessible name.
    //
    // A text input can’t serve as that source: aria-labelledby resolves one to
    // its *value*, so pointing at it would name the popup after whatever the
    // user has typed. That rules out triggers that are an input or textarea,
    // which have no accessible name. The fix is to pass props.label (or, for
    // the trigger alone, a custom trigger’s aria-label).
    let bodyLabelledBy: string | undefined;

    if (!isValidElement(trigger)) {
        if (isSearchable) {
            trigger = (
                <input
                    aria-autocomplete="list"
                    aria-controls={bodyId}
                    aria-expanded={isOpen}
                    aria-haspopup={popupRole}
                    autoComplete="off"
                    className="uktdropdown-trigger"
                    defaultValue={valueLabel ?? ''}
                    disabled={disabled}
                    id={triggerId}
                    name={name}
                    onFocus={() => setIsOpen(true)}
                    placeholder={placeholder}
                    ref={inputElementRef}
                    role="combobox"
                    tabIndex={tabIndex}
                    type="text"
                />
            );
        } else {
            bodyLabelledBy = triggerId;
            trigger = (
                <button
                    aria-controls={bodyId}
                    aria-expanded={isOpen}
                    aria-haspopup={popupRole}
                    className="uktdropdown-trigger"
                    disabled={disabled}
                    id={triggerId}
                    role={isMenubarItem ? 'menuitem' : undefined}
                    tabIndex={menubarTabIndex ?? 0}
                    type="button"
                >
                    {trigger}
                </button>
            );
        }
    } else {
        // For a consumer-provided trigger, add ARIA props (letting the consumer
        // override by specifying their own). A custom trigger can be any
        // element, so props.disabled is conveyed as aria-disabled rather than
        // the native attribute — the open paths enforce it either way.
        const triggerProps = trigger.props as Record<string, unknown>;
        // point the body at whatever id the trigger ends up with, so a
        // consumer-set one is honored rather than overwritten
        const resolvedTriggerId = (triggerProps.id as string | undefined) ?? triggerId;
        const isTextInputTrigger = isTextInputElement(trigger);
        if (!isSearchable && !isTextInputTrigger) {
            bodyLabelledBy = resolvedTriggerId;
        }
        // role="combobox" & aria-autocomplete="list" belong on the text input,
        // but only when the trigger is an actual text input (not valid on
        // textareas or non-input wrappers)
        const isCombobox =
            isSearchable && isTextInputTrigger && trigger.type !== 'textarea';
        const triggerRole =
            triggerProps.role ??
            (isCombobox ? 'combobox' : isMenubarItem ? 'menuitem' : undefined);
        // aria-expanded isn’t supported on textbox either, so a text input
        // only gets one once a role makes it something else
        const canExpand = !isTextInputTrigger || triggerRole != null;
        trigger = cloneElement(trigger as ReactElement<Record<string, unknown>>, {
            'aria-autocomplete':
                triggerProps['aria-autocomplete'] ?? (isCombobox ? 'list' : undefined),
            'aria-controls': triggerProps['aria-controls'] ?? bodyId,
            'aria-disabled': triggerProps['aria-disabled'] ?? (disabled || undefined),
            'aria-expanded':
                triggerProps['aria-expanded'] ?? (canExpand ? isOpen : undefined),
            'aria-haspopup': triggerProps['aria-haspopup'] ?? popupRole,
            id: resolvedTriggerId,
            role: triggerRole,
            tabIndex: triggerProps.tabIndex ?? menubarTabIndex,
        });
    }

    if (label != null) {
        bodyLabelledBy = labelId;
        trigger = (
            // the click handler only cancels the label’s own activation
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
            <label
                className="uktdropdown-label"
                onClick={handleLabelClick}
                role={isMenubarMember ? 'none' : undefined}
            >
                <div
                    className="uktdropdown-label-text"
                    id={labelId}
                    role={isMenubarMember ? 'none' : undefined}
                >
                    {label}
                </div>
                {trigger}
            </label>
        );
    }

    return (
        <Fragment>
            <style href="@acusti/dropdown/Dropdown" precedence="medium">
                {styles}
            </style>
            <div
                className={clsx('uktdropdown', className, {
                    'is-disabled': disabled,
                    'is-open': isOpen,
                    'is-searchable': isSearchable,
                })}
                onClick={onClick}
                role={isMenubarMember ? 'none' : undefined}
                onChange={handleChange}
                onMouseDown={handleMouseDown}
                onPointerDownCapture={handlePointerDown}
                onMouseEnter={handleDropdownMouseEnter}
                onMouseLeave={handleDropdownMouseLeave}
                onMouseMove={handleMouseMove}
                onMouseOut={handleMouseOut}
                onMouseOver={handleMouseOver}
                onMouseUp={handleMouseUp}
                ref={handleRef}
                style={styleFromProps}
            >
                {trigger}
                {isOpen ? (
                    <div
                        aria-labelledby={bodyLabelledBy}
                        className={clsx('uktdropdown-body', {
                            'has-items': hasItems,
                        })}
                        id={bodyId}
                        onSubmit={handleBodySubmit}
                        popover="manual"
                        ref={handleBodyRef}
                        role={popupRole}
                    >
                        <div className="uktdropdown-content">
                            <DropdownContext.Provider
                                value={hasItems ? dropdownContextValue : null}
                            >
                                {body}
                            </DropdownContext.Provider>
                        </div>
                    </div>
                ) : null}
            </div>
        </Fragment>
    );
}

const INERT_SUBMENU_PROPS = [
    'allowCreate',
    'allowEmpty',
    'isOpenOnMount',
    'isSearchable',
    'keepOpenOnSubmit',
    'name',
    'onClick',
    'onMouseDown',
    'onMouseUp',
    'openOnHover',
    'placeholder',
    'tabIndex',
    'value',
] as const;

// The nested (submenu) rendering of Dropdown: a parent item that discloses a
// child menu. It renders the data-ukt-submenu protocol and registers with the
// root dropdown, whose engine handles all interaction.
function SubmenuDropdown(props: Props & { parentDropdown: DropdownContextValue }) {
    const {
        children,
        className,
        disabled,
        itemAs,
        label,
        onActiveItem,
        onClose,
        onOpen,
        onSubmitItem,
        parentDropdown,
        style,
    } = props;

    // The parent item is an <li> inside a list container (<ul>, <ol>, <menu>)
    // and a <div> anywhere else, so once mounted it’s valid HTML in either
    // kind of body. Which container it’s in isn’t knowable until the element
    // is in the DOM, so it mounts as the <li> the docs recommend and, when the
    // container turns out not to be a list, switches before paint. The switch
    // remounts the item’s subtree, and the body unmounts on close, so every
    // open of such a body pays for it (nothing stable identifies this item
    // across remounts: useId is a fresh counter outside hydration);
    // props.itemAs names the element up front and skips the check entirely.
    const [detectedElement, setDetectedElement] = useState<'div' | 'li'>('li');
    const ItemElement = itemAs ?? detectedElement;

    // Registration rides the ref rather than an effect so it follows the
    // element itself: switching ItemElement remounts the item, and the ref’s
    // cleanup unregisters the old element as the new one registers. The
    // container check lives here too, ahead of registering, so an <li> about
    // to be replaced is never registered or annotated. (A state update in a
    // ref callback flushes before paint, like one in a layout effect.)
    const handleItemRef = (element: HTMLElement | null) => {
        if (!element) return;
        const container = element.parentElement;
        if (
            !itemAs &&
            detectedElement === 'li' &&
            container &&
            !container.matches(LIST_CONTAINER_SELECTOR)
        ) {
            setDetectedElement('div');
            return;
        }
        return parentDropdown.registerSubmenu({
            element,
            onActiveItem,
            onClose,
            onOpen,
            onSubmitItem,
        });
    };

    const inertProps = INERT_SUBMENU_PROPS.filter(
        (propName) => props[propName] !== undefined,
    );
    useWarnOnce(
        inertProps.length
            ? `${inertProps.join(', ')} only apply to a top-level Dropdown and are ignored on a nested (submenu) Dropdown.`
            : null,
    );

    const childrenCount = Children.count(children);
    let labelContent: ReactNode = label;
    let body: ReactNode = children;
    if (childrenCount > 1) {
        labelContent = (children as ChildrenTuple)[0];
        body = (children as ChildrenTuple)[1];
    }

    // popover="manual" renders the submenu in the top layer (see the
    // [data-ukt-submenu] CSS and handleToggleSubmenu), escaping the body’s
    // containing block so its anchor placement is correct across browsers. The
    // root dropdown’s engine calls showPopover/hidePopover as the item toggles.
    const submenu = isValidElement(body) ? (
        cloneElement(body as ReactElement<Record<string, unknown>>, {
            'data-ukt-submenu': '',
            popover: 'manual',
        })
    ) : (
        <div data-ukt-submenu="" popover="manual">
            {body}
        </div>
    );

    return (
        <ItemElement
            aria-disabled={disabled || undefined}
            className={className}
            data-ukt-item=""
            ref={handleItemRef}
            style={style}
        >
            {labelContent}
            {submenu}
        </ItemElement>
    );
}

export { default as Menubar, type MenubarProps } from './Menubar.js';
