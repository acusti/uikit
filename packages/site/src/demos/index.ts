// The bespoke demos: one or more for each package that isn’t a component
// (the Data utilities, the Vite plugins, styling), shown on its package page
// above any Playgrounds, and featured on the home page where catalog.ts
// names one for a group.
import type { ComponentType } from 'react';

export type Demo = {
    Component: ComponentType;
    /** what catalog.ts names to feature it */
    id: string;
    /** the package whose page shows it */
    packageName: string;
};

export const demos: ReadonlyArray<Demo> = [];

export function getDemo(id: string): Demo | undefined {
    return demos.find((demo) => demo.id === id);
}

export function getDemosForPackage(packageName: string): ReadonlyArray<Demo> {
    return demos.filter((demo) => demo.packageName === packageName);
}
