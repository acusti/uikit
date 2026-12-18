// @vitest-environment happy-dom
/* eslint-disable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-static-element-interactions */
import { cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    addHandler,
    addHandlers,
    handlersData,
    isEventTargetUsingKeyEvent,
    NON_TEXT_INPUT_TYPES,
} from './handlers.js';
import useKeyboardEvents from './useKeyboardEvents.js';

const noop = () => {}; // eslint-disable-line no-empty-function

describe('@acusti/use-keyboard-events', () => {
    describe('handlers', () => {
        describe('addHandler', () => {
            it('adds the passed-in handler based on eventType and priority', () => {
                const cleanupKeyDownHandler = addHandler({
                    eventType: 'keydown',
                    handler: noop,
                });
                // priority should default to 0, which gets normalized to 50
                expect(handlersData.keydown[50]!.has(noop)).toBe(true);
                expect(handlersData.keydown[0]).toBe(undefined);
                const cleanupKeyPressHandler = addHandler({
                    eventType: 'keypress',
                    handler: noop,
                    priority: 10,
                });
                // priority of 10 normalizes to 60
                expect(handlersData.keypress[60]!.has(noop)).toBe(true);
                expect(handlersData.keypress[50]).toBe(undefined);
                const cleanupKeyUpHandler = addHandler({
                    eventType: 'keyup',
                    handler: noop,
                    priority: -50,
                });
                // minimum priority (-50) normalizes to 0
                expect(handlersData.keyup[0]!.has(noop)).toBe(true);
                expect(handlersData.keyup[50]).toBe(undefined);
                cleanupKeyDownHandler();
                cleanupKeyPressHandler();
                cleanupKeyUpHandler();
            });

            it('returns a cleanup function that removes the added handler from handlersData', () => {
                addHandler({ eventType: 'keydown', handler: noop })();
                addHandler({ eventType: 'keypress', handler: noop, priority: 10 })();
                addHandler({ eventType: 'keyup', handler: noop, priority: -50 })();
                expect(handlersData.keydown[50]).toBe(undefined);
                expect(handlersData.keypress[60]).toBe(undefined);
                expect(handlersData.keyup[0]).toBe(undefined);
            });

            it('resizes the handler arrays on removing a handler when possible to avoid unnecessary iteration', () => {
                const cleanupKeyDownHandler = addHandler({
                    eventType: 'keydown',
                    handler: noop,
                });
                expect(handlersData.keydown.length).toBe(51);
                const cleanupKeyUpHandler = addHandler({
                    eventType: 'keyup',
                    handler: noop,
                    priority: -50,
                });
                expect(handlersData.keyup.length).toBe(1);
                cleanupKeyDownHandler();
                expect(handlersData.keydown.length).toBe(0);
                cleanupKeyUpHandler();
                expect(handlersData.keyup.length).toBe(0);
            });

            it('bounds priority to a minimum of -50 and a maximum of 50', () => {
                const cleanupKeyDownHandler = addHandler({
                    eventType: 'keydown',
                    handler: noop,
                    priority: -1000,
                });
                expect(handlersData.keydown.length).toBe(1);
                const cleanupKeyPressHandler = addHandler({
                    eventType: 'keypress',
                    handler: noop,
                    priority: Infinity,
                });
                expect(handlersData.keypress.length).toBe(101);
                const cleanupKeyUpHandler = addHandler({
                    eventType: 'keyup',
                    handler: noop,
                    priority: 299,
                });
                expect(handlersData.keyup.length).toBe(101);
                cleanupKeyDownHandler();
                expect(handlersData.keydown.length).toBe(0);
                cleanupKeyPressHandler();
                expect(handlersData.keypress.length).toBe(0);
                cleanupKeyUpHandler();
                expect(handlersData.keyup.length).toBe(0);
            });
        });

        describe('addHandlers', () => {
            const EVENT_TYPES = ['keydown', 'keypress', 'keyup'] as const;
            const handleKey = vi.fn<(event: KeyboardEvent) => void>();
            let handlerCleanups: Array<() => void> = [];

            beforeEach(() => {
                handleKey.mockClear();
                handlerCleanups = EVENT_TYPES.map((eventType) =>
                    addHandler({ eventType, handler: handleKey }),
                );
            });

            afterEach(() => {
                for (const cleanupHandler of handlerCleanups) cleanupHandler();
            });

            // a document that belongs to the given window, as each of the
            // documents that a frame loads belongs to the frame’s window
            const createDocumentIn = (frameWindow: object) => {
                const doc = document.implementation.createHTMLDocument();
                Object.defineProperty(doc, 'defaultView', { value: frameWindow });
                return doc;
            };

            const pressKey = (doc: Document, eventType: (typeof EVENT_TYPES)[number]) =>
                doc.body.dispatchEvent(
                    new KeyboardEvent(eventType, { bubbles: true, key: 'ArrowDown' }),
                );

            describe.each(EVENT_TYPES)('for %s events', (eventType) => {
                it('calls the handlers for a key event in the document', () => {
                    const doc = createDocumentIn({});
                    const cleanupListeners = addHandlers(doc);
                    pressKey(doc, eventType);

                    expect(handleKey).toHaveBeenCalledTimes(1);
                    cleanupListeners();
                });

                it('calls the handlers for a document that takes over the window of an earlier one', () => {
                    // A frame that loads a document of its own (a srcdoc,
                    // say) starts on a blank one, and Chromium hands the
                    // blank document’s window on to the one that replaces it
                    const frameWindow = {};
                    const blankDocument = createDocumentIn(frameWindow);
                    const loadedDocument = createDocumentIn(frameWindow);
                    const cleanupBlank = addHandlers(blankDocument);
                    const cleanupLoaded = addHandlers(loadedDocument);
                    pressKey(loadedDocument, eventType);

                    expect(handleKey).toHaveBeenCalledTimes(1);
                    cleanupBlank();
                    cleanupLoaded();
                });

                it('calls the handlers once for a document it was given more than once', () => {
                    // every instance of the hook adds the handlers as it mounts
                    const doc = createDocumentIn({});
                    const cleanupListeners = addHandlers(doc);
                    addHandlers(doc);
                    pressKey(doc, eventType);

                    expect(handleKey).toHaveBeenCalledTimes(1);
                    cleanupListeners();
                });

                it('returns a cleanup function that stops the handlers for every caller', () => {
                    // The listeners are added once however often they are
                    // asked for, so the cleanup from any one call removes
                    // them for all of the callers
                    const doc = createDocumentIn({});
                    const cleanupListeners = addHandlers(doc);
                    addHandlers(doc);
                    cleanupListeners();
                    pressKey(doc, eventType);

                    expect(handleKey).not.toHaveBeenCalled();
                });
            });
        });

        describe('isEventTargetUsingKeyEvent', () => {
            let isUsingKeyEvent: boolean | null = null;
            const handleKeyEvent = (event: React.KeyboardEvent<HTMLElement>) => {
                isUsingKeyEvent = isEventTargetUsingKeyEvent(event.nativeEvent);
            };

            beforeEach(() => {
                isUsingKeyEvent = null;
            });

            afterEach(cleanup);

            it('detects that textual <input>s are using key events triggered on them', async () => {
                const user = userEvent.setup();
                const { rerender } = render(
                    <input onKeyDown={handleKeyEvent} type="text" />,
                );
                const input = screen.getByRole('textbox');
                expect(isUsingKeyEvent).toBe(null);
                await user.type(input, 'A');
                expect(isUsingKeyEvent).toBe(true);
                isUsingKeyEvent = null;

                rerender(<input onKeyUp={handleKeyEvent} type="password" />);
                expect(isUsingKeyEvent).toBe(null);
                await user.type(input, ' ');
                expect(isUsingKeyEvent).toBe(true);
            });

            it('detects that <textarea>s are using key events triggered on them', async () => {
                const user = userEvent.setup();
                const { rerender } = render(<textarea onKeyDown={handleKeyEvent} />);
                const textarea = screen.getByRole('textbox');
                expect(isUsingKeyEvent).toBe(null);
                await user.type(textarea, 'z');
                expect(isUsingKeyEvent).toBe(true);
                isUsingKeyEvent = null;

                rerender(<textarea onKeyUp={handleKeyEvent} />);
                expect(isUsingKeyEvent).toBe(null);
                await user.type(textarea, '{Enter}');
                expect(isUsingKeyEvent).toBe(true);
            });

            it('detects that contenteditable elements are using key events triggered on them', async () => {
                const user = userEvent.setup();
                // const text = 'Lorem ipsum dolor sit amet.';
                const { rerender } = render(
                    <div
                        contentEditable
                        data-testid="contenteditable"
                        onKeyDown={handleKeyEvent}
                    />,
                );
                const element = screen.getByTestId('contenteditable');
                expect(isUsingKeyEvent).toBe(null);
                await user.type(element, 'z');
                expect(isUsingKeyEvent).toBe(true);
                isUsingKeyEvent = null;

                rerender(<div contentEditable onKeyUp={handleKeyEvent} />);
                expect(isUsingKeyEvent).toBe(null);
                await user.type(element, '{Enter}');
                expect(isUsingKeyEvent).toBe(true);
            });

            it('detects that non-interactive elements aren’t using key events triggered on them', async () => {
                const text = 'Lorem ipsum dolor sit amet.';
                render(<p onKeyDown={handleKeyEvent}>{text}</p>);
                expect(isUsingKeyEvent).toBe(null);
                fireEvent.keyDown(screen.getByText(text), { code: 'KeyA', key: 'A' });
                expect(isUsingKeyEvent).toBe(false);
            });

            it('detects that range <input>s use arrow key events', async () => {
                const user = userEvent.setup();
                render(
                    <input defaultValue="1" onKeyDown={handleKeyEvent} type="range" />,
                );
                const input = screen.getByRole('slider');
                expect(isUsingKeyEvent).toBe(null);
                await user.type(input, 'A');
                expect(isUsingKeyEvent).toBe(false);
                isUsingKeyEvent = null;
                await user.type(input, '{ArrowDown}');
                expect(isUsingKeyEvent).toBe(true);
                isUsingKeyEvent = null;
                expect(isUsingKeyEvent).toBe(null);
                await user.type(input, '{ArrowRight}');
                expect(isUsingKeyEvent).toBe(true);
            });

            it('detects that checkbox <input>s use spacebar and enter events', async () => {
                const user = userEvent.setup();
                render(<input onKeyDown={handleKeyEvent} type="checkbox" />);
                const input = screen.getByRole('checkbox');
                expect(isUsingKeyEvent).toBe(null);
                await user.type(input, 'A');
                expect(isUsingKeyEvent).toBe(false);
                isUsingKeyEvent = null;
                await user.type(input, ' ');
                expect(isUsingKeyEvent).toBe(true);
            });
        });

        describe('priority', () => {
            afterEach(cleanup);

            // each hook pushes its name when it handles a keydown on the document
            const renderHandlers = (priorities: Array<number | undefined>) => {
                const calls: Array<string> = [];
                for (const priority of priorities) {
                    renderHook(() =>
                        useKeyboardEvents({
                            onKeyDown: () => {
                                calls.push(String(priority));
                            },
                            priority,
                        }),
                    );
                }
                fireEvent.keyDown(document.body, { key: 'a' });
                return calls;
            };

            it('calls a handler with a fractional priority', () => {
                expect(renderHandlers([0.5])).toEqual(['0.5']);
                cleanup();
                expect(renderHandlers([-49.9])).toEqual(['-49.9']);
            });

            it('orders a fractional priority among whole ones by the nearest whole number', () => {
                // 0.6 rounds to 1, ahead of 0; -0.6 rounds to -1, behind it
                expect(renderHandlers([0, -0.6, 0.6, 2])).toEqual([
                    '2',
                    '0.6',
                    '0',
                    '-0.6',
                ]);
            });

            it('clamps a fractional priority past either end of the range', () => {
                expect(renderHandlers([50.7, -50.7, 0])).toEqual(['50.7', '0', '-50.7']);
            });

            it('treats a priority of NaN as the default of 0', () => {
                expect(renderHandlers([NaN, 1, -1])).toEqual(['1', 'NaN', '-1']);
            });
        });

        describe('NON_TEXT_INPUT_TYPES', () => {
            it('is frozen, because every consumer shares the one instance', () => {
                expect(Object.isFrozen(NON_TEXT_INPUT_TYPES)).toBe(true);
                expect(() =>
                    (NON_TEXT_INPUT_TYPES as Array<string>).push('text'),
                ).toThrow(TypeError);
                expect(NON_TEXT_INPUT_TYPES).not.toContain('text');
            });
        });
    });
});
