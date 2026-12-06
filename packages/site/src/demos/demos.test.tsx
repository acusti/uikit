// @vitest-environment happy-dom
import { act } from '@testing-library/react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { getPackage, groups } from '../catalog.js';
import { demos, getDemo } from './index.js';

describe('demos', () => {
    it('belong to packages in the catalog, with unique ids', () => {
        for (const demo of demos) {
            expect(
                getPackage(demo.packageName.replace('@acusti/', '')),
                demo.id,
            ).toBeDefined();
        }
        expect(new Set(demos.map((demo) => demo.id)).size).toBe(demos.length);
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
            const html = renderToString(<Component />);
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
