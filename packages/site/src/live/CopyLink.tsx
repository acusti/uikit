// “Copy link”, and a popup under it that says what came of the copy, over
// the page rather than in it, so nothing moves to make room
import Dropdown from '@acusti/dropdown';
import { type MouseEvent, useRef, useState } from 'react';

import { type CopyNotice, prefetchShareLink } from './useShareLink.js';

type Props = {
    disabled: boolean;
    /** copies the link, and resolves to what came of it */
    onCopy: () => Promise<CopyNotice | null>;
};

/**
 * Every time the popup opens, it makes one copy. `Dropdown` opens on the
 * press of the pointer, before a field being typed in loses the focus and
 * commits its text, and a press can still end off the button. So the pointer
 * is kept from it, and a click on the button opens it by pressing Enter.
 */
export default function CopyLink({ disabled, onCopy }: Props) {
    const buttonRef = useRef<HTMLButtonElement>(null);
    // what came of this open’s copy, or null while it’s under way
    const [notice, setNotice] = useState<CopyNotice | null>(null);
    // counts closes, so a copy that finishes after its popup closed says nothing
    const closeCountRef = useRef(0);

    const handleOpen = async () => {
        const closeCount = closeCountRef.current;
        const result = await onCopy();
        if (closeCount === closeCountRef.current) setNotice(result);
    };

    const handleClose = () => {
        closeCountRef.current++;
        setNotice(null);
    };

    const pressKey = (key: string) => {
        buttonRef.current?.dispatchEvent(
            new window.KeyboardEvent('keydown', { bubbles: true, key }),
        );
    };

    return (
        <Dropdown
            className="playground-copy-link"
            disabled={disabled}
            hasItems={false}
            onClose={handleClose}
            onOpen={() => void handleOpen()}
        >
            <button
                className="playground-button"
                disabled={disabled}
                onClick={() => pressKey('Enter')}
                onFocus={prefetchShareLink}
                onMouseDown={stopPropagation}
                onMouseUp={stopPropagation}
                onPointerEnter={prefetchShareLink}
                ref={buttonRef}
                type="button"
            >
                Copy link
            </button>
            <div className="playground-copy-notice">
                <p role="status">{notice?.message ?? 'Copying the link…'}</p>
                {notice?.url == null ? null : (
                    <input
                        aria-label="Link to this Playground"
                        // the next thing to do is copy it, and the press that
                        // asked for the link is what brought it here
                        // oxlint-disable-next-line jsx-a11y/no-autofocus
                        autoFocus
                        onFocus={(event) => event.currentTarget.select()}
                        // Dropdown leaves Escape in a text field to the field,
                        // but this one has nothing to undo
                        onKeyDown={(event) => {
                            if (event.key === 'Escape') pressKey('Escape');
                        }}
                        readOnly
                        value={notice.url}
                    />
                )}
            </div>
        </Dropdown>
    );
}

function stopPropagation(event: MouseEvent) {
    event.stopPropagation();
}
