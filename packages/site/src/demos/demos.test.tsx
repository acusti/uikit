// @vitest-environment happy-dom
import { act } from '@testing-library/react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { prerender } from 'react-dom/static';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getPackage, groups } from '../catalog.js';
import { demos, getDemo } from './index.js';

// what a demo fetches from the build (its stats, a stripped sheet) isn’t
// there in a test, as in dev
beforeEach(() => {
    vi.stubGlobal(
        'fetch',
        vi.fn<typeof fetch>(async () => new Response('', { status: 404 })),
    );
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('demos', () => {
    it('belong to packages in the catalog, with unique ids', () => {
        for (const demo of demos) {
            if (demo.packageName == null) continue;
            expect(
                getPackage(demo.packageName.replace('@acusti/', '')),
                demo.id,
            ).toBeDefined();
        }
        expect(new Set(demos.map((demo) => demo.id)).size).toBe(demos.length);
    });

    it('show each demo that belongs to no package as a group’s featured demo', () => {
        const featured = groups.map((group) => group.featured);
        for (const demo of demos) {
            if (demo.packageName != null) continue;
            expect(featured, demo.id).toContain(demo.id);
        }
    });

    it('include every demo a group features', () => {
        for (const group of groups) {
            if (group.featured == null) continue;
            expect(getDemo(group.featured), group.id).toBeDefined();
        }
    });

    it.each(demos)(
        '$id prerenders and hydrates without a mismatch',
        async ({ Component }) => {
            const { prelude } = await prerender(<Component />);
            const html = await new Response(prelude).text();
            const container = document.createElement('div');
            container.innerHTML = html;
            document.body.append(container);
            let root!: Root;
            const onRecoverableError = vi.fn<(error: unknown) => void>();
            await act(async () => {
                root = hydrateRoot(container, <Component />, { onRecoverableError });
            });
            expect(onRecoverableError).not.toHaveBeenCalled();
            act(() => root.unmount());
            container.remove();
        },
    );
});
