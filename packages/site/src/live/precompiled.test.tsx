// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { registry } from '../playground/entries.js';
import Playground from '../playground/Playground.js';
import { getPosition } from './CompiledPanel.js';
import { getPrecompiled } from './precompiled.js';

afterEach(cleanup);

describe('getPrecompiled', () => {
    it('has the code each Playground forks into, so its Compiled tab needs no compiler', () => {
        for (const entry of registry.values()) {
            const onEditCode = vi.fn<(code: string) => void>();
            render(<Playground entry={entry} onEditCode={onEditCode} />);
            fireEvent.click(screen.getByRole('button', { name: 'Edit code' }));
            cleanup();
            const code = onEditCode.mock.calls[0][0];
            const precompiled = getPrecompiled(code);
            expect(precompiled, entry.type).toBeDefined();
            expect(precompiled!.fatal).toBe(false);
            expect(precompiled!.code).toContain('react/compiler-runtime');
            expect(precompiled!.highlighted.map(([text]) => text).join('')).toBe(
                precompiled!.code,
            );
        }
    });

    it('has nothing for a source the build didn’t ship', () => {
        expect(getPrecompiled('export default () => null;')).toBeUndefined();
        expect(getPrecompiled('toString')).toBeUndefined();
    });
});

describe('getPosition', () => {
    it('turns a UTF-8 byte offset into the line and column an editor counts', () => {
        // “é” is two bytes, and “🎨” four bytes but two UTF-16 units
        const source = 'const a = 1;\nconst é = "🎨", b = 2;\n';
        const offset = new TextEncoder().encode(
            source.slice(0, source.indexOf('b')),
        ).length;
        expect(getPosition(source, offset)).toEqual({ column: 17, line: 2 });
    });
});
