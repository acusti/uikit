// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import {
    Activity,
    type MouseEvent,
    StrictMode,
    type SubmitEvent,
    useEffect,
    useState,
} from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import Dropdown, { type Item, type Props } from './Dropdown.js';

afterEach(cleanup);

// longer than the 90ms that Dropdown waits before a submit closes it
const waitPastCloseDelay = () => new Promise((resolve) => setTimeout(resolve, 150));

describe('@acusti/dropdown', () => {
    it('renders its contents as a dropdown menu with an empty button to trigger it when it’s rendered with a single child', async () => {
        const user = userEvent.setup();
        render(
            <Dropdown>
                <ul data-testid="dropdown-list">
                    <li>0px</li>
                    <li>4px</li>
                    <li>9px</li>
                    <li>18px</li>
                    <li>36px</li>
                    <li>54px</li>
                    <li>72px</li>
                    <li>144px</li>
                    <li>167px</li>
                    <li>198px</li>
                </ul>
            </Dropdown>,
        );

        const trigger = screen.getByRole('button');
        expect(trigger.innerHTML).toBe('');
        await user.click(trigger);
        expect(screen.getByTestId('dropdown-list')).toBeTruthy();
    });

    it('renders the first child as a trigger and the second child as a dropdown when given two children', async () => {
        const user = userEvent.setup();
        render(
            <Dropdown>
                File
                <ul data-testid="file-menu">
                    <li>New Window</li>
                    <li>New Private Window</li>
                    <li>New Tab</li>
                    <li>New Empty Tab Group</li>
                    <li>Open File…</li>
                    <li>Open Location…</li>
                    <li className="separator" />
                    <li>Close Window</li>
                    <li>Close All Window</li>
                    <li>Close Tab</li>
                    <li>Save As…</li>
                    <li className="separator" />
                    <li>Print…</li>
                </ul>
            </Dropdown>,
        );

        const trigger = screen.getByRole('button');
        expect(trigger.innerHTML).toBe('File');
        await user.click(trigger);
        expect(screen.getByTestId('file-menu')).toBeTruthy();
    });

    it('renders a non-string label value', () => {
        render(
            <Dropdown label={0}>
                <ul data-testid="dropdown-list">
                    <li>Item</li>
                </ul>
            </Dropdown>,
        );

        expect(screen.getByText('0')).toBeTruthy();
    });

    it('renders dropdown items inside .uktdropdown-content', async () => {
        const user = userEvent.setup();
        render(
            <Dropdown>
                Menu
                <ul data-testid="dropdown-list">
                    <li>Item</li>
                </ul>
            </Dropdown>,
        );

        await user.click(screen.getByRole('button', { name: 'Menu' }));

        expect(
            screen.getByText('Item', {
                selector: '.uktdropdown-body .uktdropdown-content li',
            }),
        ).toBeTruthy();
    });

    describe('ARIA attributes', () => {
        it('links the generated button trigger to the menu popup', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown>
                    Menu
                    <ul>
                        <li>New Window</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Menu' });
            expect(trigger.getAttribute('aria-expanded')).toBe('false');
            expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
            expect(trigger.getAttribute('aria-controls')).toBeTruthy();

            await user.click(trigger);

            const popup = screen.getByRole('menu');
            expect(trigger.getAttribute('aria-expanded')).toBe('true');
            expect(trigger.getAttribute('aria-controls')).toBe(popup.id);
        });

        it('uses listbox semantics for searchable dropdowns', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown isSearchable>
                    <ul>
                        <li>Arizona</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('combobox');
            expect(trigger.getAttribute('aria-expanded')).toBe('false');
            expect(trigger.getAttribute('aria-haspopup')).toBe('listbox');

            await user.click(trigger);

            const popup = screen.getByRole('listbox');
            expect(trigger.getAttribute('aria-expanded')).toBe('true');
            expect(trigger.getAttribute('aria-controls')).toBe(popup.id);
        });

        it('declares the searchable trigger a combobox', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown isSearchable label="State">
                    <ul>
                        <li>Arizona</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('combobox', { name: 'State' });
            // aria-expanded isn’t supported on textbox in ARIA 1.2, so the
            // role is what makes the disclosure state legal here
            expect(trigger.getAttribute('aria-expanded')).toBe('false');
            expect(trigger.getAttribute('aria-autocomplete')).toBe('list');

            await user.click(trigger);
            expect(trigger.getAttribute('aria-expanded')).toBe('true');
        });

        it('declares a custom text input trigger a combobox when searchable', async () => {
            render(
                <Dropdown isSearchable>
                    <input aria-label="state" />
                    <ul>
                        <li>Arizona</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('combobox', { name: 'state' });
            expect(trigger.getAttribute('aria-autocomplete')).toBe('list');
        });

        it('does not put combobox on a custom trigger that merely wraps an input', () => {
            render(
                <Dropdown isSearchable>
                    <div>
                        <input aria-label="state" />
                    </div>
                    <ul>
                        <li>Arizona</li>
                    </ul>
                </Dropdown>,
            );

            // role=combobox belongs on the input itself; putting it on a
            // wrapper is the deprecated ARIA 1.1 shape
            expect(screen.queryByRole('combobox')).toBeNull();
            expect(screen.getByRole('textbox', { name: 'state' })).toBeTruthy();
        });

        it('does not declare a textarea trigger a combobox', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown isSearchable>
                    <textarea aria-label="notes" />
                    <ul>
                        <li>Arizona</li>
                    </ul>
                </Dropdown>,
            );

            // combobox is a single-line input; a textarea is multi-line, so
            // the role would misdescribe it
            expect(screen.queryByRole('combobox')).toBeNull();
            const trigger = screen.getByRole('textbox', { name: 'notes' });
            expect(trigger.hasAttribute('aria-autocomplete')).toBe(false);
            // aria-expanded isn’t supported on textbox either
            expect(trigger.hasAttribute('aria-expanded')).toBe(false);
            // aria-haspopup is, so it stays
            expect(trigger.getAttribute('aria-haspopup')).toBe('listbox');

            await user.click(trigger);

            // still a text input for naming, so it can’t name the listbox
            expect(screen.getByRole('listbox').hasAttribute('aria-labelledby')).toBe(
                false,
            );
        });

        it('does not override a consumer-set role or aria-autocomplete', () => {
            render(
                <Dropdown isSearchable>
                    <input aria-autocomplete="both" aria-label="state" role="searchbox" />
                    <ul>
                        <li>Arizona</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('searchbox', { name: 'state' });
            expect(trigger.getAttribute('aria-autocomplete')).toBe('both');
        });

        it('leaves a non-searchable trigger as a plain button', () => {
            render(
                <Dropdown>
                    Menu
                    <ul>
                        <li>New Window</li>
                    </ul>
                </Dropdown>,
            );

            expect(screen.queryByRole('combobox')).toBeNull();
            expect(screen.getByRole('button', { name: 'Menu' })).toBeTruthy();
        });

        it('uses dialog semantics when the dropdown has no selectable items', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    Settings
                    <form>
                        <label>
                            Full name
                            <input name="name" />
                        </label>
                    </form>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Settings' });
            expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');

            await user.click(trigger);

            const popup = screen.getByRole('dialog');
            expect(trigger.getAttribute('aria-expanded')).toBe('true');
            expect(trigger.getAttribute('aria-controls')).toBe(popup.id);
        });

        it('adds default ARIA props to custom triggers without replacing consumer values', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown>
                    <button
                        aria-controls="custom-popup"
                        aria-expanded
                        aria-haspopup="tree"
                        type="button"
                    >
                        Custom
                    </button>
                    <ul>
                        <li>Custom Item</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Custom' });
            expect(trigger.getAttribute('aria-controls')).toBe('custom-popup');
            expect(trigger.getAttribute('aria-expanded')).toBe('true');
            expect(trigger.getAttribute('aria-haspopup')).toBe('tree');

            await user.click(trigger);

            expect(screen.getByRole('menu').id).not.toBe('custom-popup');
            expect(trigger.getAttribute('aria-expanded')).toBe('true');
        });

        it('fills missing ARIA props on custom triggers', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown>
                    <button type="button">Custom</button>
                    <ul>
                        <li>Custom Item</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Custom' });
            expect(trigger.getAttribute('aria-expanded')).toBe('false');
            expect(trigger.getAttribute('aria-haspopup')).toBe('menu');

            await user.click(trigger);

            const popup = screen.getByRole('menu');
            expect(trigger.getAttribute('aria-expanded')).toBe('true');
            expect(trigger.getAttribute('aria-controls')).toBe(popup.id);
        });
    });

    describe('popup accessible name', () => {
        it('names the dialog body after its trigger', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    Settings
                    <form>
                        <label>
                            Full name
                            <input name="name" />
                        </label>
                    </form>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Settings' }));

            expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy();
        });

        it('names the menu body after its trigger', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown>
                    Menu
                    <ul>
                        <li>New Window</li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Menu' }));

            expect(screen.getByRole('menu', { name: 'Menu' })).toBeTruthy();
        });

        it('prefers props.label over the trigger as the name source', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown label="Alignment">
                    <ul>
                        <li>Left</li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button'));

            expect(screen.getByRole('menu', { name: 'Alignment' })).toBeTruthy();
        });

        it('names a searchable listbox from props.label', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown isSearchable label="State">
                    <ul>
                        <li>Arizona</li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('combobox'));

            expect(screen.getByRole('listbox', { name: 'State' })).toBeTruthy();
        });

        it('leaves a label-less searchable listbox unnamed rather than naming it after the input’s value', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown isSearchable>
                    <ul>
                        <li>Arizona</li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('combobox'));

            // aria-labelledby resolves a text input to its value, so pointing
            // the listbox at the generated input would name it after whatever
            // has been typed. Such a dropdown has no name for its trigger
            // either — props.label is the fix for both.
            expect(screen.getByRole('listbox').hasAttribute('aria-labelledby')).toBe(
                false,
            );
        });

        it('does not name the listbox after a custom text input trigger’s value', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown isSearchable>
                    <input aria-label="state" />
                    <ul>
                        <li>Arizona</li>
                    </ul>
                </Dropdown>,
            );

            const input = screen.getByRole('combobox');
            await user.click(input);
            fireEvent.input(input, { target: { value: 'Ariz' } });

            expect(screen.getByRole('listbox').hasAttribute('aria-labelledby')).toBe(
                false,
            );
        });

        it('does not name the menu after a non-searchable custom text input trigger’s value', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown>
                    <input aria-label="amount" />
                    <ul>
                        <li data-ukt-value="one">One</li>
                    </ul>
                </Dropdown>,
            );

            // not searchable, so the trigger stays a plain textbox
            await user.click(screen.getByRole('textbox'));

            expect(screen.getByRole('menu').hasAttribute('aria-labelledby')).toBe(false);
        });

        it('leaves aria-expanded off a trigger whose role can’t take it', () => {
            const { rerender } = render(
                <Dropdown>
                    <input aria-label="amount" />
                    <ul>
                        <li data-ukt-value="one">One</li>
                    </ul>
                </Dropdown>,
            );

            // not searchable, so this stays a textbox rather than a combobox
            expect(screen.getByRole('textbox').hasAttribute('aria-expanded')).toBe(false);

            rerender(
                <Dropdown>
                    <button type="button">Pick</button>
                    <ul>
                        <li data-ukt-value="one">One</li>
                    </ul>
                </Dropdown>,
            );

            expect(screen.getByRole('button').getAttribute('aria-expanded')).toBe(
                'false',
            );
        });

        it('still expands a text input trigger the consumer gave a role', () => {
            render(
                <Dropdown>
                    <input aria-label="amount" role="combobox" />
                    <ul>
                        <li data-ukt-value="one">One</li>
                    </ul>
                </Dropdown>,
            );

            // combobox does support aria-expanded, so declaring the role gets
            // the disclosure state back without hand-setting it
            expect(screen.getByRole('combobox').getAttribute('aria-expanded')).toBe(
                'false',
            );
        });

        it('still names a listbox from props.label when the trigger is a custom text input', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown isSearchable label="State">
                    <input />
                    <ul>
                        <li>Arizona</li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('combobox'));

            expect(screen.getByRole('listbox', { name: 'State' })).toBeTruthy();
        });

        it('still names the body after a custom trigger that is a non-text input', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown>
                    <input type="button" value="Pick one" />
                    <ul>
                        <li data-ukt-value="one">One</li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Pick one' }));

            expect(screen.getByRole('menu', { name: 'Pick one' })).toBeTruthy();
        });

        it('honors a custom trigger’s own id instead of overwriting it', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown>
                    <button id="my-trigger" type="button">
                        Custom
                    </button>
                    <ul>
                        <li>Custom Item</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Custom' });
            expect(trigger.id).toBe('my-trigger');

            await user.click(trigger);

            const popup = screen.getByRole('menu', { name: 'Custom' });
            expect(popup.getAttribute('aria-labelledby')).toBe('my-trigger');
        });
    });

    describe('aria-activedescendant', () => {
        const renderMenu = (props: Partial<Props> = {}) =>
            render(
                <Dropdown {...props}>
                    Menu
                    <ul>
                        <li data-ukt-value="one">One</li>
                        <li data-ukt-value="two">Two</li>
                        <li data-ukt-value="three">Three</li>
                    </ul>
                </Dropdown>,
            );

        it('points the menu at the active item as the highlight moves', async () => {
            const user = userEvent.setup();
            renderMenu();

            const trigger = screen.getByRole('button', { name: 'Menu' });
            await user.click(trigger);
            const menu = screen.getByRole('menu', { name: 'Menu' });
            expect(menu.hasAttribute('aria-activedescendant')).toBe(false);

            await user.keyboard('{ArrowDown}');
            const one = screen.getByText('One');
            expect(one.id).toBeTruthy();
            expect(menu.getAttribute('aria-activedescendant')).toBe(one.id);

            await user.keyboard('{ArrowDown}');
            expect(menu.getAttribute('aria-activedescendant')).toBe(
                screen.getByText('Two').id,
            );
            // aria-activedescendant isn’t supported on a button
            expect(trigger.hasAttribute('aria-activedescendant')).toBe(false);
        });

        it('points the menu at the item the pointer highlights', async () => {
            const user = userEvent.setup();
            renderMenu();

            await user.click(screen.getByRole('button', { name: 'Menu' }));
            await user.hover(screen.getByText('Three'));

            expect(
                screen
                    .getByRole('menu', { name: 'Menu' })
                    .getAttribute('aria-activedescendant'),
            ).toBe(screen.getByText('Three').id);
        });

        it('derives item ids from the body id plus an index path', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown>
                    Format
                    <ul>
                        <li data-ukt-item>Bold</li>
                        <li data-ukt-item>Italic</li>
                        <Dropdown label={<span>Align</span>}>
                            <ul>
                                <li data-ukt-value="left">Left</li>
                                <li data-ukt-value="center">Center</li>
                            </ul>
                        </Dropdown>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Format' }));
            // the submenu is a role=menu too, so target the body directly
            const body = document.querySelector('.uktdropdown-body')!;

            await user.keyboard('{ArrowDown}');
            expect(screen.getByText('Bold').id).toBe(`${body.id}-0`);

            // dive into the third top-level item’s submenu, second item
            await user.keyboard('{ArrowDown}{ArrowDown}{ArrowRight}{ArrowDown}');
            expect(screen.getByText('Center').id).toBe(`${body.id}-2-1`);
        });

        it('follows the highlight back out when a submenu collapses', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown>
                    Format
                    <ul>
                        <li data-ukt-item>Bold</li>
                        <Dropdown label={<span>Align</span>}>
                            <ul>
                                <li data-ukt-value="left">Left</li>
                            </ul>
                        </Dropdown>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Format' }));
            // the top-level menu holds the focus throughout, and a submenu’s
            // items are its descendants too
            const menu = screen.getByRole('menu', { name: 'Format' });
            await user.keyboard('{ArrowDown}{ArrowDown}{ArrowRight}');
            expect(menu.getAttribute('aria-activedescendant')).toBe(
                screen.getByText('Left').id,
            );

            await user.keyboard('{ArrowLeft}');

            // the parent item keeps the highlight after collapsing
            const parentItem = screen.getByText('Align').closest('li')!;
            expect(menu.getAttribute('aria-activedescendant')).toBe(parentItem.id);
        });

        it('clears the reference when the dropdown closes', async () => {
            const user = userEvent.setup();
            renderMenu();

            await user.click(screen.getByRole('button', { name: 'Menu' }));
            await user.keyboard('{ArrowDown}');
            expect(
                screen.getByRole('menu').getAttribute('aria-activedescendant'),
            ).toBeTruthy();

            await user.keyboard('{Escape}');

            // the body unmounts on close, so a stale id would dangle
            await waitFor(() =>
                expect(document.querySelector('[aria-activedescendant]')).toBeNull(),
            );
        });

        it('clears the reference when typeahead matches nothing', async () => {
            const user = userEvent.setup();
            renderMenu({ allowCreate: true });

            await user.click(screen.getByRole('button', { name: 'Menu' }));
            const menu = screen.getByRole('menu');
            await user.keyboard('{ArrowDown}');
            expect(menu.getAttribute('aria-activedescendant')).toBeTruthy();

            // allowCreate requires an exact prefix match, and zzz matches none
            await user.keyboard('zzz');

            expect(menu.hasAttribute('aria-activedescendant')).toBe(false);
        });

        it('points a searchable dropdown’s input at the active option', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown isSearchable label="State">
                    <ul>
                        <li data-ukt-value="az">Arizona</li>
                        <li data-ukt-value="ca">California</li>
                    </ul>
                </Dropdown>,
            );

            const input = screen.getByRole('combobox');
            await user.click(input);
            await user.keyboard('{ArrowDown}');

            expect(input.getAttribute('aria-activedescendant')).toBe(
                screen.getByText('Arizona').id,
            );
            // a combobox keeps the focus, so the listbox carries no reference
            expect(document.activeElement).toBe(input);
            expect(
                screen.getByRole('listbox').hasAttribute('aria-activedescendant'),
            ).toBe(false);
        });

        it('points at the revealed value when the body opens', async () => {
            const user = userEvent.setup();
            renderMenu({ value: 'two' });

            await user.click(screen.getByRole('button', { name: 'Menu' }));

            expect(screen.getByRole('menu').getAttribute('aria-activedescendant')).toBe(
                screen.getByText('Two').id,
            );
        });

        it('honors a consumer-set item id', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown>
                    Menu
                    <ul>
                        <li data-ukt-value="one" id="my-item">
                            One
                        </li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Menu' }));
            await user.keyboard('{ArrowDown}');

            expect(screen.getByRole('menu').getAttribute('aria-activedescendant')).toBe(
                'my-item',
            );
        });

        it('re-derives a generated id when the list is filtered under it', async () => {
            const user = userEvent.setup();
            const Filterable = ({ hideFirst }: { hideFirst: boolean }) => (
                <Dropdown isOpenOnMount>
                    Menu
                    <ul>
                        {hideFirst ? null : <li data-ukt-value="one">One</li>}
                        <li data-ukt-value="two">Two</li>
                    </ul>
                </Dropdown>
            );
            const { rerender } = render(<Filterable hideFirst={false} />);

            const menu = screen.getByRole('menu');
            await user.keyboard('{ArrowDown}{ArrowDown}');
            const body = document.querySelector('.uktdropdown-body')!;
            expect(screen.getByText('Two').id).toBe(`${body.id}-1`);

            // dropping One shifts Two to index 0; a stale index-path id would
            // later collide with whatever lands at index 1
            rerender(<Filterable hideFirst />);
            await user.keyboard('{ArrowUp}');

            const two = screen.getByText('Two');
            expect(two.id).toBe(`${body.id}-0`);
            expect(menu.getAttribute('aria-activedescendant')).toBe(two.id);
            expect(document.querySelectorAll(`[id="${two.id}"]`)).toHaveLength(1);
        });

        it('clears the reference when the active item is filtered out of an open body', async () => {
            const user = userEvent.setup();
            const Filterable = ({ hideTwo }: { hideTwo: boolean }) => (
                <Dropdown isOpenOnMount>
                    Menu
                    <ul>
                        <li data-ukt-value="one">One</li>
                        {hideTwo ? null : <li data-ukt-value="two">Two</li>}
                    </ul>
                </Dropdown>
            );
            const { rerender } = render(<Filterable hideTwo={false} />);

            const menu = screen.getByRole('menu');
            await user.keyboard('{ArrowDown}{ArrowDown}');
            expect(menu.getAttribute('aria-activedescendant')).toBe(
                screen.getByText('Two').id,
            );

            rerender(<Filterable hideTwo />);

            // the highlighted item left the DOM, so the reference would dangle
            expect(menu.hasAttribute('aria-activedescendant')).toBe(false);
        });

        it('gives an item added to an already-open body an id when it activates', async () => {
            const user = userEvent.setup();
            const { rerender } = render(
                <Dropdown isOpenOnMount>
                    Menu
                    <ul>
                        <li data-ukt-value="one">One</li>
                    </ul>
                </Dropdown>,
            );

            // items rendered into an open body miss the once-per-open
            // annotation pass, so their ids have to come from activation
            rerender(
                <Dropdown isOpenOnMount>
                    Menu
                    <ul>
                        <li data-ukt-value="one">One</li>
                        <li data-ukt-value="two">Two</li>
                    </ul>
                </Dropdown>,
            );

            await user.keyboard('{ArrowDown}{ArrowDown}');

            const two = screen.getByText('Two');
            expect(two.id).toBeTruthy();
            expect(screen.getByRole('menu').getAttribute('aria-activedescendant')).toBe(
                two.id,
            );
        });
    });

    describe('focus while open', () => {
        const renderMenu = (props: Partial<Props> = {}) =>
            render(
                <div>
                    <button type="button">Before</button>
                    <Dropdown {...props}>
                        Menu
                        <ul>
                            <li data-ukt-value="one">One</li>
                            <li data-ukt-value="two">Two</li>
                        </ul>
                    </Dropdown>
                    <button type="button">After</button>
                </div>,
            );

        it.each(['{Enter}', ' ', '{ArrowDown}'])(
            'moves the focus into the menu when %s opens it',
            async (key) => {
                const user = userEvent.setup();
                renderMenu();

                act(() => screen.getByRole('button', { name: 'Menu' }).focus());
                await user.keyboard(key);

                expect(document.activeElement).toBe(screen.getByRole('menu'));
            },
        );

        it('moves the focus into the menu when a click opens it', async () => {
            const user = userEvent.setup();
            renderMenu();

            await user.click(screen.getByRole('button', { name: 'Menu' }));

            expect(document.activeElement).toBe(screen.getByRole('menu'));
        });

        it('moves the focus into the menu when a click on its label opens it', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown label="Time zone">
                    <ul>
                        <li data-ukt-value="one">One</li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByText('Time zone'));

            expect(document.activeElement).toBe(screen.getByRole('menu'));
        });

        it('navigates and picks with the keyboard from the menu, then returns the focus to the trigger', async () => {
            const handleSubmitItem = vi.fn<(payload: Item) => void>();
            const user = userEvent.setup();
            renderMenu({ onSubmitItem: handleSubmitItem });

            const trigger = screen.getByRole('button', { name: 'Menu' });
            act(() => trigger.focus());
            await user.keyboard('{Enter}{ArrowDown}{ArrowDown}{Enter}');
            await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());

            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({ value: 'two' }),
            );
            expect(document.activeElement).toBe(trigger);
        });

        it('returns the focus to the trigger when a click picks an item', async () => {
            const user = userEvent.setup();
            renderMenu();

            const trigger = screen.getByRole('button', { name: 'Menu' });
            await user.click(trigger);
            await user.click(screen.getByText('One'));
            await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());

            expect(document.activeElement).toBe(trigger);
        });

        it('closes the menu and moves on past the dropdown on Tab', async () => {
            const user = userEvent.setup();
            renderMenu();

            await user.click(screen.getByRole('button', { name: 'Menu' }));
            await user.tab();

            expect(screen.queryByRole('menu')).toBeNull();
            expect(document.activeElement).toBe(
                screen.getByRole('button', { name: 'After' }),
            );
        });

        it('closes the menu and returns to the trigger on Shift+Tab', async () => {
            const user = userEvent.setup();
            renderMenu();

            const trigger = screen.getByRole('button', { name: 'Menu' });
            await user.click(trigger);
            await user.tab({ shift: true });

            expect(screen.queryByRole('menu')).toBeNull();
            expect(document.activeElement).toBe(trigger);
        });

        it('leaves the focus where an item’s action moved it', async () => {
            const user = userEvent.setup();
            render(
                <div>
                    <input aria-label="Find" type="text" />
                    <Dropdown>
                        Edit
                        <ul>
                            <li data-ukt-value="find">
                                <button
                                    onClick={() =>
                                        screen
                                            .getByRole('textbox', { name: 'Find' })
                                            .focus()
                                    }
                                    type="button"
                                >
                                    Find…
                                </button>
                            </li>
                        </ul>
                    </Dropdown>
                </div>,
            );

            await user.click(screen.getByRole('button', { name: 'Edit' }));
            await user.keyboard('{ArrowDown}{Enter}');
            await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());

            expect(document.activeElement).toBe(
                screen.getByRole('textbox', { name: 'Find' }),
            );
        });

        it('leaves the focus where it is when the menu opens on mount', () => {
            renderMenu({ isOpenOnMount: true });

            expect(screen.getByRole('menu')).toBeTruthy();
            expect(document.activeElement).toBe(document.body);
        });

        it('leaves the focus where it is when the menu opens on hover', async () => {
            const user = userEvent.setup();
            renderMenu({ openOnHover: true });

            const before = screen.getByRole('button', { name: 'Before' });
            act(() => before.focus());
            await user.hover(screen.getByRole('button', { name: 'Menu' }));

            expect(screen.getByRole('menu')).toBeTruthy();
            expect(document.activeElement).toBe(before);
        });

        it('returns the focus to the trigger when a click on its label closes it', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown label="Time zone">
                    <ul>
                        <li data-ukt-value="one">One</li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByText('Time zone'));
            await user.click(screen.getByText('Time zone'));

            expect(screen.queryByRole('menu')).toBeNull();
            expect(document.activeElement).toBe(screen.getByRole('button'));
        });

        it('returns the focus to the trigger when a press on an item is released outside', async () => {
            const user = userEvent.setup();
            render(
                <div>
                    <p>Outside</p>
                    <Dropdown>
                        Menu
                        <ul>
                            <li data-ukt-value="one">One</li>
                        </ul>
                    </Dropdown>
                </div>,
            );

            const trigger = screen.getByRole('button', { name: 'Menu' });
            await user.click(trigger);
            await user.pointer([
                { keys: '[MouseLeft>]', target: screen.getByText('One') },
                { target: screen.getByText('Outside') },
                { keys: '[/MouseLeft]' },
            ]);

            expect(screen.queryByRole('menu')).toBeNull();
            expect(document.activeElement).toBe(trigger);
        });

        it('moves on to the next control on Tab from a control in the menu body, leaving it open', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown>
                    Menu
                    <div>
                        <input aria-label="Filter" type="text" />
                        <ul>
                            <li data-ukt-value="one">One</li>
                        </ul>
                        <button type="button">Done</button>
                    </div>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Menu' }));
            await user.click(screen.getByRole('textbox', { name: 'Filter' }));
            await user.tab();

            expect(screen.getByRole('menu')).toBeTruthy();
            expect(document.activeElement).toBe(
                screen.getByRole('button', { name: 'Done' }),
            );
        });

        it.each<[string, Partial<Props>]>([
            ['opens on hover', { openOnHover: true }],
            ['opens on mount', { isOpenOnMount: true }],
        ])(
            'moves the focus into a menu that %s at its first navigation key',
            async (_, props) => {
                const user = userEvent.setup();
                renderMenu(props);

                const trigger = screen.getByRole('button', { name: 'Menu' });
                act(() => trigger.focus());
                if (props.openOnHover === true) await user.hover(trigger);
                const menu = screen.getByRole('menu');
                expect(document.activeElement).toBe(trigger);

                await user.keyboard('{ArrowDown}');

                expect(document.activeElement).toBe(menu);
                expect(menu.getAttribute('aria-activedescendant')).toBe(
                    screen.getByText('One').id,
                );
            },
        );

        // the keys reach the menu from anywhere, so the first one pulls the
        // focus in only from the trigger or from nowhere
        it('leaves the focus in a text field elsewhere when the keys it takes reach a menu open on hover', async () => {
            const user = userEvent.setup();
            render(
                <div>
                    <input aria-label="Search" type="text" />
                    <Dropdown openOnHover>
                        Menu
                        <ul>
                            <li data-ukt-value="one">One</li>
                            <li data-ukt-value="two">Two</li>
                        </ul>
                    </Dropdown>
                </div>,
            );

            const search = screen.getByRole('textbox', { name: 'Search' });
            act(() => search.focus());
            await user.hover(screen.getByRole('button', { name: 'Menu' }));
            expect(screen.getByRole('menu')).toBeTruthy();

            await user.keyboard('{ArrowDown}');

            expect(document.activeElement).toBe(search);
        });

        it('moves the focus into a menu open on mount at its first key when nothing has focus', async () => {
            const user = userEvent.setup();
            renderMenu({ isOpenOnMount: true });
            const menu = screen.getByRole('menu');
            expect(document.activeElement).toBe(document.body);

            await user.keyboard('{ArrowDown}');

            expect(document.activeElement).toBe(menu);
        });

        it('leaves the focus on the trigger of a hasItems={false} dialog, which has no active descendant', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    Settings
                    <p>Nothing to choose here</p>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Settings' });
            await user.click(trigger);
            await user.keyboard('{ArrowDown}');

            expect(screen.getByRole('dialog')).toBeTruthy();
            expect(document.activeElement).toBe(trigger);
            expect(document.querySelector('[aria-activedescendant]')).toBeNull();
        });
    });

    describe('props.disabled', () => {
        it('marks the generated button trigger disabled', () => {
            render(
                <Dropdown disabled>
                    Menu
                    <ul>
                        <li>New Window</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Menu' });
            expect((trigger as HTMLButtonElement).disabled).toBe(true);
            expect(
                trigger.closest('.uktdropdown')?.classList.contains('is-disabled'),
            ).toBe(true);
        });

        it('does not open on Enter when disabled', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown disabled>
                    Menu
                    <ul>
                        <li>New Window</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Menu' });
            trigger.focus();
            await user.keyboard('{Enter}');

            expect(screen.queryByRole('menu')).toBeNull();
            expect(trigger.getAttribute('aria-expanded')).toBe('false');
        });

        it('does not open on mousedown when disabled', () => {
            render(
                <Dropdown disabled>
                    Menu
                    <ul>
                        <li>New Window</li>
                    </ul>
                </Dropdown>,
            );

            // pointer-events: none makes the trigger itself an invalid pointer
            // target, so drive the root, which is what the handler listens on
            fireEvent.mouseDown(document.querySelector('.uktdropdown')!);

            expect(screen.queryByRole('menu')).toBeNull();
        });

        it('conveys disabled to a custom trigger as aria-disabled and blocks opening', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown disabled>
                    <span tabIndex={0}>Custom</span>
                    <ul>
                        <li>Custom Item</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByText('Custom');
            expect(trigger.getAttribute('aria-disabled')).toBe('true');

            trigger.focus();
            await user.keyboard('{Enter}');

            expect(screen.queryByRole('menu')).toBeNull();
        });

        it('does not open a disabled openOnHover dropdown on hover', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown disabled openOnHover>
                    Menu
                    <ul>
                        <li>New Window</li>
                    </ul>
                </Dropdown>,
            );

            await user.hover(document.querySelector('.uktdropdown')!);

            expect(screen.queryByRole('menu')).toBeNull();
        });

        it('still closes on Escape when disabled while already open', async () => {
            const { rerender } = render(
                <Dropdown isOpenOnMount>
                    Menu
                    <ul>
                        <li>New Window</li>
                    </ul>
                </Dropdown>,
            );

            expect(screen.getByRole('menu')).toBeTruthy();

            rerender(
                <Dropdown disabled isOpenOnMount>
                    Menu
                    <ul>
                        <li>New Window</li>
                    </ul>
                </Dropdown>,
            );

            fireEvent.keyDown(document, { key: 'Escape' });

            await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
        });

        it('does not open when a custom trigger’s text input is typed in', async () => {
            render(
                <Dropdown disabled>
                    <input aria-label="amount" />
                    <ul>
                        <li>Custom Item</li>
                    </ul>
                </Dropdown>,
            );

            const input = screen.getByRole('textbox');
            // aria-disabled doesn’t make an input inert the way the native
            // attribute does, so it still accepts typing
            fireEvent.input(input, { target: { value: 'abc' } });
            await waitFor(() => expect(input).toHaveProperty('value', 'abc'));

            expect(screen.queryByRole('menu')).toBeNull();
        });

        it('does not open when disabled is turned on after mount', () => {
            const Wrapper = ({ disabled }: { disabled: boolean }) => (
                <Dropdown disabled={disabled}>
                    <input aria-label="amount" />
                    <ul>
                        <li>Custom Item</li>
                    </ul>
                </Dropdown>
            );
            const { rerender } = render(<Wrapper disabled={false} />);
            rerender(<Wrapper disabled />);

            fireEvent.input(screen.getByRole('textbox'), {
                target: { value: 'abc' },
            });

            expect(screen.queryByRole('menu')).toBeNull();
        });

        it('leaves an enabled dropdown opening normally', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown>
                    Menu
                    <ul>
                        <li>New Window</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Menu' });
            expect((trigger as HTMLButtonElement).disabled).toBe(false);
            trigger.focus();
            await user.keyboard('{Enter}');

            expect(screen.getByRole('menu')).toBeTruthy();
        });
    });

    describe('Home/End keys', () => {
        const renderMenu = (props: Partial<Props> = {}) =>
            render(
                <Dropdown {...props}>
                    Menu
                    <ul>
                        <li data-ukt-value="one">One</li>
                        <li data-ukt-value="two">Two</li>
                        <li data-ukt-value="three">Three</li>
                    </ul>
                </Dropdown>,
            );

        it('jumps to the last item on End and the first on Home', async () => {
            const user = userEvent.setup();
            renderMenu();

            await user.click(screen.getByRole('button', { name: 'Menu' }));
            await user.keyboard('{ArrowDown}');
            expect(screen.getByText('One').hasAttribute('data-ukt-active')).toBe(true);

            await user.keyboard('{End}');
            expect(screen.getByText('Three').hasAttribute('data-ukt-active')).toBe(true);
            expect(screen.getByText('One').hasAttribute('data-ukt-active')).toBe(false);

            await user.keyboard('{Home}');
            expect(screen.getByText('One').hasAttribute('data-ukt-active')).toBe(true);
            expect(screen.getByText('Three').hasAttribute('data-ukt-active')).toBe(false);
        });

        it('reports the jumped-to item to props.onActiveItem', async () => {
            const handleActiveItem = vi.fn<(payload: Item) => void>();
            const user = userEvent.setup();
            renderMenu({ onActiveItem: handleActiveItem });

            await user.click(screen.getByRole('button', { name: 'Menu' }));
            await user.keyboard('{End}');

            expect(handleActiveItem).toHaveBeenCalledTimes(1);
            expect(handleActiveItem.mock.calls[0][0]).toMatchObject({
                label: 'Three',
                value: 'three',
            });
        });

        it('operates on the current level, not the top level', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown>
                    Format
                    <ul>
                        <li data-ukt-item>Bold</li>
                        <Dropdown label={<span>Align</span>}>
                            <ul>
                                <li data-ukt-value="left">Left</li>
                                <li data-ukt-value="center">Center</li>
                                <li data-ukt-value="right">Right</li>
                            </ul>
                        </Dropdown>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Format' }));
            // dive into the submenu, then jump to its end
            await user.keyboard('{ArrowDown}{ArrowDown}{ArrowRight}');
            expect(screen.getByText('Left').hasAttribute('data-ukt-active')).toBe(true);

            await user.keyboard('{End}');
            expect(screen.getByText('Right').hasAttribute('data-ukt-active')).toBe(true);
            // the top level is untouched — Bold never becomes active
            expect(screen.getByText('Bold').hasAttribute('data-ukt-active')).toBe(false);

            await user.keyboard('{Home}');
            expect(screen.getByText('Left').hasAttribute('data-ukt-active')).toBe(true);
        });

        it('leaves Home/End to the caret when a text input has focus', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown isSearchable>
                    <ul>
                        <li data-ukt-value="one">One</li>
                        <li data-ukt-value="two">Two</li>
                        <li data-ukt-value="three">Three</li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('combobox'));
            await user.keyboard('{ArrowDown}');
            expect(screen.getByText('One').hasAttribute('data-ukt-active')).toBe(true);

            await user.keyboard('{End}');

            // still on One: End moved the caret, it didn’t jump to Three
            expect(screen.getByText('One').hasAttribute('data-ukt-active')).toBe(true);
            expect(screen.getByText('Three').hasAttribute('data-ukt-active')).toBe(false);
        });
    });

    it('triggers props.onClose and props.onOpen at the appropriate times', async () => {
        let closedCount = 0;
        const handleClose = () => closedCount++;
        let openedCount = 0;
        const handleOpen = () => openedCount++;

        const user = userEvent.setup();
        render(
            <Dropdown onClose={handleClose} onOpen={handleOpen}>
                File
                <ul data-testid="file-menu">
                    <li>New Window</li>
                    <li>New Private Window</li>
                    <li>New Tab</li>
                    <li>New Empty Tab Group</li>
                    <li>Open File…</li>
                    <li>Open Location…</li>
                    <li className="separator" />
                    <li>Close Window</li>
                    <li>Close All Window</li>
                    <li>Close Tab</li>
                    <li>Save As…</li>
                    <li className="separator" />
                    <li>Print…</li>
                </ul>
            </Dropdown>,
        );

        const trigger = screen.getByRole('button');
        expect(closedCount).toBe(0);
        expect(openedCount).toBe(0);
        await user.click(trigger);
        expect(closedCount).toBe(0);
        expect(openedCount).toBe(1);
        expect(screen.getByTestId('file-menu')).toBeTruthy();
        await user.type(trigger, '{Esc}');
        expect(closedCount).toBe(1);
        expect(openedCount).toBe(1);
        expect(screen.queryByTestId('file-menu')).toBe(null);
    });

    it('triggers props.onOpen immediately if props.isOpenOnMount', async () => {
        let closedCount = 0;
        const handleClose = () => closedCount++;
        let openedCount = 0;
        const handleOpen = () => openedCount++;

        const user = userEvent.setup();
        render(
            <Dropdown isOpenOnMount onClose={handleClose} onOpen={handleOpen}>
                <p data-testid="dropdown-body">this is the dropdown contents</p>
            </Dropdown>,
        );

        const trigger = screen.getByRole('button');
        expect(screen.getByTestId('dropdown-body')).toBeTruthy();
        expect(openedCount).toBe(1);
        await user.click(trigger);
        expect(closedCount).toBe(1);
        expect(openedCount).toBe(1);
        expect(screen.queryByTestId('dropdown-body')).toBe(null);
    });

    it('reports only real open/close transitions under StrictMode', () => {
        const handleClosedClose = vi.fn<() => void>();
        const handleClosedOpen = vi.fn<() => void>();
        const handleOpenClose = vi.fn<() => void>();
        const handleOpenOpen = vi.fn<() => void>();
        render(
            <StrictMode>
                <Dropdown onClose={handleClosedClose} onOpen={handleClosedOpen}>
                    <p>this is the dropdown contents</p>
                </Dropdown>
                <Dropdown isOpenOnMount onClose={handleOpenClose} onOpen={handleOpenOpen}>
                    <p>this is the dropdown contents</p>
                </Dropdown>
            </StrictMode>,
        );

        // StrictMode re-runs each effect on mount: the closed dropdown must
        // not report a close, nor the open one a second open
        expect(handleClosedClose).not.toHaveBeenCalled();
        expect(handleClosedOpen).not.toHaveBeenCalled();
        expect(handleOpenClose).not.toHaveBeenCalled();
        expect(handleOpenOpen).toHaveBeenCalledTimes(1);
    });

    it('reports no transition when Activity hides and re-shows it', () => {
        const handleClosedClose = vi.fn<() => void>();
        const handleOpenOpen = vi.fn<() => void>();
        const renderInActivity = (mode: 'hidden' | 'visible') => (
            <Activity mode={mode}>
                <Dropdown onClose={handleClosedClose}>
                    <p>this is the dropdown contents</p>
                </Dropdown>
                <Dropdown isOpenOnMount onOpen={handleOpenOpen}>
                    <p>this is the dropdown contents</p>
                </Dropdown>
            </Activity>
        );
        const { rerender } = render(renderInActivity('visible'));
        rerender(renderInActivity('hidden'));
        rerender(renderInActivity('visible'));

        // Re-showing re-runs each effect: the closed dropdown must not
        // report a close, nor the open one a second open
        expect(handleClosedClose).not.toHaveBeenCalled();
        expect(handleOpenOpen).toHaveBeenCalledTimes(1);
    });

    it('opens on a press that lands as its menu leaves the page after a pick', async () => {
        const { container } = render(
            <Dropdown>
                <button type="button">Menu</button>
                <ul>
                    <li data-ukt-value="a">Item A</li>
                </ul>
            </Dropdown>,
        );
        const trigger = screen.getByRole('button', { name: 'Menu' });
        fireEvent.mouseDown(trigger);
        fireEvent.mouseUp(trigger);
        const item = screen.getByText('Item A');
        fireEvent.mouseOver(item);
        fireEvent.mouseDown(item);
        fireEvent.mouseUp(item);
        fireEvent.click(item);

        // A MutationObserver callback is a microtask, so it runs right after
        // the (timer-driven) commit that takes the menu out and before that
        // commit’s passive effects, which React runs as a separate task
        let pressedInGap = false;
        const observer = new MutationObserver(() => {
            if (screen.queryByText('Item A')) return;
            observer.disconnect();
            pressedInGap = true;
            fireEvent.mouseDown(trigger);
        });
        observer.observe(container, { childList: true, subtree: true });

        await waitFor(() => expect(pressedInGap).toBe(true));
        expect(screen.queryByText('Item A')).not.toBeNull();
    });

    it('reopens an openOnHover dropdown when the pointer returns as it closes', async () => {
        const { container } = render(
            <Dropdown openOnHover>
                <button type="button">Menu</button>
                <ul>
                    <li data-ukt-value="a">Item A</li>
                </ul>
            </Dropdown>,
        );
        const trigger = screen.getByRole('button', { name: 'Menu' });
        fireEvent.mouseEnter(trigger);
        fireEvent.mouseLeave(trigger);

        // Same technique as above, with the hover-close’s timer driving the
        // commit and a re-entry in place of the press. The re-entry carries
        // no relatedTarget: React ignores a mouseover whose relatedTarget it
        // manages, expecting the matching mouseout to produce the enter.
        let enteredInGap = false;
        const observer = new MutationObserver(() => {
            if (screen.queryByText('Item A')) return;
            observer.disconnect();
            enteredInGap = true;
            fireEvent.mouseEnter(trigger);
        });
        observer.observe(container, { childList: true, subtree: true });

        await waitFor(() => expect(enteredInGap).toBe(true));
        expect(screen.queryByText('Item A')).not.toBeNull();
    });

    it('keeps open a click on the trigger that spans an earlier open’s press timer', () => {
        vi.useFakeTimers();
        onTestFinished(() => {
            vi.useRealTimers();
        });
        render(
            <Dropdown>
                <button type="button">Menu</button>
                <ul>
                    <li data-ukt-value="a">Item A</li>
                </ul>
            </Dropdown>,
        );
        const trigger = screen.getByRole('button', { name: 'Menu' });
        // Press, drag onto an item, release: submits, and closes 90ms later
        fireEvent.mouseDown(trigger, { clientX: 0, clientY: 0 });
        const item = screen.getByText('Item A');
        fireEvent.mouseMove(item, { clientX: 0, clientY: 40 });
        fireEvent.mouseOver(item);
        fireEvent.mouseUp(item);
        // the click of a press that ends on another element goes to the
        // nearest element containing both
        fireEvent.click(item.closest('.uktdropdown')!);
        act(() => {
            vi.advanceTimersByTime(950);
        });
        expect(screen.queryByText('Item A')).toBeNull();

        // A click whose press spans the moment the first open’s 1s timer fires
        fireEvent.mouseDown(trigger, { clientX: 0, clientY: 0 });
        act(() => {
            vi.advanceTimersByTime(100);
        });
        fireEvent.mouseUp(trigger);
        expect(screen.queryByText('Item A')).not.toBeNull();
    });

    it('leaves no close pending when it unmounts right after a submit', () => {
        vi.useFakeTimers();
        onTestFinished(() => {
            vi.useRealTimers();
        });
        const { unmount } = render(
            <Dropdown isOpenOnMount>
                <button type="button">Menu</button>
                <ul>
                    <li data-ukt-value="a">Item A</li>
                </ul>
            </Dropdown>,
        );
        const item = screen.getByText('Item A');
        fireEvent.mouseOver(item);
        // Submits, which closes the dropdown 90ms later
        fireEvent.mouseUp(item);
        fireEvent.click(item);
        expect(vi.getTimerCount()).toBe(1);

        unmount();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('leaves no close pending when it unmounts after two quick presses of Enter', () => {
        vi.useFakeTimers();
        onTestFinished(() => {
            vi.useRealTimers();
        });
        const { unmount } = render(
            <Dropdown isOpenOnMount>
                <button type="button">Menu</button>
                <ul>
                    <li data-ukt-value="a">Item A</li>
                </ul>
            </Dropdown>,
        );
        const trigger = screen.getByRole('button', { name: 'Menu' });
        fireEvent.mouseOver(screen.getByText('Item A'));
        // Two presses inside the 90ms window: the first submits and arms the
        // close, and the second is ignored
        fireEvent.keyDown(trigger, { key: 'Enter' });
        fireEvent.keyDown(trigger, { key: 'Enter' });
        expect(vi.getTimerCount()).toBe(1);

        unmount();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('stays closed when <Activity> hides it while a submit’s close is pending', () => {
        vi.useFakeTimers();
        onTestFinished(() => {
            vi.useRealTimers();
        });
        const renderInActivity = (mode: 'hidden' | 'visible') => (
            <Activity mode={mode}>
                <Dropdown isOpenOnMount>
                    <button type="button">Menu</button>
                    <ul>
                        <li data-ukt-value="a">Item A</li>
                    </ul>
                </Dropdown>
            </Activity>
        );
        const { rerender } = render(renderInActivity('visible'));
        const item = screen.getByText('Item A');
        fireEvent.mouseOver(item);
        // Submits, which closes the dropdown 90ms later
        fireEvent.mouseUp(item);
        fireEvent.click(item);
        rerender(renderInActivity('hidden'));
        act(() => {
            vi.advanceTimersByTime(90);
        });
        rerender(renderInActivity('visible'));
        expect(screen.queryByText('Item A')).toBeNull();
    });

    // A browser runs popover light dismiss as it dispatches a click, so a
    // popover="auto" that onSubmitItem shows while a mouseup is dispatched
    // would be closed by the click that follows. Submitting from that click
    // shows the popover after the check instead.
    describe('a press released on an item', () => {
        const renderMenu = (props?: Partial<Props>) => {
            const handleSubmitItem = vi.fn<(payload: Item) => void>();
            const result = render(
                <Dropdown isOpenOnMount onSubmitItem={handleSubmitItem} {...props}>
                    <button type="button">Menu</button>
                    <ul data-testid="list">
                        <li data-ukt-value="a">Item A</li>
                        <li data-ukt-value="b">Item B</li>
                    </ul>
                </Dropdown>,
            );
            return { ...result, handleSubmitItem };
        };

        it('submits the item from the click that ends the press', () => {
            const { handleSubmitItem } = renderMenu();
            const item = screen.getByText('Item A');
            fireEvent.mouseOver(item);
            fireEvent.mouseDown(item);
            fireEvent.mouseUp(item);
            expect(handleSubmitItem).not.toHaveBeenCalled();

            fireEvent.click(item);
            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem.mock.calls[0]?.[0].value).toBe('a');
        });

        // the click of a press that ends on another element goes to the
        // nearest element containing both, not to the item
        it('submits from a click that lands on an ancestor of the item', () => {
            const { handleSubmitItem } = renderMenu();
            const item = screen.getByText('Item B');
            fireEvent.mouseDown(screen.getByText('Item A'));
            fireEvent.mouseOver(item);
            fireEvent.mouseUp(item);
            fireEvent.click(screen.getByTestId('list'));

            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem.mock.calls[0]?.[0].value).toBe('b');
        });

        // no click follows a release whose pressed element left the page, or
        // a mouseup that a test or a script dispatches alone
        it('submits the item a task later when no click follows the release', () => {
            vi.useFakeTimers();
            onTestFinished(() => {
                vi.useRealTimers();
            });
            const { handleSubmitItem } = renderMenu();
            const item = screen.getByText('Item A');
            fireEvent.mouseOver(item);
            fireEvent.mouseUp(item);
            expect(handleSubmitItem).not.toHaveBeenCalled();

            act(() => {
                vi.advanceTimersByTime(0);
            });
            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
        });

        it('submits the item once, whatever is clicked after the release', () => {
            vi.useFakeTimers();
            onTestFinished(() => {
                vi.useRealTimers();
            });
            const { handleSubmitItem } = renderMenu({ keepOpenOnSubmit: true });
            const item = screen.getByText('Item A');
            fireEvent.mouseOver(item);
            fireEvent.mouseUp(item);
            fireEvent.click(item);
            act(() => {
                vi.advanceTimersByTime(0);
            });
            fireEvent.click(document.body);
            expect(handleSubmitItem).toHaveBeenCalledTimes(1);

            // released with no click: the timer submits, and a click on
            // anything later is its own
            fireEvent.mouseOver(item);
            fireEvent.mouseUp(item);
            act(() => {
                vi.advanceTimersByTime(0);
            });
            fireEvent.click(document.body);
            expect(handleSubmitItem).toHaveBeenCalledTimes(2);
        });

        it('clicks the item’s one button from the click that ends the press', () => {
            const handleClick = vi.fn<() => void>();
            render(
                <Dropdown isOpenOnMount>
                    <button type="button">Menu</button>
                    <ul>
                        <li data-testid="item" data-ukt-value="a">
                            <button onClick={handleClick} type="button">
                                Item A
                            </button>
                        </li>
                    </ul>
                </Dropdown>,
            );
            // the press lands in the item’s padding, outside its button
            const item = screen.getByTestId('item');
            fireEvent.mouseOver(item);
            fireEvent.mouseUp(item);
            expect(handleClick).not.toHaveBeenCalled();

            fireEvent.click(item);
            expect(handleClick).toHaveBeenCalledTimes(1);
        });

        // the browser’s click lands on the nearest element holding both ends
        // of the press, so a press that began elsewhere never reaches the
        // button and the dropdown has to click it
        describe('clicks the button the browser’s click missed', () => {
            it('when the item is a button and the press began on another item', () => {
                const handleClick = vi.fn<() => void>();
                const handleSubmitItem = vi.fn<(payload: Item) => void>();
                render(
                    <Dropdown isOpenOnMount onSubmitItem={handleSubmitItem}>
                        <button type="button">Menu</button>
                        <div data-testid="list">
                            <button data-ukt-value="a" type="button">
                                Item A
                            </button>
                            <button
                                data-ukt-value="b"
                                onClick={handleClick}
                                type="button"
                            >
                                Item B
                            </button>
                        </div>
                    </Dropdown>,
                );
                const item = screen.getByText('Item B');
                fireEvent.mouseDown(screen.getByText('Item A'));
                fireEvent.mouseOver(item);
                fireEvent.mouseUp(item);
                fireEvent.click(screen.getByTestId('list'));

                expect(handleClick).toHaveBeenCalledTimes(1);
                expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            });

            it('when the press began in the item’s padding and ended on its button', () => {
                const handleClick = vi.fn<() => void>();
                render(
                    <Dropdown isOpenOnMount>
                        <button type="button">Menu</button>
                        <ul>
                            <li data-testid="item" data-ukt-value="a">
                                <button onClick={handleClick} type="button">
                                    Item A
                                </button>
                            </li>
                        </ul>
                    </Dropdown>,
                );
                const item = screen.getByTestId('item');
                fireEvent.mouseOver(item);
                fireEvent.mouseDown(item);
                fireEvent.mouseUp(screen.getByText('Item A'));
                fireEvent.click(item);

                expect(handleClick).toHaveBeenCalledTimes(1);
            });

            // the browser’s click already reached the button through the
            // element inside it, so a second click would activate it twice
            it('but not when the click landed inside the button', () => {
                const handleClick = vi.fn<() => void>();
                render(
                    <Dropdown isOpenOnMount>
                        <button type="button">Menu</button>
                        <div>
                            <button
                                data-ukt-value="a"
                                onClick={handleClick}
                                type="button"
                            >
                                <span>Item A</span>
                            </button>
                        </div>
                    </Dropdown>,
                );
                const label = screen.getByText('Item A');
                fireEvent.mouseOver(label);
                fireEvent.mouseUp(label);
                fireEvent.click(label);

                expect(handleClick).toHaveBeenCalledTimes(1);
            });

            // with no click to go by, a release on the button is taken to
            // be its activation, as for a submit made from the mouseup
            it('but not when no click follows a release on the button', () => {
                vi.useFakeTimers();
                onTestFinished(() => {
                    vi.useRealTimers();
                });
                const handleClick = vi.fn<() => void>();
                const handleSubmitItem = vi.fn<(payload: Item) => void>();
                render(
                    <Dropdown isOpenOnMount onSubmitItem={handleSubmitItem}>
                        <button type="button">Menu</button>
                        <div>
                            <button
                                data-ukt-value="a"
                                onClick={handleClick}
                                type="button"
                            >
                                Item A
                            </button>
                        </div>
                    </Dropdown>,
                );
                const item = screen.getByText('Item A');
                fireEvent.mouseOver(item);
                fireEvent.mouseUp(item);
                act(() => {
                    vi.advanceTimersByTime(0);
                });

                expect(handleSubmitItem).toHaveBeenCalledTimes(1);
                expect(handleClick).not.toHaveBeenCalled();
            });
        });

        it('submits before the item’s own click handlers run', () => {
            const calls: Array<string> = [];
            render(
                <Dropdown isOpenOnMount onSubmitItem={() => calls.push('submit')}>
                    <button type="button">Menu</button>
                    <div>
                        <button
                            data-ukt-value="a"
                            onClick={() => calls.push('click')}
                            type="button"
                        >
                            Item A
                        </button>
                    </div>
                </Dropdown>,
            );
            const item = screen.getByText('Item A');
            fireEvent.mouseOver(item);
            fireEvent.mouseUp(item);
            fireEvent.click(item);

            expect(calls).toEqual(['submit', 'click']);
        });

        // a browser sends one mouseup per click, but a test can send two
        it('ignores a second mouseup while a submit waits on its click', () => {
            vi.useFakeTimers();
            onTestFinished(() => {
                vi.useRealTimers();
            });
            const { handleSubmitItem } = renderMenu({ keepOpenOnSubmit: true });
            const item = screen.getByText('Item A');
            fireEvent.mouseOver(item);
            fireEvent.mouseUp(item);
            fireEvent.mouseUp(item);
            fireEvent.click(item);
            act(() => {
                vi.advanceTimersByTime(0);
            });
            fireEvent.click(document.body);

            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
        });

        it('submits nothing when it unmounts before the click', () => {
            vi.useFakeTimers();
            onTestFinished(() => {
                vi.useRealTimers();
            });
            const { handleSubmitItem, unmount } = renderMenu();
            const item = screen.getByText('Item A');
            fireEvent.mouseOver(item);
            fireEvent.mouseUp(item);
            unmount();
            fireEvent.click(document.body);

            expect(vi.getTimerCount()).toBe(0);
            expect(handleSubmitItem).not.toHaveBeenCalled();
        });

        // a right press opens the page’s context menu and a middle press
        // scrolls or opens a link in a new tab; neither chooses an item
        it('submits nothing for a press of a button other than the primary one', () => {
            vi.useFakeTimers();
            onTestFinished(() => {
                vi.useRealTimers();
            });
            const { handleSubmitItem } = renderMenu();
            const item = screen.getByText('Item A');
            fireEvent.mouseOver(item);
            for (const button of [1, 2]) {
                fireEvent.mouseDown(item, { button });
                fireEvent.mouseUp(item, { button });
                fireEvent(item, new MouseEvent('auxclick', { bubbles: true, button }));
                act(() => {
                    vi.advanceTimersByTime(0);
                });
            }

            expect(handleSubmitItem).not.toHaveBeenCalled();
            expect(screen.getByText('Item A')).toBeTruthy();
        });
    });

    it('opens on a press of the primary button only', () => {
        render(
            <Dropdown>
                <button type="button">Menu</button>
                <ul>
                    <li data-ukt-value="a">Item A</li>
                </ul>
            </Dropdown>,
        );
        const trigger = screen.getByRole('button', { name: 'Menu' });
        for (const button of [1, 2]) {
            fireEvent.mouseDown(trigger, { button });
            expect(screen.queryByText('Item A')).toBeNull();
            fireEvent.mouseUp(trigger, { button });
        }

        fireEvent.mouseDown(trigger, { button: 0 });
        fireEvent.mouseUp(trigger, { button: 0 });
        expect(screen.queryByText('Item A')).not.toBeNull();
    });

    it('leaves no close pending when an openOnHover dropdown unmounts as the pointer leaves', () => {
        vi.useFakeTimers();
        onTestFinished(() => {
            vi.useRealTimers();
        });
        const { unmount } = render(
            <Dropdown openOnHover>
                <button type="button">Menu</button>
                <ul>
                    <li data-ukt-value="a">Item A</li>
                </ul>
            </Dropdown>,
        );
        const trigger = screen.getByRole('button', { name: 'Menu' });
        fireEvent.mouseEnter(trigger);
        // Arms the hover close, which runs 150ms later
        fireEvent.mouseLeave(trigger);
        expect(vi.getTimerCount()).toBe(1);

        unmount();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('stays closed when <Activity> hides an openOnHover dropdown while its hover close is pending', () => {
        vi.useFakeTimers();
        onTestFinished(() => {
            vi.useRealTimers();
        });
        const renderInActivity = (mode: 'hidden' | 'visible') => (
            <Activity mode={mode}>
                <Dropdown openOnHover>
                    <button type="button">Menu</button>
                    <ul>
                        <li data-ukt-value="a">Item A</li>
                    </ul>
                </Dropdown>
            </Activity>
        );
        const { rerender } = render(renderInActivity('visible'));
        const trigger = screen.getByRole('button', { name: 'Menu' });
        fireEvent.mouseEnter(trigger);
        expect(screen.queryByText('Item A')).not.toBeNull();
        // Arms the hover close, which runs 150ms later
        fireEvent.mouseLeave(trigger);
        rerender(renderInActivity('hidden'));
        // Shown again inside the 150ms, so only a close that ran as it was
        // hidden can have closed it (a hidden Activity keeps timers running)
        rerender(renderInActivity('visible'));
        expect(screen.queryByText('Item A')).toBeNull();
    });

    describe('click delegation to buttons and links', () => {
        it('invokes click on a button when the item contains exactly one button', async () => {
            const handleButtonClick = vi.fn<() => void>();
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();

            render(
                <Dropdown onSubmitItem={handleSubmitItem}>
                    Menu
                    <ul>
                        <li
                            data-testid="button-item"
                            data-ukt-item
                            data-ukt-value="action"
                        >
                            <button onClick={handleButtonClick} type="button">
                                Action
                            </button>
                        </li>
                        <li data-ukt-item>Other Item</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Menu' });
            await user.click(trigger);

            // Click on the item containing the button
            const item = screen.getByTestId('button-item');
            await user.click(item);

            // Both the button click and the submit item should be called
            expect(handleButtonClick).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({
                    label: 'Action',
                    value: 'action',
                }),
            );
        });

        it('invokes click on a link when the item contains exactly one link', async () => {
            const handleLinkClick = vi.fn<(e: MouseEvent) => void>((e) =>
                e.preventDefault(),
            );
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();

            render(
                <Dropdown onSubmitItem={handleSubmitItem}>
                    Menu
                    <ul>
                        <li data-testid="link-item" data-ukt-item data-ukt-value="test">
                            <a href="/test" onClick={handleLinkClick}>
                                Go to Test
                            </a>
                        </li>
                        <li data-ukt-item>Other Item</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Menu' });
            await user.click(trigger);

            // Click on the item containing the link
            const item = screen.getByTestId('link-item');
            await user.click(item);

            // Both the link click and the submit item should be called
            expect(handleLinkClick).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({
                    label: 'Go to Test',
                    value: 'test',
                }),
            );
        });

        it('does not invoke click when item contains multiple buttons', async () => {
            const handleButton1Click = vi.fn<() => void>();
            const handleButton2Click = vi.fn<() => void>();
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();

            render(
                <Dropdown onSubmitItem={handleSubmitItem}>
                    Menu
                    <ul>
                        <li
                            data-testid="multiple-buttons-item"
                            data-ukt-item
                            data-ukt-value="actions"
                        >
                            <button onClick={handleButton1Click} type="button">
                                Edit
                            </button>
                            <button onClick={handleButton2Click} type="button">
                                Delete
                            </button>
                        </li>
                        <li data-ukt-item>Other Item</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Menu' });
            await user.click(trigger);

            // Click on the item containing multiple buttons
            const item = screen.getByTestId('multiple-buttons-item');
            await user.click(item);

            // Neither button's click should be invoked automatically
            expect(handleButton1Click).not.toHaveBeenCalled();
            expect(handleButton2Click).not.toHaveBeenCalled();
            // Instead, onSubmitItem should be called
            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({
                    value: 'actions',
                }),
            );
        });

        it('does not invoke click when item contains both button and link', async () => {
            const handleButtonClick = vi.fn<() => void>();
            const handleLinkClick = vi.fn<(e: MouseEvent) => void>((e) =>
                e.preventDefault(),
            );
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();

            render(
                <Dropdown onSubmitItem={handleSubmitItem}>
                    Menu
                    <ul>
                        <li data-testid="mixed-item" data-ukt-item data-ukt-value="mixed">
                            <button onClick={handleButtonClick} type="button">
                                Button
                            </button>
                            <a href="/link" onClick={handleLinkClick}>
                                View details
                            </a>
                        </li>
                        <li data-ukt-item>Other Item</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Menu' });
            await user.click(trigger);

            // Click on the item containing both button and link
            const item = screen.getByTestId('mixed-item');
            await user.click(item);

            // Neither should be invoked automatically
            expect(handleButtonClick).not.toHaveBeenCalled();
            expect(handleLinkClick).not.toHaveBeenCalled();
            // Instead, onSubmitItem should be called
            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({
                    value: 'mixed',
                }),
            );
        });

        it('uses normal onSubmitItem behavior when item has no buttons or links', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();

            render(
                <Dropdown onSubmitItem={handleSubmitItem}>
                    Menu
                    <ul>
                        <li data-ukt-item data-ukt-value="plain">
                            Plain Text Item
                        </li>
                        <li data-ukt-item>Other Item</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Menu' });
            await user.click(trigger);

            // Click on the plain text item
            const item = screen.getByText('Plain Text Item');
            await user.click(item);

            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({
                    label: 'Plain Text Item',
                    value: 'plain',
                }),
            );
        });

        it('invokes button click via keyboard navigation', async () => {
            const handleButtonClick = vi.fn<() => void>();
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();

            render(
                <Dropdown onSubmitItem={handleSubmitItem}>
                    Menu
                    <ul>
                        <li data-ukt-item data-ukt-value="keyboard-action">
                            <button onClick={handleButtonClick} type="button">
                                Action
                            </button>
                        </li>
                        <li data-ukt-item>Other Item</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Menu' });
            await user.click(trigger);

            // Navigate with keyboard and submit
            await user.keyboard('{ArrowDown}');
            await user.keyboard('{Enter}');

            // Both handlers should be called
            expect(handleButtonClick).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({
                    label: 'Action',
                    value: 'keyboard-action',
                }),
            );
        });

        it('invokes click on input[type="button"] when the item contains exactly one', async () => {
            const handleInputClick = vi.fn<() => void>();
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();

            render(
                <Dropdown onSubmitItem={handleSubmitItem}>
                    Menu
                    <ul>
                        <li
                            data-testid="input-button-item"
                            data-ukt-item
                            data-ukt-value="input-action"
                        >
                            <input
                                onClick={handleInputClick}
                                type="button"
                                value="Input Button"
                            />
                        </li>
                        <li data-ukt-item>Other Item</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Menu' });
            await user.click(trigger);

            const item = screen.getByTestId('input-button-item');
            await user.click(item);

            expect(handleInputClick).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({
                    // Note: input elements don't have innerText, so label will be empty
                    label: '',
                    value: 'input-action',
                }),
            );
        });

        it('invokes click on input[type="submit"] when the item contains exactly one', async () => {
            const handleInputClick = vi.fn<() => void>();
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();

            render(
                <Dropdown onSubmitItem={handleSubmitItem}>
                    Menu
                    <ul>
                        <li
                            data-testid="input-submit-item"
                            data-ukt-item
                            data-ukt-value="submit-action"
                        >
                            <input
                                onClick={handleInputClick}
                                type="submit"
                                value="Submit Button"
                            />
                        </li>
                        <li data-ukt-item>Other Item</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Menu' });
            await user.click(trigger);

            const item = screen.getByTestId('input-submit-item');
            await user.click(item);

            expect(handleInputClick).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({
                    // Note: input elements don't have innerText, so label will be empty
                    label: '',
                    value: 'submit-action',
                }),
            );
        });

        it('does not invoke button click twice when clicking the button directly', async () => {
            const handleButtonClick = vi.fn<() => void>();
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();

            render(
                <Dropdown onSubmitItem={handleSubmitItem}>
                    Menu
                    <ul>
                        <li data-ukt-item data-ukt-value="action">
                            <button onClick={handleButtonClick} type="button">
                                Action
                            </button>
                        </li>
                        <li data-ukt-item>Other Item</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Menu' });
            await user.click(trigger);

            // Click directly on the button (not the parent li)
            const button = screen.getByRole('button', { name: 'Action' });
            await user.click(button);

            // Button click should only fire once (not twice from delegation)
            expect(handleButtonClick).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
        });

        it('works when buttons themselves are the dropdown items', async () => {
            const handleSaveClick = vi.fn<() => void>();
            const handleCancelClick = vi.fn<() => void>();
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();

            render(
                <Dropdown onSubmitItem={handleSubmitItem}>
                    Menu
                    <div>
                        <button
                            data-ukt-value="save"
                            onClick={handleSaveClick}
                            type="button"
                        >
                            Save
                        </button>
                        <button
                            data-ukt-value="cancel"
                            onClick={handleCancelClick}
                            type="button"
                        >
                            Cancel
                        </button>
                    </div>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Menu' });
            await user.click(trigger);

            // Click the save button (which is itself the item)
            const saveButton = screen.getByRole('button', { name: 'Save' });
            await user.click(saveButton);

            // Button click should fire once, onSubmitItem should be called
            expect(handleSaveClick).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({
                    label: 'Save',
                    value: 'save',
                }),
            );

            // Wait for dropdown to close
            await new Promise((resolve) => setTimeout(resolve, 100));

            // Try with keyboard navigation
            await user.click(trigger);
            await user.keyboard('{ArrowDown}');
            await user.keyboard('{ArrowDown}'); // Move to Cancel
            await user.keyboard('{Enter}');

            // Cancel button should fire once
            expect(handleCancelClick).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledTimes(2);
            expect(handleSubmitItem).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    label: 'Cancel',
                    value: 'cancel',
                }),
            );
        });

        it('does not invoke link click when controlled dropdown selects already-active item', async () => {
            const handleHomeClick = vi.fn<(e: MouseEvent) => void>((e) =>
                e.preventDefault(),
            );
            const handleAboutClick = vi.fn<(e: MouseEvent) => void>((e) =>
                e.preventDefault(),
            );
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();

            // Controlled dropdown showing current page (home)
            render(
                <Dropdown onSubmitItem={handleSubmitItem} value="home">
                    Menu
                    <ul>
                        <li data-testid="home-item" data-ukt-item data-ukt-value="home">
                            <a href="/home" onClick={handleHomeClick}>
                                Home
                            </a>
                        </li>
                        <li data-testid="about-item" data-ukt-item data-ukt-value="about">
                            <a href="/about" onClick={handleAboutClick}>
                                About
                            </a>
                        </li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Menu' });
            await user.click(trigger);

            // Click the home item (which is already the current value)
            const homeItem = screen.getByTestId('home-item');
            await user.click(homeItem);

            // Neither onSubmitItem nor the link click should fire (no-op since value unchanged)
            expect(handleHomeClick).not.toHaveBeenCalled();
            expect(handleSubmitItem).not.toHaveBeenCalled();

            // Wait for dropdown to close (90ms timeout + buffer)
            await new Promise((resolve) => setTimeout(resolve, 100));

            // Now click a different item
            await user.click(trigger); // Reopen dropdown
            const aboutItem = screen.getByTestId('about-item');
            await user.click(aboutItem);

            // This should trigger both handlers (value is changing)
            expect(handleAboutClick).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({
                    label: 'About',
                    value: 'about',
                }),
            );
        });
    });

    describe('value as a { label, value } pair', () => {
        it('shows the pair’s label as the searchable input’s value', () => {
            render(
                <Dropdown
                    isSearchable
                    value={{ label: 'Warm & Welcoming', value: 'warm' }}
                >
                    <ul>
                        <li data-ukt-value="warm">Warm & Welcoming</li>
                        <li data-ukt-value="bold">Bold & Direct</li>
                    </ul>
                </Dropdown>,
            );

            expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe(
                'Warm & Welcoming',
            );
        });

        it('still shows a bare string value verbatim in the searchable input', () => {
            render(
                <Dropdown isSearchable value="Regular">
                    <ul>
                        <li data-ukt-value="Regular">Regular</li>
                    </ul>
                </Dropdown>,
            );

            expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe(
                'Regular',
            );
        });

        it('detects a no-op by the value identity, not the displayed label', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();
            render(
                <Dropdown
                    onSubmitItem={handleSubmitItem}
                    value={{ label: 'Warm & Welcoming', value: 'warm' }}
                >
                    Voice
                    <ul>
                        <li data-testid="warm" data-ukt-value="warm">
                            Warm & Welcoming
                        </li>
                        <li data-testid="bold" data-ukt-value="bold">
                            Bold & Direct
                        </li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Voice' });
            await user.click(trigger);
            // Re-selecting the already-selected item — matched on the 'warm'
            // identity, not its 'Warm & Welcoming' label — is a no-op.
            await user.click(screen.getByTestId('warm'));
            expect(handleSubmitItem).not.toHaveBeenCalled();

            // Wait out the close timeout before reopening.
            await new Promise((resolve) => setTimeout(resolve, 100));

            await user.click(trigger);
            await user.click(screen.getByTestId('bold'));
            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({ label: 'Bold & Direct', value: 'bold' }),
            );
        });
    });

    describe('deriving the label from children', () => {
        it('shows the matching child’s text as the input label for a bare value', () => {
            render(
                <Dropdown isSearchable value="warm">
                    <ul>
                        <li data-ukt-value="warm">Warm & Welcoming</li>
                        <li data-ukt-value="bold">Bold & Direct</li>
                    </ul>
                </Dropdown>,
            );

            expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe(
                'Warm & Welcoming',
            );
        });

        it('concatenates a matching child’s nested text for the derived label', () => {
            render(
                <Dropdown isSearchable value="400">
                    <ul>
                        <li data-ukt-value="400">
                            <span className="item-title">Font Weight - </span>
                            400
                        </li>
                    </ul>
                </Dropdown>,
            );

            expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe(
                'Font Weight - 400',
            );
        });

        it('excludes submenu subtrees from the derived label', () => {
            render(
                <Dropdown isSearchable value="fruits">
                    <ul>
                        <li data-ukt-value="fruits">
                            Fruits
                            <ul data-ukt-submenu="">
                                <li data-ukt-value="apple">Apple</li>
                                <li data-ukt-value="banana">Banana</li>
                            </ul>
                        </li>
                    </ul>
                </Dropdown>,
            );

            expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe(
                'Fruits',
            );
        });

        it('falls back to the placeholder when a bare value matches no item', () => {
            render(
                <Dropdown isSearchable placeholder="Pick one" value="warm">
                    <ul>
                        <li data-ukt-value="bold">Bold & Direct</li>
                    </ul>
                </Dropdown>,
            );

            // A value is an identity, not display text: with no matching item
            // there’s no known label, so the input stays empty and shows its
            // placeholder rather than the raw identifier.
            const input = screen.getByRole('combobox') as HTMLInputElement;
            expect(input.value).toBe('');
            expect(input.placeholder).toBe('Pick one');
        });

        it('shows an unmatched value verbatim when allowCreate is set', () => {
            render(
                <Dropdown allowCreate isSearchable value="650">
                    <ul>
                        <li data-ukt-value="400">Normal</li>
                        <li data-ukt-value="700">Bold</li>
                    </ul>
                </Dropdown>,
            );

            // allowCreate means an unmatched value is a legitimately created
            // entry (a value the user typed that isn’t among the items), so it
            // must still display as typed rather than fall back to the
            // placeholder.
            expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('650');
        });

        it('matches a numeric data-ukt-value against a bare string value', () => {
            render(
                <Dropdown isSearchable value="400">
                    <ul>
                        <li data-ukt-value={400}>Regular</li>
                        <li data-ukt-value={700}>Bold</li>
                    </ul>
                </Dropdown>,
            );

            expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe(
                'Regular',
            );
        });

        it('derives an explicit empty-valued (clearing) item’s label for an empty value', () => {
            render(
                <Dropdown isSearchable value="">
                    <ul>
                        <li data-ukt-value="">None</li>
                        <li data-ukt-value="warm">Warm & Welcoming</li>
                    </ul>
                </Dropdown>,
            );

            // The cleared state is a selection of the empty-valued item, so
            // the input shows that item’s label rather than the placeholder.
            expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('None');
        });

        it('shows the placeholder for an undefined value, even with an empty-valued item', () => {
            render(
                <Dropdown isSearchable placeholder="Mixed" value={undefined}>
                    <ul>
                        <li data-ukt-value="">Inherit</li>
                        <li data-ukt-value="400">Normal</li>
                    </ul>
                </Dropdown>,
            );

            // undefined is “no value”, distinct from the empty string (a real
            // value that resolves to its item’s label): the input stays empty
            // and shows its placeholder rather than the empty-valued item’s
            // label. This is the “Mixed” state a font-weight select uses when
            // several weights are selected at once, separate from an explicit
            // empty-valued “Inherit” option (value: '').
            const input = screen.getByRole('combobox') as HTMLInputElement;
            expect(input.value).toBe('');
            expect(input.placeholder).toBe('Mixed');
        });

        it('shows an empty-valued { label, value } pair’s label over a matching item’s', () => {
            render(
                <Dropdown
                    isSearchable
                    placeholder="Mixed"
                    value={{ label: 'Inherit', value: '' }}
                >
                    <ul>
                        <li data-ukt-value="">Inherit option</li>
                        <li data-ukt-value="400">Normal</li>
                    </ul>
                </Dropdown>,
            );

            // The pair states the label explicitly, so an empty-valued
            // selection (the “Inherit” state) shows the pair’s label — not the
            // matching item’s text, and not the placeholder.
            expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe(
                'Inherit',
            );
        });

        it('lets a { label, value } pair override the label derived from children', () => {
            render(
                <Dropdown isSearchable value={{ label: 'Toasty', value: 'warm' }}>
                    <ul>
                        <li data-ukt-value="warm">Warm & Welcoming</li>
                    </ul>
                </Dropdown>,
            );

            expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe(
                'Toasty',
            );
        });
    });

    describe('a searchable input following a new value', () => {
        const Voices = ({
            children,
            value,
        }: {
            children?: Props['children'];
            value?: Props['value'];
        }) => (
            <Dropdown isSearchable value={value}>
                {children ?? (
                    <ul>
                        <li data-ukt-value="warm">Warm & Welcoming</li>
                        <li data-ukt-value="bold">Bold & Direct</li>
                    </ul>
                )}
            </Dropdown>
        );

        const getInput = () => screen.getByRole<HTMLInputElement>('combobox');

        it('shows the label of a new value from the parent', () => {
            const { rerender } = render(<Voices value="warm" />);
            expect(getInput().value).toBe('Warm & Welcoming');

            rerender(<Voices value="bold" />);
            expect(getInput().value).toBe('Bold & Direct');

            rerender(<Voices value={{ label: 'Toasty', value: 'warm' }} />);
            expect(getInput().value).toBe('Toasty');
        });

        it('clears the input when the parent clears the value', () => {
            const { rerender } = render(<Voices value="warm" />);

            rerender(<Voices value="" />);
            expect(getInput().value).toBe('');
        });

        it('keeps typed text through a re-render with the same value', async () => {
            const user = userEvent.setup();
            const { rerender } = render(<Voices value="warm" />);

            await user.clear(getInput());
            await user.type(getInput(), 'bo');
            rerender(<Voices value="warm" />);
            expect(getInput().value).toBe('bo');
        });

        it('replaces typed text with the label of a new value', async () => {
            const user = userEvent.setup();
            const { rerender } = render(<Voices value="warm" />);

            await user.clear(getInput());
            await user.type(getInput(), 'xyz');
            rerender(<Voices value="bold" />);
            expect(getInput().value).toBe('Bold & Direct');
        });

        it('replaces typed text when a new value has the same label', async () => {
            const user = userEvent.setup();
            const renderTwins = (value: string) => (
                <Voices value={value}>
                    <ul>
                        <li data-ukt-value="warm">Warm</li>
                        <li data-ukt-value="warm-2">Warm</li>
                    </ul>
                </Voices>
            );
            const { rerender } = render(renderTwins('warm'));

            await user.clear(getInput());
            await user.type(getInput(), 'xyz');
            rerender(renderTwins('warm-2'));
            expect(getInput().value).toBe('Warm');
        });

        it('replaces typed text when the label of the same value changes', async () => {
            const user = userEvent.setup();
            const { rerender } = render(
                <Voices value={{ label: 'Warm', value: 'warm' }} />,
            );

            await user.clear(getInput());
            await user.type(getInput(), 'xyz');
            rerender(<Voices value={{ label: 'Toasty', value: 'warm' }} />);
            expect(getInput().value).toBe('Toasty');
        });

        it('replaces typed text when the matching item renders with no text', async () => {
            const user = userEvent.setup();
            const { rerender } = render(
                <Voices value="none">
                    <ul />
                </Voices>,
            );

            await user.type(getInput(), 'xyz');
            rerender(
                <Voices value="none">
                    <ul>
                        <li data-ukt-value="none" />
                    </ul>
                </Voices>,
            );
            expect(getInput().value).toBe('');
        });

        it('fills in a label once the matching item renders', () => {
            const { rerender } = render(
                <Voices value="bold">
                    <ul />
                </Voices>,
            );
            expect(getInput().value).toBe('');

            rerender(<Voices value="bold" />);
            expect(getInput().value).toBe('Bold & Direct');
        });

        it('keeps the picked text selected when the parent relabels it', async () => {
            const user = userEvent.setup();
            const Relabeling = () => {
                const [value, setValue] = useState<Props['value']>('warm');
                return (
                    <Dropdown
                        isSearchable
                        onSubmitItem={(item) =>
                            setValue({ label: `${item.label}!`, value: item.value })
                        }
                        value={value}
                    >
                        <ul>
                            <li data-ukt-value="warm">Warm</li>
                            <li data-ukt-value="bold">Bold</li>
                        </ul>
                    </Dropdown>
                );
            };
            render(<Relabeling />);

            const input = getInput();
            await user.click(input);
            await user.click(screen.getByText('Bold'));
            await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
            expect(input.value).toBe('Bold!');
            expect(document.activeElement).toBe(input);
            expect([input.selectionStart, input.selectionEnd]).toEqual([0, 5]);
        });

        it('leaves the text input in a custom trigger alone', () => {
            const renderWithTrigger = (value: string) => (
                <Dropdown isSearchable value={value}>
                    <input aria-label="Voice" defaultValue="Mine" type="text" />
                    <ul>
                        <li data-ukt-value="warm">Warm & Welcoming</li>
                        <li data-ukt-value="bold">Bold & Direct</li>
                    </ul>
                </Dropdown>
            );
            const { rerender } = render(renderWithTrigger('warm'));

            rerender(renderWithTrigger('bold'));
            expect(screen.getByRole<HTMLInputElement>('combobox').value).toBe('Mine');
        });
    });

    describe('revealing the current value on open', () => {
        it('makes the item matching value the active item when opened', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown value="bold">
                    Voice
                    <ul>
                        <li data-testid="warm" data-ukt-value="warm">
                            Warm
                        </li>
                        <li data-testid="bold" data-ukt-value="bold">
                            Bold
                        </li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Voice' }));

            expect(screen.getByTestId('bold').hasAttribute('data-ukt-active')).toBe(true);
            expect(screen.getByTestId('warm').hasAttribute('data-ukt-active')).toBe(
                false,
            );
        });

        it('activates no item when the value matches none', async () => {
            const user = userEvent.setup();
            const { container } = render(
                <Dropdown value="unknown">
                    Voice
                    <ul>
                        <li data-ukt-value="warm">Warm</li>
                        <li data-ukt-value="bold">Bold</li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Voice' }));

            expect(container.querySelector('[data-ukt-active]')).toBeNull();
            expect(container.querySelector('[aria-selected="true"]')).toBeNull();
        });
    });

    describe('listbox and menu item roles', () => {
        it('neutralizes a <menu> wrapper like a <ul>', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown>
                    Edit
                    <menu data-testid="list">
                        <li data-testid="cut" data-ukt-value="cut">
                            Cut
                        </li>
                        <li data-ukt-value="copy">Copy</li>
                    </menu>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Edit' }));

            expect(screen.getByTestId('list').getAttribute('role')).toBe('presentation');
            expect(screen.getByTestId('cut').getAttribute('role')).toBe('menuitem');
        });

        it('gives searchable dropdown items role=option and neutralizes the list', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown isSearchable value="bold">
                    <ul data-testid="list">
                        <li data-testid="warm" data-ukt-value="warm">
                            Warm
                        </li>
                        <li data-testid="bold" data-ukt-value="bold">
                            Bold
                        </li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('combobox'));

            expect(screen.getByTestId('list').getAttribute('role')).toBe('presentation');
            expect(screen.getByTestId('warm').getAttribute('role')).toBe('option');
            expect(screen.getByTestId('bold').getAttribute('role')).toBe('option');
            expect(screen.getByTestId('bold').getAttribute('aria-selected')).toBe('true');
            expect(screen.getByTestId('warm').hasAttribute('aria-selected')).toBe(false);
        });

        it('gives menu dropdown items role=menuitem and no aria-selected', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown value="bold">
                    Menu
                    <ul>
                        <li data-testid="warm" data-ukt-value="warm">
                            Warm
                        </li>
                        <li data-testid="bold" data-ukt-value="bold">
                            Bold
                        </li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Menu' }));

            expect(screen.getByTestId('warm').getAttribute('role')).toBe('menuitem');
            expect(screen.getByTestId('bold').getAttribute('role')).toBe('menuitem');
            expect(screen.getByTestId('bold').hasAttribute('aria-selected')).toBe(false);
        });

        it('does not give a listbox submenu parent item role=option', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown isSearchable>
                    <ul>
                        <li data-testid="plain" data-ukt-value="plain">
                            Plain
                        </li>
                        <li data-testid="parent" data-ukt-item>
                            Fruits
                            <ul data-ukt-submenu="">
                                <li data-testid="nested" data-ukt-value="apple">
                                    Apple
                                </li>
                            </ul>
                        </li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('combobox'));

            expect(screen.getByTestId('plain').getAttribute('role')).toBe('option');
            // A parent item’s aria-haspopup/aria-expanded are invalid on an
            // option, so its role is left to the consumer
            expect(screen.getByTestId('parent').hasAttribute('role')).toBe(false);
            expect(screen.getByTestId('parent').getAttribute('aria-haspopup')).toBe(
                'menu',
            );
            expect(screen.getByTestId('nested').getAttribute('role')).toBe('menuitem');
        });

        it('leaves selection ARIA alone when the consumer authors aria-selected', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown isSearchable value="bold">
                    <ul>
                        <li aria-selected="true" data-testid="warm" data-ukt-value="warm">
                            Warm
                        </li>
                        <li data-testid="bold" data-ukt-value="bold">
                            Bold
                        </li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('combobox'));

            // The consumer marked warm selected, so the reveal must not add a
            // second selected option for the item matching props.value
            expect(screen.getByTestId('bold').hasAttribute('aria-selected')).toBe(false);
            expect(screen.getByTestId('warm').getAttribute('aria-selected')).toBe('true');
        });

        it('scopes the aria-selected move on submit to the popup body', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown isSearchable keepOpenOnSubmit value="bold">
                    <button aria-selected="true" data-testid="trigger" type="button">
                        Voice
                    </button>
                    <ul>
                        <li data-testid="warm" data-ukt-value="warm">
                            Warm
                        </li>
                        <li data-testid="bold" data-ukt-value="bold">
                            Bold
                        </li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByTestId('trigger'));
            expect(screen.getByTestId('bold').getAttribute('aria-selected')).toBe('true');

            await user.click(screen.getByTestId('warm'));

            expect(screen.getByTestId('warm').getAttribute('aria-selected')).toBe('true');
            expect(screen.getByTestId('bold').hasAttribute('aria-selected')).toBe(false);
            // The move never reaches outside the popup body (e.g. a custom
            // trigger’s own aria-selected)
            expect(screen.getByTestId('trigger').getAttribute('aria-selected')).toBe(
                'true',
            );
        });

        it('moves aria-selected to the submitted item when the body stays open', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown isSearchable keepOpenOnSubmit value="bold">
                    <ul>
                        <li data-testid="warm" data-ukt-value="warm">
                            Warm
                        </li>
                        <li data-testid="bold" data-ukt-value="bold">
                            Bold
                        </li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('combobox'));
            expect(screen.getByTestId('bold').getAttribute('aria-selected')).toBe('true');

            await user.click(screen.getByTestId('warm'));

            expect(screen.getByTestId('warm').getAttribute('aria-selected')).toBe('true');
            expect(screen.getByTestId('bold').hasAttribute('aria-selected')).toBe(false);
        });

        it('does not override a consumer-set item role', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown isSearchable>
                    <ul>
                        <li data-testid="item" data-ukt-value="x" role="menuitemradio">
                            X
                        </li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('combobox'));

            expect(screen.getByTestId('item').getAttribute('role')).toBe('menuitemradio');
        });
    });

    describe('submitting with no active item', () => {
        it('does not call onSubmitItem when a non-searchable dropdown is submitted with nothing selected', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();

            render(
                <Dropdown onSubmitItem={handleSubmitItem}>
                    Menu
                    <ul>
                        <li data-ukt-item data-ukt-value="one">
                            One
                        </li>
                        <li data-ukt-item data-ukt-value="two">
                            Two
                        </li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Menu' }));
            // Dropdown is open with nothing highlighted; submitting must be a
            // no-op, not an empty-valued onSubmitItem.
            await user.keyboard('{Enter}');

            expect(handleSubmitItem).not.toHaveBeenCalled();
        });

        it('does not call onSubmitItem when the pointer is released on non-item menu chrome', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();

            render(
                <Dropdown onSubmitItem={handleSubmitItem}>
                    Menu
                    <div>
                        <h5 data-testid="menu-title">Pick one</h5>
                        <ul>
                            <li data-ukt-item data-ukt-value="one">
                                One
                            </li>
                        </ul>
                    </div>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Menu' }));
            await user.click(screen.getByTestId('menu-title'));

            expect(handleSubmitItem).not.toHaveBeenCalled();
        });

        it('does not adopt a non-text input in a custom trigger as the value source', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();

            // a submit input is not a text input, so there is still nothing
            // for allowCreate to create from — the trigger’s input must not be
            // mistaken for a value source just because it is an <input>
            render(
                <Dropdown allowCreate onSubmitItem={handleSubmitItem}>
                    <input type="submit" value="Go" />
                    <ul>
                        <li data-ukt-item data-ukt-value="one">
                            One
                        </li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Go' }));
            await user.keyboard('{Enter}');

            expect(handleSubmitItem).not.toHaveBeenCalled();
        });

        it('does not call onSubmitItem when allowCreate is set but there is no input to source a value', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();

            // allowCreate has nothing to create from without a text input, so
            // submitting with nothing selected must still be a no-op rather
            // than bypassing the empty-submit guard.
            render(
                <Dropdown allowCreate onSubmitItem={handleSubmitItem}>
                    Menu
                    <ul>
                        <li data-ukt-item data-ukt-value="one">
                            One
                        </li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Menu' }));
            await user.keyboard('{Enter}');

            expect(handleSubmitItem).not.toHaveBeenCalled();
        });

        it('still submits an item whose value is explicitly empty', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();

            render(
                <Dropdown onSubmitItem={handleSubmitItem}>
                    Menu
                    <ul>
                        <li data-ukt-item data-ukt-value="">
                            Clear
                        </li>
                        <li data-ukt-item data-ukt-value="one">
                            One
                        </li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Menu' }));
            await user.click(screen.getByText('Clear'));

            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({ label: 'Clear', value: '' }),
            );
        });

        it('still lets a searchable dropdown submit an empty (cleared) value', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();

            render(
                <Dropdown isSearchable onSubmitItem={handleSubmitItem}>
                    <ul>
                        <li data-ukt-item data-ukt-value="one">
                            One
                        </li>
                    </ul>
                </Dropdown>,
            );

            const input = screen.getByRole('combobox');
            await user.click(input);
            // Empty input + allowEmpty (default) → an explicit clear submit.
            await user.keyboard('{Enter}');

            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({ value: '' }),
            );
        });

        it('still lets a custom text-input trigger submit an empty (cleared) value when not searchable', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();

            // No isSearchable, but the custom trigger contains a text input,
            // which Dropdown adopts as its value source. Clearing it and
            // submitting is a real empty value, not the value-less menu case.
            render(
                <Dropdown onSubmitItem={handleSubmitItem}>
                    <input aria-label="amount" />
                    <ul>
                        <li data-ukt-item data-ukt-value="one">
                            One
                        </li>
                    </ul>
                </Dropdown>,
            );

            const input = screen.getByRole('textbox', { name: 'amount' });
            await user.click(input);
            await user.keyboard('{Enter}');

            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({ value: '' }),
            );
        });

        it('enforces allowEmpty={false} on the allowCreate path (cleared input does not submit)', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();

            render(
                <Dropdown
                    allowCreate
                    allowEmpty={false}
                    isSearchable
                    onSubmitItem={handleSubmitItem}
                >
                    <ul>
                        <li data-ukt-item data-ukt-value="one">
                            One
                        </li>
                    </ul>
                </Dropdown>,
            );

            const input = screen.getByRole('combobox');
            await user.click(input);
            // Cleared input + no active item: an empty “creation” is a clear,
            // so allowEmpty must gate it even though allowCreate is set.
            await user.keyboard('{Enter}');

            expect(handleSubmitItem).not.toHaveBeenCalled();
        });

        it('still lets allowCreate with default allowEmpty submit a cleared value', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();

            render(
                <Dropdown allowCreate isSearchable onSubmitItem={handleSubmitItem}>
                    <ul>
                        <li data-ukt-item data-ukt-value="one">
                            One
                        </li>
                    </ul>
                </Dropdown>,
            );

            const input = screen.getByRole('combobox');
            await user.click(input);
            await user.keyboard('{Enter}');

            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({ value: '' }),
            );
        });
    });

    describe('mouseup submission targets the clicked item', () => {
        const renderMenu = (handleSubmitItem: (payload: unknown) => void) =>
            render(
                <Dropdown onSubmitItem={handleSubmitItem}>
                    Menu
                    <ul>
                        <li data-ukt-item data-ukt-value="one">
                            One
                        </li>
                        <li aria-hidden className="separator" data-testid="separator" />
                        <li data-ukt-item data-ukt-value="two">
                            Two
                        </li>
                        <li aria-disabled="true" data-ukt-item data-ukt-value="three">
                            Three
                        </li>
                    </ul>
                </Dropdown>,
            );

        it('submits the clicked item, not a divergent keyboard-active item', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();
            renderMenu(handleSubmitItem);

            await user.click(screen.getByRole('button', { name: 'Menu' }));
            await user.keyboard('{ArrowDown}'); // “One” becomes active
            const clickedItem = screen.getByText('Two');
            fireEvent.mouseUp(clickedItem);
            fireEvent.click(clickedItem);

            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({ value: 'two' }),
            );
        });

        it('does not submit the active item when the click lands on a separator', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();
            renderMenu(handleSubmitItem);

            await user.click(screen.getByRole('button', { name: 'Menu' }));
            await user.keyboard('{ArrowDown}'); // “One” becomes active
            const separator = screen.getByTestId('separator');
            fireEvent.mouseUp(separator);
            fireEvent.click(separator);

            expect(handleSubmitItem).not.toHaveBeenCalled();
            // Like macOS, the click is a no-op: the menu stays open with
            // the active item unchanged
            expect(screen.getByText('One').hasAttribute('data-ukt-active')).toBe(true);
        });

        it('does not submit the active item when the click lands on a disabled item', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();
            renderMenu(handleSubmitItem);

            await user.click(screen.getByRole('button', { name: 'Menu' }));
            await user.keyboard('{ArrowDown}'); // “One” becomes active
            const disabledItem = screen.getByText('Three');
            fireEvent.mouseUp(disabledItem);
            fireEvent.click(disabledItem);

            expect(handleSubmitItem).not.toHaveBeenCalled();
            expect(screen.getByText('One').hasAttribute('data-ukt-active')).toBe(true);
        });

        it('submits the first item clicked after opening with the keyboard', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();
            renderMenu(handleSubmitItem);

            screen.getByRole('button', { name: 'Menu' }).focus();
            await user.keyboard('{Enter}');
            await user.click(screen.getByText('Two'));

            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({ value: 'two' }),
            );
        });

        it('submits the first item clicked after a searchable dropdown opens on focus', async () => {
            const handleSubmitItem = vi.fn<(payload: Item) => void>();
            const user = userEvent.setup();
            render(
                <Dropdown isSearchable onSubmitItem={handleSubmitItem}>
                    <ul>
                        <li data-ukt-value="one">One</li>
                        <li data-ukt-value="two">Two</li>
                    </ul>
                </Dropdown>,
            );

            await user.tab();
            await user.click(screen.getByText('Two'));

            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({ value: 'two' }),
            );
        });
    });

    describe('submenus (nested Dropdowns)', () => {
        const renderFormatMenu = (
            props: Partial<Props> = {},
            submenuProps: Partial<Props> = {},
        ) => {
            const result = render(
                <Dropdown {...props}>
                    Format
                    <ul>
                        <li data-ukt-item>Bold</li>
                        <li data-ukt-item>Italic</li>
                        <Dropdown label={<span>Align</span>} {...submenuProps}>
                            <ul data-testid="align-submenu">
                                <li data-ukt-value="left">Left</li>
                                <li data-ukt-value="center">Center</li>
                                <li data-ukt-value="right">Right</li>
                            </ul>
                        </Dropdown>
                    </ul>
                </Dropdown>,
            );
            return result;
        };

        const getParentItem = () => {
            const item = screen.getByText('Align').closest('li');
            expect(item).toBeTruthy();
            return item as HTMLElement;
        };

        it('renders a nested Dropdown as a parent item using the data-ukt-submenu protocol with ARIA filled in', async () => {
            const user = userEvent.setup();
            renderFormatMenu();

            await user.click(screen.getByRole('button', { name: 'Format' }));

            const parentItem = getParentItem();
            expect(parentItem.hasAttribute('data-ukt-item')).toBe(true);
            expect(parentItem.getAttribute('aria-haspopup')).toBe('menu');
            expect(parentItem.getAttribute('aria-expanded')).toBe('false');

            const submenu = screen.getByTestId('align-submenu');
            expect(submenu.hasAttribute('data-ukt-submenu')).toBe(true);
            expect(submenu.getAttribute('role')).toBe('menu');
            expect(submenu.id).toBeTruthy();
            expect(parentItem.getAttribute('aria-controls')).toBe(submenu.id);
        });

        it('renders the parent item as a <div> when the nested Dropdown isn’t inside a list', async () => {
            const handleAlignSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();
            render(
                <Dropdown>
                    Format
                    <div>
                        <div data-ukt-item>Bold</div>
                        <div data-ukt-item>Italic</div>
                        <Dropdown label="Align" onSubmitItem={handleAlignSubmitItem}>
                            <div>
                                <div data-ukt-value="left">Left</div>
                                <div data-ukt-value="center">Center</div>
                            </div>
                        </Dropdown>
                    </div>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Format' }));

            const parentItem = screen.getByText('Align').closest('[data-ukt-item]');
            expect(parentItem?.tagName).toBe('DIV');
            expect(parentItem?.closest('li')).toBeNull();
            // the element that replaced the <li> is annotated like the
            // <li> was, along with the submenu it re-rendered
            expect(parentItem?.getAttribute('role')).toBe('menuitem');
            expect(parentItem?.getAttribute('aria-haspopup')).toBe('menu');
            expect(parentItem?.getAttribute('aria-expanded')).toBe('false');
            const submenu = parentItem?.querySelector('[data-ukt-submenu]');
            expect(submenu?.getAttribute('role')).toBe('menu');
            expect(parentItem?.getAttribute('aria-controls')).toBe(submenu?.id);
            expect(screen.getByText('Left').getAttribute('role')).toBe('menuitem');
            // the parent item that ended up in the DOM is the one registered
            // with the root, so scoped callbacks and the submenu still work
            await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowRight}');
            expect(parentItem?.getAttribute('aria-expanded')).toBe('true');
            await user.keyboard('{Enter}');
            expect(handleAlignSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleAlignSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({ value: 'left' }),
            );
        });

        it.each(['menu', 'ol'] as const)(
            'keeps the parent item an <li> inside a <%s>',
            async (List) => {
                const user = userEvent.setup();
                render(
                    <Dropdown>
                        Format
                        <List>
                            <li data-ukt-item>Bold</li>
                            <Dropdown label="Align">
                                <ul>
                                    <li data-ukt-value="left">Left</li>
                                </ul>
                            </Dropdown>
                        </List>
                    </Dropdown>,
                );

                await user.click(screen.getByRole('button', { name: 'Format' }));

                expect(getParentItem().tagName).toBe('LI');
            },
        );

        it('renders the parent item as an <li> inside a list', async () => {
            const user = userEvent.setup();
            renderFormatMenu();

            await user.click(screen.getByRole('button', { name: 'Format' }));

            expect(getParentItem().tagName).toBe('LI');
        });

        it('renders the element props.itemAs names and skips the container check', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown>
                    Format
                    <ul>
                        <li data-ukt-item>Bold</li>
                        <Dropdown itemAs="div" label="Align">
                            <ul>
                                <li data-ukt-value="left">Left</li>
                            </ul>
                        </Dropdown>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Format' }));

            // inside a <ul> detection would have kept the <li>; itemAs wins
            const parentItem = screen.getByText('Align').closest('[data-ukt-item]');
            expect(parentItem?.tagName).toBe('DIV');
            expect(parentItem?.getAttribute('role')).toBe('menuitem');
        });

        it('mounts the submenu body once per open with props.itemAs, twice without it outside a list', async () => {
            const user = userEvent.setup();
            const onMount = vi.fn<() => void>();
            const MountProbe = () => {
                useEffect(onMount, []);
                return null;
            };
            const renderMenu = (itemAs?: 'div') => (
                <Dropdown>
                    Format
                    <div>
                        <div data-ukt-item>Bold</div>
                        <Dropdown itemAs={itemAs} label="Align">
                            <div>
                                <MountProbe />
                                <div data-ukt-value="left">Left</div>
                            </div>
                        </Dropdown>
                    </div>
                </Dropdown>
            );

            const { unmount } = render(renderMenu('div'));
            await user.click(screen.getByRole('button', { name: 'Format' }));
            expect(onMount).toHaveBeenCalledTimes(1);
            unmount();

            onMount.mockClear();
            render(renderMenu());
            await user.click(screen.getByRole('button', { name: 'Format' }));
            // the <li> → <div> switch remounts the submenu subtree
            expect(onMount).toHaveBeenCalledTimes(2);
        });

        it('server-renders the element props.itemAs names, and an <li> without it', () => {
            const renderMenu = (itemAs?: 'div') =>
                renderToStaticMarkup(
                    <Dropdown isOpenOnMount>
                        Format
                        <div>
                            <div data-ukt-item>Bold</div>
                            <Dropdown itemAs={itemAs} label="Align">
                                <div>
                                    <div data-ukt-value="left">Left</div>
                                </div>
                            </Dropdown>
                        </div>
                    </Dropdown>,
                );

            expect(renderMenu('div')).toMatch(/<div[^>]*data-ukt-item[^>]*>Align/);
            expect(renderMenu('div')).not.toContain('<li');
            // the container check can’t run on the server, so the <li> ships
            expect(renderMenu()).toMatch(/<li[^>]*data-ukt-item[^>]*>Align/);
        });

        it('warns that props.itemAs is ignored on a top-level Dropdown', () => {
            const warn = vi
                .spyOn(console, 'warn')
                .mockImplementation(vi.fn<() => void>());

            render(
                <Dropdown itemAs="div">
                    Format
                    <ul>
                        <li data-ukt-item>Bold</li>
                    </ul>
                </Dropdown>,
            );

            expect(warn).toHaveBeenCalledWith(
                expect.stringContaining('itemAs only applies'),
            );
            warn.mockRestore();
        });

        it('dispatches every scoped callback to the swapped-in parent item', async () => {
            const handleActiveItem = vi.fn<(item: Item) => void>();
            const handleClose = vi.fn<() => void>();
            const handleOpen = vi.fn<() => void>();
            const handleSubmitItem = vi.fn<(item: Item) => void>();
            const user = userEvent.setup();
            render(
                <Dropdown>
                    Format
                    <div>
                        <div data-ukt-item>Bold</div>
                        <Dropdown
                            label="Align"
                            onActiveItem={handleActiveItem}
                            onClose={handleClose}
                            onOpen={handleOpen}
                            onSubmitItem={handleSubmitItem}
                        >
                            <div>
                                <div data-ukt-value="left">Left</div>
                            </div>
                        </Dropdown>
                    </div>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Format' }));
            await user.keyboard('{ArrowDown}{ArrowDown}');
            expect(handleActiveItem).toHaveBeenCalledTimes(1);
            expect(handleActiveItem).toHaveBeenLastCalledWith(
                expect.objectContaining({ value: 'Align' }),
            );
            await user.keyboard('{ArrowRight}');
            expect(handleOpen).toHaveBeenCalledTimes(1);
            await user.keyboard('{ArrowLeft}');
            expect(handleClose).toHaveBeenCalledTimes(1);
            await user.keyboard('{ArrowRight}{Enter}');
            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({ value: 'left' }),
            );
        });

        it('falls back to detection when props.itemAs is removed', async () => {
            const user = userEvent.setup();
            const renderMenu = (itemAs?: 'div' | 'li') => (
                <Dropdown>
                    Format
                    <div>
                        <div data-ukt-item>Bold</div>
                        <Dropdown itemAs={itemAs} label="Align">
                            <div>
                                <div data-ukt-value="left">Left</div>
                            </div>
                        </Dropdown>
                    </div>
                </Dropdown>
            );
            const { rerender } = render(renderMenu('li'));
            const getAlignItem = () =>
                screen.getByText('Align').closest('[data-ukt-item]');

            await user.click(screen.getByRole('button', { name: 'Format' }));
            // an explicit li wins even in a div body
            expect(getAlignItem()?.tagName).toBe('LI');

            rerender(renderMenu(undefined));
            expect(getAlignItem()?.tagName).toBe('DIV');
        });

        it('annotates a nested Dropdown rendered into an already-open body', async () => {
            const user = userEvent.setup();
            const renderMenu = (withAlign: boolean) => (
                <Dropdown>
                    Format
                    <ul>
                        <li data-ukt-item>Bold</li>
                        {withAlign ? (
                            <Dropdown label="Align">
                                <ul data-testid="align-submenu">
                                    <li data-ukt-value="left">Left</li>
                                </ul>
                            </Dropdown>
                        ) : null}
                    </ul>
                </Dropdown>
            );
            const { rerender } = render(renderMenu(false));

            await user.click(screen.getByRole('button', { name: 'Format' }));
            // the once-per-open body pass has already run; the nested Dropdown
            // arriving now has to bring its own ARIA
            rerender(renderMenu(true));

            const parentItem = screen.getByText('Align').closest('[data-ukt-item]');
            expect(parentItem?.getAttribute('role')).toBe('menuitem');
            expect(parentItem?.getAttribute('aria-haspopup')).toBe('menu');
            expect(screen.getByTestId('align-submenu').getAttribute('role')).toBe('menu');
            expect(screen.getByText('Left').getAttribute('role')).toBe('menuitem');
        });

        it('dives into and surfaces out of a submenu with →/← while the parent item stays active', async () => {
            const user = userEvent.setup();
            renderFormatMenu();

            await user.click(screen.getByRole('button', { name: 'Format' }));
            await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');

            const parentItem = getParentItem();
            expect(parentItem.hasAttribute('data-ukt-active')).toBe(true);

            await user.keyboard('{ArrowRight}');
            expect(parentItem.getAttribute('aria-expanded')).toBe('true');
            const leftItem = screen.getByText('Left');
            expect(leftItem.hasAttribute('data-ukt-active')).toBe(true);
            // the parent item stays on the active path
            expect(parentItem.hasAttribute('data-ukt-active')).toBe(true);

            // ↑/↓ navigate the submenu level, not the top level
            await user.keyboard('{ArrowDown}');
            expect(screen.getByText('Center').hasAttribute('data-ukt-active')).toBe(true);
            expect(leftItem.hasAttribute('data-ukt-active')).toBe(false);

            await user.keyboard('{ArrowLeft}');
            expect(parentItem.getAttribute('aria-expanded')).toBe('false');
            expect(parentItem.hasAttribute('data-ukt-active')).toBe(true);
            expect(screen.getByText('Center').hasAttribute('data-ukt-active')).toBe(
                false,
            );
        });

        it('applies the flat item-detection heuristic within submenu bodies with no marked items', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();
            render(
                <Dropdown onSubmitItem={handleSubmitItem}>
                    Format
                    <ul>
                        <li data-ukt-item>Bold</li>
                        <Dropdown label={<span>Align</span>}>
                            <ul>
                                <li>Left</li>
                                <li>Center</li>
                            </ul>
                        </Dropdown>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Format' }));
            await user.keyboard('{ArrowDown}{ArrowDown}{ArrowRight}');

            // Unmarked submenu items are detected heuristically per level
            const leftItem = screen.getByText('Left');
            expect(leftItem.hasAttribute('data-ukt-active')).toBe(true);

            await user.keyboard('{ArrowDown}');
            expect(screen.getByText('Center').hasAttribute('data-ukt-active')).toBe(true);

            // Hover resolves within the item’s own level, not the parent item
            // (mousemove first: pointer movement switches the input method
            // back to mouse after keyboard navigation)
            fireEvent.mouseMove(leftItem);
            fireEvent.mouseOver(leftItem);
            expect(leftItem.hasAttribute('data-ukt-active')).toBe(true);

            await user.keyboard('{Enter}');
            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({
                    label: 'Left',
                    path: [{ label: 'Align', value: 'Align' }],
                    value: 'Left',
                }),
            );
        });

        it('collapses expanded descendant submenus when surfacing with ←', async () => {
            const handleMoreClose = vi.fn<() => void>();
            const user = userEvent.setup();
            render(
                <Dropdown>
                    Format
                    <ul>
                        <li data-ukt-item>Bold</li>
                        <Dropdown label={<span>Align</span>}>
                            <ul>
                                <li data-ukt-value="left">Left</li>
                                <Dropdown
                                    label={<span>More</span>}
                                    onClose={handleMoreClose}
                                >
                                    <ul>
                                        <li data-ukt-value="x">X</li>
                                    </ul>
                                </Dropdown>
                            </ul>
                        </Dropdown>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Format' }));
            // Dive into the Align submenu and land on its More parent item
            await user.keyboard('{ArrowDown}{ArrowDown}{ArrowRight}{ArrowDown}');

            const alignItem = screen.getByText('Align').closest('li') as HTMLElement;
            const moreItem = screen.getByText('More').closest('li') as HTMLElement;
            // Pausing on More discloses its submenu (highlight stays on More)
            await waitFor(() =>
                expect(moreItem.getAttribute('aria-expanded')).toBe('true'),
            );

            await user.keyboard('{ArrowLeft}');
            expect(alignItem.getAttribute('aria-expanded')).toBe('false');
            expect(moreItem.getAttribute('aria-expanded')).toBe('false');
            expect(handleMoreClose).toHaveBeenCalledTimes(1);
        });

        it('opens the submenu on Enter instead of submitting (parent items never submit)', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();
            renderFormatMenu({ onSubmitItem: handleSubmitItem });

            await user.click(screen.getByRole('button', { name: 'Format' }));
            await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
            await user.keyboard('{Enter}');

            expect(handleSubmitItem).not.toHaveBeenCalled();
            const parentItem = getParentItem();
            expect(parentItem.getAttribute('aria-expanded')).toBe('true');
            expect(screen.getByText('Left').hasAttribute('data-ukt-active')).toBe(true);
            // the dropdown stays open
            expect(screen.getByTestId('align-submenu')).toBeTruthy();
        });

        it('submits leaf items with their ancestor path', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();
            renderFormatMenu({ onSubmitItem: handleSubmitItem });

            await user.click(screen.getByRole('button', { name: 'Format' }));
            await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
            await user.keyboard('{ArrowRight}');
            await user.keyboard('{Enter}');

            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({
                    label: 'Left',
                    path: [{ label: 'Align', value: 'Align' }],
                    value: 'left',
                }),
            );
        });

        it('submits top-level leaf items with an empty path', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();
            renderFormatMenu({ onSubmitItem: handleSubmitItem });

            await user.click(screen.getByRole('button', { name: 'Format' }));
            await user.keyboard('{ArrowDown}');
            await user.keyboard('{Enter}');

            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({ label: 'Bold', path: [], value: 'Bold' }),
            );
        });

        it('discloses the submenu after a short intent delay when pausing on a parent item', async () => {
            const user = userEvent.setup();
            renderFormatMenu();

            await user.click(screen.getByRole('button', { name: 'Format' }));
            await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');

            const parentItem = getParentItem();
            // not disclosed synchronously…
            expect(parentItem.getAttribute('aria-expanded')).toBe('false');
            // …but disclosed after the intent delay, highlight staying on the parent
            await waitFor(() =>
                expect(parentItem.getAttribute('aria-expanded')).toBe('true'),
            );
            expect(parentItem.hasAttribute('data-ukt-active')).toBe(true);
            expect(screen.getByText('Left').hasAttribute('data-ukt-active')).toBe(false);
        });

        it('does not flash the submenu open when arrowing quickly past a parent item', async () => {
            const user = userEvent.setup();
            renderFormatMenu();

            await user.click(screen.getByRole('button', { name: 'Format' }));
            // Arrow onto the parent item and away again immediately
            await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowUp}');

            const parentItem = getParentItem();
            await new Promise((resolve) => setTimeout(resolve, 250));
            expect(parentItem.getAttribute('aria-expanded')).toBe('false');
        });

        it('scopes typeahead to the current level', async () => {
            const user = userEvent.setup();
            renderFormatMenu();

            await user.click(screen.getByRole('button', { name: 'Format' }));
            await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowRight}');
            await user.keyboard('ri');

            expect(screen.getByText('Right').hasAttribute('data-ukt-active')).toBe(true);
        });

        it('closes the whole menu on Escape and returns focus to the trigger', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();
            renderFormatMenu({ onSubmitItem: handleSubmitItem });

            const trigger = screen.getByRole('button', { name: 'Format' });
            await user.click(trigger);
            await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowRight}');
            await user.keyboard('{Escape}');

            expect(handleSubmitItem).not.toHaveBeenCalled();
            expect(screen.queryByTestId('align-submenu')).toBe(null);
            expect(document.activeElement).toBe(trigger);
        });

        it('dispatches scoped onOpen/onClose/onSubmitItem to the nested Dropdown', async () => {
            const handleRootSubmitItem = vi.fn<() => void>();
            const handleAlignClose = vi.fn<() => void>();
            const handleAlignOpen = vi.fn<() => void>();
            const handleAlignSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();
            renderFormatMenu(
                { onSubmitItem: handleRootSubmitItem },
                {
                    onClose: handleAlignClose,
                    onOpen: handleAlignOpen,
                    onSubmitItem: handleAlignSubmitItem,
                },
            );

            await user.click(screen.getByRole('button', { name: 'Format' }));
            await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
            await user.keyboard('{ArrowRight}');
            expect(handleAlignOpen).toHaveBeenCalledTimes(1);

            await user.keyboard('{ArrowLeft}');
            expect(handleAlignClose).toHaveBeenCalledTimes(1);

            // a top-level submit doesn’t reach the nested dropdown
            await user.keyboard('{ArrowUp}{ArrowUp}');
            await user.keyboard('{Enter}');
            expect(handleRootSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleAlignSubmitItem).not.toHaveBeenCalled();
        });

        it('dispatches a submenu leaf submission to both the root and the nested Dropdown', async () => {
            const handleRootSubmitItem = vi.fn<() => void>();
            const handleAlignSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();
            renderFormatMenu(
                { onSubmitItem: handleRootSubmitItem },
                { onSubmitItem: handleAlignSubmitItem },
            );

            await user.click(screen.getByRole('button', { name: 'Format' }));
            await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowRight}');
            await user.keyboard('{Enter}');

            const expectedPayload = expect.objectContaining({
                path: [{ label: 'Align', value: 'Align' }],
                value: 'left',
            });
            expect(handleRootSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleRootSubmitItem).toHaveBeenCalledWith(expectedPayload);
            expect(handleAlignSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleAlignSubmitItem).toHaveBeenCalledWith(expectedPayload);
        });

        it('toggles the submenu open on click without submitting or closing the menu', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();
            renderFormatMenu({ onSubmitItem: handleSubmitItem });

            await user.click(screen.getByRole('button', { name: 'Format' }));

            const parentItem = getParentItem();
            fireEvent.mouseOver(parentItem);
            expect(parentItem.hasAttribute('data-ukt-active')).toBe(true);
            fireEvent.mouseUp(parentItem);
            fireEvent.click(parentItem);

            expect(handleSubmitItem).not.toHaveBeenCalled();
            expect(parentItem.getAttribute('aria-expanded')).toBe('true');
            expect(screen.getByTestId('align-submenu')).toBeTruthy();
        });

        it('submits a hovered submenu leaf on mouseup with its path', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();
            renderFormatMenu({ onSubmitItem: handleSubmitItem });

            await user.click(screen.getByRole('button', { name: 'Format' }));

            const parentItem = getParentItem();
            fireEvent.mouseOver(parentItem);
            fireEvent.mouseUp(parentItem);
            fireEvent.click(parentItem);

            const centerItem = screen.getByText('Center');
            fireEvent.mouseOver(centerItem);
            expect(centerItem.hasAttribute('data-ukt-active')).toBe(true);
            // the parent stays on the active path
            expect(parentItem.hasAttribute('data-ukt-active')).toBe(true);
            fireEvent.mouseUp(centerItem);
            fireEvent.click(centerItem);

            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({
                    path: [{ label: 'Align', value: 'Align' }],
                    value: 'center',
                }),
            );
        });

        it('skips disabled nested Dropdowns during keyboard navigation', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown>
                    Format
                    <ul>
                        <li data-ukt-item>Bold</li>
                        <Dropdown disabled label={<span>Align</span>}>
                            <ul>
                                <li data-ukt-value="left">Left</li>
                            </ul>
                        </Dropdown>
                        <li data-ukt-item>Italic</li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Format' }));
            await user.keyboard('{ArrowDown}{ArrowDown}');

            const parentItem = screen.getByText('Align').closest('li') as HTMLElement;
            expect(parentItem.getAttribute('aria-disabled')).toBe('true');
            expect(parentItem.hasAttribute('data-ukt-active')).toBe(false);
            expect(screen.getByText('Italic').hasAttribute('data-ukt-active')).toBe(true);
        });

        it('warns that the root-element event props are ignored on a nested Dropdown', async () => {
            const warn = vi
                .spyOn(console, 'warn')
                .mockImplementation(vi.fn<() => void>());
            const user = userEvent.setup();
            render(
                <Dropdown>
                    Format
                    <ul>
                        <li data-ukt-item>Bold</li>
                        <Dropdown label="Align" onClick={vi.fn<() => void>()}>
                            <ul>
                                <li data-ukt-value="left">Left</li>
                            </ul>
                        </Dropdown>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Format' }));

            expect(warn).toHaveBeenCalledWith(expect.stringContaining('onClick'));
            warn.mockRestore();
        });

        it('warns about props that are ignored on a nested Dropdown', async () => {
            const warn = vi
                .spyOn(console, 'warn')
                .mockImplementation(vi.fn<() => void>());
            const user = userEvent.setup();

            render(
                <Dropdown>
                    Format
                    <ul>
                        <li data-ukt-item>Bold</li>
                        <Dropdown isSearchable label={<span>Align</span>}>
                            <ul>
                                <li data-ukt-value="left">Left</li>
                            </ul>
                        </Dropdown>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Format' }));

            expect(warn).toHaveBeenCalledWith(
                expect.stringContaining('ignored on a nested (submenu) Dropdown'),
            );
            warn.mockRestore();
        });
    });

    describe('typeahead and disabled items', () => {
        const renderFormatMenu = (disabledItem?: string) =>
            render(
                <Dropdown>
                    Format
                    <ul>
                        {['Bold', 'Bullets', 'Numbered'].map((label) => (
                            <li
                                aria-disabled={
                                    label === disabledItem ? 'true' : undefined
                                }
                                data-ukt-item
                                key={label}
                            >
                                {label}
                            </li>
                        ))}
                    </ul>
                </Dropdown>,
            );

        it('activates the best-matching item as characters are typed', async () => {
            const user = userEvent.setup();
            renderFormatMenu();

            await user.click(screen.getByRole('button', { name: 'Format' }));
            await user.keyboard('bu');

            expect(screen.getByText('Bullets').hasAttribute('data-ukt-active')).toBe(
                true,
            );
        });

        it('matches against enabled items only, landing elsewhere when the best match is disabled', async () => {
            const user = userEvent.setup();
            renderFormatMenu('Bullets');

            await user.click(screen.getByRole('button', { name: 'Format' }));
            await user.keyboard('bu');

            // the same keystrokes that reach Bullets above now reach Bold:
            // a disabled item is not a candidate, so the best remaining match
            // wins rather than typeahead landing on something unselectable
            expect(screen.getByText('Bullets').hasAttribute('data-ukt-active')).toBe(
                false,
            );
            expect(screen.getByText('Bold').hasAttribute('data-ukt-active')).toBe(true);
        });
    });

    it('skips aria-disabled items during keyboard navigation in flat (heuristic) bodies', async () => {
        const user = userEvent.setup();
        render(
            <Dropdown>
                Menu
                <ul>
                    <li>One</li>
                    <li aria-disabled="true">Two</li>
                    <li>Three</li>
                </ul>
            </Dropdown>,
        );

        await user.click(screen.getByRole('button', { name: 'Menu' }));
        await user.keyboard('{ArrowDown}{ArrowDown}');

        expect(screen.getByText('Two').hasAttribute('data-ukt-active')).toBe(false);
        expect(screen.getByText('Three').hasAttribute('data-ukt-active')).toBe(true);
    });

    it('stays closed when Escape restores focus to a searchable trigger input', async () => {
        const user = userEvent.setup();
        render(
            <Dropdown isSearchable>
                <ul>
                    <li data-ukt-item>
                        <button type="button">Action</button>
                    </li>
                </ul>
            </Dropdown>,
        );

        const input = screen.getByRole('combobox');
        await user.click(input);
        expect(screen.getByRole('listbox')).toBeTruthy();

        // Move focus into the body so Escape’s focus restore fires the
        // trigger input’s onFocus (which opens the dropdown on focus)
        const bodyButton = screen.getByRole('button', { name: 'Action' });
        act(() => bodyButton.focus());
        expect(screen.getByRole('listbox')).toBeTruthy();

        await user.keyboard('{Escape}');
        expect(screen.queryByRole('listbox')).toBe(null);
        expect(document.activeElement).toBe(input);
    });

    describe('typing into a closed text input trigger', () => {
        const items = (
            <ul>
                <li>Cyan</li>
                <li>Magenta</li>
                <li>Yellow</li>
            </ul>
        );

        // a searchable dropdown’s popup is a listbox, a custom trigger’s a menu
        const queryPopup = () =>
            screen.queryByRole('listbox') ?? screen.queryByRole('menu');

        // the trigger input, focused with the list closed: Escape closes it
        // and leaves the focus where it was
        const focusClosed = async (user: ReturnType<typeof userEvent.setup>) => {
            const input =
                screen.queryByRole<HTMLInputElement>('combobox') ??
                screen.getByRole<HTMLInputElement>('textbox');
            await user.click(input);
            await user.keyboard('{Escape}');
            expect(queryPopup()).toBeNull();
            expect(document.activeElement).toBe(input);
            return input;
        };

        // the generated search input, and a custom trigger that is a text
        // input, which the dropdown sources its value from the same way
        const triggers = [
            [
                'a searchable dropdown’s input',
                () =>
                    render(
                        <Dropdown isSearchable label="Ink">
                            {items}
                        </Dropdown>,
                    ),
            ],
            [
                'a custom text input trigger',
                () =>
                    render(
                        <Dropdown label="Ink">
                            <input type="text" />
                            {items}
                        </Dropdown>,
                    ),
            ],
        ] as const;

        it.each(triggers)('opens on the typed text in %s', async (_, renderDropdown) => {
            const user = userEvent.setup();
            renderDropdown();

            const input = await focusClosed(user);
            await user.keyboard('y');
            expect(input.value).toBe('y');
            expect(screen.getByText('Yellow').hasAttribute('data-ukt-active')).toBe(true);
        });

        it.each(triggers)(
            'types a space into %s and opens',
            async (_, renderDropdown) => {
                const user = userEvent.setup();
                renderDropdown();

                const input = await focusClosed(user);
                await user.keyboard(' ');
                expect(input.value).toBe(' ');
                expect(queryPopup()).not.toBeNull();
            },
        );

        it('opens on Space in a custom trigger’s button beside its input', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown label="Ink">
                    <div>
                        <input type="text" />
                        <button type="button">Show inks</button>
                    </div>
                    {items}
                </Dropdown>,
            );

            screen.getByText('Show inks').focus();
            await user.keyboard(' ');
            expect(screen.getByRole('menu')).toBeTruthy();
            expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('');
        });

        it('opens on Space in a read-only input trigger, which takes no space', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown label="Ink">
                    <input readOnly type="text" value="Cyan" />
                    {items}
                </Dropdown>,
            );

            screen.getByRole('textbox').focus();
            await user.keyboard(' ');
            expect(screen.getByRole('menu')).toBeTruthy();
            expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('Cyan');
        });

        // React writes a controlled input’s value back whenever it re-renders,
        // so the dropdown opening on a keystroke must not re-render the
        // trigger before the consumer’s onChange has taken the new value
        describe('a controlled text input in a custom trigger', () => {
            function ControlledSearch({
                onChange,
            }: {
                onChange: (value: string) => void;
            }) {
                const [query, setQuery] = useState('');
                return (
                    <Dropdown isSearchable label="Ink">
                        <input
                            onChange={(event) => {
                                onChange(event.target.value);
                                setQuery(event.target.value);
                            }}
                            type="text"
                            value={query}
                        />
                        {items}
                    </Dropdown>
                );
            }

            it('keeps every character typed into the closed dropdown', async () => {
                const handleChange = vi.fn<(value: string) => void>();
                const user = userEvent.setup();
                render(<ControlledSearch onChange={handleChange} />);

                const input = await focusClosed(user);
                await user.keyboard('ye');
                expect(input.value).toBe('ye');
                expect(handleChange.mock.calls).toEqual([['y'], ['ye']]);
                expect(screen.getByText('Yellow').hasAttribute('data-ukt-active')).toBe(
                    true,
                );
            });

            it('replaces the picked label with the character typed after a pick', async () => {
                const handleChange = vi.fn<(value: string) => void>();
                const user = userEvent.setup();
                render(<ControlledSearch onChange={handleChange} />);

                const input = screen.getByRole<HTMLInputElement>('combobox');
                await user.click(input);
                await user.keyboard('{ArrowDown}{Enter}');
                await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
                expect(document.activeElement).toBe(input);
                await user.keyboard('c');
                expect(input.value).toBe('c');
                expect(handleChange).toHaveBeenLastCalledWith('c');
                expect(screen.getByText('Cyan').hasAttribute('data-ukt-active')).toBe(
                    true,
                );
            });
        });
    });

    describe('Space and Enter in interactive content (hasItems={false})', () => {
        it('types spaces and line breaks into a textarea in the body', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    <button type="button">Settings</button>
                    <label>
                        Choices <textarea />
                    </label>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Settings' }));
            const textarea = screen.getByRole('textbox', { name: 'Choices' });
            await user.click(textarea);
            await user.keyboard('By phone{Enter}By text message');

            expect((textarea as HTMLTextAreaElement).value).toBe(
                'By phone\nBy text message',
            );
        });

        it('submits a form in the body on Enter in one of its inputs', async () => {
            const handleSubmit = vi.fn<(event: SubmitEvent) => void>((event) =>
                event.preventDefault(),
            );
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    <button type="button">Settings</button>
                    <form onSubmit={handleSubmit}>
                        <label>
                            Full name <input name="name" type="text" />
                        </label>
                        <button type="submit">Save</button>
                    </form>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Settings' }));
            const input = screen.getByRole('textbox', { name: 'Full name' });
            await user.click(input);
            await user.keyboard('Sally Ride{Enter}');

            expect((input as HTMLInputElement).value).toBe('Sally Ride');
            expect(handleSubmit).toHaveBeenCalledTimes(1);
        });

        it('toggles a checkbox in the body on Space', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    <button type="button">Settings</button>
                    <label>
                        <input type="checkbox" /> Required
                    </label>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Settings' }));
            const checkbox = screen.getByRole('checkbox', { name: 'Required' });
            act(() => checkbox.focus());
            await user.keyboard(' ');

            expect((checkbox as HTMLInputElement).checked).toBe(true);
            // fireEvent returns false when the event’s default was prevented
            expect(fireEvent.keyDown(checkbox, { key: 'Enter' })).toBe(true);
        });

        it('leaves Space and Enter to a contenteditable element in the body', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    <button type="button">Settings</button>
                    <div aria-label="Notes" contentEditable role="textbox" tabIndex={0} />
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Settings' }));
            const notes = screen.getByRole('textbox', { name: 'Notes' });

            expect(fireEvent.keyDown(notes, { key: ' ' })).toBe(true);
            expect(fireEvent.keyDown(notes, { key: 'Enter' })).toBe(true);
        });

        it('activates a button in the body on Enter and on Space', async () => {
            const handleClick = vi.fn<() => void>();
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    <button type="button">Settings</button>
                    <button onClick={handleClick} type="button">
                        Save
                    </button>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Settings' }));
            const saveButton = screen.getByRole('button', { name: 'Save' });
            act(() => saveButton.focus());

            await user.keyboard('{Enter}');
            expect(handleClick).toHaveBeenCalledTimes(1);

            await user.keyboard(' ');
            expect(handleClick).toHaveBeenCalledTimes(2);

            // pressing a button in the body doesn’t close the dropdown
            expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
        });

        it('leaves Space and Enter to a select and a link in the body', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    <button type="button">Settings</button>
                    <div>
                        <select aria-label="Type">
                            <option>Text</option>
                            <option>Number</option>
                        </select>
                        <a href="#help">Help</a>
                    </div>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Settings' }));

            for (const control of [
                screen.getByRole('combobox', { name: 'Type' }),
                screen.getByRole('link', { name: 'Help' }),
            ]) {
                expect(fireEvent.keyDown(control, { key: ' ' })).toBe(true);
                expect(fireEvent.keyDown(control, { key: 'Enter' })).toBe(true);
            }
        });

        it('leaves Space and Enter to a focusable element in the body that is not a control', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    <button type="button">Terms</button>
                    <div data-testid="terms" tabIndex={0}>
                        A long text that scrolls
                    </div>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Terms' }));
            const terms = screen.getByTestId('terms');

            // Space scrolls a focused scroll container; the dropdown has no
            // use for either key
            expect(fireEvent.keyDown(terms, { key: ' ' })).toBe(true);
            expect(fireEvent.keyDown(terms, { key: 'Enter' })).toBe(true);
        });

        it('leaves Space and Enter to an input beside a nested popover opened on hover', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    <button type="button">Settings</button>
                    <div>
                        <label>
                            Full name <input type="text" />
                        </label>
                        <Dropdown hasItems={false} openOnHover>
                            <button aria-label="About full name" type="button">
                                ℹ️
                            </button>
                            <p data-testid="info-popover">Used for your profile.</p>
                        </Dropdown>
                    </div>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Settings' }));
            const input = screen.getByRole('textbox', { name: 'Full name' });
            await user.click(input);
            // hovering opens the popover with the keyboard still in the input
            await user.hover(screen.getByRole('button', { name: 'About full name' }));
            expect(screen.getByTestId('info-popover')).toBeTruthy();
            expect(document.activeElement).toBe(input);

            expect(fireEvent.keyDown(input, { key: ' ' })).toBe(true);
            expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(true);
        });

        it('leaves Space and Enter to a button beside a nested popover opened on hover', async () => {
            const handleClick = vi.fn<() => void>();
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    <button type="button">Settings</button>
                    <div>
                        <button onClick={handleClick} type="button">
                            Save
                        </button>
                        <Dropdown hasItems={false} openOnHover>
                            <button aria-label="About saving" type="button">
                                ℹ️
                            </button>
                            <p data-testid="info-popover">Saves to your profile.</p>
                        </Dropdown>
                    </div>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Settings' }));
            const saveButton = screen.getByRole('button', { name: 'Save' });
            act(() => saveButton.focus());
            // hovering opens the popover with the keyboard still on the button
            await user.hover(screen.getByRole('button', { name: 'About saving' }));
            expect(screen.getByTestId('info-popover')).toBeTruthy();

            await user.keyboard('{Enter}');
            expect(handleClick).toHaveBeenCalledTimes(1);
            await user.keyboard(' ');
            expect(handleClick).toHaveBeenCalledTimes(2);
        });

        it('leaves Space and Enter to a button on the page while a popover opened on hover is open', async () => {
            const handleClick = vi.fn<() => void>();
            const user = userEvent.setup();
            render(
                <div>
                    <button onClick={handleClick} type="button">
                        Refresh
                    </button>
                    <Dropdown hasItems={false} openOnHover>
                        <button type="button">Help</button>
                        <p data-testid="help-popover">Refresh reloads the list.</p>
                    </Dropdown>
                </div>,
            );

            act(() => screen.getByRole('button', { name: 'Refresh' }).focus());
            await user.hover(screen.getByRole('button', { name: 'Help' }));
            expect(screen.getByTestId('help-popover')).toBeTruthy();

            await user.keyboard('{Enter}');
            expect(handleClick).toHaveBeenCalledTimes(1);
            await user.keyboard(' ');
            expect(handleClick).toHaveBeenCalledTimes(2);
            expect(screen.getByTestId('help-popover')).toBeTruthy();
        });

        it('leaves Space and Enter to an editable element the dropdown sits in', () => {
            render(
                <div
                    aria-label="Notes"
                    contentEditable
                    role="textbox"
                    suppressContentEditableWarning
                    tabIndex={0}
                >
                    <Dropdown hasItems={false} isOpenOnMount>
                        <button type="button">Link</button>
                        <p data-testid="link-preview">Preview</p>
                    </Dropdown>
                </div>,
            );

            const notes = screen.getByRole('textbox', { name: 'Notes' });
            act(() => notes.focus());
            expect(screen.getByTestId('link-preview')).toBeTruthy();

            expect(fireEvent.keyDown(notes, { key: ' ' })).toBe(true);
            expect(fireEvent.keyDown(notes, { key: 'Enter' })).toBe(true);
        });

        it.each([
            ['a button', () => <button type="button">Settings</button>],
            ['an input button', () => <input type="button" value="Settings" />],
            [
                'an element with a button role',
                () => (
                    <div role="button" tabIndex={0}>
                        Settings
                    </div>
                ),
            ],
        ])(
            'opens and closes on Enter and on Space pressed on a trigger that is %s',
            (_, renderTrigger) => {
                render(
                    <Dropdown hasItems={false}>
                        {renderTrigger()}
                        <label>
                            Label <input type="text" />
                        </label>
                    </Dropdown>,
                );

                const trigger = screen.getByRole('button', { name: 'Settings' });
                for (const key of ['Enter', ' ']) {
                    // closed, the key opens the dropdown…
                    expect(fireEvent.keyDown(trigger, { key })).toBe(false);
                    expect(screen.getByRole('textbox')).toBeTruthy();
                    expect(trigger.getAttribute('aria-expanded')).toBe('true');

                    // …and open, it closes it, as a press on the trigger does
                    expect(fireEvent.keyDown(trigger, { key })).toBe(false);
                    expect(screen.queryByRole('textbox')).toBeNull();
                    expect(trigger.getAttribute('aria-expanded')).toBe('false');
                }
            },
        );

        it('still takes Space and Enter with nothing focused, and stays open', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    <button type="button">Settings</button>
                    <label>
                        Label <input type="text" />
                    </label>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Settings' }));
            // with nothing focused, a keydown’s target is the document body
            expect(fireEvent.keyDown(document.body, { key: ' ' })).toBe(false);
            expect(fireEvent.keyDown(document.body, { key: 'Enter' })).toBe(false);
            expect(screen.getByRole('textbox')).toBeTruthy();
        });

        it('closes on Enter and on Space pressed on a button in a trigger that also holds a text input', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    <div>
                        <input aria-label="Date" type="text" />
                        <button aria-label="Toggle calendar" type="button">
                            📅
                        </button>
                    </div>
                    <p data-testid="calendar">Calendar</p>
                </Dropdown>,
            );

            const input = screen.getByRole('textbox', { name: 'Date' });
            const toggle = screen.getByRole('button', { name: 'Toggle calendar' });
            for (const key of ['Enter', ' ']) {
                await user.click(input);
                expect(screen.getByTestId('calendar')).toBeTruthy();
                // Space in the trigger’s input is typed
                expect(fireEvent.keyDown(input, { key: ' ' })).toBe(true);
                expect(screen.getByTestId('calendar')).toBeTruthy();

                expect(fireEvent.keyDown(toggle, { key })).toBe(false);
                expect(screen.queryByTestId('calendar')).toBeNull();
            }
        });

        it('leaves Space to a checkbox in a trigger that also holds a text input', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    <div>
                        <input aria-label="Search" type="text" />
                        <label>
                            <input type="checkbox" /> Match case
                        </label>
                    </div>
                    <p data-testid="results">Results</p>
                </Dropdown>,
            );

            await user.click(screen.getByRole('textbox', { name: 'Search' }));
            const checkbox = screen.getByRole('checkbox', { name: 'Match case' });
            act(() => checkbox.focus());
            await user.keyboard(' ');

            expect((checkbox as HTMLInputElement).checked).toBe(true);
            expect(screen.getByTestId('results')).toBeTruthy();
        });

        it('leaves Space to a checkbox that is the whole trigger', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    <label>
                        <input type="checkbox" /> Remind me
                    </label>
                    <p data-testid="reminder-options">Every morning</p>
                </Dropdown>,
            );

            // the click checks it and opens the dropdown
            const checkbox = screen.getByRole<HTMLInputElement>('checkbox', {
                name: 'Remind me',
            });
            await user.click(checkbox);
            expect(checkbox.checked).toBe(true);
            expect(screen.getByTestId('reminder-options')).toBeTruthy();

            // with no text input in the trigger, Space would be a submit
            // if it weren’t the checkbox’s own
            await user.keyboard(' ');
            expect(checkbox.checked).toBe(false);
            expect(screen.getByTestId('reminder-options')).toBeTruthy();
        });

        it('opens and closes a nested popover from its trigger, leaving the outer dropdown open', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    <button type="button">Settings</button>
                    <div>
                        <label>
                            Full name <input type="text" />
                        </label>
                        <Dropdown hasItems={false}>
                            <button aria-label="About full name" type="button">
                                ℹ️
                            </button>
                            <p data-testid="info-popover">Used for your profile.</p>
                        </Dropdown>
                    </div>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Settings' }));
            const infoTrigger = screen.getByRole('button', { name: 'About full name' });
            // closed, Enter on its trigger opens the popover
            expect(fireEvent.keyDown(infoTrigger, { key: 'Enter' })).toBe(false);
            expect(screen.getByTestId('info-popover')).toBeTruthy();

            // open, Space closes it. The key is the popover’s and not its
            // content’s: its trigger sits in the outer body, which isn’t the
            // popover’s own
            expect(fireEvent.keyDown(infoTrigger, { key: ' ' })).toBe(false);
            expect(screen.queryByTestId('info-popover')).toBeNull();

            // the outer dropdown stays open through both
            expect(screen.getByRole('textbox', { name: 'Full name' })).toBeTruthy();
        });

        it('closes at once on Enter pressed on its trigger when keepOpenOnSubmit is false', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false} keepOpenOnSubmit={false}>
                    <button type="button">Settings</button>
                    <label>
                        Label <input type="text" />
                    </label>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Settings' });
            await user.click(trigger);
            expect(screen.getByRole('textbox')).toBeTruthy();

            // not after the delay that follows a submit
            await user.keyboard('{Enter}');
            expect(screen.queryByRole('textbox')).toBeNull();
        });

        it('still takes Enter pressed in a text input trigger', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    <input aria-label="Link" type="text" />
                    <p data-testid="link-preview">Preview</p>
                </Dropdown>,
            );

            const input = screen.getByRole('textbox', { name: 'Link' });
            await user.click(input);
            expect(screen.getByTestId('link-preview')).toBeTruthy();

            expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(false);
            // Space was already the input’s own
            expect(fireEvent.keyDown(input, { key: ' ' })).toBe(true);
            // neither closes the dropdown, as a press on the focused input doesn’t
            expect(screen.getByTestId('link-preview')).toBeTruthy();
        });

        it.each([
            ['a textarea', () => <textarea aria-label="Notes" />],
            [
                'an editable element',
                () => (
                    <div aria-label="Notes" contentEditable role="textbox" tabIndex={0} />
                ),
            ],
        ])('leaves Enter and Space to a trigger that is %s', async (_, renderTrigger) => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    {renderTrigger()}
                    <p data-testid="notes-help">Markdown is supported.</p>
                </Dropdown>,
            );

            const notes = screen.getByRole('textbox', { name: 'Notes' });
            await user.click(notes);
            expect(screen.getByTestId('notes-help')).toBeTruthy();

            // both are the text field’s: Enter breaks the line there
            expect(fireEvent.keyDown(notes, { key: 'Enter' })).toBe(true);
            expect(fireEvent.keyDown(notes, { key: ' ' })).toBe(true);
            expect(screen.getByTestId('notes-help')).toBeTruthy();
        });

        it('types line breaks into a textarea trigger', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    <textarea aria-label="Notes" />
                    <p data-testid="notes-help">Markdown is supported.</p>
                </Dropdown>,
            );

            const notes = screen.getByRole<HTMLTextAreaElement>('textbox', {
                name: 'Notes',
            });
            await user.click(notes);
            await user.keyboard('one{Enter}two');

            expect(notes.value).toBe('one\ntwo');
            expect(screen.getByTestId('notes-help')).toBeTruthy();
        });

        it('still submits the highlighted item on Enter in a textarea trigger of a dropdown with items', async () => {
            const handleSubmitItem = vi.fn<(payload: Item) => void>();
            const user = userEvent.setup();
            render(
                <Dropdown onSubmitItem={handleSubmitItem}>
                    <textarea aria-label="Message" />
                    <ul>
                        <li data-ukt-value="ada">Ada</li>
                        <li data-ukt-value="grace">Grace</li>
                    </ul>
                </Dropdown>,
            );

            const message = screen.getByRole('textbox', { name: 'Message' });
            await user.click(message);
            await user.keyboard('{ArrowDown}');

            expect(fireEvent.keyDown(message, { key: 'Enter' })).toBe(false);
            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({ value: 'ada' }),
            );
        });

        it('leaves Space to a button in the body when the trigger is a text input', async () => {
            const handleClick = vi.fn<() => void>();
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    <input aria-label="Link" type="text" />
                    <button onClick={handleClick} type="button">
                        Open link
                    </button>
                </Dropdown>,
            );

            await user.click(screen.getByRole('textbox', { name: 'Link' }));
            act(() => screen.getByRole('button', { name: 'Open link' }).focus());
            await user.keyboard(' ');

            expect(handleClick).toHaveBeenCalledTimes(1);
            expect(screen.getByRole('button', { name: 'Open link' })).toBeTruthy();
        });

        it('still leaves Escape to a text field in the body and closes on it from a checkbox', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    <button type="button">Settings</button>
                    <div>
                        <label>
                            Label <input type="text" />
                        </label>
                        <label>
                            Choices <textarea />
                        </label>
                        <div
                            aria-label="Notes"
                            contentEditable
                            role="textbox"
                            tabIndex={0}
                        />
                        <label>
                            <input type="checkbox" /> Required
                        </label>
                    </div>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Settings' }));
            for (const name of ['Label', 'Choices', 'Notes']) {
                act(() => screen.getByRole('textbox', { name }).focus());
                await user.keyboard('{Escape}');
                expect(screen.getByRole('textbox', { name: 'Label' })).toBeTruthy();
            }

            act(() => screen.getByRole('checkbox', { name: 'Required' }).focus());
            await user.keyboard('{Escape}');
            expect(screen.queryByRole('textbox', { name: 'Label' })).toBeNull();
        });

        it('still takes Space and Enter from the body of a dropdown with items', async () => {
            const handleSubmitItem = vi.fn<(payload: Item) => void>();
            const user = userEvent.setup();
            render(
                <Dropdown keepOpenOnSubmit onSubmitItem={handleSubmitItem}>
                    Columns
                    <ul>
                        <li data-ukt-value="name">
                            <label>
                                <input type="checkbox" /> Name
                            </label>
                        </li>
                        <li data-ukt-value="email">
                            <label>
                                <input type="checkbox" /> Email
                            </label>
                        </li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Columns' }));
            await user.keyboard('{ArrowDown}');
            const checkbox = screen.getByRole('checkbox', { name: 'Name' });

            for (const [index, key] of [' ', 'Enter'].entries()) {
                expect(fireEvent.keyDown(checkbox, { key })).toBe(false);
                expect(handleSubmitItem).toHaveBeenCalledTimes(index + 1);
                expect(handleSubmitItem).toHaveBeenLastCalledWith(
                    expect.objectContaining({ value: 'name' }),
                );
            }
        });
    });

    describe('the repeats of a held key', () => {
        it('opens and closes on a press of Enter or Space on its trigger, not on the repeats of a held key', () => {
            render(
                <Dropdown hasItems={false}>
                    <button type="button">Settings</button>
                    <label>
                        Label <input type="text" />
                    </label>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Settings' });
            for (const key of ['Enter', ' ']) {
                // the press opens it, and the repeats that follow while the
                // key is held are taken and do nothing…
                expect(fireEvent.keyDown(trigger, { key })).toBe(false);
                for (let count = 0; count < 3; count++) {
                    expect(fireEvent.keyDown(trigger, { key, repeat: true })).toBe(false);
                    expect(screen.getByRole('textbox')).toBeTruthy();
                }

                // …as they do once the next press has closed it
                expect(fireEvent.keyDown(trigger, { key })).toBe(false);
                for (let count = 0; count < 3; count++) {
                    expect(fireEvent.keyDown(trigger, { key, repeat: true })).toBe(false);
                    expect(screen.queryByRole('textbox')).toBeNull();
                }
            }
        });

        it('does not open a menu on the repeat of a key held on its trigger', () => {
            render(
                <Dropdown>
                    Menu
                    <ul>
                        <li>One</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Menu' });
            for (const key of ['Enter', ' ', 'ArrowDown']) {
                expect(fireEvent.keyDown(trigger, { key, repeat: true })).toBe(false);
                expect(screen.queryByRole('menu')).toBeNull();
            }
        });

        it('keeps a menu open through the repeats of the key that opened it', async () => {
            render(
                <Dropdown>
                    Menu
                    <ul>
                        <li>One</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Menu' });
            for (const key of ['Enter', ' ']) {
                expect(fireEvent.keyDown(trigger, { key })).toBe(false);
                for (let count = 0; count < 3; count++) {
                    expect(fireEvent.keyDown(trigger, { key, repeat: true })).toBe(false);
                }
                // with no active item, a submit would close the menu
                await waitPastCloseDelay();
                expect(screen.getByRole('menu')).toBeTruthy();

                fireEvent.keyDown(trigger, { key: 'Escape' });
                expect(screen.queryByRole('menu')).toBeNull();
            }
        });

        it('submits the highlighted item once for a held Enter', async () => {
            const handleSubmitItem = vi.fn<(payload: Item) => void>();
            const user = userEvent.setup();
            render(
                <Dropdown keepOpenOnSubmit onSubmitItem={handleSubmitItem}>
                    Columns
                    <ul>
                        <li data-ukt-value="name">Name</li>
                        <li data-ukt-value="email">Email</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Columns' });
            await user.click(trigger);
            await user.keyboard('{ArrowDown}');
            fireEvent.keyDown(trigger, { key: 'Enter' });
            for (let count = 0; count < 3; count++) {
                expect(fireEvent.keyDown(trigger, { key: 'Enter', repeat: true })).toBe(
                    false,
                );
            }

            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({ value: 'name' }),
            );
        });

        it('still moves through the items on the repeats of a held arrow key', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown>
                    Menu
                    <ul>
                        <li data-ukt-value="one">One</li>
                        <li data-ukt-value="two">Two</li>
                        <li data-ukt-value="three">Three</li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Menu' }));
            const menu = screen.getByRole('menu');
            fireEvent.keyDown(menu, { key: 'ArrowDown' });
            fireEvent.keyDown(menu, { key: 'ArrowDown', repeat: true });
            fireEvent.keyDown(menu, { key: 'ArrowDown', repeat: true });

            expect(menu.getAttribute('aria-activedescendant')).toBe(
                screen.getByText('Three').id,
            );
        });
    });

    describe('a second submit while a submit’s close is pending', () => {
        const renderMenu = (props: Partial<Props> = {}) =>
            render(
                <Dropdown {...props}>
                    Menu
                    <ul>
                        <li data-ukt-value="one">One</li>
                        <li data-ukt-value="two">Two</li>
                    </ul>
                </Dropdown>,
            );

        const renderFormatMenu = (props: Partial<Props> = {}) =>
            render(
                <Dropdown {...props}>
                    Format
                    <ul>
                        <li data-ukt-item>Bold</li>
                        <li data-ukt-item>Italic</li>
                        <Dropdown label="Align">
                            <ul>
                                <li data-ukt-value="left">Left</li>
                                <li data-ukt-value="center">Center</li>
                            </ul>
                        </Dropdown>
                    </ul>
                </Dropdown>,
            );

        it.each(['Enter', ' '])(
            'submits the active item once for two presses of %j inside the close delay',
            async (key) => {
                const handleSubmitItem = vi.fn<(payload: Item) => void>();
                const user = userEvent.setup();
                renderMenu({ onSubmitItem: handleSubmitItem });

                const trigger = screen.getByRole('button', { name: 'Menu' });
                await user.click(trigger);
                await user.keyboard('{ArrowDown}');
                expect(fireEvent.keyDown(trigger, { key })).toBe(false);
                // the second press is taken like the first, so it can’t
                // press the trigger it was typed on
                expect(fireEvent.keyDown(trigger, { key })).toBe(false);

                expect(handleSubmitItem).toHaveBeenCalledTimes(1);
                expect(handleSubmitItem).toHaveBeenCalledWith(
                    expect.objectContaining({ value: 'one' }),
                );
                await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
            },
        );

        it('creates a typed value once for two presses of Enter inside the close delay', async () => {
            const handleSubmitItem = vi.fn<(payload: Item) => void>();
            const user = userEvent.setup();
            render(
                <Dropdown
                    allowCreate
                    isSearchable
                    label="Tag"
                    onSubmitItem={handleSubmitItem}
                >
                    <ul>
                        <li data-ukt-value="apple">Apple</li>
                    </ul>
                </Dropdown>,
            );

            const input = screen.getByRole('combobox');
            await user.click(input);
            await user.keyboard('kiwi');
            fireEvent.keyDown(input, { key: 'Enter' });
            // the input keeps the focus after a submit, so the second press
            // lands on it while the listbox is still closing
            expect(document.activeElement).toBe(input);
            fireEvent.keyDown(input, { key: 'Enter' });

            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({ element: null, value: 'kiwi' }),
            );
            // nor does it reopen the listbox the first press is closing
            await waitPastCloseDelay();
            expect(screen.queryByRole('listbox')).toBeNull();
        });

        it('clicks the button in an item once for two presses of Enter inside the close delay', async () => {
            const handleButtonClick = vi.fn<() => void>();
            const user = userEvent.setup();
            render(
                <Dropdown>
                    Menu
                    <ul>
                        <li data-ukt-item data-ukt-value="action">
                            <button onClick={handleButtonClick} type="button">
                                Action
                            </button>
                        </li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Menu' });
            await user.click(trigger);
            await user.keyboard('{ArrowDown}');
            fireEvent.keyDown(trigger, { key: 'Enter' });
            fireEvent.keyDown(trigger, { key: 'Enter' });

            expect(handleButtonClick).toHaveBeenCalledTimes(1);
        });

        it('submits an item of a submenu once for two presses of Enter inside the close delay', async () => {
            const handleRootSubmitItem = vi.fn<(payload: Item) => void>();
            const user = userEvent.setup();
            renderFormatMenu({ onSubmitItem: handleRootSubmitItem });

            const trigger = screen.getByRole('button', { name: 'Format' });
            await user.click(trigger);
            await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowRight}');
            fireEvent.keyDown(trigger, { key: 'Enter' });
            fireEvent.keyDown(trigger, { key: 'Enter' });

            expect(handleRootSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleRootSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({ value: 'left' }),
            );
        });

        it('closes a hasItems={false} dropdown 90ms after its first submit, not after its last', () => {
            vi.useFakeTimers();
            onTestFinished(() => {
                vi.useRealTimers();
            });
            const handleSubmit = vi.fn<(event: SubmitEvent) => void>((event) =>
                event.preventDefault(),
            );
            render(
                <Dropdown hasItems={false} isOpenOnMount keepOpenOnSubmit={false}>
                    <button type="button">Settings</button>
                    <form onSubmit={handleSubmit}>
                        <label>
                            Full name <input name="name" type="text" />
                        </label>
                        <button type="submit">Save</button>
                    </form>
                </Dropdown>,
            );

            const form = screen.getByRole('textbox').closest('form') as HTMLFormElement;
            fireEvent.submit(form);
            act(() => {
                vi.advanceTimersByTime(60);
            });
            fireEvent.submit(form);
            // the first submit’s close is the only one pending…
            expect(vi.getTimerCount()).toBe(1);
            act(() => {
                vi.advanceTimersByTime(30);
            });

            // …and it isn’t put off by the second. The form still gets
            // every submit
            expect(handleSubmit).toHaveBeenCalledTimes(2);
            expect(screen.queryByRole('textbox')).toBeNull();
        });

        it('submits every press of Enter inside the close delay when keepOpenOnSubmit is set', async () => {
            const handleSubmitItem = vi.fn<(payload: Item) => void>();
            const user = userEvent.setup();
            renderMenu({ keepOpenOnSubmit: true, onSubmitItem: handleSubmitItem });

            const trigger = screen.getByRole('button', { name: 'Menu' });
            await user.click(trigger);
            await user.keyboard('{ArrowDown}');
            fireEvent.keyDown(trigger, { key: 'Enter' });
            fireEvent.keyDown(trigger, { key: 'Enter' });
            fireEvent.keyDown(trigger, { key: 'ArrowDown' });
            fireEvent.keyDown(trigger, { key: 'Enter' });

            expect(handleSubmitItem.mock.calls.map(([{ value }]) => value)).toEqual([
                'one',
                'one',
                'two',
            ]);
            await waitPastCloseDelay();
            expect(screen.getByRole('menu')).toBeTruthy();
        });

        it('submits an item of a submenu that a press of Enter on its parent item disclosed', async () => {
            const handleSubmitItem = vi.fn<(payload: Item) => void>();
            const user = userEvent.setup();
            renderFormatMenu({ onSubmitItem: handleSubmitItem });

            const trigger = screen.getByRole('button', { name: 'Format' });
            await user.click(trigger);
            await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
            // discloses the submenu and moves to its first item…
            fireEvent.keyDown(trigger, { key: 'Enter' });
            expect(
                screen.getByText('Align').closest('li')?.getAttribute('aria-expanded'),
            ).toBe('true');
            // …and arms no close for this to be taken as a repeat of
            fireEvent.keyDown(trigger, { key: 'Enter' });

            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({ value: 'left' }),
            );
        });

        it('leaves a parent item closed when Enter is pressed on it inside the close delay', async () => {
            const user = userEvent.setup();
            renderFormatMenu();

            const trigger = screen.getByRole('button', { name: 'Format' });
            await user.click(trigger);
            await user.keyboard('{ArrowDown}');
            // submits Bold, which closes the menu in 90ms. In that time a
            // click on the parent item is ignored, and so is Enter
            fireEvent.keyDown(trigger, { key: 'Enter' });
            fireEvent.keyDown(trigger, { key: 'ArrowDown' });
            fireEvent.keyDown(trigger, { key: 'ArrowDown' });
            fireEvent.keyDown(trigger, { key: 'Enter' });

            expect(
                screen.getByText('Align').closest('li')?.getAttribute('aria-expanded'),
            ).toBe('false');
            await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
        });

        it('submits again once the close has happened and the dropdown is reopened', async () => {
            const handleSubmitItem = vi.fn<(payload: Item) => void>();
            const user = userEvent.setup();
            renderMenu({ onSubmitItem: handleSubmitItem });

            const trigger = screen.getByRole('button', { name: 'Menu' });
            for (const value of ['one', 'two']) {
                await user.click(trigger);
                await user.keyboard(
                    value === 'one' ? '{ArrowDown}' : '{ArrowDown}{ArrowDown}',
                );
                fireEvent.keyDown(trigger, { key: 'Enter' });
                await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
            }

            expect(handleSubmitItem.mock.calls.map(([{ value }]) => value)).toEqual([
                'one',
                'two',
            ]);
        });
    });

    describe('the keys of an IME composition', () => {
        // The keydown of a key that an IME takes: isComposing while the
        // composition is under way, and a keyCode of 229 where it has
        // already ended by the time of the keydown
        const imeKeys = [
            ['is composing', { isComposing: true }],
            ['has a keyCode of 229', { keyCode: 229 }],
        ] as const;

        it.each(imeKeys)(
            'does not create a value from the text of a searchable dropdown on an Enter that %s',
            async (_, imeKey) => {
                const handleSubmitItem = vi.fn<(payload: Item) => void>();
                const user = userEvent.setup();
                render(
                    <Dropdown allowCreate isSearchable onSubmitItem={handleSubmitItem}>
                        <ul>
                            <li data-ukt-value="osaka">大阪</li>
                            <li data-ukt-value="kyoto">京都</li>
                        </ul>
                    </Dropdown>,
                );

                const input = screen.getByRole<HTMLInputElement>('combobox');
                await user.click(input);
                await user.type(input, 'とうきょう');
                // the Enter that commits the composition is the IME’s
                expect(fireEvent.keyDown(input, { key: 'Enter', ...imeKey })).toBe(true);
                await waitPastCloseDelay();
                expect(handleSubmitItem).not.toHaveBeenCalled();
                expect(input.getAttribute('aria-expanded')).toBe('true');

                // Enter once more is the submit
                fireEvent.keyDown(input, { key: 'Enter', keyCode: 13 });
                expect(handleSubmitItem).toHaveBeenCalledTimes(1);
                expect(handleSubmitItem).toHaveBeenCalledWith(
                    expect.objectContaining({ value: 'とうきょう' }),
                );
            },
        );

        it.each(imeKeys)(
            'does not submit the highlighted item of a searchable dropdown on an Enter that %s',
            async (_, imeKey) => {
                const handleSubmitItem = vi.fn<(payload: Item) => void>();
                const user = userEvent.setup();
                render(
                    <Dropdown isSearchable onSubmitItem={handleSubmitItem}>
                        <ul>
                            <li data-ukt-value="tokyo">Tokyo</li>
                            <li data-ukt-value="toronto">Toronto</li>
                        </ul>
                    </Dropdown>,
                );

                const input = screen.getByRole<HTMLInputElement>('combobox');
                await user.click(input);
                // the text of a composition under way can match an item
                await user.type(input, 'to');
                expect(input.getAttribute('aria-activedescendant')).toBe(
                    screen.getByText('Tokyo').id,
                );

                expect(fireEvent.keyDown(input, { key: 'Enter', ...imeKey })).toBe(true);
                await waitPastCloseDelay();
                expect(handleSubmitItem).not.toHaveBeenCalled();
                expect(input.value).toBe('to');
                expect(input.getAttribute('aria-expanded')).toBe('true');
            },
        );

        it.each(imeKeys)(
            'leaves the arrow keys and Escape to the IME on a keydown that %s',
            async (_, imeKey) => {
                const user = userEvent.setup();
                render(
                    <Dropdown isSearchable>
                        <ul>
                            <li data-ukt-value="one">One</li>
                            <li data-ukt-value="two">Two</li>
                            <li data-ukt-value="three">Three</li>
                        </ul>
                    </Dropdown>,
                );

                const input = screen.getByRole<HTMLInputElement>('combobox');
                await user.click(input);
                await user.keyboard('{ArrowDown}');
                const activeId = screen.getByText('One').id;
                expect(input.getAttribute('aria-activedescendant')).toBe(activeId);

                // the arrows move through the IME’s candidates, and Escape
                // cancels the composition
                for (const key of ['ArrowDown', 'ArrowUp', 'Escape']) {
                    expect(fireEvent.keyDown(input, { key, ...imeKey })).toBe(true);
                }
                expect(input.getAttribute('aria-activedescendant')).toBe(activeId);
                expect(input.getAttribute('aria-expanded')).toBe('true');

                await user.keyboard('{Escape}');
                expect(input.getAttribute('aria-expanded')).toBe('false');
            },
        );

        it.each(imeKeys)(
            'does not open a closed dropdown on a Space or an Enter that %s',
            async (_, imeKey) => {
                const user = userEvent.setup();
                render(
                    <Dropdown isSearchable>
                        <ul>
                            <li data-ukt-value="one">One</li>
                            <li data-ukt-value="two">Two</li>
                        </ul>
                    </Dropdown>,
                );

                // Escape closes the dropdown and leaves the focus in its input
                const input = screen.getByRole<HTMLInputElement>('combobox');
                await user.click(input);
                await user.keyboard('{Escape}');
                expect(input.ownerDocument.activeElement).toBe(input);
                expect(input.getAttribute('aria-expanded')).toBe('false');

                // Space converts the composition, and Enter commits it
                for (const key of [' ', 'Enter']) {
                    expect(fireEvent.keyDown(input, { key, ...imeKey })).toBe(true);
                }
                expect(input.getAttribute('aria-expanded')).toBe('false');
            },
        );

        it.each(imeKeys)(
            'stays open on an Enter that %s in a text input trigger when keepOpenOnSubmit is false',
            async (_, imeKey) => {
                const user = userEvent.setup();
                render(
                    <Dropdown hasItems={false} keepOpenOnSubmit={false}>
                        <input aria-label="Tag" type="text" />
                        <p data-testid="tag-help">Enter adds the tag.</p>
                    </Dropdown>,
                );

                const input = screen.getByRole('textbox', { name: 'Tag' });
                await user.click(input);
                expect(screen.getByTestId('tag-help')).toBeTruthy();

                expect(fireEvent.keyDown(input, { key: 'Enter', ...imeKey })).toBe(true);
                await waitPastCloseDelay();
                expect(screen.getByTestId('tag-help')).toBeTruthy();

                // Enter once more is the submit
                expect(fireEvent.keyDown(input, { key: 'Enter', keyCode: 13 })).toBe(
                    false,
                );
                await waitFor(() => expect(screen.queryByTestId('tag-help')).toBeNull());
            },
        );
    });

    describe('closing interactive content on submit (hasItems={false})', () => {
        const preventDefault = (event: SubmitEvent) => event.preventDefault();

        const renderForm = ({
            onSubmit = preventDefault,
            required,
            ...props
        }: Partial<Props> & {
            onSubmit?: (event: SubmitEvent) => void;
            required?: boolean;
        } = {}) =>
            render(
                <Dropdown hasItems={false} {...props}>
                    <button type="button">Settings</button>
                    <form onSubmit={onSubmit}>
                        <label>
                            Full name{' '}
                            <input name="name" required={required} type="text" />
                        </label>
                        <button type="submit">Save</button>
                    </form>
                </Dropdown>,
            );

        it('stays open when a form in the body is submitted, by default', async () => {
            const handleSubmit = vi.fn<(event: SubmitEvent) => void>(preventDefault);
            const user = userEvent.setup();
            renderForm({ onSubmit: handleSubmit });

            await user.click(screen.getByRole('button', { name: 'Settings' }));
            await user.click(screen.getByRole('button', { name: 'Save' }));
            await waitPastCloseDelay();

            expect(handleSubmit).toHaveBeenCalledTimes(1);
            expect(screen.getByRole('textbox', { name: 'Full name' })).toBeTruthy();
        });

        it('closes when a form in the body is submitted with Enter and keepOpenOnSubmit is false', async () => {
            const handleSubmit = vi.fn<(event: SubmitEvent) => void>(preventDefault);
            const user = userEvent.setup();
            renderForm({ keepOpenOnSubmit: false, onSubmit: handleSubmit });

            await user.click(screen.getByRole('button', { name: 'Settings' }));
            await user.click(screen.getByRole('textbox', { name: 'Full name' }));
            await user.keyboard('Sally Ride{Enter}');

            expect(handleSubmit).toHaveBeenCalledTimes(1);
            await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
        });

        it('closes when a form in the body is submitted with its button and keepOpenOnSubmit is false', async () => {
            const handleSubmit = vi.fn<(event: SubmitEvent) => void>(preventDefault);
            const user = userEvent.setup();
            renderForm({ keepOpenOnSubmit: false, onSubmit: handleSubmit });

            await user.click(screen.getByRole('button', { name: 'Settings' }));
            await user.click(screen.getByRole('button', { name: 'Save' }));

            expect(handleSubmit).toHaveBeenCalledTimes(1);
            await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
        });

        it('stays open while the form’s own validation blocks the submit', async () => {
            const handleSubmit = vi.fn<(event: SubmitEvent) => void>(preventDefault);
            const user = userEvent.setup();
            renderForm({
                keepOpenOnSubmit: false,
                onSubmit: handleSubmit,
                required: true,
            });

            await user.click(screen.getByRole('button', { name: 'Settings' }));
            await user.click(screen.getByRole('textbox', { name: 'Full name' }));
            await user.keyboard('{Enter}');
            await waitPastCloseDelay();

            expect(handleSubmit).not.toHaveBeenCalled();
            expect(screen.getByRole('textbox', { name: 'Full name' })).toBeTruthy();

            await user.keyboard('Sally Ride{Enter}');
            expect(handleSubmit).toHaveBeenCalledTimes(1);
            await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
        });

        it('stays open when the form’s submit handler stops the event from propagating', async () => {
            const handleSubmit = vi.fn<(event: SubmitEvent) => void>((event) => {
                event.preventDefault();
                // the name is taken, say, and the form has to say so
                event.stopPropagation();
            });
            const user = userEvent.setup();
            renderForm({ keepOpenOnSubmit: false, onSubmit: handleSubmit });

            await user.click(screen.getByRole('button', { name: 'Settings' }));
            await user.click(screen.getByRole('button', { name: 'Save' }));
            await waitPastCloseDelay();

            expect(handleSubmit).toHaveBeenCalledTimes(1);
            expect(screen.getByRole('textbox', { name: 'Full name' })).toBeTruthy();
        });

        it('closes on Enter in a single-line input that no form owns when keepOpenOnSubmit is false', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false} keepOpenOnSubmit={false}>
                    <button type="button">Link</button>
                    <label>
                        Address <input type="url" />
                    </label>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Link' }));
            const input = screen.getByRole('textbox', { name: 'Address' });
            await user.click(input);
            // Space is typed, and is no submit
            await user.keyboard('a b');
            await waitPastCloseDelay();
            expect(screen.getByRole('textbox', { name: 'Address' })).toBe(input);
            expect((input as HTMLInputElement).value).toBe('a b');

            // Enter is the submit, and stays the input’s own key
            expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(true);
            await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
        });

        it('stays open on Enter in a textarea, on a checkbox or button, and in an input outside the dropdown', async () => {
            const handleClick = vi.fn<() => void>();
            const user = userEvent.setup();
            render(
                <div>
                    <label>
                        Search <input type="text" />
                    </label>
                    <Dropdown hasItems={false} keepOpenOnSubmit={false} openOnHover>
                        <button type="button">Settings</button>
                        <div>
                            <label>
                                Choices <textarea />
                            </label>
                            <label>
                                <input type="checkbox" /> Required
                            </label>
                            <button onClick={handleClick} type="button">
                                Add a choice
                            </button>
                        </div>
                    </Dropdown>
                </div>,
            );

            // hovering opens the dropdown with the keyboard still in the input
            await user.click(screen.getByRole('textbox', { name: 'Search' }));
            await user.hover(screen.getByRole('button', { name: 'Settings' }));
            await user.keyboard('{Enter}');

            const textarea = screen.getByRole('textbox', { name: 'Choices' });
            await user.click(textarea);
            await user.keyboard('By phone{Enter}');
            expect((textarea as HTMLTextAreaElement).value).toBe('By phone\n');

            act(() => screen.getByRole('checkbox', { name: 'Required' }).focus());
            await user.keyboard('{Enter}');

            act(() => screen.getByRole('button', { name: 'Add a choice' }).focus());
            await user.keyboard('{Enter}');
            expect(handleClick).toHaveBeenCalledTimes(1);

            await waitPastCloseDelay();
            expect(screen.getByRole('textbox', { name: 'Choices' })).toBeTruthy();
        });

        it.each([
            ['a textarea', () => <textarea aria-label="Notes" />],
            [
                'an editable element',
                () => (
                    <div aria-label="Notes" contentEditable role="textbox" tabIndex={0} />
                ),
            ],
        ])(
            'stays open on Enter in a trigger that is %s when keepOpenOnSubmit is false',
            async (_, renderTrigger) => {
                const user = userEvent.setup();
                render(
                    <Dropdown hasItems={false} keepOpenOnSubmit={false}>
                        {renderTrigger()}
                        <p data-testid="notes-help">Markdown is supported.</p>
                    </Dropdown>,
                );

                const notes = screen.getByRole('textbox', { name: 'Notes' });
                await user.click(notes);
                // a line break there, not a submit
                await user.keyboard('{Enter}');
                await waitPastCloseDelay();

                expect(screen.getByTestId('notes-help')).toBeTruthy();
            },
        );

        it('stays open on an Enter that a handler has prevented', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false} keepOpenOnSubmit={false}>
                    <button type="button">Link</button>
                    <label>
                        Address{' '}
                        <input
                            // a combobox picking its highlighted option, say
                            onKeyDown={(event) => {
                                if (event.key === 'Enter') event.preventDefault();
                            }}
                            type="url"
                        />
                    </label>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Link' }));
            await user.click(screen.getByRole('textbox', { name: 'Address' }));
            await user.keyboard('{Enter}');
            await waitPastCloseDelay();

            expect(screen.getByRole('textbox', { name: 'Address' })).toBeTruthy();
        });

        it('stays open on an Enter that a handler has prevented in a text input trigger', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false} keepOpenOnSubmit={false}>
                    <input
                        aria-label="City"
                        // a combobox picking its highlighted option, say
                        onKeyDown={(event) => {
                            if (event.key === 'Enter') event.preventDefault();
                        }}
                        type="text"
                    />
                    <p data-testid="city-help">Type to search.</p>
                </Dropdown>,
            );

            await user.click(screen.getByRole('textbox', { name: 'City' }));
            expect(screen.getByTestId('city-help')).toBeTruthy();
            await user.keyboard('{Enter}');
            await waitPastCloseDelay();

            expect(screen.getByTestId('city-help')).toBeTruthy();
        });

        it('closes on Enter in a text input trigger that a form owns, and keeps the key from the form', async () => {
            const handleSubmit = vi.fn<(event: SubmitEvent) => void>(preventDefault);
            const user = userEvent.setup();
            render(
                <form onSubmit={handleSubmit}>
                    <Dropdown hasItems={false} keepOpenOnSubmit={false}>
                        <input aria-label="Tag" type="text" />
                        <p data-testid="tag-help">Enter adds the tag.</p>
                    </Dropdown>
                </form>,
            );

            await user.click(screen.getByRole('textbox', { name: 'Tag' }));
            expect(screen.getByTestId('tag-help')).toBeTruthy();

            // Unlike a form in the body, a form around the trigger can’t
            // tell the dropdown of a submit (its event never reaches the
            // body), so the key is the submit, and the dropdown takes it:
            // the form isn’t submitted from its trigger while it is open
            await user.keyboard('{Enter}');
            await waitFor(() => expect(screen.queryByTestId('tag-help')).toBeNull());
            expect(handleSubmit).not.toHaveBeenCalled();
        });

        it('stays open on the Enter that commits an IME composition', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false} keepOpenOnSubmit={false}>
                    <button type="button">Link</button>
                    <label>
                        Title <input type="text" />
                    </label>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Link' }));
            const input = screen.getByRole('textbox', { name: 'Title' });
            await user.click(input);
            // as the composition is being committed…
            fireEvent.keyDown(input, { isComposing: true, key: 'Enter' });
            // …and where it has already ended by the time of the keydown,
            // which only its keyCode gives away
            fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 });
            await waitPastCloseDelay();
            expect(screen.getByRole('textbox', { name: 'Title' })).toBeTruthy();

            // Enter once more is the submit
            fireEvent.keyDown(input, { key: 'Enter', keyCode: 13 });
            await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
        });

        it('leaves Enter in a nested dropdown’s text input trigger to that dropdown', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false} keepOpenOnSubmit={false}>
                    <button type="button">Settings</button>
                    <div>
                        <label>
                            Label <input type="text" />
                        </label>
                        <Dropdown isSearchable placeholder="Country">
                            <ul>
                                <li>Canada</li>
                                <li>Mexico</li>
                            </ul>
                        </Dropdown>
                    </div>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Settings' }));
            // focusing the combobox opens it; Escape closes it and keeps the
            // focus in its input
            await user.click(screen.getByRole('combobox'));
            await user.keyboard('{Escape}');
            expect(screen.queryByText('Canada')).toBeNull();

            // Enter opens it again, and is no submit of the outer dropdown
            await user.keyboard('{Enter}');
            await waitPastCloseDelay();
            expect(screen.getByText('Canada')).toBeTruthy();
            expect(screen.getByRole('textbox', { name: 'Label' })).toBeTruthy();
        });

        it('leaves a form submitted in a nested dropdown’s body to that dropdown', async () => {
            const handleSubmit = vi.fn<(event: SubmitEvent) => void>(preventDefault);
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false} keepOpenOnSubmit={false}>
                    <button type="button">Settings</button>
                    <div>
                        <label>
                            Label <input type="text" />
                        </label>
                        <Dropdown hasItems={false}>
                            <button type="button">Rename</button>
                            <form onSubmit={handleSubmit}>
                                <label>
                                    New name <input name="name" type="text" />
                                </label>
                                <button type="submit">Save</button>
                            </form>
                        </Dropdown>
                    </div>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Settings' }));
            await user.click(screen.getByRole('button', { name: 'Rename' }));
            await user.click(screen.getByRole('button', { name: 'Save' }));
            await waitPastCloseDelay();

            expect(handleSubmit).toHaveBeenCalledTimes(1);
            // the nested dropdown keeps its default and stays open, and the
            // submit was not the outer dropdown’s to close on
            expect(screen.getByRole('textbox', { name: 'New name' })).toBeTruthy();
            expect(screen.getByRole('textbox', { name: 'Label' })).toBeTruthy();
        });

        it('does not take a form submitted in a dropdown with items for an item', async () => {
            const handleSubmitItem = vi.fn<(payload: Item) => void>();
            const user = userEvent.setup();
            render(
                <Dropdown keepOpenOnSubmit onSubmitItem={handleSubmitItem}>
                    Columns
                    <div>
                        <form onSubmit={preventDefault}>
                            <button type="submit">Reset</button>
                        </form>
                        <ul>
                            <li data-ukt-value="name">Name</li>
                            <li data-ukt-value="email">Email</li>
                        </ul>
                    </div>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Columns' }));
            await user.keyboard('{ArrowDown}');
            fireEvent.submit(
                screen.getByRole('button', { name: 'Reset' }).closest('form')!,
            );

            expect(handleSubmitItem).not.toHaveBeenCalled();
        });

        it('returns focus to the trigger when a submit closes it with the focus in its body', async () => {
            const user = userEvent.setup();
            renderForm({ keepOpenOnSubmit: false });

            const trigger = screen.getByRole('button', { name: 'Settings' });
            await user.click(trigger);
            await user.click(screen.getByRole('textbox', { name: 'Full name' }));
            await user.keyboard('Sally Ride{Enter}');
            await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());

            expect(document.activeElement).toBe(trigger);
        });

        it('leaves the focus where it is when a submit closes it from outside its body', async () => {
            const user = userEvent.setup();
            render(
                <div>
                    <label>
                        Search <input type="text" />
                    </label>
                    <Dropdown hasItems={false} keepOpenOnSubmit={false} openOnHover>
                        <button type="button">Settings</button>
                        <form onSubmit={preventDefault}>
                            <button type="submit">Reset</button>
                        </form>
                    </Dropdown>
                </div>,
            );

            // hovering opens the dropdown with the keyboard still in the input
            const search = screen.getByRole('textbox', { name: 'Search' });
            await user.click(search);
            await user.hover(screen.getByRole('button', { name: 'Settings' }));
            fireEvent.submit(
                screen.getByRole('button', { name: 'Reset' }).closest('form')!,
            );
            await waitFor(() =>
                expect(screen.queryByRole('button', { name: 'Reset' })).toBeNull(),
            );

            expect(document.activeElement).toBe(search);
        });

        it('returns the focus to the trigger when a submit closes a dropdown with items from a control in its body', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown>
                    Insert
                    <ul>
                        <li data-ukt-value="table">
                            <button type="button">Table</button>
                        </li>
                        <li data-ukt-value="image">
                            <button type="button">Image</button>
                        </li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button', { name: 'Insert' });
            await user.click(trigger);
            await user.keyboard('{ArrowDown}');
            const tableButton = screen.getByText('Table', { selector: 'button' });
            act(() => tableButton.focus());
            expect(document.activeElement).toBe(tableButton);
            await user.keyboard('{Enter}');
            await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());

            expect(document.activeElement).toBe(trigger);
        });
    });

    describe('nested non-menu dropdowns (hasItems={false})', () => {
        it('renders a nested hasItems={false} Dropdown as an independent anchored dropdown', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    <button type="button">Settings</button>
                    <div>
                        <label>
                            Full name <input />
                        </label>
                        <Dropdown hasItems={false}>
                            <button aria-label="About full name" type="button">
                                ℹ️
                            </button>
                            <p data-testid="info-popover">Used for your profile.</p>
                        </Dropdown>
                    </div>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Settings' }));
            expect(screen.getByRole('textbox')).toBeTruthy();
            expect(screen.queryByTestId('info-popover')).toBe(null);

            await user.click(screen.getByRole('button', { name: 'About full name' }));
            // the info popover opens and the outer dropdown stays open
            expect(screen.getByTestId('info-popover')).toBeTruthy();
            expect(screen.getByRole('textbox')).toBeTruthy();

            // Escape closes only the innermost open dropdown…
            await user.keyboard('{Escape}');
            expect(screen.queryByTestId('info-popover')).toBe(null);
            expect(screen.getByRole('textbox')).toBeTruthy();

            // …and a second Escape closes the outer one
            await user.keyboard('{Escape}');
            expect(screen.queryByRole('textbox')).toBe(null);
        });

        it('closes the nested popover when its trigger is clicked again, keeping the outer dropdown open', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown hasItems={false}>
                    <button type="button">Settings</button>
                    <div>
                        <label>
                            Full name <input />
                        </label>
                        <Dropdown hasItems={false}>
                            <button aria-label="About full name" type="button">
                                ℹ️
                            </button>
                            <p data-testid="info-popover">Used for your profile.</p>
                        </Dropdown>
                    </div>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Settings' }));
            const infoTrigger = screen.getByRole('button', {
                name: 'About full name',
            });
            await user.click(infoTrigger);
            expect(screen.getByTestId('info-popover')).toBeTruthy();

            await user.click(infoTrigger);
            expect(screen.queryByTestId('info-popover')).toBe(null);
            expect(screen.getByRole('textbox')).toBeTruthy();
        });

        it('does not submit the outer menu when opening a nested popover from an item', async () => {
            const handleSubmitItem = vi.fn<() => void>();
            const user = userEvent.setup();
            render(
                <Dropdown onSubmitItem={handleSubmitItem}>
                    Menu
                    <ul>
                        <li data-ukt-item>
                            Alpha
                            <Dropdown hasItems={false}>
                                <button aria-label="About alpha" type="button">
                                    ℹ️
                                </button>
                                <p data-testid="alpha-info">Alpha info.</p>
                            </Dropdown>
                        </li>
                        <li data-ukt-item>Beta</li>
                    </ul>
                </Dropdown>,
            );

            await user.click(screen.getByRole('button', { name: 'Menu' }));
            await user.click(screen.getByRole('button', { name: 'About alpha' }));

            expect(screen.getByTestId('alpha-info')).toBeTruthy();
            expect(handleSubmitItem).not.toHaveBeenCalled();
            // the outer menu stays open
            expect(screen.getByText('Beta')).toBeTruthy();
        });

        it('renders a menu Dropdown nested inside a hasItems={false} dropdown as an independent, click-selectable picker', () => {
            const handleSubmitItem = vi.fn<() => void>();
            render(
                <Dropdown hasItems={false}>
                    <button type="button">Score report</button>
                    <div>
                        <Dropdown onSubmitItem={handleSubmitItem}>
                            <button type="button">Page goal</button>
                            <ul>
                                <li data-ukt-value="gamma">Gamma</li>
                                <li data-ukt-value="delta">Delta</li>
                            </ul>
                        </Dropdown>
                    </div>
                </Dropdown>,
            );

            const outer = screen.getByText('Score report');
            fireEvent.mouseDown(outer);
            fireEvent.mouseUp(outer);

            // the inner menu isn’t promoted to a submenu, so its list isn’t in
            // the DOM until it’s opened (a submenu renders its items eagerly)
            expect(document.body.querySelector('[data-ukt-value="delta"]')).toBe(null);

            const inner = screen.getByText('Page goal');
            fireEvent.mouseDown(inner);
            fireEvent.mouseUp(inner);

            // plain click-to-select on a data-ukt-value item fires onSubmitItem
            const item = screen.getByText('Delta');
            fireEvent.mouseOver(item);
            fireEvent.mouseDown(item);
            fireEvent.mouseUp(item);
            fireEvent.click(item);

            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({ value: 'delta' }),
            );
        });
    });

    describe('openOnHover', () => {
        it('does not open on hover by default', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown>
                    <ul data-testid="dropdown-list">
                        <li>Option</li>
                    </ul>
                </Dropdown>,
            );

            await user.hover(screen.getByRole('button'));
            await new Promise((resolve) => setTimeout(resolve, 200));
            expect(screen.queryByTestId('dropdown-list')).toBe(null);
        });

        it('opens the dropdown immediately on hover', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown openOnHover>
                    <ul data-testid="dropdown-list">
                        <li>Option</li>
                    </ul>
                </Dropdown>,
            );

            await user.hover(screen.getByRole('button'));
            expect(screen.getByTestId('dropdown-list')).toBeTruthy();
        });

        it('closes after the pointer leaves the trigger and body', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown openOnHover>
                    <ul data-testid="dropdown-list">
                        <li>Option</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button');
            await user.hover(trigger);
            expect(screen.getByTestId('dropdown-list')).toBeTruthy();

            await user.unhover(trigger);
            await waitFor(
                () => expect(screen.queryByTestId('dropdown-list')).toBe(null),
                { timeout: 1000 },
            );
        });

        it('stays open when the pointer moves from the trigger into the body before the close delay elapses', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown openOnHover>
                    <ul data-testid="dropdown-list">
                        <li>Option</li>
                    </ul>
                </Dropdown>,
            );

            const trigger = screen.getByRole('button');
            await user.hover(trigger);
            expect(screen.getByTestId('dropdown-list')).toBeTruthy();

            await user.unhover(trigger);
            await user.hover(screen.getByTestId('dropdown-list'));

            // held well past the close-intent delay
            await new Promise((resolve) => setTimeout(resolve, 300));
            expect(screen.getByTestId('dropdown-list')).toBeTruthy();
        });

        it('still opens on a click without a preceding hover (e.g. touch)', () => {
            render(
                <Dropdown openOnHover>
                    <ul data-testid="dropdown-list">
                        <li>Option</li>
                    </ul>
                </Dropdown>,
            );

            // A tap fires mousedown/mouseup with no hover in between, so the
            // click-to-open path — not hover — is what opens it here
            const trigger = screen.getByRole('button');
            fireEvent.mouseDown(trigger);
            fireEvent.mouseUp(trigger);
            expect(screen.getByTestId('dropdown-list')).toBeTruthy();
        });
    });

    describe('a searchable dropdown after a pick', () => {
        const renderInks = (props: Partial<Props> = {}) =>
            render(
                <div>
                    <button type="button">Before</button>
                    <Dropdown isSearchable label="Ink" {...props}>
                        <ul>
                            <li>Cyan</li>
                            <li>Magenta</li>
                            <li>Yellow</li>
                        </ul>
                    </Dropdown>
                    <button type="button">After</button>
                </div>,
            );

        // once the listbox has closed: the input’s value, how much of it is
        // selected, and whether the input kept the focus
        const getPickedState = async (input: HTMLInputElement) => {
            await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
            return {
                isFocused: document.activeElement === input,
                selection: [input.selectionStart, input.selectionEnd],
                value: input.value,
            };
        };

        // the label of the picked item, fully selected in the focused input
        const picked = (label: string) => ({
            isFocused: true,
            selection: [0, label.length],
            value: label,
        });

        const pickWithKeyboard = async (user: ReturnType<typeof userEvent.setup>) => {
            const input = screen.getByRole<HTMLInputElement>('combobox');
            await user.click(input);
            await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
            expect(await getPickedState(input)).toEqual(picked('Magenta'));
            return input;
        };

        it('keeps focus on the input with the value selected after a keyboard pick', async () => {
            const handleSubmitItem = vi.fn<(payload: Item) => void>();
            const user = userEvent.setup();
            renderInks({ onSubmitItem: handleSubmitItem });

            await pickWithKeyboard(user);
            expect(handleSubmitItem).toHaveBeenCalledTimes(1);
            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({ value: 'Magenta' }),
            );
        });

        it('returns focus to the input with the value selected after a click on an item', async () => {
            const user = userEvent.setup();
            renderInks();

            const input = screen.getByRole<HTMLInputElement>('combobox');
            await user.click(input);
            // the press on the item takes the focus off the input, as it
            // does in a browser
            await user.click(screen.getByText('Yellow'));
            expect(await getPickedState(input)).toEqual(picked('Yellow'));
        });

        // on a phone, a focused input brings the on-screen keyboard back up
        it('leaves the input unfocused after a tap on an item, with its label', async () => {
            const user = userEvent.setup();
            renderInks();

            const input = screen.getByRole<HTMLInputElement>('combobox');
            await user.pointer({ keys: '[TouchA]', target: input });
            await user.pointer({ keys: '[TouchA]', target: screen.getByText('Yellow') });
            expect(input.value).toBe('Yellow');
            expect(document.activeElement).not.toBe(input);
        });

        // the tap that opened it says nothing about how the item was picked
        // a tap on content that can’t take the focus can leave it in the
        // input, as iOS Safari does, and a stylus can bring up an on-screen
        // keyboard too
        it.each(['touch', 'pen'])(
            'takes the focus out of the input after a %s pick that left it there',
            async (pointerType) => {
                const user = userEvent.setup();
                renderInks();

                const input = screen.getByRole<HTMLInputElement>('combobox');
                await user.click(input);
                const item = screen.getByText('Yellow');
                fireEvent.pointerDown(item, { pointerType });
                fireEvent.mouseDown(item);
                fireEvent.mouseUp(item);
                fireEvent.click(item);
                await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
                expect(input.value).toBe('Yellow');
                expect(document.activeElement).not.toBe(input);
            },
        );

        it('takes the focus out of the input after a tap on an item that stops its pointerdown', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown isSearchable label="Ink">
                    <ul>
                        <li onPointerDown={(event) => event.stopPropagation()}>Cyan</li>
                    </ul>
                </Dropdown>,
            );

            const input = screen.getByRole<HTMLInputElement>('combobox');
            await user.click(input);
            const item = screen.getByText('Cyan');
            fireEvent.pointerDown(item, { pointerType: 'touch' });
            fireEvent.mouseDown(item);
            fireEvent.mouseUp(item);
            fireEvent.click(item);
            await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
            expect(document.activeElement).not.toBe(input);
        });

        // a tap focuses a button, and closing hands the focus from the body
        // back to the input unless the pick takes it out of the body first
        it.each([
            [
                'a button item',
                <button data-ukt-value="magenta" key="item" type="button">
                    Magenta button
                </button>,
            ],
            [
                'a button inside an item',
                <li data-ukt-value="magenta" key="item">
                    <button type="button">Magenta button</button>
                </li>,
            ],
        ])('leaves the input unfocused after a tap on %s', async (_, item) => {
            const user = userEvent.setup();
            render(
                <Dropdown isSearchable label="Ink">
                    <ul>
                        <li>Cyan</li>
                        {item}
                    </ul>
                </Dropdown>,
            );

            const input = screen.getByRole<HTMLInputElement>('combobox');
            await user.pointer({ keys: '[TouchA]', target: input });
            await user.pointer({
                keys: '[TouchA]',
                target: screen.getByRole('button', { name: 'Magenta button' }),
            });
            await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
            expect(input.value).toBe('Magenta button');
            expect(document.activeElement).not.toBe(input);
        });

        it('keeps the focus in the input for a keyboard pick after a tap opened it', async () => {
            const user = userEvent.setup();
            renderInks();

            const input = screen.getByRole<HTMLInputElement>('combobox');
            await user.pointer({ keys: '[TouchA]', target: input });
            await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
            expect(await getPickedState(input)).toEqual(picked('Magenta'));
        });

        it('returns focus to the input from a focusable ancestor that a click on an item focused', async () => {
            const user = userEvent.setup();
            // a skip link’s target, say: a press on anything inside it that
            // can’t take the focus itself gives the focus to it
            render(
                <main tabIndex={-1}>
                    <Dropdown isSearchable label="Ink">
                        <ul>
                            <li>Cyan</li>
                            <li>Magenta</li>
                        </ul>
                    </Dropdown>
                </main>,
            );

            const input = screen.getByRole<HTMLInputElement>('combobox');
            await user.click(input);
            await user.click(screen.getByText('Magenta'));
            expect(await getPickedState(input)).toEqual(picked('Magenta'));
        });

        it('returns focus to the input after a click on a button in an item', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown isSearchable label="Ink">
                    <ul>
                        <li data-ukt-item data-ukt-value="cyan">
                            <button type="button">Cyan</button>
                        </li>
                    </ul>
                </Dropdown>,
            );

            const input = screen.getByRole<HTMLInputElement>('combobox');
            await user.click(input);
            // the button takes the focus, and then unmounts with the body
            await user.click(screen.getByRole('button', { name: 'Cyan' }));
            expect(await getPickedState(input)).toEqual(picked('Cyan'));
        });

        it('leaves the focus where it is when it was outside the dropdown', async () => {
            const handleSubmitItem = vi.fn<(payload: Item) => void>();
            const user = userEvent.setup();
            renderInks({ onSubmitItem: handleSubmitItem, openOnHover: true });

            const after = screen.getByRole('button', { name: 'After' });
            after.focus();
            // hovering opens the listbox and highlights the item under the
            // pointer, and Enter picks it with the focus still on the button
            await user.hover(screen.getByRole('combobox'));
            await user.hover(screen.getByText('Cyan'));
            await user.keyboard('{Enter}');

            expect(handleSubmitItem).toHaveBeenCalledWith(
                expect.objectContaining({ value: 'Cyan' }),
            );
            expect(document.activeElement).toBe(after);
        });

        it('leaves the focus on a custom trigger’s button beside its input', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown label="Ink">
                    <div>
                        <input type="text" />
                        <button type="button">Show inks</button>
                    </div>
                    <ul>
                        <li>Cyan</li>
                        <li>Magenta</li>
                    </ul>
                </Dropdown>,
            );

            const button = screen.getByText('Show inks');
            button.focus();
            await user.keyboard(' {ArrowDown}{Enter}');
            await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
            expect(document.activeElement).toBe(button);
            expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('Cyan');
        });

        it('keeps the focus on the input with the label selected when the list stays open', async () => {
            const user = userEvent.setup();
            renderInks({ keepOpenOnSubmit: true });

            const input = screen.getByRole<HTMLInputElement>('combobox');
            await user.click(input);
            await user.click(screen.getByText('Yellow'));
            await waitPastCloseDelay();
            expect(screen.getByRole('listbox')).toBeTruthy();
            expect(document.activeElement).toBe(input);
            expect([input.value, input.selectionStart, input.selectionEnd]).toEqual([
                'Yellow',
                0,
                6,
            ]);
        });

        it('leaves the focus where an onSubmitItem handler moves it', async () => {
            const user = userEvent.setup();
            renderInks({
                onSubmitItem: () => screen.getByRole('button', { name: 'After' }).focus(),
            });

            await user.click(screen.getByRole('combobox'));
            await user.keyboard('{ArrowDown}{Enter}');
            await waitPastCloseDelay();
            expect(document.activeElement).toBe(
                screen.getByRole('button', { name: 'After' }),
            );
        });

        it('tabs on from the input after a pick', async () => {
            const user = userEvent.setup();
            renderInks();

            await pickWithKeyboard(user);
            await user.tab();
            expect(document.activeElement).toBe(
                screen.getByRole('button', { name: 'After' }),
            );
        });

        it('shift-tabs back from the input after a pick', async () => {
            const user = userEvent.setup();
            renderInks();

            await pickWithKeyboard(user);
            await user.tab({ shift: true });
            expect(document.activeElement).toBe(
                screen.getByRole('button', { name: 'Before' }),
            );
        });

        it.each(['{ArrowDown}', '{ArrowUp}', '{Enter}'])(
            'reopens the listbox for %s after a pick',
            async (key) => {
                const user = userEvent.setup();
                renderInks();

                const input = await pickWithKeyboard(user);
                await user.keyboard(key);
                expect(screen.getByRole('listbox')).toBeTruthy();
                expect(document.activeElement).toBe(input);
            },
        );

        it('replaces the picked value with typed text and reopens on it', async () => {
            const user = userEvent.setup();
            renderInks();

            const input = await pickWithKeyboard(user);
            await user.keyboard('y');
            expect(input.value).toBe('y');
            expect(screen.getByRole('listbox')).toBeTruthy();
            expect(screen.getByText('Yellow').hasAttribute('data-ukt-active')).toBe(true);
        });

        it('selects the picked value in a custom trigger’s input', async () => {
            const user = userEvent.setup();
            render(
                <Dropdown label="Ink">
                    <input type="text" />
                    <ul>
                        <li>Cyan</li>
                        <li>Magenta</li>
                    </ul>
                </Dropdown>,
            );

            const input = screen.getByRole<HTMLInputElement>('textbox');
            await user.click(input);
            await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
            expect(await getPickedState(input)).toEqual(picked('Magenta'));
        });
    });
});
