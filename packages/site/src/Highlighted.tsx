// Highlighted code, as spans: no JS is needed to colour it once rendered.
/** a run of text and its classes (empty for plain text) */
export type Segment = readonly [text: string, classes: string];

type Props = {
    'aria-label'?: string;
    'aria-labelledby'?: string;
    className?: string;
    segments: ReadonlyArray<Segment>;
};

export default function Highlighted({
    'aria-label': label,
    'aria-labelledby': labelledBy,
    className,
    segments,
}: Props) {
    return (
        <pre
            aria-label={label}
            aria-labelledby={labelledBy}
            className={['code-highlight', className].filter(Boolean).join(' ')}
            // focusable so a keyboard can scroll it
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
            tabIndex={0}
        >
            <code>
                {segments.map(([text, classes], index) =>
                    classes === '' ? (
                        text
                    ) : (
                        // the segments never reorder
                        // oxlint-disable-next-line react/no-array-index-key
                        <span className={classes} key={index}>
                            {text}
                        </span>
                    ),
                )}
            </code>
        </pre>
    );
}
