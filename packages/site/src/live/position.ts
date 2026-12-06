// Where a diagnostic is, as an editor shows it. Its own module, so a page
// that shows precompiled diagnostics (the compiler demo) can use it without
// pulling in the Compiled tab and its highlighter, which load lazily.
const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** a UTF-8 byte offset in source, as the line and column an editor shows */
export function getPosition(source: string, offset: number) {
    const before = decoder.decode(encoder.encode(source).slice(0, offset));
    const lines = before.split('\n');
    return { column: lines.at(-1)!.length + 1, line: lines.length };
}
