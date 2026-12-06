import { Style } from '@acusti/styling';

import { groups } from '../catalog.js';
import Shape from '../shapes/Shape.js';
import posterSheet from './poster.css?sheet';
import stageSheet from './stage.css?sheet';

// a timeline-to-be: one glyph per op, in its node’s group colour
const TIMELINE = [0, 0, 1, 2, 0, 2, 1, 1, 2, 0, 2, 1, 0, 1].map((index) => groups[index]);

export default function Stage() {
    return (
        <>
            <Style sheet={posterSheet} />
            <Style sheet={stageSheet} />
            <section aria-labelledby="stage-title" className="poster surface-ink">
                <h1 className="poster-title" id="stage-title">
                    stage
                </h1>
                <p className="poster-lede">
                    A page you compose from kit components. Every change is an operation
                    in an event log you can undo, scrub through and share as a link. It
                    isn’t built yet.
                </p>
                <ol aria-hidden className="stage-timeline">
                    {TIMELINE.map((group, index) => (
                        <li data-colour={group.colour} key={index}>
                            <Shape hasKeyline shape={group.shape} />
                        </li>
                    ))}
                </ol>
            </section>
        </>
    );
}
