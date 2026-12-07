// A ?sheet from three sides: the file as written, what the prerendered page
// holds (its text, in a <style> in the HTML) and what the client gets (an
// href and a URL, none of the text). Editing it renders the edit through
// RuntimeStyle, whose text does ship in JavaScript.
import InputText from '@acusti/input-text';
import { RuntimeStyle, Style, type StyleSheet } from '@acusti/styling';
import {
    Suspense,
    type SubmitEvent,
    use,
    useDeferredValue,
    useId,
    useRef,
    useState,
} from 'react';

import Highlighted, { type Segment } from '../../Highlighted.js';
import DemoFrame from '../DemoFrame.js';
import { getClientImport, getStyleTag, PRECEDENCE } from './sheetCode.js';
import { SITE_BUILD_ID } from './SiteBuild.js';
import sheetDemo from './sheet-demo.css?sheet';
import { formatKB, type SiteStats, useSiteStats } from './stats.js';
import toolchainSheet from './toolchain.css?sheet';

const SCOPE = '[data-sheet-demo]';

type Search =
    | { results: ReadonlyArray<SearchResult>; status: 'done' }
    | { status: 'failed' }
    | { status: 'searching' };

type SearchResult = { bytes: number; found: boolean; url: string };

export default function StylingDemo() {
    return (
        <DemoFrame
            lede="One sheet, imported with ?sheet and rendered with <Style>. Its text is in this page’s HTML, and not in its JavaScript."
            title="Where a sheet’s CSS goes"
        >
            <Style sheet={toolchainSheet} />
            <Style precedence={PRECEDENCE} sheet={sheetDemo} />
            <Suspense fallback={<p className="demo-body">Reading the build…</p>}>
                <SheetViews />
            </Suspense>
            <p className="demo-link">
                The same, for every sheet on the site, is in{' '}
                <a href={`/#${SITE_BUILD_ID}`}>how this site is built</a>.
            </p>
        </DemoFrame>
    );
}

const requests = new Map<string, Promise<string>>();

function ClientCell({
    id,
    sheetStats,
    stats,
}: {
    id: string;
    sheetStats: SiteStats['css']['sheets'][number] | undefined;
    stats: null | SiteStats;
}) {
    if (stats == null || sheetStats == null) {
        return (
            <CodeCell
                code="// a production build imports { href, url } here: run bun run build"
                id={id}
                isWrapped
                label="In the client’s JavaScript"
            />
        );
    }
    return (
        <CodeCell
            code={getClientImport(sheetDemo.href, sheetStats.url)}
            id={id}
            isWrapped
            label="In the client’s JavaScript"
            note={
                sheetStats.inJavaScript
                    ? 'The build found this sheet’s text in the JavaScript.'
                    : 'This object is all the JavaScript gets: the sheet’s text isn’t in it (search it below). Open this page directly and the CSS is already in its HTML; arrive from another page on the site, and the browser fetches it from that url.'
            }
            segments={stats.css.highlighted[sheetDemo.href]?.client}
        />
    );
}

function CodeCell({
    code,
    id,
    isWrapped = false,
    label,
    note,
    segments,
}: {
    code: string;
    id: string;
    /** wraps long lines, for the minified CSS and the one-line import */
    isWrapped?: boolean;
    label: string;
    note?: string;
    /** the code as the build highlighted it, if the build saw this text */
    segments?: ReadonlyArray<Segment>;
}) {
    // the build highlights the text it printed: anything else shows plain
    const isCurrent = segments?.map(([text]) => text).join('') === code;
    return (
        <div className="demo-cell">
            <h4 className="playground-label" id={id}>
                {label}
            </h4>
            <Highlighted
                aria-labelledby={id}
                className={`demo-code demo-code-ink toolchain-code${isWrapped ? ' toolchain-code-wrap' : ''}`}
                segments={isCurrent ? segments! : [[code, '']]}
            />
            {note == null ? null : <p className="toolchain-note">{note}</p>}
        </div>
    );
}

function fetchText(url: string) {
    let request = requests.get(url);
    if (request == null) {
        request = fetch(url)
            .then((response) => (response.ok ? response.text() : ''))
            // the .css file ends in a line break the inlined text doesn’t have
            .then((text) => text.trimEnd())
            .catch(() => '');
        requests.set(url, request);
    }
    return request;
}

/** an href for an edit, new for every change, since React never updates a style’s text */
function getEditHref(css: string) {
    let hash = 5381;
    for (let index = 0; index < css.length; index++) {
        hash = (hash * 33) ^ css.charCodeAt(index);
    }
    return `sheet-demo-edit-${(hash >>> 0).toString(36)}`;
}

/** the card, styled by the sheet or by the latest edit of it */
function Preview({ edited }: { edited: null | string }) {
    // deferred, so typing quickly adds fewer sheets
    const deferred = useDeferredValue(edited);
    const card = (
        <div className="card">
            <div className="card-art">
                <div className="card-circle" />
            </div>
            <p className="card-title">Sheet</p>
        </div>
    );
    if (deferred == null) {
        return (
            <div className="toolchain-preview" data-sheet-demo>
                {card}
            </div>
        );
    }
    // the sheet’s [data-sheet-demo] selectors are rewritten to this edit’s
    // href alone: an earlier edit’s sheet, which React keeps in the head,
    // matches nothing once the card moves on. (A rule written without that
    // prefix applies to the whole page, as it would in the sheet itself.)
    const href = getEditHref(deferred);
    return (
        <div className="toolchain-preview" data-sheet-demo-edit={href}>
            <RuntimeStyle href={href} precedence={PRECEDENCE}>
                {deferred.replaceAll(SCOPE, `[data-sheet-demo-edit="${href}"]`)}
            </RuntimeStyle>
            {card}
        </div>
    );
}

function SheetViews() {
    const id = useId();
    const stats = useSiteStats();
    const css = useSheetText(sheetDemo);
    const sheetStats = stats?.css.sheets.find((sheet) => sheet.href === sheetDemo.href);
    const source = stats?.css.sources[sheetDemo.href] ?? css;
    const highlighted = stats?.css.highlighted[sheetDemo.href];
    const [edited, setEdited] = useState<null | string>(null);

    return (
        <>
            <div className="demo-cells toolchain-code-cells">
                <CodeCell
                    code={source}
                    id={`${id}-source`}
                    label={`${sheetDemo.href}, as written`}
                    segments={highlighted?.source}
                />
                <CodeCell
                    code={getStyleTag(sheetDemo.href, css)}
                    id={`${id}-html`}
                    isWrapped
                    label="In the prerendered HTML"
                    segments={highlighted?.html}
                />
                <ClientCell id={`${id}-client`} sheetStats={sheetStats} stats={stats} />
            </div>
            {stats == null ? null : (
                <JavaScriptSearch files={stats.javaScript.files} initialQuery={css} />
            )}
            <div className="demo-cells toolchain-code-cells">
                {/* first, so that it stays near the field on a narrow screen */}
                <div className="demo-cell">
                    <h4 className="playground-label">The card</h4>
                    <Preview edited={edited} />
                </div>
                <div className="demo-cell">
                    <div className="demo-field">
                        <label className="demo-field-label" htmlFor={`${id}-edit`}>
                            Edit the sheet
                        </label>
                        {/* onChangeValue keeps initialValue in step, so going
                            back to the sheet puts its source back in the field */}
                        <InputText
                            id={`${id}-edit`}
                            initialValue={edited ?? source}
                            maxHeight="24rem"
                            maxLength={4000}
                            multiLine
                            onChangeValue={setEdited}
                        />
                    </div>
                    <p className="toolchain-note">
                        {edited == null ? (
                            <>
                                The card is styled by the <code>?sheet</code>. Edit it,
                                and your edit renders through <code>RuntimeStyle</code>{' '}
                                instead.
                            </>
                        ) : (
                            <>
                                Your edit renders through{' '}
                                <code>
                                    {'<RuntimeStyle href="'}
                                    {getEditHref(edited)}
                                    {'">'}
                                </code>
                                : CSS built at runtime is a string in JavaScript, which is
                                where the <code>?sheet</code> never puts its text. React
                                never removes a hoisted style, so each edit adds one
                                scoped to its own href, and only the latest matches the
                                card.{' '}
                                <button
                                    className="demo-option"
                                    onClick={() => setEdited(null)}
                                    type="button"
                                >
                                    Back to the sheet
                                </button>
                            </>
                        )}
                    </p>
                </div>
            </div>
        </>
    );
}

/**
 * Searches every JavaScript file the client can load for some text: the
 * sheet’s, to start with. Each file it searched links to itself, so a
 * visitor can open it and look.
 */
function JavaScriptSearch({
    files,
    initialQuery,
}: {
    files: SiteStats['javaScript']['files'];
    initialQuery: string;
}) {
    const id = useId();
    const [query, setQuery] = useState(initialQuery);
    const [search, setSearch] = useState<null | Search>(null);
    // the latest search: an edit to the field or another search supersedes
    // one still fetching, whose result then answers nothing on screen
    const searchIdRef = useRef(0);
    const totalBytes = files.reduce((total, file) => total + file.bytes, 0);

    const handleSearch = async (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (query === '') return;
        searchIdRef.current += 1;
        const searchId = searchIdRef.current;
        setSearch({ status: 'searching' });
        try {
            const results = await Promise.all(
                files.map(async (file) => {
                    const response = await fetch(file.url);
                    if (!response.ok) throw new Error(`${response.status} ${file.url}`);
                    const text = await response.text();
                    return { ...file, found: text.includes(query) };
                }),
            );
            if (searchId === searchIdRef.current) setSearch({ results, status: 'done' });
        } catch {
            if (searchId === searchIdRef.current) setSearch({ status: 'failed' });
        }
    };

    const found = search?.status === 'done' ? search.results.filter((r) => r.found) : [];
    return (
        <div className="demo-cells">
            <form className="demo-cell toolchain-search" onSubmit={handleSearch}>
                <div className="demo-field">
                    <label className="demo-field-label" htmlFor={`${id}-query`}>
                        Search the client’s JavaScript for
                    </label>
                    <InputText
                        id={`${id}-query`}
                        initialValue={query}
                        maxHeight="8rem"
                        maxLength={4000}
                        multiLine
                        onChangeValue={(value) => {
                            setQuery(value);
                            // a result answers the text it searched for
                            searchIdRef.current += 1;
                            setSearch(null);
                        }}
                    />
                </div>
                <div className="toolchain-search-actions">
                    <button
                        className="playground-button"
                        disabled={query === '' || search?.status === 'searching'}
                        type="submit"
                    >
                        Search {files.length} files
                    </button>
                    <p className="toolchain-search-status" role="status">
                        {search == null
                            ? null
                            : search.status === 'searching'
                              ? 'Searching…'
                              : search.status === 'failed'
                                ? 'A file couldn’t be fetched. Check your connection and try again.'
                                : found.length === 0
                                  ? `Not in any of the ${files.length} files (${formatKB(totalBytes)}).`
                                  : `Found in ${found.length} of the ${files.length} files.`}
                    </p>
                </div>
                <ul className="toolchain-search-files">
                    {files.map((file) => {
                        const result =
                            search?.status === 'done'
                                ? search.results.find((r) => r.url === file.url)
                                : undefined;
                        return (
                            <li key={file.url}>
                                <a href={file.url}>{file.url.split('/').at(-1)}</a>
                                <span className="toolchain-search-size">
                                    {formatKB(file.bytes)}
                                </span>
                                <span className="toolchain-search-result">
                                    {result == null
                                        ? null
                                        : result.found
                                          ? 'found'
                                          : 'not found'}
                                </span>
                            </li>
                        );
                    })}
                </ul>
            </form>
        </div>
    );
}

/**
 * the sheet’s text: in the sheet on the server and in dev. In the browser, it
 * reads the <style> the prerendered HTML holds for it, and fetches the sheet’s
 * URL only on a page whose HTML didn’t have it (one arrived at from another)
 */
function useSheetText(sheet: StyleSheet) {
    if (sheet.css != null) return sheet.css;
    const inlined = getInlinedText(sheet.href);
    if (inlined != null) return inlined;
    return use(fetchText(sheet.url));
}

/** the text of the <style> React hoisted for a sheet, if the document has one */
function getInlinedText(href: string) {
    if (typeof document === 'undefined') return null;
    for (const style of document.querySelectorAll<HTMLStyleElement>('style[data-href]')) {
        // the .css file <Style> inserts after a client-side navigation ends
        // in a line break the prerendered <style> doesn’t have
        if (style.dataset.href === href) return style.textContent.trimEnd();
    }
    return null;
}
