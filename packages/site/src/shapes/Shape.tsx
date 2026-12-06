import type { SVGProps } from 'react';

import type { ShapeName } from '../catalog.js';

import Circle from './circle.svg?react';
import Square from './square.svg?react';
import Triangle from './triangle.svg?react';

const SHAPES = { circle: Circle, square: Square, triangle: Triangle };

type Props = SVGProps<SVGSVGElement> & {
    /** drawn as an outline, e.g. for a package in maintenance mode */
    isOutlined?: boolean;
    /**
     * a black keyline around the fill, for a shape shown without its group’s
     * name beside it (cyan and yellow alone are too faint on white)
     */
    hasKeyline?: boolean;
    shape: ShapeName;
};

/** one of the three group shapes, drawn in currentColor and hidden from assistive tech */
export default function Shape({
    className,
    hasKeyline = false,
    isOutlined = false,
    shape,
    ...props
}: Props) {
    const Component = SHAPES[shape];
    return (
        <Component
            aria-hidden
            className={[
                'shape',
                `shape-${shape}`,
                isOutlined ? 'shape-outlined' : '',
                hasKeyline ? 'shape-keyline' : '',
                className,
            ]
                .filter(Boolean)
                .join(' ')}
            focusable="false"
            {...props}
        />
    );
}
