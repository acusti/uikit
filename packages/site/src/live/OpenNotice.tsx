// What came of opening the page’s link, fixed to the top of the window over
// the page, so nothing moves to make room. It’s a popover, so the browser
// dismisses it at Escape or a press anywhere else.
type Props = {
    message: null | string;
    /** called with the message that was dismissed */
    onDismiss: (message: string) => void;
};

export default function OpenNotice({ message, onDismiss }: Props) {
    return (
        // there from the start, empty, because a screen reader announces a
        // change to a live region but not one that arrives with its text
        <div className="link-notice-region" role="status">
            {message == null ? null : (
                // a keyboard dismisses it with Escape
                // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
                <div
                    className="link-notice"
                    // a new popover for each message, because the browser may have
                    // closed the last one already
                    key={message}
                    onClick={(event) => event.currentTarget.hidePopover()}
                    onToggle={(event) => {
                        if (event.newState === 'closed') onDismiss(message);
                    }}
                    popover="auto"
                    ref={showPopover}
                >
                    {message}
                </div>
            )}
        </div>
    );
}

function showPopover(element: HTMLElement | null) {
    element?.showPopover();
}
