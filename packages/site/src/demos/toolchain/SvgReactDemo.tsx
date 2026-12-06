// An SVG imported with ?react, its props driven from a Playground’s props
// panel, beside the module the plugin generates for it.
import { Style } from '@acusti/styling';
import { useId } from 'react';
import generated from 'virtual:svg-react-examples';

import Playground from '../../playground/Playground.js';
import { defineEntry } from '../../playground/registry.js';
import Triangle from '../../shapes/triangle.svg?react';
import DemoFrame from '../DemoFrame.js';
import toolchainSheet from './toolchain.css?sheet';

export const SVG_FILE = 'src/shapes/triangle.svg';

export const triangleEntry = defineEntry<React.SVGProps<SVGSVGElement>, 'aria-label'>({
    callbacks: {},
    controls: {
        'aria-label': {
            description: 'Names the image for assistive tech, with role="img".',
            kind: 'string',
            label: 'aria-label',
            maxLength: 80,
        },
        color: {
            description: 'The triangle fills with currentColor, so color sets it.',
            kind: 'string',
            label: 'color',
            maxLength: 40,
        },
        role: {
            description:
                'img makes it an image named by aria-label. none hides it as decoration, but only once aria-label is empty: browsers ignore none on an element with a name.',
            kind: 'enum',
            label: 'role',
            options: ['img', 'none'],
        },
        width: { kind: 'css-length', label: 'width', max: 400, min: 0 },
    },
    example: {
        'aria-label': 'Data',
        color: '#ffe600',
        role: 'img',
        width: '8rem',
    },
    import: {
        exportName: 'default',
        localName: 'Triangle',
        source: './triangle.svg?react',
    },
    packageName: '@acusti/vite-plugin-svg-react',
    render: (values) => (
        <Triangle
            aria-label={
                typeof values['aria-label'] === 'string'
                    ? values['aria-label']
                    : undefined
            }
            className="toolchain-svg"
            color={typeof values.color === 'string' ? values.color : undefined}
            role={typeof values.role === 'string' ? values.role : undefined}
            width={typeof values.width === 'string' ? values.width : undefined}
        />
    ),
    type: 'Triangle',
});

export default function SvgReactDemo() {
    const id = useId();
    return (
        <>
            <Playground entry={triangleEntry} />
            <DemoFrame
                lede="The plugin turns the file into this module at build time: the SVG as JSX, with the props spread on the root, compiled by oxc. No SVGR, no Babel."
                title="What the plugin generates"
            >
                <Style sheet={toolchainSheet} />
                <h4 className="playground-label" id={`${id}-code`}>
                    {SVG_FILE.replace(/^src\//, '')}?react
                </h4>
                <pre
                    aria-labelledby={`${id}-code`}
                    className="demo-code demo-code-ink toolchain-code"
                    // focusable so a keyboard can scroll it
                    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
                    tabIndex={0}
                >
                    {generated[SVG_FILE]}
                </pre>
            </DemoFrame>
        </>
    );
}
