// The SVG playground: an SVG as written, as OXVG optimizes it and as the
// component @acusti/vite-plugin-svg-react generates from it, for each
// setting of the plugin’s options, with the component live in a Playground.
// The build made every variant of the examples (scripts/site-build.mjs), so
// browsing them runs none of the plugin’s code in the browser. A visitor’s
// own SVG goes through the plugin’s code in the browser instead
// (src/svg/visitor.ts), which loads once they reach for it.
import { Style } from '@acusti/sheets';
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
type Live = Pick<Built, 'currentColor' | 'hasViewBox' | 'renderedHeight'> & {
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
                description:
                    built.currentColor !== 'none'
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
    // the plugin prefixes each id with one derived from the file’s path, so
    // ids stay unique on a page, which can make a small SVG larger
    return change < 0 ? `${-change}% larger` : `${change}% smaller`;
}

// the visitor’s pipeline, loaded once they point at or focus “Your SVG”,
// or pick it
const loadVisitor = () => import('../../svg/visitor.js');

// how long typing pauses before a paste is rebuilt
const DEBOUNCE_MS = 150;
// how long a build runs before it says so: most finish sooner, and OXVG’s
// first load doesn’t
const SLOW_BUILD_MS = 400;

const VISITOR = 'visitor';
const PASTED_NAME = 'pasted.svg';

/** the visitor’s SVG, and which paste or upload it came from */
type VisitorInput = VisitorSVG & { revision: number };

type VisitorResult =
    | { build: VisitorBuild; source: VisitorInput; variant: Variant }
    /** the pipeline’s chunk didn’t load (offline, or replaced by a deploy) */
    | { loadError: string; source: VisitorInput; variant: Variant };

/** what the Playground renders: a component, and when to start it afresh */
type PlaygroundState = { key: string; live: Live; named: Named };

export default function SvgReactDemo() {
    const id = useId();
    const [selected, setSelected] = useState<number | typeof VISITOR>(0);
    const [variant, setVariant] = useState(INITIAL_VARIANT);
    // revision counts new SVGs, a paste that replaces the box or an upload,
    // as against edits to the one in the box
    const [visitorSVG, setVisitorSVG] = useState<VisitorInput>({
        name: PASTED_NAME,
        revision: 0,
        svg: '',
    });
    // the input picked last, which a slower read of an earlier file mustn’t replace
    const latestInput = useRef(0);
    // why the file picked last couldn’t be read, until the next input
    const [readError, setReadError] = useState<null | string>(null);
    // whether the paste on its way replaces everything in the box
    const isReplacingPaste = useRef(false);
    const isVisitor = selected === VISITOR;
    const visitorResult = useVisitorBuild(isVisitor ? visitorSVG : null, variant);

    let shown: null | Shown = null;
    let current: null | PlaygroundState = null;
    // whether flipping dimensions changes the module
    let hasDimensions = true;
    if (isVisitor) {
        if (visitorResult != null && 'build' in visitorResult) {
            const { build, source } = visitorResult;
            shown = fromVisitor(build);
            hasDimensions = 'failure' in build || build.hasDimensions;
            if ('live' in shown.module && shown.module.live != null) {
                // a new SVG starts from the example props
                const key = `${VISITOR}:${source.revision}`;
                current = { key, live: shown.module.live, named: shown };
            }
        }
    } else {
        const example = examples[selected]!;
        const built = example.variants[getVariantKey(variant)]!;
        shown = fromExample(example, built, variant);
        current = { key: example.name, live: built, named: example };
        // read from the build’s output rather than mirroring the plugin’s rules
        const flipped =
            example.variants[
                getVariantKey({ ...variant, dimensions: !variant.dimensions })
            ]!;
        hasDimensions = getText(flipped.highlighted) !== getText(built.highlighted);
    }

    // the Playground keeps the last component that built while the
    // visitor’s SVG is empty, half typed or invalid, so the page doesn’t jump
    // and its props survive a typo; the panes say what’s wrong
    const [lastPlayground, setLastPlayground] = useState(current);
    if (
        current != null &&
        (current.key !== lastPlayground?.key ||
            current.live.Component !== lastPlayground.live.Component)
    ) {
        setLastPlayground(current);
    }
    const playground = current ?? lastPlayground;

    const isPending =
        isVisitor &&
        visitorSVG.svg !== '' &&
        (visitorResult == null ||
            visitorResult.source !== visitorSVG ||
            visitorResult.variant !== variant);
    const isSlow = useIsLasting(isPending, SLOW_BUILD_MS);
    const loadError =
        visitorResult != null && 'loadError' in visitorResult
            ? visitorResult.loadError
            : null;
    const failure =
        shown != null && 'failure' in shown.module ? shown.module.failure : null;
    // the paste box uses a build’s failure only when it matches what’s in it,
    // not while an edit rebuilds
    const boxFailure = isPending ? null : failure;
    const isInvalid = boxFailure?.stage === 'parse' || boxFailure?.stage === 'optimize';

    /** reads a picked or dropped file into the box, as a new SVG named for it */
    const pickFile = (file: File) => {
        const order = ++latestInput.current;
        setReadError(null);
        file.text().then(
            (svg) => {
                if (order !== latestInput.current) return;
                setVisitorSVG((last) => ({
                    name: file.name,
                    revision: last.revision + 1,
                    svg,
                }));
            },
            // moved, deleted or unreadable since it was picked
            (error: unknown) => {
                if (order !== latestInput.current) return;
                const reason = error instanceof Error ? error.message : String(error);
                setReadError(`${file.name} couldn’t be read: ${reason}`);
            },
        );
    };

    // the chunk is small, so pointing at “Your SVG” loads it
    const prefetchPipeline = () => {
        // a build loads it again, and says if it can’t
        loadVisitor().catch(() => undefined);
    };
    // OXVG’s WASM is megabytes, so it waits for the visitor to pick “Your
    // SVG” or reach for the paste box
    const prefetchOXVG = (isOptimizing: boolean) => {
        loadVisitor().then(
            ({ prefetchOptimizer }) => {
                if (isOptimizing) prefetchOptimizer();
            },
            () => undefined,
        );
    };

    return (
        <>
            {playground == null ? null : (
                <Playground
                    entry={createEntry(playground.named, playground.live)}
                    key={playground.key}
                />
            )}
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
                        onClick={() => {
                            setSelected(VISITOR);
                            prefetchOXVG(variant.optimize);
                        }}
                        onFocus={prefetchPipeline}
                        onPointerEnter={prefetchPipeline}
                        type="button"
                    >
                        Your SVG
                    </button>
                </div>
                {isVisitor ? (
                    // a drop target only, for a file dropped on the paste box
                    // or the upload button, which the browser would otherwise
                    // open in place of the page; the fields in it take the
                    // keyboard and the pointer
                    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions
                    <div
                        className="toolchain-svg-input"
                        onDragOver={(event) => {
                            // text dragged into the paste box is the box’s to insert
                            if (event.dataTransfer.types.includes('Files')) {
                                event.preventDefault();
                            }
                        }}
                        onDrop={(event) => {
                            const file = event.dataTransfer.files[0];
                            if (file == null) return;
                            event.preventDefault();
                            pickFile(file);
                        }}
                    >
                        <label className="demo-field">
                            <span className="demo-field-label">Paste an SVG</span>
                            <textarea
                                aria-describedby={
                                    boxFailure == null ? undefined : `${id}-failure`
                                }
                                aria-invalid={isInvalid}
                                onChange={(event) => {
                                    const svg = event.currentTarget.value;
                                    const isNew = isReplacingPaste.current;
                                    isReplacingPaste.current = false;
                                    latestInput.current += 1;
                                    setReadError(null);
                                    setVisitorSVG((last) =>
                                        isNew
                                            ? {
                                                  name: PASTED_NAME,
                                                  revision: last.revision + 1,
                                                  svg,
                                              }
                                            : {
                                                  // an edit keeps an upload’s name
                                                  // until the box is emptied
                                                  name:
                                                      svg === ''
                                                          ? PASTED_NAME
                                                          : last.name,
                                                  revision: last.revision,
                                                  svg,
                                              },
                                    );
                                }}
                                onFocus={() => prefetchOXVG(variant.optimize)}
                                onPaste={(event) => {
                                    const { selectionEnd, selectionStart, value } =
                                        event.currentTarget;
                                    isReplacingPaste.current =
                                        selectionStart === 0 &&
                                        selectionEnd === value.length;
                                    // only for this paste: one that changes nothing
                                    // fires no change, and mustn’t make the next
                                    // edit a new SVG
                                    setTimeout(() => {
                                        isReplacingPaste.current = false;
                                    });
                                }}
                                placeholder='<svg xmlns="http://www.w3.org/2000/svg" …'
                                rows={6}
                                spellCheck={false}
                                value={visitorSVG.svg}
                            />
                        </label>
                        <div className="demo-field">
                            <span className="demo-field-label" id={`${id}-upload`}>
                                or upload one
                            </span>
                            {/*
                             * the browser’s own control can’t take the site’s
                             * look, and would say “No file chosen” once it’s
                             * cleared, so it’s hidden, and the label’s button
                             * and file name stand in for it
                             */}
                            <label className="toolchain-svg-file">
                                <input
                                    aria-describedby={`${id}-file`}
                                    // the button’s visible text too, which voice
                                    // control targets it by
                                    aria-labelledby={`${id}-upload ${id}-choose`}
                                    className="visually-hidden"
                                    accept=".svg,image/svg+xml"
                                    onChange={(event) => {
                                        const input = event.currentTarget;
                                        const file = input.files?.[0];
                                        // so picking the same file again starts it over
                                        input.value = '';
                                        if (file == null) return;
                                        pickFile(file);
                                    }}
                                    type="file"
                                />
                                <span
                                    aria-hidden
                                    className="demo-option"
                                    id={`${id}-choose`}
                                >
                                    Choose a file
                                </span>
                                <span
                                    className="toolchain-svg-file-name"
                                    id={`${id}-file`}
                                >
                                    {visitorSVG.name === PASTED_NAME
                                        ? 'No file chosen'
                                        : visitorSVG.name}
                                </span>
                            </label>
                        </div>
                        {readError == null ? null : (
                            <p className="toolchain-svg-note" role="alert">
                                {readError}
                            </p>
                        )}
                        <p className="toolchain-svg-status" role="status">
                            {isSlow ? (
                                'Generating…'
                            ) : (
                                <span className="visually-hidden">
                                    {describeOutcome(shown, isPending)}
                                </span>
                            )}
                        </p>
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
                                        prefetchOXVG(true);
                                    }
                                    setVariant((last) => ({
                                        ...last,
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
                {isVisitor && visitorSVG.svg === '' ? (
                    <p className="demo-body demo-empty">
                        Paste an SVG or upload one to see what the plugin makes of it. It
                        renders in this page, scripts and styles included.
                    </p>
                ) : null}
                {loadError == null ? null : (
                    <p className="demo-body" role="alert">
                        The playground’s code didn’t load. Reload the page to try again.
                    </p>
                )}
                {shown == null ? null : <Panes id={id} shown={shown} />}
            </DemoFrame>
        </>
    );
}

/** whether a condition has held for at least a given time */
function useIsLasting(condition: boolean, ms: number) {
    const [isLasting, setIsLasting] = useState(false);
    useEffect(() => {
        if (!condition) return;
        const timer = setTimeout(() => setIsLasting(true), ms);
        return () => {
            clearTimeout(timer);
            setIsLasting(false);
        };
    }, [condition, ms]);
    return condition && isLasting;
}

/** the visitor’s SVG built with a variant, rebuilt as either changes */
function useVisitorBuild(source: null | VisitorInput, variant: Variant) {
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
        | {
              /** why the module didn’t run, when it didn’t */
              evaluationError: null | string;
              highlighted: Segments;
              live: Live | null;
          };
    optimized: null | { bytes: number; highlighted: Segments };
    original: { bytes: number; highlighted: Segments; markup: string };
};

function fromExample(example: Example, built: Built, variant: Variant): Shown {
    return {
        componentName: example.componentName,
        module: { evaluationError: null, highlighted: built.highlighted, live: built },
        name: example.name,
        optimized: variant.optimize ? example.optimized : null,
        original: {
            ...example.original,
            markup: getText(example.original.highlighted),
        },
    };
}

function fromVisitor(build: VisitorBuild): Shown {
    const { componentName, name, optimized, original } = build;
    if ('failure' in build) {
        return { componentName, module: build, name, optimized, original };
    }
    const { currentColor, evaluation, hasViewBox, highlighted, renderedHeight } = build;
    return {
        componentName,
        module: evaluation.ok
            ? {
                  evaluationError: null,
                  highlighted,
                  live: {
                      Component: evaluation.Component as Live['Component'],
                      currentColor,
                      hasViewBox,
                      renderedHeight,
                  },
              }
            : { evaluationError: evaluation.error.message, highlighted, live: null },
        name,
        optimized,
        original,
    };
}

/** what the status region reads out once a build of the visitor’s SVG settles */
function describeOutcome(shown: null | Shown, isPending: boolean) {
    if (shown == null || isPending) return '';
    const { module } = shown;
    if ('failure' in module) {
        const description = describeFailure(module.failure);
        return module.failure.stage === 'parse'
            ? `Invalid SVG. ${description}`
            : `No module. ${description}`;
    }
    return module.evaluationError == null
        ? `Generated ${shown.componentName}.`
        : `The module didn’t run: ${module.evaluationError}`;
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
            {'failure' in module ? (
                <div className="demo-cell toolchain-svg-failure">
                    <h4 className="playground-label">
                        {module.failure.stage === 'parse' ? 'Invalid SVG' : 'No module'}
                    </h4>
                    {/* the status region announces it, and the paste box points here */}
                    <p className="demo-body" id={`${id}-failure`}>
                        {describeFailure(module.failure)}
                    </p>
                </div>
            ) : (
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
                            segments={module.highlighted}
                        />
                        {module.evaluationError == null ? null : (
                            <p className="demo-body">
                                The module didn’t run: {module.evaluationError}
                            </p>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}
