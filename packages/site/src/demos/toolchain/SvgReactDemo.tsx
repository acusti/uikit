// The SVG playground: an example SVG as written, as OXVG optimizes it and as
// the component @acusti/vite-plugin-svg-react generates from it, for each
// setting of the plugin’s options, with the component live in a Playground.
// The build made every variant (scripts/site-build.mjs), so browsing them
// runs none of the plugin’s code in the browser.
import { Style } from '@acusti/styling';
import { useId, useState } from 'react';
import examples from 'virtual:svg-react-examples';

import Highlighted from '../../Highlighted.js';
import Playground from '../../playground/Playground.js';
import { defineEntry, type RegistryEntry } from '../../playground/registry.js';
import { getVariantKey, type Variant } from '../../svg/variants.js';
import DemoFrame from '../DemoFrame.js';
import toolchainSheet from './toolchain.css?sheet';

type Built = Example['variants'][string];
type Example = (typeof examples)[number];

const OPTIONS = [
    {
        description: 'run OXVG’s default preset over the SVG',
        name: 'optimize',
    },
    { description: 'size the <svg> 1em square', name: 'icon' },
    {
        description: 'keep the <svg>’s width and height; off removes them, icon or not',
        name: 'dimensions',
    },
] as const;

// the plugin’s defaults, but with optimize on, the more telling way to start
const INITIAL_VARIANT: Variant = { dimensions: true, icon: false, optimize: true };

/** the Playground’s entry for an example’s component, built one way */
export function createEntry(example: Example, built: Built): RegistryEntry {
    const { Component } = built;
    return defineEntry<React.SVGProps<SVGSVGElement>, 'aria-label'>({
        callbacks: {},
        controls: {
            'aria-label': {
                description: 'Names the image for assistive tech, with role="img".',
                kind: 'string',
                label: 'aria-label',
                maxLength: 80,
            },
            color: {
                description: built.usesCurrentColor
                    ? 'This SVG paints with currentColor, so color sets it.'
                    : 'This SVG doesn’t use currentColor, so color changes nothing.',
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
            width: {
                description: getWidthNote(built),
                kind: 'css-length',
                label: 'width',
                max: 400,
                min: 0,
            },
        },
        example: {
            'aria-label': 'Example',
            color: '#ffe600',
            role: 'img',
            width: '8rem',
        },
        import: {
            exportName: 'default',
            localName: example.componentName,
            source: `./${example.name}?react`,
        },
        packageName: '@acusti/vite-plugin-svg-react',
        render: (values) => (
            <Component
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
        type: example.componentName,
    });
}

/** what the width prop does to the drawing, as this variant renders it */
function getWidthNote({ hasViewBox, renderedHeight }: Built) {
    if (renderedHeight != null) {
        return `The component sets height="${renderedHeight}", so width pads or crops the drawing instead of scaling it.`;
    }
    return hasViewBox
        ? 'This SVG has a viewBox, so width scales it.'
        : 'This SVG has no viewBox, so width crops or pads it instead of scaling it.';
}

const getText = (segments: Built['highlighted']) =>
    segments.map(([text]) => text).join('');

/** bytes saved, as a share of the original */
const formatSaving = (original: number, optimized: number) =>
    `${Math.round((1 - optimized / original) * 100)}%`;

export default function SvgReactDemo() {
    const id = useId();
    const [exampleIndex, setExampleIndex] = useState(0);
    const [variant, setVariant] = useState(INITIAL_VARIANT);
    const example = examples[exampleIndex]!;
    const built = example.variants[getVariantKey(variant)]!;
    const { optimized, original } = example;
    // whether flipping dimensions changes the module, read from the build’s
    // output rather than mirroring the plugin’s rules
    const flipped =
        example.variants[getVariantKey({ ...variant, dimensions: !variant.dimensions })]!;
    const hasDimensions = getText(flipped.highlighted) !== getText(built.highlighted);
    return (
        <>
            <Playground
                entry={createEntry(example, built)}
                // a new example starts from the example props
                key={example.name}
            />
            <DemoFrame
                lede="Pick an SVG and the plugin’s options: the file as written, what OXVG makes of it, and the module the plugin generates, which the Playground above renders."
                title="What the plugin generates"
            >
                <Style sheet={toolchainSheet} />
                <div aria-label="Example" className="demo-options" role="group">
                    {examples.map((item, index) => (
                        <button
                            aria-pressed={index === exampleIndex}
                            className="demo-option"
                            key={item.name}
                            onClick={() => setExampleIndex(index)}
                            type="button"
                        >
                            {item.name}
                        </button>
                    ))}
                </div>
                <fieldset className="toolchain-svg-options">
                    <legend className="playground-label">Options</legend>
                    {OPTIONS.map(({ description, name }) => (
                        <label className="demo-toggle" key={name}>
                            <input
                                checked={variant[name]}
                                onChange={(event) => {
                                    const { checked } = event.currentTarget;
                                    setVariant((current) => ({
                                        ...current,
                                        [name]: checked,
                                    }));
                                }}
                                type="checkbox"
                            />
                            <span>
                                <code>{name === 'optimize' ? name : `svg.${name}`}</code>:{' '}
                                {description}
                            </span>
                        </label>
                    ))}
                    {hasDimensions ? null : (
                        <p className="toolchain-svg-note">
                            This SVG has no width or height, so dimensions changes nothing
                            unless icon adds them.
                        </p>
                    )}
                </fieldset>
                <div className="demo-cells toolchain-svg-cells">
                    <div className="demo-cell">
                        <h4 className="playground-label" id={`${id}-original`}>
                            {example.name} · {original.bytes} bytes
                        </h4>
                        <div
                            // hidden from assistive tech: it pictures the markup
                            // below, and the Playground above shows the same
                            // SVG with a name
                            aria-hidden
                            className="toolchain-svg-original"
                            // in the page, so currentColor takes the page’s colour,
                            // as it would where the file is inlined
                            // oxlint-disable-next-line react/no-danger
                            dangerouslySetInnerHTML={{ __html: original.markup }}
                        />
                        <Highlighted
                            aria-labelledby={`${id}-original`}
                            className="demo-code demo-code-ink toolchain-svg-code"
                            segments={original.highlighted}
                        />
                    </div>
                    <div className="demo-cell">
                        <h4 className="playground-label" id={`${id}-optimized`}>
                            Optimized · {optimized.bytes} bytes,{' '}
                            {formatSaving(original.bytes, optimized.bytes)} smaller
                        </h4>
                        {variant.optimize ? (
                            <Highlighted
                                aria-labelledby={`${id}-optimized`}
                                className="demo-code demo-code-ink toolchain-svg-code"
                                segments={optimized.highlighted}
                            />
                        ) : (
                            <p className="demo-body demo-empty">
                                optimize is off, so the plugin generates the component
                                from the SVG as written.
                            </p>
                        )}
                    </div>
                    <div className="demo-cell toolchain-svg-component">
                        <h4 className="playground-label" id={`${id}-component`}>
                            {example.name}?react
                        </h4>
                        <Highlighted
                            aria-labelledby={`${id}-component`}
                            className="demo-code demo-code-ink toolchain-svg-code"
                            segments={built.highlighted}
                        />
                    </div>
                </div>
            </DemoFrame>
        </>
    );
}
