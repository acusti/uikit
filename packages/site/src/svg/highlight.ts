// SVG markup, highlighted as live/highlight.ts highlights TSX, with Lezer’s
// XML parser, and its CSS parser for what a <style> holds. The build runs
// it over the SVG playground’s examples, so they arrive coloured.
import { parseMixed } from '@lezer/common';
import { parser as cssParser } from '@lezer/css';
import { parser as xmlParser } from '@lezer/xml';

import type { Segment } from '../Highlighted.js';
import { toSegments } from '../live/highlight.js';

const CDATA_START = '<![CDATA['.length;
const CDATA_END = ']]>'.length;

// a <style>’s text is CSS, whether bare or in a CDATA section
const svgParser = xmlParser.configure({
    wrap: parseMixed((node, input) => {
        if (node.name !== 'Text' && node.name !== 'Cdata') return null;
        const tagName = node.node.parent?.firstChild?.getChild('TagName');
        if (tagName == null || input.read(tagName.from, tagName.to) !== 'style') {
            return null;
        }
        return node.name === 'Text'
            ? { parser: cssParser }
            : {
                  overlay: [{ from: node.from + CDATA_START, to: node.to - CDATA_END }],
                  parser: cssParser,
              };
    }),
});

export function highlightXML(code: string): Array<Segment> {
    return toSegments(code, svgParser.parse(code));
}
