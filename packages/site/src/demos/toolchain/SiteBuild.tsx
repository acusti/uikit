// “How this site is built”: the numbers the site’s own build gathered about
// the Toolchain packages at work on it.
import { Style } from '@acusti/styling';
import { Suspense } from 'react';

import { getPackage } from '../../catalog.js';
import { getPackagePath } from '../../router.js';
import DemoFrame from '../DemoFrame.js';
import { formatKB, type SiteStats, useSiteStats } from './stats.js';
import toolchainSheet from './toolchain.css?sheet';

/** the demo’s element id, for a link to it on the home page */
export const SITE_BUILD_ID = 'site-build';

export default function SiteBuild() {
    return (
        <DemoFrame
            id={SITE_BUILD_ID}
            lede="Gathered while this page was built, from the same build that serves it."
            title="How this site is built"
        >
            <Style sheet={toolchainSheet} />
            <Suspense
                fallback={<p className="demo-body">Reading the build’s numbers…</p>}
            >
                <Numbers />
            </Suspense>
        </DemoFrame>
    );
}

function count(value: number, noun: string) {
    return `${value} ${noun}${value === 1 ? '' : 's'}`;
}

function Figures({ stats }: { stats: SiteStats }) {
    const { compiler, css, javaScript, svg } = stats;
    const sheetsInJavaScript = css.sheets.filter((sheet) => sheet.inJavaScript).length;
    // only the sheets whose text the build didn’t find in the JavaScript
    const keptOut = css.sheets.filter((sheet) => !sheet.inJavaScript);
    const keptOutBytes = keptOut.reduce((total, sheet) => total + sheet.bytes, 0);
    const keptOutGzipBytes = keptOut.reduce((total, sheet) => total + sheet.gzipBytes, 0);
    const components = compiler.site.components + compiler.kit.components;
    const hooks = compiler.site.hooks + compiler.kit.hooks;
    const styling = getPackage('styling');
    const compilerPlugin = getPackage('vite-plugin-react-compiler');
    const svgPlugin = getPackage('vite-plugin-svg-react');
    return (
        <div className="demo-cells toolchain-figures">
            <figure className="demo-cell toolchain-figure">
                <p className="toolchain-number">
                    {(keptOutBytes / 1000).toFixed(1)}
                    <span className="toolchain-unit"> KB</span>
                </p>
                <figcaption className="toolchain-caption">
                    of CSS kept out of the client’s JavaScript by{' '}
                    {styling == null ? (
                        'styling'
                    ) : (
                        <a href={getPackagePath(styling)}>styling</a>
                    )}
                    , in {count(keptOut.length, 'sheet')} ({formatKB(keptOutGzipBytes)}{' '}
                    gzipped). Each page carries the sheets it uses in its HTML. The
                    client’s JavaScript ({formatKB(javaScript.entryBytes)} that every page
                    loads, {formatKB(javaScript.bytes)} with what loads on demand, such as
                    the live editor) holds{' '}
                    {sheetsInJavaScript === 0
                        ? 'none of their text'
                        : `the text of ${count(sheetsInJavaScript, 'other sheet')}`}
                    . (The kit’s components, built as libraries, still carry their own CSS
                    in it.)
                </figcaption>
            </figure>
            <figure className="demo-cell toolchain-figure">
                <p className="toolchain-number">{components + hooks}</p>
                <figcaption className="toolchain-caption">
                    components and hooks memoized by React Compiler through{' '}
                    {compilerPlugin == null ? (
                        'vite-plugin-react-compiler'
                    ) : (
                        <a href={getPackagePath(compilerPlugin)}>
                            vite-plugin-react-compiler
                        </a>
                    )}
                    : {count(compiler.site.components, 'component')} and{' '}
                    {count(compiler.site.hooks, 'hook')} in the site, and{' '}
                    {count(compiler.kit.components, 'component')} and{' '}
                    {count(compiler.kit.hooks, 'hook')} in the kit packages it uses.
                </figcaption>
            </figure>
            <figure className="demo-cell toolchain-figure">
                <p className="toolchain-number">{svg.length}</p>
                <figcaption className="toolchain-caption">
                    SVG files imported as React components with{' '}
                    {svgPlugin == null ? (
                        'vite-plugin-svg-react'
                    ) : (
                        <a href={getPackagePath(svgPlugin)}>vite-plugin-svg-react</a>
                    )}
                    :
                    <span className="toolchain-files">
                        {svg.map((file) => (
                            <code key={file}>{file.replace(/^src\//, '')}</code>
                        ))}
                    </span>
                </figcaption>
            </figure>
        </div>
    );
}

function Numbers() {
    const stats = useSiteStats();
    if (stats == null) {
        // in dev nothing has been built; in production, the fetch failed
        if (!import.meta.env.DEV) {
            return (
                <p className="demo-body">
                    The build’s numbers didn’t load. Reload the page to try again.
                </p>
            );
        }
        return (
            <p className="demo-body">
                These numbers come from a production build: run <code>bun run build</code>{' '}
                in packages/site, then <code>bun run preview</code>.
            </p>
        );
    }
    return <Figures stats={stats} />;
}
