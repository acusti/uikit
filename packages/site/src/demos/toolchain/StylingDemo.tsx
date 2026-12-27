// How ?sheet imports and RuntimeStyle reach document.head: one sheet is
// rendered on the server and adopted from the HTML, one waits until its
// component mounts on the client (then deduplicates across instances), and
// live edits go through RuntimeStyle. A MutationObserver shows document.head
// updating as you interact.
import InputText, { type InputElement } from '@acusti/input-text';
import { RuntimeStyle, Style, StyleProvider, type StyleSheet } from '@acusti/sheets';
import {
    type SubmitEvent,
    Suspense,
    useId,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import { flushSync } from 'react-dom';

import DemoFrame from '../DemoFrame.js';
import { SITE_BUILD_ID } from '../ids.js';
import sheetDemo from './sheet-demo.css?sheet';
import lazySheet from './sheet-lazy.css?sheet';
import toolchainSheet from './toolchain.css?sheet';

const PRECEDENCE = 'sheet-demo';
const SCOPE = '[data-sheet-demo]';
const EDIT_PREFIX = 'sheet-demo-edit-';
const MAX_LAZY_INSTANCES = 4;

const OVERRIDE_PRESETS = [
    { css: '.card-circle { background: var(--magenta); }', label: 'Magenta circle' },
    { css: '.card { background: var(--yellow); }', label: 'Yellow card' },
    { css: '.card { border-style: dashed; }', label: 'Dashed border' },
] as const;

type DemoSheetState = 'adopted' | 'failed' | 'fetched' | 'fetching' | 'inlined' | 'ssr';

type HeadStyle = {
    bytes: number;
    css: string;
    href: string;
    precedence: string;
};

type LazySheetState = 'failed' | 'fetched' | 'fetching' | 'idle' | 'inlined' | 'ssr';

const textEncoder = new TextEncoder();
// remembered once per href across client-side navigations so revisiting this
// page doesn’t confuse a previously fetched sheet with one from the HTML
const initialHeadPresence = new Map<string, boolean>();
// remembered once per href because Style caches failed fetches and only calls
// onError on the first attempt
const failedStyleHrefs = new Set<string>();

let cachedSignature = '';
let cachedStyles: ReadonlyArray<HeadStyle> = [];

export default function StylingDemo() {
    const id = useId();
    const overrideRef = useRef<InputElement>(null);
    const mountButtonRef = useRef<HTMLButtonElement>(null);
    const [wasDemoInHTML] = useState(() => recordInitialHeadPresence(sheetDemo.href));
    const [failedHrefs, setFailedHrefs] = useState<ReadonlySet<string>>(
        () => new Set(failedStyleHrefs),
    );
    const [override, setOverride] = useState('');
    const [appliedOverride, setAppliedOverride] = useState('');
    const [lazyCount, setLazyCount] = useState(0);
    const headStyles = useHeadStyles();

    const normalizedDraft = normalizeOverrideCSS(override);
    const canApply = normalizedDraft !== appliedOverride;
    const activeEditHref = appliedOverride === '' ? null : getEditHref(appliedOverride);

    const isDemoInHead =
        headStyles != null &&
        headStyles.some((style) => getHrefs(style.href).includes(sheetDemo.href));
    const demoState: DemoSheetState =
        headStyles == null
            ? 'ssr'
            : sheetDemo.css == null
              ? failedHrefs.has(sheetDemo.href)
                  ? 'failed'
                  : isDemoInHead
                    ? wasDemoInHTML
                        ? 'adopted'
                        : 'fetched'
                    : 'fetching'
              : 'inlined';
    const demoTiming = demoState === 'fetched' ? getFetchTiming(sheetDemo) : null;

    const lazyInHeadCount =
        headStyles == null
            ? 0
            : headStyles.filter((style) => getHrefs(style.href).includes(lazySheet.href))
                  .length;
    const isLazyInHead = lazyInHeadCount > 0;
    const lazyState: LazySheetState =
        headStyles == null
            ? 'ssr'
            : lazySheet.css == null
              ? failedHrefs.has(lazySheet.href)
                  ? 'failed'
                  : isLazyInHead
                    ? 'fetched'
                    : lazyCount > 0
                      ? 'fetching'
                      : 'idle'
              : 'inlined';
    const lazyTiming = lazyState === 'fetched' ? getFetchTiming(lazySheet) : null;

    const handleStyleError = (
        _error: unknown,
        sheet: { readonly href: string; readonly url: string },
    ) => {
        failedStyleHrefs.add(sheet.href);
        setFailedHrefs((previous) => {
            if (previous.has(sheet.href)) return previous;
            const next = new Set(previous);
            next.add(sheet.href);
            return next;
        });
    };

    const handleApplyOverride = (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        setAppliedOverride(normalizedDraft);
        if (normalizedDraft === '') setOverride('');
    };

    const handlePresetClick = (css: string) => {
        const normalized = normalizeOverrideCSS(css);
        if (appliedOverride === normalized) {
            setOverride('');
            setAppliedOverride('');
            return;
        }
        setOverride(css);
        setAppliedOverride(normalized);
    };

    const handleReset = () => {
        setOverride('');
        setAppliedOverride('');
        overrideRef.current?.focus();
    };

    const handleUnmountAll = () => {
        // flush so Mount component is no longer disabled (at MAX_LAZY_INSTANCES) before focusing it
        flushSync(() => setLazyCount(0));
        mountButtonRef.current?.focus();
    };

    return (
        <DemoFrame
            lede="One sheet is already in this page’s HTML, one waits until you mount its component, and edits render through RuntimeStyle. Watch document.head as you interact."
            title="How sheets reach <head>"
        >
            <Style sheet={toolchainSheet} />
            <StyleProvider onError={handleStyleError}>
                <div className="demo-cells toolchain-code-cells">
                    <div className="demo-cell">
                        <h4 className="playground-label">Initial sheet</h4>
                        <div
                            className="toolchain-preview"
                            data-sheet-demo
                            data-sheet-demo-edit={activeEditHref ?? undefined}
                        >
                            <Suspense
                                fallback={<p className="demo-body">Loading sheet…</p>}
                            >
                                <AdoptedCard
                                    editCSS={appliedOverride}
                                    editHref={activeEditHref}
                                />
                            </Suspense>
                        </div>
                        <div className="toolchain-meta">
                            <span>
                                {formatDemoMeta({
                                    demoState,
                                    demoTiming,
                                    href: sheetDemo.href,
                                })}
                            </span>
                            {headStyles == null || sheetDemo.url == null ? null : (
                                <a href={sheetDemo.url}>{getFileName(sheetDemo.url)}</a>
                            )}
                        </div>
                        <p className="toolchain-note">{formatDemoNote(demoState)}</p>
                        <form className="toolchain-edit" onSubmit={handleApplyOverride}>
                            <div className="toolchain-edit-header">
                                <label
                                    className="demo-field-label"
                                    htmlFor={`${id}-override`}
                                >
                                    Override with RuntimeStyle
                                </label>
                                <p className="toolchain-edit-hint">
                                    Dynamic CSS built in JavaScript. Each applied edit
                                    hoists a new <code>&lt;style&gt;</code> into{' '}
                                    <code>&lt;head&gt;</code> under its own{' '}
                                    <code>href</code>, leaving earlier ones behind. In an
                                    app, use a plain <code>&lt;style&gt;</code> for CSS
                                    that changes like this.
                                </p>
                            </div>
                            <InputText
                                id={`${id}-override`}
                                initialValue={override}
                                maxHeight="7rem"
                                maxLength={1000}
                                multiLine
                                onChangeValue={setOverride}
                                placeholder=".card-circle { background: var(--magenta); }"
                                ref={overrideRef}
                            />
                            <div className="toolchain-edit-actions">
                                <button
                                    className="demo-option"
                                    disabled={!canApply}
                                    type="submit"
                                >
                                    Apply
                                </button>
                                <button
                                    className="demo-option"
                                    disabled={override === '' && appliedOverride === ''}
                                    onClick={handleReset}
                                    type="button"
                                >
                                    Reset
                                </button>
                            </div>
                            <div
                                aria-label="Override presets"
                                className="toolchain-edit-presets"
                                role="group"
                            >
                                <span className="toolchain-edit-presets-label">Try:</span>
                                {OVERRIDE_PRESETS.map((preset) => (
                                    <button
                                        aria-pressed={
                                            appliedOverride ===
                                            normalizeOverrideCSS(preset.css)
                                        }
                                        className="demo-option"
                                        key={preset.label}
                                        onClick={() => handlePresetClick(preset.css)}
                                        type="button"
                                    >
                                        {preset.label}
                                    </button>
                                ))}
                            </div>
                        </form>
                    </div>
                    <div className="demo-cell">
                        <h4 className="playground-label">Fetched on demand</h4>
                        <div className="toolchain-stage">
                            {lazyCount === 0 ? (
                                <p className="toolchain-placeholder">
                                    {headStyles == null || lazySheet.css == null
                                        ? 'Not mounted yet. Its sheet isn’t in this page’s HTML or its JavaScript.'
                                        : 'Not mounted yet. In dev, ?sheet stays inline for HMR; in production, mounting fetches a separate .css file.'}
                                </p>
                            ) : (
                                <Suspense
                                    fallback={
                                        <p className="demo-body">Fetching sheet…</p>
                                    }
                                >
                                    <div className="toolchain-stamps" data-sheet-lazy>
                                        {Array.from({ length: lazyCount }, (_, index) => (
                                            <LazyStamp
                                                index={index + 1}
                                                key={index + 1}
                                            />
                                        ))}
                                    </div>
                                </Suspense>
                            )}
                        </div>
                        <div className="toolchain-controls">
                            <button
                                className="demo-option"
                                disabled={lazyCount >= MAX_LAZY_INSTANCES}
                                onClick={() =>
                                    setLazyCount((count) =>
                                        Math.min(count + 1, MAX_LAZY_INSTANCES),
                                    )
                                }
                                ref={mountButtonRef}
                                type="button"
                            >
                                {lazyCount === 0 ? 'Mount component' : 'Mount another'}
                            </button>
                            <button
                                className="demo-option"
                                disabled={lazyCount === 0}
                                onClick={handleUnmountAll}
                                type="button"
                            >
                                Unmount all
                            </button>
                        </div>
                        <div className="toolchain-meta">
                            <span>
                                {formatLazySummary({
                                    isLazyInHead,
                                    lazyCount,
                                    lazyState,
                                    lazyStyleCount: lazyInHeadCount,
                                    timing: lazyTiming,
                                })}
                            </span>
                            {headStyles == null || lazySheet.url == null ? null : (
                                <a href={lazySheet.url}>{getFileName(lazySheet.url)}</a>
                            )}
                        </div>
                        <p className="toolchain-note">
                            {formatLazyNote({
                                isLazyInHead,
                                lazyCount,
                                lazyState,
                            })}
                        </p>
                    </div>
                </div>
                <HeadInspector
                    activeEditHref={activeEditHref}
                    demoState={demoState}
                    styles={headStyles}
                />
            </StyleProvider>
            <p className="demo-link">
                The same, for every sheet on the site, is in{' '}
                <a href={`/#${SITE_BUILD_ID}`}>how this site is built</a>.
            </p>
        </DemoFrame>
    );
}

/** the card styled by sheet-demo.css, plus any active RuntimeStyle override */
function AdoptedCard({
    editCSS,
    editHref,
}: {
    editCSS: string;
    editHref: null | string;
}) {
    const scopedCSS = editHref == null ? null : formatScopedOverride(editCSS, editHref);
    return (
        <>
            <Style precedence={PRECEDENCE} sheet={sheetDemo} />
            {editHref == null || scopedCSS == null ? null : (
                <RuntimeStyle href={editHref} precedence={PRECEDENCE}>
                    {scopedCSS}
                </RuntimeStyle>
            )}
            <div className="card">
                <div className="card-art">
                    <div className="card-circle" />
                </div>
                <p className="card-title">Sheet</p>
            </div>
        </>
    );
}

/** a client-only component whose ?sheet isn’t rendered during SSR */
function LazyStamp({ index }: { index: number }) {
    return (
        <div className="stamp">
            <Style precedence={PRECEDENCE} sheet={lazySheet} />
            <div className="stamp-band">
                <span>#{index}</span>
                <span>lazy</span>
            </div>
            <p className="stamp-title">Sheet</p>
        </div>
    );
}

/** live view of the hoisted <style data-href> elements in document.head */
function HeadInspector({
    activeEditHref,
    demoState,
    styles,
}: {
    activeEditHref: null | string;
    demoState: DemoSheetState;
    styles: null | ReadonlyArray<HeadStyle>;
}) {
    const [scope, setScope] = useState<'demo' | 'page'>('demo');
    const [expandedKeys, setExpandedKeys] = useState<ReadonlySet<string>>(
        () => new Set(),
    );
    const demoStyles =
        styles == null ? [] : styles.filter((style) => style.precedence === PRECEDENCE);
    const visible = styles == null ? null : scope === 'demo' ? demoStyles : styles;

    const toggleExpanded = (key: string) => {
        setExpandedKeys((previous) => {
            const next = new Set(previous);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    };

    return (
        <div className="demo-cells toolchain-head">
            <div className="demo-cell">
                <div className="toolchain-head-bar">
                    <div className="toolchain-head-heading">
                        <h4 className="toolchain-head-title">Live in document.head</h4>
                        <p className="toolchain-edit-hint">
                            Each row is a live <code>&lt;style data-href&gt;</code>{' '}
                            element in <code>&lt;head&gt;</code>, in DOM order.
                        </p>
                    </div>
                    {styles == null ? null : (
                        <div
                            aria-label="Inspector scope"
                            className="demo-options"
                            role="group"
                        >
                            <button
                                aria-pressed={scope === 'demo'}
                                className="demo-option"
                                onClick={() => setScope('demo')}
                                type="button"
                            >
                                This demo ({demoStyles.length})
                            </button>
                            <button
                                aria-pressed={scope === 'page'}
                                className="demo-option"
                                onClick={() => setScope('page')}
                                type="button"
                            >
                                Whole page ({styles.length})
                            </button>
                        </div>
                    )}
                </div>
                {visible == null ? (
                    <p className="demo-body">
                        Inspecting <code>document.head</code>…
                    </p>
                ) : visible.length === 0 ? (
                    <p className="demo-body demo-empty">
                        No hoisted <code>&lt;style&gt;</code> tags yet.
                    </p>
                ) : (
                    <ol>
                        {visible.map((style, index) => {
                            const key = `${style.precedence}:${style.href}`;
                            const isExpanded = expandedKeys.has(key);
                            const badge = getStyleBadge({
                                activeEditHref,
                                demoState,
                                style,
                            });
                            const assetURL = getAssetURL(style.href);
                            const tag = formatStyleTag(style);
                            return (
                                <li className="toolchain-head-item" key={key}>
                                    <div className="toolchain-head-item-bar">
                                        <div className="toolchain-head-identity">
                                            <span className="toolchain-head-index">
                                                {index + 1}.
                                            </span>
                                            <span className="toolchain-head-href">
                                                {style.href}
                                            </span>
                                            {badge == null ? null : (
                                                <span
                                                    className={`toolchain-badge${badge.tone === '' ? '' : ` toolchain-badge-${badge.tone}`}`}
                                                >
                                                    {badge.label}
                                                </span>
                                            )}
                                        </div>
                                        <div className="toolchain-head-facts">
                                            {scope === 'page' ? (
                                                <span>
                                                    precedence=&quot;{style.precedence}
                                                    &quot;
                                                </span>
                                            ) : null}
                                            <span>{formatBytes(style.bytes)}</span>
                                            {assetURL == null ? null : (
                                                <a href={assetURL}>
                                                    {getFileName(assetURL)}
                                                </a>
                                            )}
                                            <button
                                                aria-expanded={isExpanded}
                                                aria-label={`${isExpanded ? 'Hide' : 'Show'} CSS for ${style.href}`}
                                                className="demo-option"
                                                onClick={() => toggleExpanded(key)}
                                                type="button"
                                            >
                                                {isExpanded ? 'Hide CSS' : 'Show CSS'}
                                            </button>
                                        </div>
                                    </div>
                                    {isExpanded ? (
                                        <pre
                                            aria-label={`CSS for ${style.href}`}
                                            className="demo-code demo-code-ink toolchain-head-code"
                                            tabIndex={0}
                                        >
                                            <code>{tag}</code>
                                        </pre>
                                    ) : null}
                                </li>
                            );
                        })}
                    </ol>
                )}
            </div>
        </div>
    );
}

/** formats a byte count in bytes, or kilobytes from 1000 B */
function formatBytes(bytes: number) {
    return bytes >= 1000 ? `${(bytes / 1000).toFixed(1)} KB` : `${bytes} B`;
}

function formatDemoMeta({
    demoState,
    demoTiming,
    href,
}: {
    demoState: DemoSheetState;
    demoTiming: null | string;
    href: string;
}) {
    if (demoState === 'ssr') return href;
    if (demoState === 'inlined') return 'Inlined in dev (stripped in production)';
    if (demoState === 'adopted') return 'Adopted from HTML · 0 fetches';
    if (demoState === 'fetching') return 'Fetching on navigation…';
    if (demoState === 'failed') return 'Fetch failed';
    return formatFetchedMeta('Fetched on navigation', demoTiming);
}

function formatDemoNote(demoState: DemoSheetState) {
    if (demoState === 'ssr' || demoState === 'adopted') {
        return 'Rendered on the server into this page’s HTML, so <Style> adopted it on load with zero network requests.';
    }
    if (demoState === 'inlined') {
        return 'In dev, ?sheet imports stay inline for HMR. In production, stripClientCSS removes the CSS text from client JavaScript.';
    }
    if (demoState === 'fetching') {
        return 'You arrived from another page whose HTML didn’t include this sheet, so <Style> is fetching its .css file now.';
    }
    if (demoState === 'failed') {
        return 'The .css file couldn’t be loaded, so the card renders unstyled and <Style> won’t retry on every render.';
    }
    return 'You arrived from another page whose HTML didn’t include this sheet, so <Style> fetched it once. Reload directly to see it adopted from HTML.';
}

function formatFetchedMeta(label: string, timing: null | string) {
    return timing == null ? label : `${label} (${timing})`;
}

function formatLazyNote({
    isLazyInHead,
    lazyCount,
    lazyState,
}: {
    isLazyInHead: boolean;
    lazyCount: number;
    lazyState: LazySheetState;
}) {
    if (lazyState === 'failed') {
        return 'The .css file couldn’t be loaded. <Style> renders nothing for a failed sheet and caches the failure so it won’t retry on every render.';
    }
    if (lazyState === 'fetching') {
        return 'Suspended while <Style sheet={lazySheet} /> fetches the .css file before hoisting one <style> into <head>.';
    }
    if (lazyCount > 0) {
        if (lazyState === 'inlined') {
            return lazyCount === 1
                ? 'Mount another copy: React deduplicates by href, so <head> still holds one <style>.'
                : `${lazyCount} components share the same <Style> href — still one <style> in <head>.`;
        }
        return lazyCount === 1
            ? 'Mount another copy: React deduplicates by href, so <head> still holds one <style> and no second fetch fires.'
            : `${lazyCount} components share the same <Style> href — one <style> in <head>, zero extra fetches.`;
    }
    if (isLazyInHead) {
        return lazyState === 'inlined'
            ? 'React keeps a hoisted <style> in <head> after unmount.'
            : 'React keeps a hoisted <style> in <head> after unmount, so mounting again needs no new fetch.';
    }
    if (lazyState === 'inlined') {
        return 'Mounting renders <Style sheet={lazySheet} /> for the first time, hoisting one <style> into <head> (in production, this fetches the stripped .css asset on demand).';
    }
    return 'Mounting renders <Style sheet={lazySheet} /> for the first time, which suspends, fetches the .css file, and hoists one <style> into <head>.';
}

function formatLazySummary({
    isLazyInHead,
    lazyCount,
    lazyState,
    lazyStyleCount,
    timing,
}: {
    isLazyInHead: boolean;
    lazyCount: number;
    lazyState: LazySheetState;
    lazyStyleCount: number;
    timing: null | string;
}) {
    if (lazyState === 'ssr') return '0 mounted';
    const base = `${lazyCount} mounted · ${lazyStyleCount} <style> in <head>`;
    if (lazyState === 'idle') return `${base} · not fetched yet`;
    if (lazyState === 'fetching') return `${base} · fetching…`;
    if (lazyState === 'failed') return `${base} · fetch failed`;
    if (lazyState === 'inlined') return isLazyInHead ? `${base} · inlined in dev` : base;
    return `${base} · ${formatFetchedMeta('fetched once', timing)}`;
}

function formatScopedOverride(normalizedCSS: string, editHref: string) {
    if (normalizedCSS === '') return null;
    return `${SCOPE}[data-sheet-demo-edit="${editHref}"] { ${normalizedCSS} }`;
}

function formatStyleTag(style: HeadStyle) {
    return `<style data-precedence="${style.precedence}" data-href="${style.href}">${style.css}</style>`;
}

function getAssetURL(hrefAttribute: string): null | string {
    const hrefs = getHrefs(hrefAttribute);
    if (hrefs.includes(sheetDemo.href)) return sheetDemo.url ?? null;
    if (hrefs.includes(lazySheet.href)) return lazySheet.url ?? null;
    return null;
}

/** an href for an edit, new for every change, since React never updates a style’s text */
function getEditHref(css: string) {
    let hash = 5381;
    for (let index = 0; index < css.length; index++) {
        hash = (hash * 33) ^ css.charCodeAt(index);
    }
    return `${EDIT_PREFIX}${(hash >>> 0).toString(36)}`;
}

function getFetchEntry(
    sheet: StyleSheet,
): null | { duration: number; encodedBodySize: number } {
    if (
        sheet.url == null ||
        typeof performance === 'undefined' ||
        typeof window === 'undefined' ||
        typeof performance.getEntriesByName !== 'function'
    ) {
        return null;
    }
    try {
        const fullURL = new URL(sheet.url, window.location.href).href;
        const entries = performance.getEntriesByName(fullURL, 'resource');
        const last = entries.at(-1);
        if (last == null) return null;
        const resource = last as Partial<PerformanceResourceTiming>;
        return {
            duration: typeof resource.duration === 'number' ? resource.duration : 0,
            encodedBodySize:
                typeof resource.encodedBodySize === 'number'
                    ? resource.encodedBodySize
                    : 0,
        };
    } catch {
        return null;
    }
}

function getFetchTiming(sheet: StyleSheet): null | string {
    const entry = getFetchEntry(sheet);
    if (entry == null) return null;
    const parts: Array<string> = [];
    if (entry.encodedBodySize > 0) parts.push(formatBytes(entry.encodedBodySize));
    if (entry.duration > 0) {
        const rounded = Math.round(entry.duration);
        parts.push(rounded < 1 ? '< 1\u00A0ms' : `${rounded}\u00A0ms`);
    }
    return parts.length === 0 ? null : parts.join(', ');
}

function getFileName(url: string) {
    return url.split('/').at(-1) ?? url;
}

function getHasStyleInHead(href: string) {
    if (typeof document === 'undefined') return false;
    for (const style of document.head.querySelectorAll<HTMLStyleElement>(
        'style[data-href]',
    )) {
        if (getHrefs(style.dataset.href ?? '').includes(href)) return true;
    }
    return false;
}

function getHrefs(value: string) {
    return value.trim().split(/\s+/).filter(Boolean);
}

function getStyleBadge({
    activeEditHref,
    demoState,
    style,
}: {
    activeEditHref: null | string;
    demoState: DemoSheetState;
    style: HeadStyle;
}): null | { label: string; tone: '' | 'adopted' | 'fetched' | 'runtime' } {
    const hrefs = getHrefs(style.href);
    if (hrefs.includes(sheetDemo.href)) {
        if (demoState === 'inlined') return { label: 'inlined (dev)', tone: '' };
        if (demoState === 'adopted') {
            return { label: 'adopted from HTML', tone: 'adopted' };
        }
        return { label: 'fetched on nav', tone: 'fetched' };
    }
    if (hrefs.includes(lazySheet.href)) {
        if (lazySheet.css != null) return { label: 'inlined (dev)', tone: '' };
        return { label: 'fetched on mount', tone: 'fetched' };
    }
    if (style.href.startsWith(EDIT_PREFIX)) {
        return style.href === activeEditHref
            ? { label: 'RuntimeStyle · active', tone: 'runtime' }
            : { label: 'RuntimeStyle · inactive (kept by React)', tone: '' };
    }
    return null;
}

function normalizeOverrideCSS(css: string) {
    const trimmed = css.trim();
    if (trimmed === '') return '';
    // bare [data-sheet-demo] with no selector or rule block would hoist an empty sheet
    if (trimmed.replaceAll(SCOPE, '').trim() === '') return '';
    return trimmed.replaceAll(SCOPE, '&');
}

function readHeadStyles(): ReadonlyArray<HeadStyle> {
    const elements = document.head.querySelectorAll<HTMLStyleElement>('style[data-href]');
    let signature = '';
    for (const element of elements) {
        const href = element.dataset.href ?? '';
        const precedence = element.dataset.precedence ?? '';
        const css = element.textContent ?? '';
        signature += `${precedence}\0${href}\0${css}\0`;
    }
    if (signature === cachedSignature) return cachedStyles;
    cachedSignature = signature;
    cachedStyles = [...elements].map((element) => {
        const css = (element.textContent ?? '').trimEnd();
        return {
            bytes: textEncoder.encode(css).length,
            css,
            href: element.dataset.href ?? '',
            precedence: element.dataset.precedence ?? '',
        };
    });
    return cachedStyles;
}

function recordInitialHeadPresence(href: string) {
    if (typeof document === 'undefined') return false;
    const recorded = initialHeadPresence.get(href);
    if (recorded != null) return recorded;
    const present = getHasStyleInHead(href);
    initialHeadPresence.set(href, present);
    return present;
}

function subscribeHeadStyles(onStoreChange: () => void) {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') {
        return () => undefined;
    }
    const observer = new MutationObserver(() => {
        onStoreChange();
    });
    observer.observe(document.head, {
        attributeFilter: ['data-href', 'data-precedence'],
        attributes: true,
        characterData: true,
        childList: true,
        subtree: true,
    });
    return () => observer.disconnect();
}

/** subscribes to hoisted <style data-href> elements in document.head */
function useHeadStyles(): null | ReadonlyArray<HeadStyle> {
    return useSyncExternalStore(subscribeHeadStyles, readHeadStyles, () => null);
}
