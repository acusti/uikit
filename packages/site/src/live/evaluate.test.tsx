// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { evaluate } from './evaluate.js';

afterEach(cleanup);

function getError(source: string) {
    const evaluation = evaluate(source);
    if (evaluation.ok) throw new Error('expected an error');
    return evaluation.error;
}

describe('evaluate', () => {
    it('turns TSX with imports into a component', () => {
        const evaluation = evaluate(`import Dropdown from '@acusti/dropdown';
import { useState } from 'react';

type Props = { label?: string };

export default function Example({ label = 'Ink' }: Props) {
    const [value] = useState<string>('Cyan');
    return (
        <Dropdown label={label}>
            <ul><li>{value}</li></ul>
        </Dropdown>
    );
}`);
        if (!evaluation.ok) throw new Error(evaluation.error.message);
        render(<evaluation.Component />);
        expect(screen.getByText('Ink')).toBeDefined();
    });

    it('reports a syntax error at its line and column', () => {
        expect(
            getError('export default function Example() {\n    const = 1;\n}'),
        ).toEqual({
            column: 11,
            kind: 'transform',
            line: 2,
            message: 'Unexpected token',
        });
    });

    it('reports an error the module throws at its line', () => {
        expect(
            getError(
                "import { useState } from 'react';\n\nnull.boom;\nexport default () => null;",
            ),
        ).toMatchObject({ kind: 'runtime', line: 3 });
    });

    it('reports an import outside the scope at its line', () => {
        const error = getError(
            "import { useState } from 'react';\nimport chunk from 'lodash/chunk';\nexport default () => chunk;",
        );
        expect(error).toMatchObject({ kind: 'runtime', line: 2 });
        expect(error.message).toMatch(/^Can’t import 'lodash\/chunk'\./);
    });

    it('asks for a default export', () => {
        expect(getError('export function Example() { return null; }')).toMatchObject({
            kind: 'runtime',
            message: expect.stringMatching(/^Export the component to render/),
        });
    });

    it('asks for a component, not an element', () => {
        expect(getError('export default <p>Hi</p>;')).toMatchObject({
            message: expect.stringMatching(/^Export the component to render/),
        });
    });

    it('reports a default export that throws when read', () => {
        expect(
            getError(
                "Object.defineProperty(exports, 'default', {\n    get() { throw new Error('no'); },\n});",
            ),
        ).toMatchObject({ kind: 'runtime', line: 2, message: 'Error: no' });
    });

    it('takes the line from the stack, not from a message that names the module', () => {
        expect(
            getError(
                "throw new Error('at live-example.tsx:99:1');\nexport default () => null;",
            ),
        ).toMatchObject({ line: 1 });
    });

    it('reports an error whose stack isn’t a string, without a line', () => {
        expect(
            getError("const error = new Error('odd');\nerror.stack = 42;\nthrow error;"),
        ).toEqual({ kind: 'runtime', line: undefined, message: 'Error: odd' });
    });

    it('accepts a memo component', () => {
        expect(
            evaluate(
                "import { memo } from 'react';\nexport default memo(() => <p>Hi</p>);",
            ).ok,
        ).toBe(true);
    });
});
