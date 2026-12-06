/// <reference types="vite/client" />
/// <reference types="@acusti/styling/client" />
/// <reference types="@acusti/vite-plugin-svg-react/client" />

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
