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
     * text: its code, diagnostics and the code as highlighted segments
     */
    const compiledSources: Readonly<
        Record<
            string,
            {
                readonly code: string;
                readonly errors: Array<OxcError>;
                readonly fatal: boolean;
                readonly highlighted: ReadonlyArray<readonly [string, string]>;
            }
        >
    >;
    export default compiledSources;
}
