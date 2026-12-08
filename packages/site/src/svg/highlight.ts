// SVG markup, highlighted as live/highlight.ts highlights TSX, with Lezer’s
// XML parser. The build runs it over the SVG playground’s examples, so they
// arrive coloured.
import { parser } from '@lezer/xml';

import type { Segment } from '../Highlighted.js';
import { toSegments } from '../live/highlight.js';

export function highlightXML(code: string): Array<Segment> {
    return toSegments(code, parser.parse(code));
}
