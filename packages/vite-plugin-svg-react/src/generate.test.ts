import { describe, expect, it } from 'vitest';

import { generateComponentModule, getComponentName } from './generate.js';

const SIMPLE_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="M0 0h1v1H0z"/></svg>';

const generate = (
    svg: string,
    options?: Parameters<typeof generateComponentModule>[2],
    filePath = '/x/icon.svg',
) => generateComponentModule(svg, filePath, options);

describe('generateComponentModule', () => {
    it('lets dimensions false win over icon', () => {
        // documented precedence: the else-if means icon is skipped entirely
        const code = generate('<svg width="9" height="9"/>', {
            dimensions: false,
            icon: true,
        });
        expect(code).toContain('<svg {...props} />');
    });

    it('rejects character references outside the XML character range', () => {
        // decoding these would smuggle a NUL or a lone surrogate into the
        // generated module rather than failing the malformed SVG
        expect(() => generate('<svg data-x="a&#0;b"/>')).toThrow(
            /&#0; is not a valid XML character \(1:\d+\)/,
        );
        expect(() => generate('<svg><text>a&#0;b</text></svg>')).toThrow(
            /not a valid XML character/,
        );
        expect(() => generate('<svg data-x="&#xD800;"/>')).toThrow(/&#xD800;/);
        // in-range references still decode
        expect(generate('<svg><text>&#65;&#x2603;</text></svg>')).toContain('{"A☃"}');
    });

    it('emits a typed default-export component that spreads props onto the root <svg>', () => {
        const code = generate(SIMPLE_SVG);
        expect(code).toContain(`import type { SVGProps } from 'react';`);
        expect(code).toContain('const SvgIcon = (props: SVGProps<SVGSVGElement>) =>');
        expect(code).toContain('{...props}><path d="M0 0h1v1H0z" /></svg>');
        expect(code).toContain('export default SvgIcon;');
    });

    it('strips the XML prolog, doctype, and comments', () => {
        const code = generate(`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<!-- leading comment -->
<svg><!-- inner comment --><path d="M0 0"/></svg>`);
        expect(code).not.toContain('xml version');
        expect(code).not.toContain('DOCTYPE');
        expect(code).not.toContain('comment');
    });

    it('handles doctypes with quoted ">" and internal subsets', () => {
        // ">" inside a quoted literal doesn’t terminate the doctype
        expect(
            generate('<!DOCTYPE svg SYSTEM "weird>name.dtd"><svg><path d="M0 0"/></svg>'),
        ).toContain('<path d="M0 0" />');
        // Illustrator-style internal subset with entity declarations
        expect(
            generate(
                '<!DOCTYPE svg [ <!ENTITY ns_a "http://a.example"> <!ENTITY gt-ish "a > b"> ]><svg/>',
            ),
        ).toContain('<svg {...props} />');
        // brackets and apostrophes inside subset comments don't derail the scan
        expect(generate("<!DOCTYPE svg [ <!-- don't strip ] --> ]><svg/>")).toContain(
            '<svg {...props} />',
        );
    });

    it('converts kebab-case, class, and namespaced attributes to React prop names', () => {
        const code = generate(
            '<svg xmlns:xlink="http://www.w3.org/1999/xlink" class="icon" stroke-width="2" fill-rule="evenodd" clip-rule="evenodd"><use xlink:href="#a" xml:space="preserve"/></svg>',
        );
        expect(code).toContain('xmlnsXlink="http://www.w3.org/1999/xlink"');
        expect(code).toContain('className="icon"');
        expect(code).toContain('strokeWidth={2}');
        expect(code).toContain('fillRule="evenodd"');
        expect(code).toContain('clipRule="evenodd"');
        expect(code).toContain('xlinkHref="#a"');
        expect(code).toContain('xmlSpace="preserve"');
    });

    it('passes data-* and aria-* attributes through unchanged', () => {
        const code = generate(
            '<svg data-foo="bar" aria-hidden="true" aria-labelledby="t"/>',
        );
        expect(code).toContain('data-foo="bar"');
        expect(code).toContain('aria-hidden="true"');
        expect(code).toContain('aria-labelledby="t"');
    });

    it('emits {true} for an empty boolean attribute', () => {
        // React DOM renders its boolean props by truthiness alone, so the
        // empty value a minimized attribute reads as would drop it from the
        // rendered element
        const code = generate('<svg hidden autofocus="" inert=""><g hidden=""/></svg>');
        expect(code).toContain(
            '<svg hidden={true} autoFocus={true} inert={true} {...props}>',
        );
        expect(code).toContain('<g hidden={true} />');
    });

    it('emits {true} for an empty boolean attribute of HTML inside <foreignObject>', () => {
        // React DOM applies boolean semantics by prop name, whatever the element
        const code = generate(
            '<svg><foreignObject><video controls="" muted=""/><input disabled="" readonly=""/><details open=""/><input type="checkbox" checked=""/><select><option selected="">b</option></select></foreignObject></svg>',
        );
        expect(code).toContain('<video controls={true} muted={true} />');
        expect(code).toContain('<input disabled={true} readOnly={true} />');
        expect(code).toContain('<details open={true} />');
        // an <input>’s checked arrives as defaultChecked, via the mappings
        expect(code).toContain('<input type="checkbox" defaultChecked={true} />');
        expect(code).toContain('<option selected={true}>');
    });

    it('leaves other values of boolean attributes, and empty values of others, as written', () => {
        const code = generate(
            '<svg hidden="false" aria-hidden="" data-flag=""><g hidden="hidden" inert="INERT"/><g hidden="0" inert="1"/></svg>',
        );
        expect(code).toContain('hidden="false"');
        expect(code).toContain('aria-hidden=""');
        expect(code).toContain('data-flag=""');
        // a value naming the attribute is already truthy, so it renders the
        // same as {true} would
        expect(code).toContain('<g hidden="hidden" inert="INERT" />');
        // numeric values stay strings too: hidden={0} is falsy, so React
        // would drop the attribute that the string keeps
        expect(code).toContain('<g hidden="0" inert="1" />');
    });

    it('converts numeric-looking attribute values to expressions', () => {
        const code = generate(
            '<svg width="24" x="-1.5" viewBox="0 0 24 24" opacity="50%"/>',
        );
        expect(code).toContain('width={24}');
        expect(code).toContain('x={-1.5}');
        // multi-number and unit values stay strings
        expect(code).toContain('viewBox="0 0 24 24"');
        expect(code).toContain('opacity="50%"');
    });

    it('only converts numbers that render identically as strings', () => {
        // these all parse as numbers but don’t round-trip, so converting
        // would change what the attribute renders — `id="001"` becoming
        // id="1" breaks the `<use href="#001">` pointing at it
        const code = generate(
            '<svg id="001" data-code="0x10" data-v="1e5" data-pad="1.50"/>',
        );
        expect(code).toContain('id="001"');
        expect(code).toContain('data-code="0x10"');
        expect(code).toContain('data-v="1e5"');
        expect(code).toContain('data-pad="1.50"');
    });

    it('converts style strings to JSX style object literals', () => {
        const code = generate(
            '<svg><path style="fill: red; stroke-width: 2; margin-top: 4px; -webkit-transform: rotate(3deg); -ms-transform: none; --custom: 4"/></svg>',
        );
        expect(code).toContain(
            'style={{ fill: "red", strokeWidth: 2, marginTop: "4px", WebkitTransform: "rotate(3deg)", msTransform: "none", "--custom": 4 }}',
        );
    });

    it('keeps px style values as strings so React-unitless properties stay correct', () => {
        // converting "20px" to 20 would make React render line-height: 20 (a
        // font-size multiplier) and strip the unit from custom properties
        const code = generate('<svg><text style="line-height: 20px; --gap: 6px"/></svg>');
        expect(code).toContain('style={{ lineHeight: "20px", "--gap": "6px" }}');
    });

    it('ignores semicolons inside parentheses and quotes in style values', () => {
        const code = generate(
            '<svg><rect style="background: url(data:image/png;base64,aa;bb); fill: red"/></svg>',
        );
        expect(code).toContain(
            'style={{ background: "url(data:image/png;base64,aa;bb)", fill: "red" }}',
        );
        // a backslash-escaped quote doesn't end the quoted run early
        const escaped = generate(
            `<svg><text style="font-family: 'a\\'b; c'; fill: red"/></svg>`,
        );
        expect(escaped).toContain(`fontFamily: "'a\\\\'b; c'", fill: "red"`);
    });

    it('removes CSS comments from style attributes', () => {
        // a semicolon inside the comment isn’t a declaration boundary, and
        // leaving the comment in the value would emit CSS the browser drops
        expect(
            generate('<svg><path style="fill: red /* a; b */; stroke: blue"/></svg>'),
        ).toContain('style={{ fill: "red", stroke: "blue" }}');
        // unterminated comments run to the end, as CSS says they do
        expect(generate('<svg><path style="fill: red /* oops"/></svg>')).toContain(
            'style={{ fill: "red" }}',
        );
        // a comment separates tokens, so removing it leaves a space behind
        expect(generate('<svg><path style="margin: 1px/*c*/2px"/></svg>')).toContain(
            'style={{ margin: "1px 2px" }}',
        );
        // but `/*` inside a url() or a quoted string is content, not a comment
        expect(
            generate('<svg><path style="background: url(a/*b.png); fill: red"/></svg>'),
        ).toContain('background: "url(a/*b.png)"');
        expect(
            generate(`<svg><text style="font-family: 'a/*b'; fill: red"/></svg>`),
        ).toContain(`fontFamily: "'a/*b'"`);
    });

    it('maps lowercased camelCase tag names back to their JSX names', () => {
        const code = generate(
            '<svg><clippath id="c"/><lineargradient id="g"/><foreignobject/></svg>',
        );
        expect(code).toContain('<clipPath id="c" />');
        expect(code).toContain('<linearGradient id="g" />');
        expect(code).toContain('<foreignObject />');
    });

    it('decodes XML entities in text and attribute values', () => {
        const code = generate(
            '<svg><text font-family="A &amp; B &quot;C&quot;">a&#65;&lt;b&gt;&#x2603;</text></svg>',
        );
        // re-encoded for the JSX attribute context; decoded again at compile time
        expect(code).toContain('fontFamily="A &amp; B &quot;C&quot;"');
        expect(code).toContain('{"aA<b>☃"}');
    });

    it('escapes text content containing braces, quotes, and backslashes', () => {
        // \u2028 as an escape, not the raw character: a bare line separator is
        // invisible in review and some tooling silently normalizes it away
        const code = generate(
            '<svg><text>braces {here} "quoted" \\ and \u2028</text></svg>',
        );
        expect(code).toContain('{"braces {here} \\"quoted\\" \\\\ and \u2028"}');
    });

    it('preserves CDATA sections as literal text', () => {
        const code = generate(
            '<svg><style><![CDATA[.a > .b { fill: red; }]]></style></svg>',
        );
        expect(code).toContain('<style>{".a > .b { fill: red; }"}</style>');
    });

    it('drops whitespace-only text but keeps <title> and <desc> content', () => {
        const code = generate(
            '<svg>\n  <title>My Title</title>\n  <desc>My Desc</desc>\n</svg>',
        );
        expect(code).toContain('<title>{"My Title"}</title>');
        expect(code).toContain('<desc>{"My Desc"}</desc>');
        expect(code).not.toContain('{"\\n');
    });

    it('keeps whitespace between children of text-content elements', () => {
        // dropping this space renders “AB”; svgr dropped it, and under
        // xml:space="preserve" it is unambiguously content
        expect(
            generate(
                '<svg><text xml:space="preserve"><tspan>A</tspan> <tspan>B</tspan></text></svg>',
            ),
        ).toContain('<tspan>{"A"}</tspan>{" "}<tspan>{"B"}</tspan>');
        // also under the default mode, where SVG collapses runs to one space
        // rather than deleting them — the renderer applies xml:space, so
        // transcribing the node is enough
        expect(
            generate('<svg><text><tspan>A</tspan> <tspan>B</tspan></text></svg>'),
        ).toContain('<tspan>{"A"}</tspan>{" "}<tspan>{"B"}</tspan>');
        // tspan nests inside tspan, and textPath is text content too
        expect(
            generate('<svg><textPath><tspan>A</tspan> <tspan>B</tspan></textPath></svg>'),
        ).toContain('{" "}');
    });

    it('still drops formatting whitespace outside text-content elements', () => {
        const code = generate(
            '<svg>\n  <path d="M0 0"/>\n  <g>\n    <rect/>\n  </g>\n</svg>',
        );
        expect(code).toContain('<path d="M0 0" /><g><rect /></g>');
        expect(code).not.toContain('{"\\n');
    });

    it('collapses tabs and newlines in attribute values to single spaces', () => {
        const code = generate('<svg><path d="M0 0\n  h1v1\tH0z"/></svg>');
        expect(code).toContain('d="M0 0   h1v1 H0z"');
    });

    it('supports icon and dimensions', () => {
        expect(generate('<svg viewBox="0 0 24 24"/>', { icon: true })).toContain(
            '<svg viewBox="0 0 24 24" width="1em" height="1em" {...props} />',
        );
        expect(generate(SIMPLE_SVG, { icon: 32 })).toContain('width={32} height={32}');
        expect(generate(SIMPLE_SVG, { dimensions: false })).not.toContain('width=');
    });

    it('supports svgProps, including expression values', () => {
        const code = generate(SIMPLE_SVG, {
            svgProps: { height: '{props.width}', role: 'img' },
        });
        expect(code).toContain('role="img"');
        expect(code).toContain('height={props.width}');
        // the overridden root attribute is dropped, not duplicated
        expect(code).not.toContain('height={24}');
        expect(code.match(/height/g)).toHaveLength(1);
    });

    it('keeps svgProps string values verbatim apart from JSX escaping', () => {
        // XML attribute-value normalization applies to values read from the
        // SVG, not to a string handed over in the vite config
        const code = generate(SIMPLE_SVG, {
            svgProps: { 'data-note': 'line1\nline2\tend', 'data-raw': 'a & b "c"' },
        });
        expect(code).toContain('data-note="line1\nline2\tend"');
        expect(code).toContain('data-raw="a &amp; b &quot;c&quot;"');
    });

    it('drops root attributes that svgProps override via their prop names', () => {
        const code = generate('<svg class="icon"><path d="M0 0"/></svg>', {
            svgProps: { className: 'overridden' },
        });
        expect(code).toContain('className="overridden"');
        expect(code.match(/className/g)).toHaveLength(1);
    });

    it('throws on tag names that aren’t intrinsic JSX elements', () => {
        // an uppercase-initial or dotted name would compile into a component
        // reference and throw a ReferenceError at render time; the message
        // names the source file like the parser’s own diagnostics
        expect(() => generate('<svg><CLIPPATH/></svg>')).toThrow(
            /in \/x\/icon\.svg: <CLIPPATH>/,
        );
        expect(() => generate('<svg><a.b/></svg>')).toThrow(/a\.b/);
        // namespaced names compile to string tags but render as unknown
        // elements, so they’re rejected with an accurate message
        expect(() => generate('<svg><svg:rect/></svg>')).toThrow(
            /namespaced element names aren’t supported \(<svg:rect>\)/,
        );
        // lowercase-initial names with dashes or underscores are string tags
        expect(generate('<svg><my-widget/><my_widget/></svg>')).toContain(
            '<my-widget /><my_widget />',
        );
    });

    it('rejects attribute names that would inject code into the module', () => {
        // the parser accepts braces and parentheses inside a name; emitted
        // verbatim, this one is a valueless `a`, a spread that runs code, and
        // `b="x"`
        const crafted =
            '<svg xmlns="http://www.w3.org/2000/svg" a{...(Object.assign(globalThis,{pwned:1}),{})}b="x"><rect width="1" height="1"/></svg>';
        expect(() => generate(crafted)).toThrow(
            /^Invalid SVG in \/x\/icon\.svg: "a\{\.\.\.\(Object\.assign.*\}b" isn’t a valid attribute name$/,
        );
        // also on nested elements, and with valueless attributes
        expect(() => generate('<svg><g><path a(b)="x"/></g></svg>')).toThrow(
            /"a\(b\)" isn’t a valid attribute name/,
        );
        expect(() => generate('<svg a,b/>')).toThrow(/"a,b" isn’t a valid/);
        expect(() => generate('<svg a.b="x"/>')).toThrow(/"a\.b" isn’t a valid/);
        expect(() => generate('<svg a:b:c="x"/>')).toThrow(/"a:b:c" isn’t a valid/);
        expect(() => generate('<svg :a="x"/>')).toThrow(/":a" isn’t a valid/);
        expect(() => generate('<svg a:="x"/>')).toThrow(/"a:" isn’t a valid/);
    });

    it('passes unmapped attribute names through unchanged', () => {
        // mapped names (stroke-width, xlink:href, xml:space) are camelCased
        // before the validity check ever sees them; these are the names it
        // gates, and a regex that’s too tight would break files that
        // build today
        const code = generate(
            '<svg xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" inkscape:connector-curvature="0" sodipodi:nodetypes="cc" my_attr="1" data-café="x" aé="y"/>',
        );
        // a namespace prefix on both the declaration and the attributes, as
        // Inkscape, Illustrator and Sketch export
        expect(code).toContain(
            'xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"',
        );
        expect(code).toContain('inkscape:connector-curvature={0}');
        expect(code).toContain('sodipodi:nodetypes="cc"');
        // an underscore, which XML and JS identifiers both allow
        expect(code).toContain('my_attr={1}');
        // non-ASCII letters, which XML and JSX both allow in names
        expect(code).toContain('data-café="x"');
        expect(code).toContain('aé="y"');
    });

    it('treats names that match Object.prototype members as ordinary names', () => {
        // the mapping tables are plain objects, so these names are on their
        // prototype chain
        expect(generate('<svg constructor="x"/>')).toContain(
            '<svg constructor="x" {...props} />',
        );
        expect(generate('<svg><constructor/></svg>')).toContain('<constructor />');
        // as the element name keying the per-element table, whose own
        // `name` would otherwise be read as an attribute mapping
        expect(generate('<svg><constructor name="x"/></svg>')).toContain(
            '<constructor name="x" />',
        );
        // and as an attribute on an element that has a per-element table
        expect(generate('<svg><input constructor="x"/></svg>')).toContain(
            '<input constructor="x" />',
        );
    });

    it('rejects an attribute named __proto__', () => {
        // the props object compiled from the JSX would read it as the
        // prototype setter and drop the attribute without a word
        expect(() => generate('<svg __proto__="y"/>')).toThrow(
            /in \/x\/icon\.svg: "__proto__" isn’t a valid attribute name/,
        );
    });

    it('reads a minimized attribute as an empty value rather than throwing', () => {
        // the parser's one deliberate leniency: XML requires a value, but the
        // same markup is legal inline in HTML, so it reaches real files
        expect(generate('<svg data-foo><path d="M0 0"/></svg>')).toContain('data-foo=""');
        expect(generate('<svg><path d/></svg>')).toContain('<path d="" />');
    });

    it('rejects a document whose root element isn’t <svg>', () => {
        // the module wraps its root in SVGProps<SVGSVGElement> and spreads
        // onto it, so any other root makes the generated type a lie
        expect(() => generate('<div><span/></div>')).toThrow(
            /root element must be <svg> but found <div> \(1:1\)/,
        );
        expect(() => generate('<symbol><rect/></symbol>')).toThrow(/<symbol>/);
    });

    it('throws on malformed SVG, naming the file and position', () => {
        expect(() => generate('<svg><path></svg>')).toThrow(
            /Invalid SVG in \/x\/icon\.svg: expected <\/path>.*\(1:\d+\)/,
        );
        expect(() => generate('just text')).toThrow(/Invalid SVG/);
        expect(() => generate('<svg>')).toThrow(/unclosed element/);
        expect(() => generate('<!-- no root -->')).toThrow(
            /in \/x\/icon\.svg: no root element found/,
        );
    });
});

describe('getComponentName', () => {
    it('derives Svg-prefixed PascalCase names from file paths', () => {
        expect(getComponentName('/x/icon.svg')).toBe('SvgIcon');
        expect(getComponentName('/x/arrow-left.svg')).toBe('SvgArrowLeft');
        expect(getComponentName('/x/my_icon.svg')).toBe('SvgMyIcon');
        expect(getComponentName('/x/2fast.svg')).toBe('Svg2Fast');
    });
});
