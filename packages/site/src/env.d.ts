/// <reference types="vite/client" />
/// <reference types="@acusti/sheets/client" />
/// <reference types="@acusti/vite-plugin-svg-react/client" />

/** the year the site was built in (vite.config.js) */
declare const __BUILD_YEAR__: number;

/** the URL the site is served at, for a link preview’s absolute URLs (vite.config.js) */
declare const __SITE_URL__: string;

declare module 'virtual:workspace-dependencies' {
    /**
     * the names in each workspace package’s `dependencies` and its required
     * `peerDependencies`, by package name
     */
    const manifestsByName: Readonly<
        Record<
            string,
            {
                readonly dependencies: ReadonlyArray<string>;
                readonly peerDependencies: ReadonlyArray<string>;
            }
        >
    >;
    export default manifestsByName;
}

declare module 'virtual:compiled-sources' {
    import type { OxcError } from '@oxc-transform-react/binding-wasm32-wasip1';

    /**
     * what the plugin emits for each source the site ships, keyed by source
     * text: its code, diagnostics and the code as highlighted segments (and,
     * for the compiler demo’s examples, the source too)
     */
    const compiledSources: Readonly<
        Record<
            string,
            {
                readonly code: string;
                readonly errors: Array<OxcError>;
                readonly fatal: boolean;
                readonly highlighted: ReadonlyArray<readonly [string, string]>;
                /** the source highlighted, for the compiler demo’s examples */
                readonly sourceHighlighted?: ReadonlyArray<readonly [string, string]>;
            }
        >
    >;
    export default compiledSources;
}

declare module 'virtual:svg-react-examples' {
    import type { ComponentType, SVGProps } from 'react';

    type Segments = ReadonlyArray<readonly [string, string]>;

    /**
     * the SVG playground’s examples (scripts/site-build.mjs): each as written
     * and as optimized, and for each variant of the options (keyed by
     * getVariantKey in src/svg/variants.ts), the component the plugin builds,
     * its TSX, and what its markup says about how props act on it
     */
    const examples: ReadonlyArray<{
        /** what the plugin names the component, such as SvgTriangle */
        readonly componentName: string;
        readonly name: string;
        readonly optimized: { readonly bytes: number; readonly highlighted: Segments };
        readonly original: {
            readonly bytes: number;
            readonly highlighted: Segments;
        };
        readonly variants: Readonly<
            Record<
                string,
                {
                    readonly acceptsFill: boolean;
                    readonly acceptsStroke: boolean;
                    readonly Component: ComponentType<SVGProps<SVGSVGElement>>;
                    readonly currentColor:
                        | 'inner'
                        | 'none'
                        | 'root-both'
                        | 'root-fill'
                        | 'root-stroke';
                    readonly hasRootFill: boolean;
                    readonly hasViewBox: boolean;
                    /** the root’s height and width in the markup, before the options apply */
                    readonly height: null | string;
                    readonly highlighted: Segments;
                    /** the root’s height as the component renders it, if any */
                    readonly renderedHeight: null | string;
                    readonly width: null | string;
                }
            >
        >;
    }>;
    export default examples;
}

declare module 'virtual:site-stats' {
    /**
     * the client build’s numbers, in the server build only: null in dev and
     * on the client (src/demos/toolchain/stats.ts types them)
     */
    const stats: unknown;
    export default stats;
}

declare module 'virtual:oxvg-wasm-bytes' {
    /**
     * gives OXVG’s node build the bytes of its .wasm, which it reads with
     * readFileSync as it starts (scripts/svg-react-browser.mjs)
     */
    export function setWASMBytes(bytes: Uint8Array): void;
}

declare module 'virtual:package-usage/*' {
    import type { ComponentType } from 'react';

    /** a package’s Quick Start and Key Props/Options/Exports component */
    const Usage: ComponentType<object>;
    export default Usage;
}
