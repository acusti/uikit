// The SVG playground: an SVG as written, as OXVG optimizes it and as the
// component @acusti/vite-plugin-svg-react generates from it, for each
// setting of the plugin’s options, with the component live in a Playground.
// The build made every variant of the examples (scripts/site-build.mjs), so
// browsing them runs none of the plugin’s code in the browser. A visitor’s
// own SVG goes through the plugin’s code in the browser instead
// (src/svg/visitor.ts), which loads once they reach for it.
import { Style } from '@acusti/styling';
import { type ComponentType, useEffect, useId, useRef, useState } from 'react';
import examples from 'virtual:svg-react-examples';

import Highlighted from '../../Highlighted.js';
import Playground from '../../playground/Playground.js';
import { defineEntry, type RegistryEntry } from '../../playground/registry.js';
import { getVariantKey, type Variant } from '../../svg/variants.js';
import type { BuildFailure, VisitorBuild, VisitorSVG } from '../../svg/visitor.js';
import DemoFrame from '../DemoFrame.js';
import toolchainSheet from './toolchain.css?sheet';

type Built = Example['variants'][string];
type Example = (typeof examples)[number];
type Segments = Built['highlighted'];

/** what the Playground needs to render a component and say how its props act */
type Live = Pick<Built, 'hasViewBox' | 'renderedHeight' | 'usesCurrentColor'> & {
    Component: ComponentType<React.SVGProps<SVGSVGElement>>;
};
/** an SVG and its component, from an example or a visitor’s build */
type Named = { componentName: string; name: string };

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

/** the Playground’s entry for an SVG’s component, built one way */
export function createEntry(example: Named, built: Live): RegistryEntry {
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
function getWidthNote({ hasViewBox, renderedHeight }: Live) {
    if (renderedHeight != null) {
        return `The component sets height="${renderedHeight}", so width pads or crops the drawing instead of scaling it.`;
    }
    return hasViewBox
        ? 'This SVG has a viewBox, so width scales it.'
        : 'This SVG has no viewBox, so width crops or pads it instead of scaling it.';
}

const getText = (segments: Segments) => segments.map(([text]) => text).join('');

/** the optimized size against the original’s, as a share of it */
function formatSaving(original: number, optimized: number) {
    const change = Math.round((1 - optimized / original) * 100);
    // OXVG can grow a small SVG, by spelling out what it shortened ids to
    return change < 0 ? `${-change}% larger` : `${change}% smaller`;
}

// the visitor’s pipeline, loaded once they point at or focus “Your SVG”,
// or pick it
const loadVisitor = () => import('../../svg/visitor.js');

// how long typing pauses before a paste is rebuilt
const DEBOUNCE_MS = 150;

const VISITOR = 'visitor';
const PASTED_NAME = 'pasted.svg';

type VisitorResult =
    | { build: VisitorBuild; source: VisitorSVG; variant: Variant }
    /** the pipeline’s chunk didn’t load (offline, or replaced by a deploy) */
    | { loadError: string; source: VisitorSVG; variant: Variant };

export default function SvgReactDemo() {
    const id = useId();
    const [selected, setSelected] = useState<number | typeof VISITOR>(0);
    const [variant, setVariant] = useState(INITIAL_VARIANT);
    const [visitorSVG, setVisitorSVG] = useState<VisitorSVG>({
        name: PASTED_NAME,
        svg: '',
    });
    // a new paste or upload, as against an edit to the one in the textarea
    const [revision, setRevision] = useState(0);
    // the input picked last, which a slower read of an earlier file mustn’t replace
    const latestInput = useRef(0);
    const isVisitor = selected === VISITOR;
    const visitorResult = useVisitorBuild(isVisitor ? visitorSVG : null, variant);

    let shown: null | Shown = null;
    // whether flipping dimensions changes the module
    let hasDimensions = true;
    if (isVisitor) {
        if (visitorResult != null && 'build' in visitorResult) {
            shown = fromVisitor(visitorResult.build);
            const { build } = visitorResult;
            hasDimensions = 'failure' in build || build.hasDimensions;
        }
    } else {
        const example = examples[selected]!;
        const built = example.variants[getVariantKey(variant)]!;
        shown = fromExample(example, built, variant);
        // read from the build’s output rather than mirroring the plugin’s rules
        const flipped =
            example.variants[
                getVariantKey({ ...variant, dimensions: !variant.dimensions })
            ]!;
        hasDimensions = getText(flipped.highlighted) !== getText(built.highlighted);
    }
    const isPending =
        isVisitor &&
        visitorSVG.svg !== '' &&
        (visitorResult == null ||
            visitorResult.source !== visitorSVG ||
            visitorResult.variant !== variant);
    const prefetch = () => {
        loadVisitor().then(
            ({ prefetchOptimizer }) => {
                if (variant.optimize) prefetchOptimizer();
            },
            // a build loads it again, and says if it can’t
            () => undefined,
        );
    };
    const { module } = shown ?? {};
    const live = module != null && 'Component' in module ? (module as Live) : null;

    return (
        <>
            {shown != null && live != null ? (
                <Playground
                    entry={createEntry(shown, live)}
                    // a new SVG starts from the example props
                    key={isVisitor ? `${VISITOR}:${revision}` : shown.name}
                />
            ) : null}
            <DemoFrame
                lede="Pick an SVG, or bring your own, and the plugin’s options: the file as written, what OXVG makes of it, and the module the plugin generates, which the Playground above renders."
                title="What the plugin generates"
            >
                <Style sheet={toolchainSheet} />
                <div aria-label="SVG" className="demo-options" role="group">
                    {examples.map((item, index) => (
                        <button
                            aria-pressed={index === selected}
                            className="demo-option"
                            key={item.name}
                            onClick={() => setSelected(index)}
                            type="button"
                        >
                            {item.name}
                        </button>
                    ))}
                    <button
                        aria-pressed={isVisitor}
                        className="demo-option"
                        onClick={() => setSelected(VISITOR)}
                        onFocus={prefetch}
                        onPointerEnter={prefetch}
                        type="button"
                    >
                        Your SVG
                    </button>
                </div>
                {isVisitor ? (
                    <div className="toolchain-svg-input">
                        <label className="demo-field">
                            <span className="demo-field-label">Paste an SVG</span>
                            <textarea
                                onChange={(event) => {
                                    latestInput.current += 1;
                                    setVisitorSVG({
                                        name: PASTED_NAME,
                                        svg: event.currentTarget.value,
                                    });
                                }}
                                onPaste={() => setRevision((current) => current + 1)}
                                placeholder='<svg xmlns="http://www.w3.org/2000/svg" …'
                                rows={6}
                                spellCheck={false}
                                value={visitorSVG.svg}
                            />
                        </label>
                        <label className="demo-field">
                            <span className="demo-field-label">or upload one</span>
                            <input
                                accept=".svg,image/svg+xml"
                                onChange={(event) => {
                                    const file = event.currentTarget.files?.[0];
                                    if (file == null) return;
                                    const input = ++latestInput.current;
                                    void file.text().then((svg) => {
                                        if (input !== latestInput.current) return;
                                        setRevision((current) => current + 1);
                                        setVisitorSVG({ name: file.name, svg });
                                    });
                                }}
                                type="file"
                            />
                        </label>
                    </div>
                ) : null}
                <fieldset className="toolchain-svg-options">
                    <legend className="playground-label">Options</legend>
                    {OPTIONS.map(({ description, name }) => (
                        <label className="demo-toggle" key={name}>
                            <input
                                checked={variant[name]}
                                onChange={(event) => {
                                    const { checked } = event.currentTarget;
                                    if (name === 'optimize' && checked && isVisitor) {
                                        prefetch();
                                    }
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
                {isPending ? (
                    <p className="demo-body toolchain-svg-status" role="status">
                        Generating…
                    </p>
                ) : null}
                {isVisitor && visitorSVG.svg === '' ? (
                    <p className="demo-body demo-empty">
                        Paste an SVG or upload one to see what the plugin makes of it. It
                        renders in this page, scripts and styles included.
                    </p>
                ) : null}
                {visitorResult != null && 'loadError' in visitorResult ? (
                    <p className="demo-body" role="alert">
                        The playground’s code didn’t load. Reload the page to try again.
                    </p>
                ) : null}
                {shown == null ? null : <Panes id={id} shown={shown} />}
            </DemoFrame>
        </>
    );
}

/** the visitor’s SVG built with a variant, rebuilt as either changes */
function useVisitorBuild(source: null | VisitorSVG, variant: Variant) {
    const [result, setResult] = useState<null | VisitorResult>(null);
    useEffect(() => {
        if (source == null || source.svg === '') return;
        let isCurrent = true;
        const timer = setTimeout(() => {
            loadVisitor()
                .then(({ buildVisitorSVG }) => buildVisitorSVG(source, variant))
                .then(
                    (build) => {
                        if (isCurrent) setResult({ build, source, variant });
                    },
                    (error: unknown) => {
                        // the note doesn’t say why; the console should
                        console.error(error);
                        if (isCurrent) {
                            setResult({ loadError: String(error), source, variant });
                        }
                    },
                );
        }, DEBOUNCE_MS);
        return () => {
            isCurrent = false;
            clearTimeout(timer);
        };
    }, [source, variant]);
    // the last result stays on screen while the next one builds
    return source == null || source.svg === '' ? null : result;
}

/** what the panes show for an SVG with one variant of the options */
type Shown = Named & {
    module:
        | { failure: BuildFailure }
        | ({ evaluationError?: string; highlighted: Segments } & Partial<Live>);
    optimized: null | { bytes: number; highlighted: Segments };
    original: { bytes: number; highlighted: Segments; markup: string };
};

function fromExample(example: Example, built: Built, variant: Variant): Shown {
    return {
        componentName: example.componentName,
        module: built,
        name: example.name,
        optimized: variant.optimize ? example.optimized : null,
        original: example.original,
    };
}

function fromVisitor(build: VisitorBuild): Shown {
    const { componentName, name, optimized, original } = build;
    if ('failure' in build) {
        return { componentName, module: build, name, optimized, original };
    }
    const { evaluation, ...module } = build;
    return {
        componentName,
        module: evaluation.ok
            ? { ...module, Component: evaluation.Component as Live['Component'] }
            : { ...module, evaluationError: evaluation.error.message },
        name,
        optimized,
        original,
    };
}

/** why a visitor’s SVG has no module, in words for the pane it replaces */
function describeFailure({ column, line, message, stage }: BuildFailure) {
    if (stage === 'parse') {
        return line == null ? message : `Line ${line}, column ${column}: ${message}`;
    }
    if (stage === 'crashed') {
        return `OXVG’s WASM build crashed on this SVG, which says nothing about whether the SVG is valid, and the optimizer restarted: ${message}`;
    }
    if (stage === 'failedToStart')
        return `The playground’s worker didn’t load: ${message}`;
    if (stage === 'compile') return `The module didn’t compile: ${message}`;
    if (stage === 'unavailable') {
        return `OXVG didn’t load (${message}), so this SVG can’t be optimized here. Turn optimize off to see the module generated from the SVG as written.`;
    }
    return message;
}

function Panes({ id, shown }: { id: string; shown: Shown }) {
    const { module, optimized, original } = shown;
    const failure = 'failure' in module ? module.failure : null;
    return (
        <div className="demo-cells toolchain-svg-cells">
            <div className="demo-cell">
                <h4 className="playground-label" id={`${id}-original`}>
                    {shown.name} · {original.bytes} bytes
                </h4>
                <div
                    // hidden from assistive tech: it pictures the markup
                    // below, and the Playground above shows the same SVG
                    // with a name
                    aria-hidden
                    className="toolchain-svg-original"
                    // in the page, so currentColor takes the page’s colour,
                    // as it would where the file is inlined; a visitor’s SVG
                    // renders unisolated (plans/showcase-site.md)
                    // oxlint-disable-next-line react/no-danger
                    dangerouslySetInnerHTML={{ __html: original.markup }}
                />
                <Highlighted
                    aria-labelledby={`${id}-original`}
                    className="demo-code demo-code-ink toolchain-svg-code"
                    segments={original.highlighted}
                />
            </div>
            {failure == null ? (
                <>
                    <div className="demo-cell">
                        {optimized == null ? (
                            <>
                                <h4 className="playground-label">Optimized</h4>
                                <p className="demo-body demo-empty">
                                    optimize is off, so the plugin generates the component
                                    from the SVG as written.
                                </p>
                            </>
                        ) : (
                            <>
                                <h4 className="playground-label" id={`${id}-optimized`}>
                                    Optimized · {optimized.bytes} bytes,{' '}
                                    {formatSaving(original.bytes, optimized.bytes)}
                                </h4>
                                <Highlighted
                                    aria-labelledby={`${id}-optimized`}
                                    className="demo-code demo-code-ink toolchain-svg-code"
                                    segments={optimized.highlighted}
                                />
                            </>
                        )}
                    </div>
                    <div className="demo-cell toolchain-svg-component">
                        <h4 className="playground-label" id={`${id}-component`}>
                            {shown.name}?react
                        </h4>
                        <Highlighted
                            aria-labelledby={`${id}-component`}
                            className="demo-code demo-code-ink toolchain-svg-code"
                            segments={'highlighted' in module ? module.highlighted : []}
                        />
                        {'evaluationError' in module && module.evaluationError != null ? (
                            <p className="demo-body" role="alert">
                                The module didn’t run: {module.evaluationError}
                            </p>
                        ) : null}
                    </div>
                </>
            ) : (
                <div className="demo-cell">
                    <h4 className="playground-label">
                        {failure.stage === 'parse' ? 'Invalid SVG' : 'No module'}
                    </h4>
                    <p className="demo-body" role="alert">
                        {describeFailure(failure)}
                    </p>
                </div>
            )}
        </div>
    );
}
