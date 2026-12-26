// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react';
import { startTransition } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { demos } from './demos/index.js';
import { lazyModule, markHydrated } from './lazyModule.js';
import { playgroundByPackage } from './playground/packages.js';

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

// the chunk a stale deploy or a dropped connection fails to load
function createFailing() {
    return lazyModule<object>('src/Missing.tsx', () =>
        Promise.reject(new TypeError('Failed to fetch dynamically imported module')),
    );
}

describe('lazyModule', () => {
    // the path is how the prerender finds a module’s chunk to preload
    it.each<[string, { load: () => Promise<unknown>; path: string }]>([
        ...demos.map(({ Component, id }): [string, typeof Component] => [id, Component]),
        ...Object.entries(playgroundByPackage).map(
            ([name, Playground]): [string, NonNullable<typeof Playground>] => [
                `the Playground of ${name}`,
                Playground!,
            ],
        ),
    ])('%s names the module it loads', async (_name, Component) => {
        const root = new URL('../', import.meta.url);
        expect(await Component.load()).toBe(
            await import(/* @vite-ignore */ new URL(Component.path, root).pathname),
        );
    });

    // these two run in order: the first is before the page has hydrated,
    // which markHydrated ends for every test after it

    it('shows a note when its chunk fails on the page’s first load', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const reload = vi
            .spyOn(window.location, 'reload')
            .mockImplementation(() => undefined);
        const Failing = createFailing();
        render(<Failing />);
        expect((await screen.findByRole('alert')).textContent).toBe(
            'This demo couldn’t load. Reload the page to try again.',
        );
        // a reload would fail the same way, again and again
        expect(reload).not.toHaveBeenCalled();
    });

    it('reloads the page when its chunk fails on a client navigation', async () => {
        markHydrated();
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const reload = vi
            .spyOn(window.location, 'reload')
            .mockImplementation(() => undefined);
        const Failing = createFailing();
        // the router renders the next page in a transition
        const Page = ({ next }: { next: boolean }) => (
            <main>{next ? <Failing /> : <p>Leaving</p>}</main>
        );
        const { container, rerender } = render(<Page next={false} />);
        act(() => startTransition(() => rerender(<Page next />)));
        await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce());
        // the module never resolves, so the page being left stays until then
        expect(container.textContent).toBe('Leaving');
        expect(screen.queryByRole('alert')).toBeNull();
    });
});
