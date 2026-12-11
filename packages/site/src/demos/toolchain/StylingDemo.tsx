// How ?sheet imports and RuntimeStyle reach document.head: one sheet is
// rendered on the server and adopted from the HTML, one waits until its
// component mounts on the client (then deduplicates across instances), and
// live edits go through RuntimeStyle. A MutationObserver shows document.head
// updating as you interact.
import InputText from '@acusti/input-text';
import { RuntimeStyle, Style, type StyleSheet } from '@acusti/styling';
import { Suspense, useDeferredValue, useId, useState, useSyncExternalStore } from 'react';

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

type HeadStyle = {
    css: string;
    href: string;
    precedence: string;
};

type SheetProvenance = 'adopted' | 'fetched' | 'inlined';

let cachedSignature = '';
let cachedStyles: ReadonlyArray<HeadStyle> = [];

export default function StylingDemo() {
    const id = useId();
    // checked before any child <Style> renders: true on a direct load of this
    // page (whose SSR HTML already carries sheet-demo.css), false after a
    // client navigation from another page that never rendered it
    const [wasDemoInHTML] = useState(() => getHasStyleInHead(sheetDemo.href));
    const [override, setOverride] = useState('');
    const deferredOverride = useDeferredValue(override.trim());
    const activeEditHref = deferredOverride === '' ? null : getEditHref(deferredOverride);
    const [lazyCount, setLazyCount] = useState(0);
    const headStyles = useHeadStyles();

    const demoProvenance = getSheetProvenance(sheetDemo, wasDemoInHTML);
    const lazyInHeadCount =
        headStyles == null
            ? 0
            : headStyles.filter((style) => getHrefs(style.href).includes(lazySheet.href))
                  .length;
    const isLazyInHead = lazyInHeadCount > 0;
    const lazyTiming = getFetchTiming(lazySheet);

    return (
        <DemoFrame
            lede="One sheet is already in this page’s HTML, one waits until you mount its component, and edits render through RuntimeStyle. Watch document.head as you interact."
            title="How sheets reach <head>"
        >
            <Style sheet={toolchainSheet} />
            <div className="demo-cells toolchain-code-cells">
                <div className="demo-cell">
                    <h4 className="playground-label">Initial sheet</h4>
                    <Suspense fallback={<p className="demo-body">Loading sheet…</p>}>
                        <AdoptedCard
                            editCSS={deferredOverride}
                            editHref={activeEditHref}
                        />
                    </Suspense>
                    <div className="toolchain-meta">
                        <span>
                            {headStyles == null
                                ? sheetDemo.href
                                : demoProvenance === 'inlined'
                                  ? 'Inlined in dev (stripped in production)'
                                  : demoProvenance === 'adopted'
                                    ? 'Adopted from HTML · 0 fetches'
                                    : formatFetchedMeta(
                                          'Fetched on navigation',
                                          getFetchTiming(sheetDemo),
                                      )}
                        </span>
                        {headStyles == null || sheetDemo.url == null ? null : (
                            <a href={sheetDemo.url}>{getFileName(sheetDemo.url)}</a>
                        )}
                    </div>
                    <p className="toolchain-note">
                        {headStyles == null || demoProvenance === 'adopted'
                            ? 'Rendered on the server into this page’s HTML, so <Style> adopted it on load with zero network requests.'
                            : demoProvenance === 'inlined'
                              ? 'In dev, ?sheet imports stay inline for HMR. In production, stripClientCSS removes the CSS text from client JavaScript.'
                              : 'You arrived from another page whose HTML didn’t include this sheet, so <Style> fetched it once. Reload directly to see it adopted from HTML.'}
                    </p>
                    <div className="toolchain-edit">
                        <div className="toolchain-edit-header">
                            <label
                                className="demo-field-label"
                                htmlFor={`${id}-override`}
                            >
                                Override with RuntimeStyle
                            </label>
                            <p className="toolchain-edit-hint">
                                Dynamic CSS built in JavaScript. Each edit hoists a new{' '}
                                <code>&lt;style&gt;</code> into <code>&lt;head&gt;</code>{' '}
                                under its own <code>href</code>, leaving earlier ones
                                behind.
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
                        />
                        <div className="toolchain-edit-presets">
                            <span className="toolchain-edit-presets-label">Try:</span>
                            {OVERRIDE_PRESETS.map((preset) => (
                                <button
                                    aria-pressed={override.trim() === preset.css}
                                    className="demo-option"
                                    key={preset.label}
                                    onClick={() => setOverride(preset.css)}
                                    type="button"
                                >
                                    {preset.label}
                                </button>
                            ))}
                            {override === '' ? null : (
                                <button
                                    className="demo-option"
                                    onClick={() => setOverride('')}
                                    type="button"
                                >
                                    Reset
                                </button>
                            )}
                        </div>
                    </div>
                </div>
                <div className="demo-cell">
                    <h4 className="playground-label">Fetched on demand</h4>
                    <div className="toolchain-stage">
                        {lazyCount === 0 ? (
                            <p className="toolchain-placeholder">
                                Not mounted yet. Its sheet isn’t in this page’s HTML or
                                its JavaScript.
                            </p>
                        ) : (
                            <Suspense
                                fallback={<p className="demo-body">Fetching sheet…</p>}
                            >
                                <div className="toolchain-stamps" data-sheet-lazy>
                                    {Array.from({ length: lazyCount }, (_, index) => (
                                        <LazyStamp index={index + 1} key={index + 1} />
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
                            type="button"
                        >
                            {lazyCount === 0 ? 'Mount component' : 'Mount another'}
                        </button>
                        {lazyCount === 0 ? null : (
                            <button
                                className="demo-option"
                                onClick={() => setLazyCount(0)}
                                type="button"
                            >
                                Unmount all
                            </button>
                        )}
                    </div>
                    <div className="toolchain-meta">
                        <span>
                            {headStyles == null
                                ? '0 mounted'
                                : formatLazySummary({
                                      isInlined: lazySheet.css != null,
                                      isLazyInHead,
                                      lazyCount,
                                      lazyStyleCount: lazyInHeadCount,
                                      timing: lazyTiming,
                                  })}
                        </span>
                        {headStyles == null || lazySheet.url == null ? null : (
                            <a href={lazySheet.url}>{getFileName(lazySheet.url)}</a>
                        )}
                    </div>
                    <p className="toolchain-note">
                        {lazyCount > 0
                            ? lazyCount === 1
                                ? 'Mount another copy: React deduplicates by href, so <head> still holds one <style> and no second fetch fires.'
                                : `${lazyCount} components share the same <Style> href — one <style> in <head>, zero extra fetches.`
                            : isLazyInHead
                              ? 'React keeps a hoisted <style> in <head> after unmount, so mounting again needs no new fetch.'
                              : 'Mounting renders <Style sheet={lazySheet} /> for the first time, which suspends, fetches the .css file, and hoists one <style> into <head>.'}
                    </p>
                </div>
            </div>
            <HeadInspector
                activeEditHref={activeEditHref}
                demoProvenance={demoProvenance}
                styles={headStyles}
            />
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
    const scopedCSS =
        editHref == null
            ? null
            : `${SCOPE}[data-sheet-demo-edit="${editHref}"] { ${editCSS.replaceAll(SCOPE, '').trim()} }`;
    return (
        <div
            className="toolchain-preview"
            data-sheet-demo
            data-sheet-demo-edit={editHref ?? undefined}
        >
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
        </div>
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
    demoProvenance,
    styles,
}: {
    activeEditHref: null | string;
    demoProvenance: SheetProvenance;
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
        <div className="demo-cells">
            <div className="demo-cell">
                <div className="toolchain-head-bar">
                    <div className="toolchain-head-heading">
                        <h4 className="playground-label">Live in document.head</h4>
                        <p className="toolchain-edit-hint">
                            Each row is a live <code>&lt;style data-href&gt;</code>{' '}
                            element in <code>&lt;head&gt;</code>, in DOM order.
                        </p>
                    </div>
                    {styles == null ? null : (
                        <div className="demo-options">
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
                    <ol className="toolchain-head-list">
                        {visible.map((style, index) => {
                            const key = `${style.precedence}:${style.href}`;
                            const isExpanded = expandedKeys.has(key);
                            const badge = getStyleBadge({
                                activeEditHref,
                                demoProvenance,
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
                                            <span>
                                                {formatBytes(getByteLength(style.css))}
                                            </span>
                                            {assetURL == null ? null : (
                                                <a href={assetURL}>
                                                    {getFileName(assetURL)}
                                                </a>
                                            )}
                                            <button
                                                aria-expanded={isExpanded}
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

function formatFetchedMeta(label: string, timing: null | string) {
    return timing == null ? label : `${label} (${timing})`;
}

function formatLazySummary({
    isInlined,
    isLazyInHead,
    lazyCount,
    lazyStyleCount,
    timing,
}: {
    isInlined: boolean;
    isLazyInHead: boolean;
    lazyCount: number;
    lazyStyleCount: number;
    timing: null | string;
}) {
    const base = `${lazyCount} mounted · ${lazyStyleCount} <style> in <head>`;
    if (!isLazyInHead) return isInlined ? base : `${base} · not fetched yet`;
    if (isInlined) return `${base} · inlined in dev`;
    return `${base} · ${formatFetchedMeta('fetched once', timing)}`;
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

function getByteLength(text: string) {
    return new TextEncoder().encode(text).length;
}

/** an href for an edit, new for every change, since React never updates a style’s text */
function getEditHref(css: string) {
    let hash = 5381;
    for (let index = 0; index < css.length; index++) {
        hash = (hash * 33) ^ css.charCodeAt(index);
    }
    return `${EDIT_PREFIX}${(hash >>> 0).toString(36)}`;
}

function getFetchEntry(sheet: StyleSheet): null | PerformanceResourceTiming {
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
        const entries = performance.getEntriesByName(fullURL);
        const last = entries.at(-1);
        return last == null ? null : (last as PerformanceResourceTiming);
    } catch {
        return null;
    }
}

function getFetchTiming(sheet: StyleSheet): null | string {
    const entry = getFetchEntry(sheet);
    if (entry == null) return null;
    const parts: Array<string> = [];
    if (entry.encodedBodySize > 0) parts.push(formatBytes(entry.encodedBodySize));
    if (entry.duration > 0) parts.push(`${Math.round(entry.duration)}\u00A0ms`);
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

function getSheetProvenance(
    sheet: StyleSheet,
    wasInHTMLAtMount: boolean,
): SheetProvenance {
    if (sheet.css != null) return 'inlined';
    if (getFetchEntry(sheet) != null) return 'fetched';
    return wasInHTMLAtMount ? 'adopted' : 'fetched';
}

function getStyleBadge({
    activeEditHref,
    demoProvenance,
    style,
}: {
    activeEditHref: null | string;
    demoProvenance: SheetProvenance;
    style: HeadStyle;
}): null | { label: string; tone: '' | 'adopted' | 'fetched' | 'runtime' } {
    const hrefs = getHrefs(style.href);
    if (hrefs.includes(sheetDemo.href)) {
        if (demoProvenance === 'inlined') return { label: 'inlined (dev)', tone: '' };
        if (demoProvenance === 'adopted') {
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
    cachedStyles = [...elements].map((element) => ({
        css: (element.textContent ?? '').trimEnd(),
        href: element.dataset.href ?? '',
        precedence: element.dataset.precedence ?? '',
    }));
    return cachedStyles;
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
