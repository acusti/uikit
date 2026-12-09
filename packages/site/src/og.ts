// What a link to each page shows in a preview: its Open Graph image, drawn
// at build time from the card each route describes here (scripts/og.mjs),
// and the title and description the page already has.
import {
    type Colour,
    getGroup,
    groups,
    type Package,
    packages,
    type ShapeName,
} from './catalog.js';
import type { Route } from './router.js';

/**
 * where the site is served, for the absolute URLs a preview needs: a
 * deploy preview’s own URL there, so its pages preview with its own images
 */
export const SITE_URL = __SITE_URL__;

/** the site’s description, for the home page and its preview */
export const SITE_DESCRIPTION =
    'Small, separately published packages for building React apps: components, hooks, data utilities and Vite plugins.';

export type OGCard = {
    eyebrow: string;
    /** the title is the site’s name, drawn as its wordmark */
    isWordmark?: boolean;
    lede: string;
    shapes: Array<{ colour: Colour; isOutlined?: boolean; shape: ShapeName }>;
    title: string;
};

type OGImage = {
    /** what the card says, for those who can’t see it */
    alt: string;
    card: OGCard;
    path: string;
};

const HOME_IMAGE = '/og/home.png';

/** the size scripts/og.mjs draws each image at */
export const OG_IMAGE_SIZE = { height: 630, width: 1200 };

/** a route’s preview image; a page with no card of its own uses the home page’s */
export function getOGImage(route: Route) {
    const path =
        route.kind === 'package' ? getPackageImagePath(route.package) : HOME_IMAGE;
    return getOGImages().find((image) => image.path === path)!;
}

function getPackageImagePath(item: Package) {
    return `/og/${item.slug}.png`;
}

/** every preview image the build draws */
export function getOGImages(): Array<OGImage> {
    return [
        {
            alt: `uikit: ${SITE_DESCRIPTION}`,
            card: {
                eyebrow: 'uikit.acusti.ca',
                isWordmark: true,
                lede: SITE_DESCRIPTION,
                shapes: groups.map(({ colour, shape }) => ({ colour, shape })),
                title: 'uikit',
            },
            path: HOME_IMAGE,
        },
        ...packages.map((item) => {
            const group = getGroup(item.group);
            return {
                alt: `${item.name}: ${item.pitch}`,
                card: {
                    eyebrow: `@acusti · ${group.name}`,
                    lede: item.pitch,
                    shapes: [
                        {
                            colour: group.colour,
                            isOutlined: item.status === 'maintenance',
                            shape: group.shape,
                        },
                    ],
                    title: item.slug,
                },
                path: getPackageImagePath(item),
            };
        }),
    ];
}
