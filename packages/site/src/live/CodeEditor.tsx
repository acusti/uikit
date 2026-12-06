// A CodeMirror 6 editor for TSX. It’s styled entirely by the site’s CSS:
// the highlighter only adds tok-* classes (code.css), the same ones
// highlight.ts gives code shown without an editor.
import {
    defaultKeymap,
    history,
    historyKeymap,
    indentWithTab,
} from '@codemirror/commands';
import { javascript } from '@codemirror/lang-javascript';
import {
    bracketMatching,
    indentOnInput,
    indentUnit,
    syntaxHighlighting,
} from '@codemirror/language';
import { EditorState, type Extension, StateEffect, StateField } from '@codemirror/state';
import {
    Decoration,
    type DecorationSet,
    EditorView,
    keymap,
    lineNumbers,
} from '@codemirror/view';
import { classHighlighter } from '@lezer/highlight';
import { useEffect, useRef } from 'react';

type Props = {
    /** names the editor for assistive technology */
    'aria-label': string;
    /** ids of the elements that describe it: the error, the keyboard hint */
    'aria-describedby'?: string;
    /** an editor line to mark as the one an error comes from */
    errorLine?: number;
    onChange?: (value: string) => void;
    /** the text to start from: the editor owns its text from then on */
    value: string;
};

const setErrorLine = StateEffect.define<number | undefined>();

const errorLineDecoration = Decoration.line({ class: 'cm-error-line' });

// the marked line, kept on its line as the text around it changes
const errorLineField = StateField.define<DecorationSet>({
    create: () => Decoration.none,
    provide: (field) => EditorView.decorations.from(field),
    update(decorations, transaction) {
        let next = decorations.map(transaction.changes);
        for (const effect of transaction.effects) {
            if (!effect.is(setErrorLine)) continue;
            const line = effect.value;
            next =
                line == null || line < 1 || line > transaction.state.doc.lines
                    ? Decoration.none
                    : Decoration.set(
                          errorLineDecoration.range(
                              transaction.state.doc.line(line).from,
                          ),
                      );
        }
        return next;
    },
});

export default function CodeEditor({
    'aria-describedby': describedBy,
    'aria-label': label,
    errorLine,
    onChange,
    value,
}: Props) {
    const containerRef = useRef<HTMLDivElement>(null);
    const viewRef = useRef<EditorView | null>(null);
    // the latest onChange, read by the listener the view was created with
    const onChangeRef = useRef(onChange);
    // what the view is created with: it owns its text from then on
    const initialRef = useRef({ describedBy, label, value });

    useEffect(() => {
        onChangeRef.current = onChange;
    }, [onChange]);

    // one view per mount
    useEffect(() => {
        const parent = containerRef.current;
        if (parent == null) return;
        const { value: doc, ...options } = initialRef.current;
        const view = new EditorView({
            parent,
            state: EditorState.create({
                doc,
                extensions: getExtensions({ ...options, onChange: onChangeRef }),
            }),
        });
        viewRef.current = view;
        return () => {
            view.destroy();
            viewRef.current = null;
        };
    }, []);

    useEffect(() => {
        viewRef.current?.dispatch({ effects: setErrorLine.of(errorLine) });
    }, [errorLine]);

    return <div className="live-code-editor code-highlight" ref={containerRef} />;
}

function getExtensions({
    describedBy,
    label,
    onChange,
}: {
    describedBy?: string;
    label: string;
    onChange: { current: Props['onChange'] };
}): Array<Extension> {
    const attributes: Record<string, string> = { 'aria-label': label };
    if (describedBy != null) attributes['aria-describedby'] = describedBy;
    return [
        lineNumbers(),
        bracketMatching(),
        EditorState.tabSize.of(4),
        indentUnit.of('    '),
        javascript({ jsx: true, typescript: true }),
        syntaxHighlighting(classHighlighter),
        EditorView.contentAttributes.of(attributes),
        errorLineField,
        history(),
        indentOnInput(),
        // Tab indents; Escape then Tab (or Ctrl-M) moves focus on, as
        // CodeMirror’s tab focus mode does
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        EditorView.updateListener.of((update) => {
            if (update.docChanged) onChange.current?.(update.state.doc.toString());
        }),
    ];
}
