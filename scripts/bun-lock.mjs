// This file lives in acusti/uikit, and outlyne/outlyne keeps a byte-identical
// copy; see lockfile-commits.mjs.
//
// bun.lock is JSON plus trailing commas: after the last member of every
// multi-line object and array, and after the last item of a platform list,
// which Bun writes on one line (`"os": [ "linux", "android", ]`). Strings are
// matched first and kept whole, so a comma before a bracket inside one stays.
export function parseBunLock(text) {
    return JSON.parse(
        text.replace(
            /"(?:[^"\\]|\\.)*"|,(\s*[}\]])/g,
            (match, closer) => closer ?? match,
        ),
    );
}
