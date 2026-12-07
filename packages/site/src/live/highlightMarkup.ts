// CSS and HTML, highlighted as highlight.ts highlights TSX. Only the build
// runs these, over the code the Toolchain demos show (scripts/site-build.mjs),
// so @lezer/css and @lezer/html never reach the browser.
import { parser as cssParser } from '@lezer/css';
import { configureNesting, parser as htmlParser } from '@lezer/html';

import type { Segment } from '../Highlighted.js';
import { toSegments } from './highlight.js';

// a <style>’s text is CSS, highlighted as such
const htmlWithCSS = htmlParser.configure({
    wrap: configureNesting([{ parser: cssParser, tag: 'style' }]),
});

export function highlightCSS(code: string): Array<Segment> {
    return toSegments(code, cssParser.parse(code));
}

export function highlightHTML(code: string): Array<Segment> {
    return toSegments(code, htmlWithCSS.parse(code));
}
