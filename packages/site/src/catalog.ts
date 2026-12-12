import workspaceDependencies from 'virtual:workspace-dependencies';

// The single source for what the site shows: the groups, the packages in
// each, and how they link to each other. The home page, the rail and the
// package pages are all generated from it.

export type Colour = 'cyan' | 'magenta' | 'yellow';

export type Group = {
    readonly colour: Colour;
    /** the id of the demo the home page features for the group (see demos/index.ts) */
    readonly featured?: string;
    readonly id: GroupId;
    readonly name: string;
    readonly role: string;
    readonly shape: ShapeName;
};

export type GroupId = 'data' | 'interface' | 'toolchain';

export type Package = {
    readonly group: GroupId;
    /** whether the package ships a client/browser bundle measured by bundle-badge */
    readonly hasBundleSize: boolean;
    /** the npm package name, e.g. @acusti/dropdown */
    readonly name: string;
    readonly pitch: string;
    /** the last segment of the name, used in the package page’s URL */
    readonly slug: string;
    readonly status: PackageStatus;
    /** its Storybook title (e.g. UIKit/Controls/Dropdown), if it has stories */
    readonly storybook?: string;
};

export type PackageStatus = 'active' | 'maintenance';

export type ShapeName = 'circle' | 'square' | 'triangle';

// Three groups, each with a shape and one of the three process colours:
// Interface the magenta square, Data the yellow triangle and Toolchain the
// cyan circle (the colour of “kit” in the wordmark). The colours are fills
// only; black is for rules and type.
export const groups: ReadonlyArray<Group> = [
    {
        colour: 'magenta',
        featured: 'dropdown-scenario',
        id: 'interface',
        name: 'Interface',
        role: 'Components people touch, and the keyboard layer under them',
        shape: 'square',
    },
    {
        colour: 'yellow',
        featured: 'parsing-stream',
        id: 'data',
        name: 'Data',
        role: 'Making sense of messy text and values',
        shape: 'triangle',
    },
    {
        colour: 'cyan',
        featured: 'site-build',
        id: 'toolchain',
        name: 'Toolchain',
        role: 'How the app is built, styled and shipped',
        shape: 'circle',
    },
];

// status defaults to 'active' and hasBundleSize defaults to true (set to false
// on build-time Vite plugins with no client bundle). The home page says every
// package listed here runs in production in Outlyne, so list only packages it uses.
const listed: ReadonlyArray<
    Omit<Package, 'hasBundleSize' | 'slug' | 'status'> & {
        hasBundleSize?: boolean;
        status?: PackageStatus;
    }
> = [
    {
        group: 'interface',
        name: '@acusti/dropdown',
        pitch: 'A dropdown with search, keyboard control and a panel that stays on screen at the edges of the viewport.',
        storybook: 'UIKit/Controls/Dropdown',
    },
    {
        group: 'interface',
        name: '@acusti/date-picker',
        pitch: 'A month-grid date picker for single dates and ranges, one or two months at a time.',
        storybook: 'UIKit/Controls/DatePicker/DatePicker',
    },
    {
        group: 'interface',
        name: '@acusti/input-text',
        pitch: 'A semi-controlled text input that can grow to several lines and select its text on focus.',
        storybook: 'UIKit/Controls/InputText',
    },
    {
        group: 'interface',
        name: '@acusti/css-value-input',
        pitch: 'A text input for CSS values that knows its units, steps with the arrow keys and validates what you type.',
        storybook: 'UIKit/Controls/CSSValueInput',
    },
    {
        group: 'interface',
        name: '@acusti/use-keyboard-events',
        pitch: 'Document-level keyboard handlers, layered by priority so the right component claims each key.',
        storybook: 'UIKit/Hooks/useKeyboardEvents',
    },
    {
        group: 'data',
        name: '@acusti/parsing',
        pitch: 'Parses JSON that isn’t quite JSON or sits among other text, as in an AI model’s response, even mid-stream.',
    },
    {
        group: 'data',
        name: '@acusti/matchmaking',
        pitch: 'Fuzzy string matching that ranks results the way the person typing expects.',
    },
    {
        group: 'data',
        name: '@acusti/uniquify',
        pitch: 'Makes a name unique among others with a counter: “Untitled”, then “Untitled 2”.',
    },
    {
        group: 'data',
        name: '@acusti/textual',
        pitch: 'Small text utilities: capitalize a title, get initials from a name, a name from an email address.',
    },
    {
        group: 'data',
        name: '@acusti/css-values',
        pitch: 'Reads the number and unit of a CSS value, and adds a default unit where one is missing.',
    },
    {
        group: 'toolchain',
        hasBundleSize: false,
        name: '@acusti/vite-plugin-react-compiler',
        pitch: 'Runs React Compiler in Vite through oxc’s Rust port, on a vetted version of its bindings.',
    },
    {
        group: 'toolchain',
        hasBundleSize: false,
        name: '@acusti/vite-plugin-svg-react',
        pitch: 'Imports SVG files as typed React components, compiled with oxc rather than Babel or SVGR.',
    },
    {
        group: 'toolchain',
        name: '@acusti/sheets',
        pitch: 'Colocated CSS for server-rendered React that stays out of the client’s JavaScript.',
    },
];

export const packages: ReadonlyArray<Package> = listed.map((item) => ({
    ...item,
    hasBundleSize: item.hasBundleSize ?? true,
    slug: item.name.replace(/^@acusti\//, ''),
    status: item.status ?? 'active',
}));

/**
 * Published packages the site leaves out, in maintenance mode: server-side
 * request utilities that don’t fit the React story and are no longer in
 * use, and use-is-out-of-bounds and use-bounding-client-rect, which CSS
 * anchor positioning replaces.
 * Their READMEs on GitHub remain their home.
 */
export const unlisted: ReadonlyArray<string> = [
    '@acusti/appsync-fetch',
    '@acusti/aws-signature-v4',
    '@acusti/post',
    '@acusti/use-bounding-client-rect',
    '@acusti/use-is-out-of-bounds',
];

const packageBySlug = new Map(packages.map((item) => [item.slug, item]));

export function getGroup(id: GroupId): Group {
    const group = groups.find((item) => item.id === id);
    if (group == null) throw new Error(`Unknown group: ${id}`);
    return group;
}

export function getPackage(slug: string): Package | undefined {
    return packageBySlug.get(slug);
}

export function getPackagesInGroup(id: GroupId): ReadonlyArray<Package> {
    return packages.filter((item) => item.group === id);
}

function getDependencyNames(item: Package) {
    return workspaceDependencies[item.name]?.dependencies ?? [];
}

/** what a package reuses from the kit: the listed packages in its dependencies */
export function getBuiltOn(item: Package): ReadonlyArray<Package> {
    const names = getDependencyNames(item);
    return packages.filter((other) => names.includes(other.name));
}

/** the rest of a package’s dependencies, from outside the listed packages */
export function getOutsideDependencies(item: Package): ReadonlyArray<string> {
    return getDependencyNames(item).filter(
        (name) => !packages.some((other) => other.name === name),
    );
}

/** the packages an app installs alongside it (required peer dependencies) */
export function getPeerDependencies(item: Package): ReadonlyArray<string> {
    return workspaceDependencies[item.name]?.peerDependencies ?? [];
}

const BUNDLE_BADGE_ORIGIN = 'https://bundlebadge.acusti.ca';

/** themed minzip SVG URL for a package, coloured to match its group */
export function getBundleBadgeImageURL(item: Package): string {
    const { colour } = getGroup(item.group);
    return `${BUNDLE_BADGE_ORIGIN}/minzip/${item.name}?style=bauhaus&color=${colour}`;
}

/** bundle-badge package page URL (both sizes and past versions) */
export function getBundleBadgePageURL(item: Package): string {
    return `${BUNDLE_BADGE_ORIGIN}/package/${item.name}`;
}

/** what builds on a package: the listed packages that depend on it */
export function getUsedBy(item: Package): ReadonlyArray<Package> {
    return packages.filter((other) => getBuiltOn(other).includes(item));
}
