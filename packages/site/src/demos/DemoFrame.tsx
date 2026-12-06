import { Style } from '@acusti/styling';
import { type ReactNode, useId } from 'react';

import frameSheet from '../playground/frame.css?sheet';
import demoSheet from './demo.css?sheet';

type Props = {
    /** buttons for the header, beside the title */
    actions?: ReactNode;
    children: ReactNode;
    /** the element id, for a link to the demo from another page */
    id?: string;
    /** a sentence under the title on what to try */
    lede?: ReactNode;
    title: string;
};

/**
 * The frame every bespoke demo sits in: a heavy ink border and a header with
 * its title. It uses the header, title, button and label classes of
 * frame.css, which the Playground renders too, so the two read as one family
 * and can’t drift apart.
 */
export default function DemoFrame({
    actions,
    children,
    id: elementId,
    lede,
    title,
}: Props) {
    const id = useId();
    return (
        <section aria-labelledby={`${id}-title`} className="demo" id={elementId}>
            <Style sheet={frameSheet} />
            <Style sheet={demoSheet} />
            <header className="playground-header">
                <div className="demo-heading">
                    <h3 className="playground-title" id={`${id}-title`}>
                        {title}
                    </h3>
                    {lede == null ? null : <p className="demo-lede">{lede}</p>}
                </div>
                {actions == null ? null : (
                    <div className="playground-actions">{actions}</div>
                )}
            </header>
            {children}
        </section>
    );
}
