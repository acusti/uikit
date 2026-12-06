/** what each call returns, a row per call, values written as JSON */
export default function Outputs({
    label,
    rows,
}: {
    label: string;
    rows: ReadonlyArray<readonly [call: string, result: unknown]>;
}) {
    return (
        // the frame is the container whose width stacks the rows, whether the
        // outputs span the widget or sit in half of it
        <div className="data-outputs-frame">
            <dl aria-label={label} className="data-outputs">
                {rows.map(([call, result]) => (
                    <div className="data-output" key={call}>
                        <dt>
                            <CallText call={call} />
                        </dt>
                        <dd>{formatResult(result)}</dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}

// a call too long for its column breaks at its spaces; one without any (such
// as getMillisecondsFromCSSValue(value)) would break mid-word, so it may also
// break before its arguments
function CallText({ call }: { call: string }) {
    const index = call.indexOf('(');
    if (index <= 0) return call;
    return (
        <>
            {call.slice(0, index)}
            <wbr />
            {call.slice(index)}
        </>
    );
}

// NaN and Infinity aren’t JSON (JSON.stringify writes them as null), so
// they are written as JavaScript writes them
function formatResult(result: unknown) {
    if (typeof result === 'number' && !Number.isFinite(result)) return String(result);
    return JSON.stringify(result);
}
