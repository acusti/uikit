// Extracts each package’s Quick Start and Key Props/Options/Exports from its
// README.md at build time, pre-highlighting code blocks with Lezer so the
// rendered Usage section needs no Markdown parser or highlighter on the client.
import { parser as cssParser } from '@lezer/css';
import { classHighlighter, highlightCode } from '@lezer/highlight';
import { parser as jsParser } from '@lezer/javascript';

const tsxParser = jsParser.configure({ dialect: 'jsx ts' });

const KEY_HEADING_RE = /^###\s+(Key\s+(?:Props|Options|Exports))\s*$/i;
const HEADING_RE = /^ {0,3}(#{1,6})\s+(.+?)\s*#*$/;
// CommonMark backtick fence: language is the first token of the info string
const FENCE_OPEN_RE = /^(`{3,})\s*([^\s`]*)(?:[^`]*)?$/;
const REF_DEF_SINGLE_RE = /^\[([^\]]+)\]:\s*(\S+)\s*$/;
const REF_DEF_LABEL_RE = /^\[([^\]]+)\]:\s*$/;
const KEY_NAME_RE = /^(?:\*\*`([^`]+)`\*\*|`([^`]+)`)\s*/;
const ABSOLUTE_URL_RE = /^(?:https?:|mailto:)/i;
const RAW_HTML_TAG_RE = /^<\/?[a-z][a-z0-9-]*(?:\s[^>]*)?\/?>/i;
// CommonMark URI and email autolinks
const AUTOLINK_RE =
    /^<(?:[a-z][a-z0-9+.-]{1,31}:[^\s<>]*|[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+)>/i;
const UNSUPPORTED_INTRO_BLOCK_RE = /^(?:\s*(?:[-*+]|\d+[.)])\s+|\s*>| {0,3}~{3,})/;
const UNSUPPORTED_KEY_LIST_RE = /^(?:\+|\d+[.)])\s+/;

/**
 * Parses a `- **\`name\`** (meta): description` bullet, supporting nested
 * parentheses inside type signatures such as `((value: string) => unknown)`.
 * @param {string} bullet
 */
function parseKeyBullet(bullet) {
    const nameMatch = KEY_NAME_RE.exec(bullet);
    if (nameMatch == null) return null;
    const name = nameMatch[1] ?? nameMatch[2];
    let rest = bullet.slice(nameMatch[0].length);
    /** @type {string | undefined} */
    let meta;

    if (rest.startsWith('(')) {
        let depth = 0;
        let closeIndex = -1;
        for (let i = 0; i < rest.length; i += 1) {
            if (rest[i] === '(') depth += 1;
            else if (rest[i] === ')') {
                depth -= 1;
                if (depth === 0) {
                    closeIndex = i;
                    break;
                }
            }
        }
        if (closeIndex === -1) return null;
        meta = rest.slice(1, closeIndex).replaceAll('`', '').trim();
        rest = rest.slice(closeIndex + 1).trimStart();
    }

    if (!rest.startsWith(':')) return null;
    const description = rest.slice(1).trim();
    if (description === '') return null;
    return { description, meta, name };
}

const API_ANCHOR_PRIORITY = [
    'api-reference',
    'api',
    'options',
    'plugin-options',
    'payload-options',
];

/**
 * GitHub-style heading slug: lowercase, strip inline code/formatting and
 * punctuation other than hyphens, underscores and spaces, replace spaces with
 * hyphens.
 * @param {string} heading
 */
export function slugifyHeading(heading) {
    return heading
        .trim()
        .toLowerCase()
        .replaceAll(/[`*~]/g, '')
        .replaceAll(/[^\p{L}\p{N}\s_-]/gu, '')
        .replaceAll(/\s+/g, '-');
}

/**
 * @param {string} code
 * @param {string} language
 * @returns {Array<[string, string]>}
 */
export function highlightSnippet(code, language) {
    const lang = language.toLowerCase();
    let tree = null;
    if (
        lang === 'js' ||
        lang === 'jsx' ||
        lang === 'ts' ||
        lang === 'tsx' ||
        lang === 'javascript' ||
        lang === 'typescript'
    ) {
        tree = tsxParser.parse(code);
    } else if (lang === 'css') {
        tree = cssParser.parse(code);
    }
    if (tree == null) return [[code, '']];

    /** @type {Array<[string, string]>} */
    const segments = [];
    const push = (text, classes) => {
        const last = segments.at(-1);
        if (last != null && last[1] === '' && classes === '') {
            last[0] += text;
        } else {
            segments.push([text, classes]);
        }
    };
    highlightCode(code, tree, classHighlighter, push, () => push('\n', ''));
    return segments;
}

/**
 * Collects heading slugs and reference link definitions across a Markdown
 * document, skipping fenced code blocks.
 * @param {Array<string>} lines
 */
function scanDocument(lines) {
    /** @type {Set<string>} */
    const anchors = new Set();
    /** @type {Map<string, number>} */
    const anchorCounts = new Map();
    /** @type {Map<string, string>} */
    const refs = new Map();

    let fenceCharCount = 0;
    for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        if (fenceCharCount > 0) {
            if (isFenceClose(line, fenceCharCount)) fenceCharCount = 0;
            continue;
        }
        const fenceOpen = FENCE_OPEN_RE.exec(line);
        if (fenceOpen != null) {
            fenceCharCount = fenceOpen[1].length;
            continue;
        }

        const headingMatch = HEADING_RE.exec(line);
        if (headingMatch != null) {
            const base = slugifyHeading(headingMatch[2]);
            const count = anchorCounts.get(base) ?? 0;
            anchorCounts.set(base, count + 1);
            anchors.add(count === 0 ? base : `${base}-${count}`);
            continue;
        }

        const singleRef = REF_DEF_SINGLE_RE.exec(line);
        if (singleRef != null) {
            refs.set(singleRef[1].trim().toLowerCase(), singleRef[2]);
            continue;
        }

        const labelRef = REF_DEF_LABEL_RE.exec(line);
        if (labelRef != null && i + 1 < lines.length) {
            const nextLine = lines[i + 1].trim();
            if (nextLine !== '' && !nextLine.includes(' ')) {
                refs.set(labelRef[1].trim().toLowerCase(), nextLine);
                i += 1;
            }
        }
    }

    return { anchors, refs };
}

/**
 * @param {string} line
 * @param {number} minBackticks
 */
function isFenceClose(line, minBackticks) {
    const trimmed = line.trimEnd();
    if (trimmed.length < minBackticks) return false;
    for (let i = 0; i < trimmed.length; i += 1) {
        if (trimmed[i] !== '`') return false;
    }
    return true;
}

/**
 * Finds the matching `)` for a Markdown link destination starting at `start`
 * (right after `(`), allowing balanced parentheses inside the URL.
 * @param {string} input
 * @param {number} start
 */
function findClosingParen(input, start) {
    let depth = 1;
    for (let i = start; i < input.length; i += 1) {
        if (input[i] === '(') depth += 1;
        else if (input[i] === ')') {
            depth -= 1;
            if (depth === 0) return i;
        }
    }
    return -1;
}

/**
 * Parses the inline Markdown subset used in Quick Start (`code`, **strong**,
 * *em*, [links](url), [links][ref]), rewrites relative links against
 * `readmeBaseURL`, and rejects raw HTML, autolinks, `_emphasis_`, nested
 * formatting, and link titles.
 * @param {string} input
 * @param {{ anchors: Set<string>, brokenAnchors: Array<string>, readmeBaseURL: string, refs: Map<string, string> }} context
 */
export function parseInline(input, context) {
    /** @type {Array<{ kind: 'text', text: string } | { kind: 'code', text: string } | { kind: 'em', text: string } | { kind: 'strong', text: string } | { href: string, isCode?: boolean, kind: 'link', text: string }>} */
    const nodes = [];
    const pushText = (text) => {
        if (text === '') return;
        const last = nodes.at(-1);
        if (last != null && last.kind === 'text') {
            last.text += text;
        } else {
            nodes.push({ kind: 'text', text });
        }
    };

    /** @param {string} rawHref */
    const resolveHref = (rawHref) => {
        if (rawHref.startsWith('#')) {
            const anchor = rawHref.slice(1);
            if (!context.anchors.has(anchor)) {
                context.brokenAnchors.push(rawHref);
            }
            return `${context.readmeBaseURL}${rawHref}`;
        }
        if (ABSOLUTE_URL_RE.test(rawHref)) return rawHref;
        return new URL(rawHref, `${context.readmeBaseURL}/`).href;
    };

    /**
     * @param {string} rawLabel
     * @param {string} rawHref
     */
    const makeLink = (rawLabel, rawHref) => {
        const href = resolveHref(rawHref);
        if (
            rawLabel.length > 2 &&
            rawLabel.startsWith('`') &&
            rawLabel.endsWith('`') &&
            !rawLabel.slice(1, -1).includes('`')
        ) {
            return {
                href,
                isCode: true,
                kind: 'link',
                text: rawLabel.slice(1, -1),
            };
        }
        return { href, kind: 'link', text: rawLabel };
    };

    let index = 0;
    while (index < input.length) {
        const ch = input[index];

        // inline code
        if (ch === '`') {
            const close = input.indexOf('`', index + 1);
            if (close > index + 1) {
                nodes.push({ kind: 'code', text: input.slice(index + 1, close) });
                index = close + 1;
                continue;
            }
        }

        // raw HTML and <https://…> autolinks outside inline code aren’t rendered
        if (ch === '<') {
            const autolink = AUTOLINK_RE.exec(input.slice(index));
            if (autolink != null) {
                throw new Error(
                    `Unsupported autolink in README Quick Start (use [text](url)): ${autolink[0]}`,
                );
            }
            const htmlTag = RAW_HTML_TAG_RE.exec(input.slice(index));
            if (htmlTag != null) {
                throw new Error(
                    `Unsupported raw HTML in README Quick Start: ${htmlTag[0]}`,
                );
            }
        }

        // strong
        if (ch === '*' && input[index + 1] === '*') {
            const close = input.indexOf('**', index + 2);
            if (close > index + 2) {
                const text = input.slice(index + 2, close);
                if (/[`[\]*]/.test(text)) {
                    throw new Error(
                        `Unsupported nested formatting inside **…** in README Quick Start: **${text}**`,
                    );
                }
                nodes.push({ kind: 'strong', text });
                index = close + 2;
                continue;
            }
        }

        // emphasis (*text*)
        if (ch === '*' && input[index + 1] !== '*' && input[index + 1] !== ' ') {
            const close = input.indexOf('*', index + 1);
            if (close > index + 1 && input[close - 1] !== ' ') {
                const text = input.slice(index + 1, close);
                if (/[`[\]*]/.test(text)) {
                    throw new Error(
                        `Unsupported nested formatting inside *…* in README Quick Start: *${text}*`,
                    );
                }
                nodes.push({ kind: 'em', text });
                index = close + 1;
                continue;
            }
        }

        // _emphasis_ (only at word boundaries so snake_case identifiers stay plain)
        if (
            ch === '_' &&
            (index === 0 || !/[\p{L}\p{N}_]/u.test(input[index - 1])) &&
            input[index + 1] !== '_' &&
            input[index + 1] !== ' '
        ) {
            let searchFrom = index + 1;
            while (searchFrom < input.length) {
                if (input[searchFrom] === '`') {
                    const codeEnd = input.indexOf('`', searchFrom + 1);
                    if (codeEnd === -1) break;
                    searchFrom = codeEnd + 1;
                    continue;
                }
                if (input[searchFrom] === '_') {
                    const after = input[searchFrom + 1];
                    if (
                        searchFrom > index + 1 &&
                        input[searchFrom - 1] !== ' ' &&
                        (after == null || !/[\p{L}\p{N}_]/u.test(after))
                    ) {
                        throw new Error(
                            `Unsupported _emphasis_ in README Quick Start (use *emphasis*): ${input.slice(index, searchFrom + 1)}`,
                        );
                    }
                }
                searchFrom += 1;
            }
        }

        // link: [text](url) or [text][ref] or [text][]
        if (ch === '[') {
            const closeBracket = input.indexOf(']', index + 1);
            if (closeBracket > index + 1) {
                const label = input.slice(index + 1, closeBracket);
                const next = input[closeBracket + 1];
                if (next === '(') {
                    const closeParen = findClosingParen(input, closeBracket + 2);
                    if (closeParen > closeBracket + 2) {
                        const rawHref = input.slice(closeBracket + 2, closeParen).trim();
                        if (/\s/.test(rawHref)) {
                            throw new Error(
                                `Unsupported link title or whitespace in URL in README Quick Start: (${rawHref})`,
                            );
                        }
                        nodes.push(makeLink(label, rawHref));
                        index = closeParen + 1;
                        continue;
                    }
                } else if (next === '[') {
                    const closeRef = input.indexOf(']', closeBracket + 2);
                    if (closeRef >= closeBracket + 2) {
                        const refKey = (
                            closeRef === closeBracket + 2
                                ? label
                                : input.slice(closeBracket + 2, closeRef)
                        )
                            .trim()
                            .toLowerCase();
                        const resolved = context.refs.get(refKey);
                        if (resolved != null) {
                            nodes.push(makeLink(label, resolved));
                            index = closeRef + 1;
                            continue;
                        }
                    }
                }
            }
        }

        pushText(ch);
        index += 1;
    }

    return nodes;
}

/**
 * Parses a package README.md into the Quick Start blocks and Key Props/Options/
 * Exports disclosures shown on its package page.
 * @param {string} markdown
 * @param {string} readmeBaseURL e.g. https://github.com/acusti/uikit/tree/main/packages/dropdown
 */
export function parseReadmeUsage(markdown, readmeBaseURL) {
    const lines = markdown.replaceAll('\r\n', '\n').split('\n');
    const { anchors, refs } = scanDocument(lines);
    /** @type {Array<string>} */
    const brokenAnchors = [];
    const inlineContext = { anchors, brokenAnchors, readmeBaseURL, refs };

    // find `## Quick Start` outside fenced code blocks
    let startLine = -1;
    let endLine = lines.length;
    let fenceCharCount = 0;
    for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        if (fenceCharCount > 0) {
            if (isFenceClose(line, fenceCharCount)) fenceCharCount = 0;
            continue;
        }
        const fenceOpen = FENCE_OPEN_RE.exec(line);
        if (fenceOpen != null) {
            fenceCharCount = fenceOpen[1].length;
            continue;
        }
        const heading = HEADING_RE.exec(line);
        if (heading == null) continue;
        if (startLine === -1) {
            if (
                heading[1] === '##' &&
                heading[2].trim().toLowerCase() === 'quick start'
            ) {
                startLine = i + 1;
            }
        } else if (heading[1].length <= 2) {
            endLine = i;
            break;
        }
    }

    if (startLine === -1) {
        throw new Error('README is missing a `## Quick Start` section');
    }

    const sectionLines = lines.slice(startLine, endLine);

    // split off the `### Key Props|Options|Exports` subsection if present
    let keyHeadingIndex = -1;
    let keyTitle = '';
    fenceCharCount = 0;
    for (let i = 0; i < sectionLines.length; i += 1) {
        const line = sectionLines[i];
        if (fenceCharCount > 0) {
            if (isFenceClose(line, fenceCharCount)) fenceCharCount = 0;
            continue;
        }
        const fenceOpen = FENCE_OPEN_RE.exec(line);
        if (fenceOpen != null) {
            fenceCharCount = fenceOpen[1].length;
            continue;
        }
        const match = KEY_HEADING_RE.exec(line);
        if (match != null) {
            keyHeadingIndex = i;
            keyTitle = match[1];
            break;
        }
    }

    if (keyHeadingIndex === -1) {
        throw new Error(
            'README `## Quick Start` is missing a `### Key Props`, `### Key Options`, or `### Key Exports` subsection',
        );
    }

    const introLines = sectionLines.slice(0, keyHeadingIndex);
    const keySectionLines = sectionLines.slice(keyHeadingIndex + 1);

    // parse intro paragraphs and fenced code blocks
    /** @type {Array<{ kind: 'paragraph', content: ReturnType<typeof parseInline> } | { kind: 'code', code: string, language: string, segments: Array<[string, string]> }>} */
    const blocks = [];
    /** @type {Array<string>} */
    let paragraphLines = [];
    const flushParagraph = () => {
        if (paragraphLines.length === 0) return;
        const text = paragraphLines.join(' ').trim();
        paragraphLines = [];
        if (text === '') return;
        blocks.push({ content: parseInline(text, inlineContext), kind: 'paragraph' });
    };

    for (let i = 0; i < introLines.length; i += 1) {
        const line = introLines[i];
        const fenceOpen = FENCE_OPEN_RE.exec(line);
        if (fenceOpen != null) {
            flushParagraph();
            const backtickCount = fenceOpen[1].length;
            const language = fenceOpen[2];
            /** @type {Array<string>} */
            const codeLines = [];
            i += 1;
            while (i < introLines.length && !isFenceClose(introLines[i], backtickCount)) {
                codeLines.push(introLines[i]);
                i += 1;
            }
            const code = codeLines.join('\n').trimEnd();
            blocks.push({
                code,
                kind: 'code',
                language,
                segments: highlightSnippet(code, language),
            });
            continue;
        }

        if (line.trim() === '') {
            flushParagraph();
            continue;
        }

        // skip reference link definitions if someone placed one inside the section
        if (REF_DEF_SINGLE_RE.test(line)) continue;
        if (REF_DEF_LABEL_RE.test(line)) {
            i += 1;
            continue;
        }

        // reject unsupported block-level Markdown rather than flattening it into prose
        if (
            HEADING_RE.test(line) ||
            UNSUPPORTED_INTRO_BLOCK_RE.test(line) ||
            (paragraphLines.length === 0 && /^(?: {4}|\t)/.test(line))
        ) {
            throw new Error(
                `Unsupported block Markdown in README Quick Start: ${line.trim()}`,
            );
        }

        paragraphLines.push(line.trim());
    }
    flushParagraph();

    if (!blocks.some((block) => block.kind === 'code')) {
        throw new Error('README `## Quick Start` must include at least one code block');
    }

    // parse key items up to any next heading, rejecting nested bullets or
    // trailing non-bullet prose after a blank line
    /** @type {Array<string>} */
    const rawBullets = [];
    let sawBlankSinceBullet = false;
    for (let i = 0; i < keySectionLines.length; i += 1) {
        const line = keySectionLines[i];
        if (HEADING_RE.test(line)) break;
        if (line.trim() === '') {
            if (rawBullets.length > 0) sawBlankSinceBullet = true;
            continue;
        }
        if (REF_DEF_SINGLE_RE.test(line)) continue;
        if (REF_DEF_LABEL_RE.test(line)) {
            i += 1;
            continue;
        }
        if (/^\s+(?:[-*+]|\d+[.)])\s+/.test(line)) {
            throw new Error(
                `Nested list items are not supported in \`### ${keyTitle}\`: ${line.trim()}`,
            );
        }
        if (UNSUPPORTED_KEY_LIST_RE.test(line)) {
            throw new Error(
                `Unsupported list marker in \`### ${keyTitle}\` (use \`-\` or \`*\`): ${line.trim()}`,
            );
        }
        if (/^[-*]\s+/.test(line)) {
            rawBullets.push(line.replace(/^[-*]\s+/, '').trim());
            sawBlankSinceBullet = false;
            continue;
        }
        if (rawBullets.length > 0 && !sawBlankSinceBullet) {
            rawBullets[rawBullets.length - 1] += ` ${line.trim()}`;
            continue;
        }
        throw new Error(
            `Unexpected non-list content in \`### ${keyTitle}\`: ${line.trim()}`,
        );
    }

    if (rawBullets.length === 0) {
        throw new Error(`README \`### ${keyTitle}\` must list at least one item`);
    }

    const keyItems = rawBullets.map((bullet) => {
        const parsed = parseKeyBullet(bullet);
        if (parsed == null) {
            throw new Error(
                `Invalid item in \`### ${keyTitle}\` (expected \`- **\\\`name\\\`** (meta): description\`): ${bullet}`,
            );
        }
        const description = parseInline(parsed.description, inlineContext);
        return parsed.meta == null
            ? { description, name: parsed.name }
            : { description, meta: parsed.meta, name: parsed.name };
    });

    if (brokenAnchors.length > 0) {
        throw new Error(
            `Broken README anchor link(s) in Quick Start: ${brokenAnchors.join(', ')}`,
        );
    }

    const apiAnchor =
        API_ANCHOR_PRIORITY.find((anchor) => anchors.has(anchor)) ?? 'readme';

    return {
        apiURL: `${readmeBaseURL}#${apiAnchor}`,
        blocks,
        keyItems,
        keyTitle,
    };
}
