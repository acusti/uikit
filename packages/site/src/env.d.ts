/// <reference types="vite/client" />
/// <reference types="@acusti/styling/client" />
/// <reference types="@acusti/vite-plugin-svg-react/client" />

/** the year the site was built in (vite.config.js) */
declare const __BUILD_YEAR__: number;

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
    /**
     * the module vite-plugin-svg-react generates for each SVG, by its path
     * from the site root, as highlighted segments
     */
    const examples: Readonly<
        Record<string, { readonly highlighted: ReadonlyArray<readonly [string, string]> }>
    >;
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
