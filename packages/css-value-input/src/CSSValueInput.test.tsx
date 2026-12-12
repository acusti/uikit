// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Activity, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import CSSValueInput, { type Props } from './CSSValueInput.js';

const noop = () => {}; // eslint-disable-line no-empty-function

afterEach(cleanup);

describe('CSSValueInput.tsx', () => {
    it('renders a text input with the given props.value', () => {
        render(<CSSValueInput onSubmitValue={noop} value="24px" />);
        const input = screen.getByRole('textbox') as HTMLInputElement;
        expect(input.value).toBe('24px');
    });

    it('handles ↑/↓ keys to increment/decrement by 1 and ⇧↑/⇧↓ to increment/decrement by 10 (preserving the CSS unit)', async () => {
        const user = userEvent.setup();
        render(<CSSValueInput onSubmitValue={noop} value="75%" />);
        const input = screen.getByRole('textbox') as HTMLInputElement;
        expect(input.value).toBe('75%');
        await user.type(input, '{ArrowUp}');
        expect(input.value).toBe('76%');
        await user.type(input, '{Shift>}{ArrowUp}{/Shift}');
        expect(input.value).toBe('86%');
        await user.type(input, '{Shift>}{ArrowUp}{/Shift}');
        expect(input.value).toBe('96%');
        await user.type(input, '{ArrowUp}');
        expect(input.value).toBe('97%');
        await user.type(input, '{Shift>}{ArrowDown}{/Shift}');
        expect(input.value).toBe('87%');
        await user.type(input, '{Shift>}{ArrowDown}{/Shift}');
        expect(input.value).toBe('77%');
    });

    it('steps from a numeric props.placeholder when the input is empty', async () => {
        const user = userEvent.setup();
        render(
            <CSSValueInput
                allowEmpty
                onSubmitValue={noop}
                placeholder="100vw"
                value=""
            />,
        );
        const input = screen.getByRole('textbox') as HTMLInputElement;
        expect(input.value).toBe('');
        await user.type(input, '{ArrowUp}');
        expect(input.value).toBe('101vw');
    });

    it('supports custom props.step for ↑/↓ key handling', async () => {
        const user = userEvent.setup();
        render(<CSSValueInput onSubmitValue={noop} step={0.1} value="2rem" />);
        const input = screen.getByRole('textbox') as HTMLInputElement;
        expect(input.value).toBe('2rem');
        await user.type(input, '{ArrowUp}');
        expect(input.value).toBe('2.1rem');
        await user.type(input, '{Shift>}{ArrowUp}{/Shift}');
        expect(input.value).toBe('3.1rem');
        await user.type(input, '{Shift>}{ArrowUp}{/Shift}');
        expect(input.value).toBe('4.1rem');
        await user.type(input, '{ArrowUp}');
        expect(input.value).toBe('4.2rem');
        await user.type(input, '{Shift>}{ArrowDown}{/Shift}');
        expect(input.value).toBe('3.2rem');
        await user.type(input, '{Shift>}{ArrowDown}{/Shift}');
        expect(input.value).toBe('2.2rem');
    });

    it('uses props.unit as default unit when unit is missing', async () => {
        const user = userEvent.setup();
        render(<CSSValueInput allowEmpty onSubmitValue={noop} unit="px" value="" />);
        const input = screen.getByRole('textbox') as HTMLInputElement;
        expect(input.value).toBe('');
        await user.type(input, '14{Enter}');
        expect(input.value).toBe('14px');
    });

    it('preserves last entered unit if different from props.unit when unit is missing', async () => {
        const user = userEvent.setup();
        render(<CSSValueInput allowEmpty onSubmitValue={noop} unit="px" value="" />);
        const input = screen.getByRole('textbox') as HTMLInputElement;
        expect(input.value).toBe('');
        await user.type(input, '25vw{Enter}');
        expect(input.value).toBe('25vw');
        await user.type(input, '50{Enter}');
        expect(input.value).toBe('50vw');
    });

    it('treats value as numeric if props.unit is an empty string', async () => {
        const user = userEvent.setup();
        render(<CSSValueInput allowEmpty onSubmitValue={noop} unit="" value="100" />);
        const input = screen.getByRole('textbox') as HTMLInputElement;
        expect(input.value).toBe('100');
        await user.type(input, '1{Enter}');
        expect(input.value).toBe('1');
        await user.type(input, '{Shift>}{ArrowUp}{/Shift}');
        expect(input.value).toBe('11');
        await user.clear(input);
        expect(input.value).toBe('');
        await user.type(input, '200{Enter}');
        expect(input.value).toBe('200');
    });

    it('updates default unit as props.unit and props.value changes', async () => {
        const user = userEvent.setup();
        const { rerender } = render(
            <CSSValueInput onSubmitValue={noop} unit="px" value="12px" />,
        );
        const input = screen.getByRole('textbox') as HTMLInputElement;
        rerender(<CSSValueInput onSubmitValue={noop} unit="" value="4" />);
        expect(input.value).toBe('4');
        await user.type(input, '25{Enter}');
        expect(input.value).toBe('25');
        rerender(<CSSValueInput onSubmitValue={noop} unit="rad" value="3rad" />);
        expect(input.value).toBe('3rad');
        await user.type(input, '-4.1{Enter}');
        expect(input.value).toBe('-4.1rad');
    });

    it('submits the ancestor form and normalizes the value on Enter', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn<() => void>();
        render(
            <form
                onSubmit={(event) => {
                    event.preventDefault();
                    onSubmit();
                }}
            >
                <CSSValueInput allowEmpty onSubmitValue={noop} unit="px" value="" />
            </form>,
        );
        const input = screen.getByRole('textbox') as HTMLInputElement;

        await user.type(input, '14{Enter}');

        expect(input.value).toBe('14px');
        expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    // The arrows that move through an IME’s candidates (e.g. of Japanese
    // or Chinese) are the IME’s, so they don’t step the value, aren’t
    // prevented or stopped, and their keyup doesn’t submit. A keydown of one
    // comes while the composition is under way (isComposing), or after it has
    // already ended, when only its keyCode gives it away. A keyup has no such
    // keyCode: it reports the key’s real one, and only isComposing marks it
    describe('an arrow key that an IME is taking', () => {
        const IME_KEYS = [
            { init: { isComposing: true }, label: 'isComposing' },
            { init: { keyCode: 229 }, label: 'keyCode 229' },
        ];
        const ARROWS = [
            { key: 'ArrowDown', keyCode: 40, stepped: '9px' },
            { key: 'ArrowUp', keyCode: 38, stepped: '11px' },
        ];
        const CASES = ARROWS.flatMap((arrow) =>
            IME_KEYS.map(({ init, label }) => ({ ...arrow, init, label })),
        );

        it.each(CASES)(
            'still passes $key to onKeyDown and onKeyUp ($label)',
            ({ init, key, keyCode }) => {
                const onKeyDown = vi.fn<(event: { key: string }) => void>();
                const onKeyUp =
                    vi.fn<(event: { key: string; keyCode: number }) => void>();
                render(
                    <CSSValueInput
                        onKeyDown={onKeyDown}
                        onKeyUp={onKeyUp}
                        onSubmitValue={noop}
                        value="10px"
                    />,
                );
                const input = screen.getByRole('textbox');

                fireEvent.keyDown(input, { ...init, key });
                expect(onKeyDown).toHaveBeenCalledTimes(1);
                expect(onKeyDown).toHaveBeenCalledWith(expect.objectContaining({ key }));
                fireEvent.keyUp(input, { isComposing: true, key, keyCode });
                expect(onKeyUp).toHaveBeenCalledTimes(1);
                expect(onKeyUp).toHaveBeenCalledWith(
                    expect.objectContaining({ key, keyCode }),
                );
            },
        );

        it.each(CASES)(
            'doesn’t stop $key from reaching an ancestor’s onKeyDown ($label)',
            ({ init, key }) => {
                const onAncestorKeyDown = vi.fn<(event: { key: string }) => void>();
                render(
                    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
                    <div onKeyDown={onAncestorKeyDown}>
                        <CSSValueInput onSubmitValue={noop} value="10px" />
                    </div>,
                );

                fireEvent.keyDown(screen.getByRole('textbox'), { ...init, key });
                expect(onAncestorKeyDown).toHaveBeenCalledTimes(1);
                expect(onAncestorKeyDown).toHaveBeenCalledWith(
                    expect.objectContaining({ key }),
                );
            },
        );

        it.each(CASES)(
            'doesn’t step the value, prevent $key, or submit on its keyup ($label)',
            ({ init, key, keyCode }) => {
                const onSubmitValue = vi.fn<() => void>();
                render(<CSSValueInput onSubmitValue={onSubmitValue} value="10px" />);
                const input = screen.getByRole('textbox') as HTMLInputElement;

                expect(fireEvent.keyDown(input, { ...init, key })).toBe(true);
                expect(input.value).toBe('10px');
                // the keyup reports the key’s real keyCode, and isComposing
                fireEvent.keyUp(input, { isComposing: true, key, keyCode });
                expect(input.value).toBe('10px');
                expect(onSubmitValue).not.toHaveBeenCalled();
            },
        );

        it.each(ARROWS)(
            'doesn’t submit on a keyup of $key that carries isComposing',
            ({ key, keyCode }) => {
                const onSubmitValue = vi.fn<() => void>();
                render(<CSSValueInput onSubmitValue={onSubmitValue} value="10px" />);
                const input = screen.getByRole('textbox') as HTMLInputElement;

                fireEvent.keyUp(input, { isComposing: true, key, keyCode });
                expect(onSubmitValue).not.toHaveBeenCalled();
            },
        );

        it.each(CASES)(
            'steps and submits on a plain $key afterwards ($label)',
            ({ init, key, keyCode, stepped }) => {
                const onSubmitValue = vi.fn<() => void>();
                render(<CSSValueInput onSubmitValue={onSubmitValue} value="10px" />);
                const input = screen.getByRole('textbox') as HTMLInputElement;

                fireEvent.keyDown(input, { ...init, key });
                fireEvent.keyUp(input, { isComposing: true, key, keyCode });
                expect(onSubmitValue).not.toHaveBeenCalled();

                expect(fireEvent.keyDown(input, { key, keyCode })).toBe(false);
                expect(input.value).toBe(stepped);
                expect(onSubmitValue).not.toHaveBeenCalled();
                fireEvent.keyUp(input, { key, keyCode });
                expect(onSubmitValue).toHaveBeenCalledTimes(1);
                expect(onSubmitValue).toHaveBeenCalledWith(stepped);
            },
        );
    });

    it('forwards aria-* attributes and role to the input, not the wrapper label', () => {
        render(
            <CSSValueInput
                aria-describedby="hint-id"
                aria-invalid
                onSubmitValue={noop}
                role="spinbutton"
                title="Width"
                value="24px"
            />,
        );
        const input = screen.getByRole('spinbutton');
        expect(input.tagName).toBe('INPUT');
        expect(input.getAttribute('aria-describedby')).toBe('hint-id');
        expect(input.getAttribute('aria-invalid')).toBe('true');
        const wrapper = input.closest('label')!;
        expect(wrapper.hasAttribute('aria-describedby')).toBe(false);
        expect(wrapper.hasAttribute('role')).toBe(false);
    });

    it('names the input by props aria-label ahead of props.label and props.title', () => {
        render(
            <CSSValueInput
                aria-label="Width"
                label="W"
                onSubmitValue={noop}
                title="Element width"
                value="24px"
            />,
        );
        expect(screen.getByRole('textbox', { name: 'Width' })).toBeTruthy();
    });

    describe('Escape', () => {
        it('keeps the stepped value on Escape when the parent does not pass onSubmitValue back', async () => {
            const user = userEvent.setup();
            const onChange = vi.fn<() => void>();
            const onSubmitValue = vi.fn<(value: string) => void>();
            render(
                <CSSValueInput
                    onChange={onChange}
                    onSubmitValue={onSubmitValue}
                    value="10px"
                />,
            );
            const input = screen.getByRole('textbox') as HTMLInputElement;

            await user.type(input, '{ArrowUp}{ArrowUp}');
            expect(input.value).toBe('12px');
            expect(onSubmitValue.mock.calls).toEqual([['11px'], ['12px']]);

            await user.keyboard('{Escape}');
            expect(input.value).toBe('12px');
            expect(document.activeElement).not.toBe(input);
            expect(onChange).not.toHaveBeenCalled();
            expect(onSubmitValue.mock.calls).toEqual([['11px'], ['12px'], ['12px']]);
        });

        it('reverts typed edits on Escape to the last stepped value', async () => {
            const user = userEvent.setup();
            const onChangeValues: Array<string> = [];
            const onChange = vi.fn<(event: { target: { value: string } }) => void>(
                (event) => {
                    onChangeValues.push(event.target.value);
                },
            );
            const onSubmitValue = vi.fn<(value: string) => void>();
            render(
                <CSSValueInput
                    onChange={onChange}
                    onSubmitValue={onSubmitValue}
                    value="10px"
                />,
            );
            const input = screen.getByRole('textbox') as HTMLInputElement;

            await user.type(input, '{ArrowDown}{Shift>}{ArrowUp}{/Shift}');
            expect(input.value).toBe('19px');

            await user.clear(input);
            await user.type(input, '99px');
            expect(input.value).toBe('99px');
            onChange.mockClear();
            onChangeValues.length = 0;

            await user.keyboard('{Escape}');
            expect(input.value).toBe('19px');
            expect(document.activeElement).not.toBe(input);
            expect(onChange).toHaveBeenCalledTimes(1);
            expect(onChangeValues).toEqual(['19px']);
            expect(onSubmitValue).toHaveBeenLastCalledWith('19px');
        });

        it('keeps a value stepped from a numeric placeholder on Escape', async () => {
            const user = userEvent.setup();
            const onSubmitValue = vi.fn<(value: string) => void>();
            render(
                <CSSValueInput
                    allowEmpty
                    onSubmitValue={onSubmitValue}
                    placeholder="100vw"
                    value=""
                />,
            );
            const input = screen.getByRole('textbox') as HTMLInputElement;

            await user.type(input, '{ArrowUp}');
            expect(input.value).toBe('101vw');

            await user.keyboard('{Escape}');
            expect(input.value).toBe('101vw');
            expect(document.activeElement).not.toBe(input);
            expect(onSubmitValue.mock.calls).toEqual([['101vw'], ['101vw']]);
        });

        it('reverts an unsubmitted arrow keydown on Escape before keyup submits it', () => {
            const onChange = vi.fn<() => void>();
            const onSubmitValue = vi.fn<(value: string) => void>();
            render(
                <CSSValueInput
                    onChange={onChange}
                    onSubmitValue={onSubmitValue}
                    value="10px"
                />,
            );
            const input = screen.getByRole('textbox') as HTMLInputElement;
            input.focus();

            fireEvent.keyDown(input, { key: 'ArrowUp' });
            expect(input.value).toBe('11px');
            expect(onSubmitValue).not.toHaveBeenCalled();

            fireEvent.keyDown(input, { key: 'Escape' });
            expect(input.value).toBe('10px');
            expect(document.activeElement).not.toBe(input);
            expect(onChange).toHaveBeenCalledTimes(1);
            expect(onSubmitValue).toHaveBeenCalledWith('10px');
        });

        it('reverts typed text that ↑ could not step on Escape', async () => {
            const user = userEvent.setup();
            const onSubmitValue = vi.fn<(value: string) => void>();
            render(<CSSValueInput onSubmitValue={onSubmitValue} value="10px" />);
            const input = screen.getByRole('textbox') as HTMLInputElement;

            await user.clear(input);
            await user.type(input, 'abc{ArrowUp}');
            expect(onSubmitValue).not.toHaveBeenCalled();

            await user.keyboard('{Escape}');
            expect(input.value).toBe('10px');
            expect(onSubmitValue.mock.calls).toEqual([['10px']]);
        });

        it('reverts typed text that ↑ could not step on blur', async () => {
            const user = userEvent.setup();
            const onSubmitValue = vi.fn<(value: string) => void>();
            render(<CSSValueInput onSubmitValue={onSubmitValue} value="10px" />);
            const input = screen.getByRole('textbox') as HTMLInputElement;

            await user.clear(input);
            await user.type(input, 'abc{ArrowUp}');
            expect(onSubmitValue).not.toHaveBeenCalled();

            await user.tab();
            expect(input.value).toBe('10px');
            expect(onSubmitValue).not.toHaveBeenCalled();
        });

        it('does not submit on ↑/↓ keyup when already at max, but still submits after auto-repeat reaches max', async () => {
            const user = userEvent.setup();
            const onSubmitValue = vi.fn<(value: string) => void>();
            render(<CSSValueInput max={10} onSubmitValue={onSubmitValue} value="9px" />);
            const input = screen.getByRole('textbox') as HTMLInputElement;
            input.focus();

            // keydown steps 9px → 10px, repeat hits max, keyup still submits 10px
            fireEvent.keyDown(input, { key: 'ArrowUp' });
            fireEvent.keyDown(input, { key: 'ArrowUp' });
            fireEvent.keyUp(input, { key: 'ArrowUp' });
            expect(input.value).toBe('10px');
            expect(onSubmitValue.mock.calls).toEqual([['10px']]);

            // already at max: neither keydown nor keyup submits
            await user.type(input, '{ArrowUp}');
            expect(input.value).toBe('10px');
            expect(onSubmitValue).toHaveBeenCalledTimes(1);
        });

        it('does not submit an unstepped ↑ after Escape restores a value blur cannot submit', async () => {
            const user = userEvent.setup();
            const onSubmitValue = vi.fn<(value: string) => void>();
            render(<CSSValueInput onSubmitValue={onSubmitValue} value="auto" />);
            const input = screen.getByRole('textbox') as HTMLInputElement;

            await user.clear(input);
            await user.type(input, '5');
            fireEvent.keyDown(input, { key: 'ArrowUp' });
            fireEvent.keyDown(input, { key: 'Escape' });
            expect(input.value).toBe('auto');

            await user.click(input);
            await user.keyboard('{ArrowUp}');
            expect(onSubmitValue).not.toHaveBeenCalled();
        });

        it('does not submit on ↑ keyup when props.value changed after the keydown', () => {
            const onSubmitValue = vi.fn<(value: string) => void>();
            const { rerender } = render(
                <CSSValueInput onSubmitValue={onSubmitValue} value="10px" />,
            );
            const input = screen.getByRole('textbox') as HTMLInputElement;
            input.focus();

            fireEvent.keyDown(input, { key: 'ArrowUp' });
            rerender(<CSSValueInput onSubmitValue={onSubmitValue} value="50px" />);
            expect(input.value).toBe('50px');

            fireEvent.keyUp(input, { key: 'ArrowUp' });
            expect(onSubmitValue).not.toHaveBeenCalled();
        });

        it('clears a pending step if the user edits the input before releasing ↑', () => {
            const onSubmitValue = vi.fn<(value: string) => void>();
            render(<CSSValueInput onSubmitValue={onSubmitValue} value="10px" />);
            const input = screen.getByRole('textbox') as HTMLInputElement;
            input.focus();

            fireEvent.keyDown(input, { key: 'ArrowUp' });
            expect(input.value).toBe('11px');

            fireEvent.change(input, { target: { value: 'abc' } });
            fireEvent.keyUp(input, { key: 'ArrowUp' });
            expect(onSubmitValue).not.toHaveBeenCalled();

            fireEvent.keyDown(input, { key: 'Escape' });
            expect(input.value).toBe('10px');
            expect(onSubmitValue.mock.calls).toEqual([['10px']]);
        });

        it('reverts typed edits to the stepped value when the parent echoes onSubmitValue back into value', async () => {
            const user = userEvent.setup();
            const onSubmitValue = vi.fn<(value: string) => void>();
            function ControlledParent() {
                const [value, setValue] = useState('10px');
                return (
                    <CSSValueInput
                        onSubmitValue={(nextValue) => {
                            onSubmitValue(nextValue);
                            setValue(nextValue);
                        }}
                        value={value}
                    />
                );
            }
            render(<ControlledParent />);
            const input = screen.getByRole('textbox') as HTMLInputElement;

            await user.type(input, '{ArrowUp}{ArrowUp}');
            expect(input.value).toBe('12px');

            await user.clear(input);
            await user.type(input, '99');
            await user.keyboard('{Escape}');
            expect(input.value).toBe('12px');
            expect(document.activeElement).not.toBe(input);
            expect(onSubmitValue.mock.calls).toEqual([['11px'], ['12px'], ['12px']]);
        });

        it('reverts typed edits on Escape to the initial value, fires onChange, and blurs', async () => {
            const user = userEvent.setup();
            const onChange = vi.fn<() => void>();
            const onSubmitValue = vi.fn<(value: string) => void>();
            render(
                <CSSValueInput
                    onChange={onChange}
                    onSubmitValue={onSubmitValue}
                    value="10px"
                />,
            );
            const input = screen.getByRole('textbox') as HTMLInputElement;

            await user.clear(input);
            await user.type(input, '42px');
            onChange.mockClear();

            await user.keyboard('{Escape}');
            expect(input.value).toBe('10px');
            expect(document.activeElement).not.toBe(input);
            expect(onChange).toHaveBeenCalledTimes(1);
            expect(onSubmitValue).toHaveBeenCalledWith('10px');
        });

        it('does not fire onChange on Escape when the value has not changed', async () => {
            const user = userEvent.setup();
            const onChange = vi.fn<() => void>();
            const onSubmitValue = vi.fn<(value: string) => void>();
            render(
                <CSSValueInput
                    onChange={onChange}
                    onSubmitValue={onSubmitValue}
                    value="10px"
                />,
            );
            const input = screen.getByRole('textbox') as HTMLInputElement;

            await user.click(input);
            await user.keyboard('{Escape}');
            expect(input.value).toBe('10px');
            expect(document.activeElement).not.toBe(input);
            expect(onChange).not.toHaveBeenCalled();
            expect(onSubmitValue).toHaveBeenCalledWith('10px');
        });

        it('reverts typed edits on Escape to the last submitted blur value when props.value does not change', async () => {
            const user = userEvent.setup();
            const onSubmitValue = vi.fn<(value: string) => void>();
            render(<CSSValueInput onSubmitValue={onSubmitValue} value="10px" />);
            const input = screen.getByRole('textbox') as HTMLInputElement;

            await user.clear(input);
            await user.type(input, '20{Enter}');
            expect(input.value).toBe('20px');

            await user.clear(input);
            await user.type(input, '99');
            await user.keyboard('{Escape}');
            expect(input.value).toBe('20px');
            expect(document.activeElement).not.toBe(input);
            expect(onSubmitValue).toHaveBeenLastCalledWith('20px');
        });

        it('reverts to the latest props.value on Escape after props.value changes externally', async () => {
            const user = userEvent.setup();
            const onSubmitValue = vi.fn<(value: string) => void>();
            const { rerender } = render(
                <CSSValueInput onSubmitValue={onSubmitValue} value="10px" />,
            );
            const input = screen.getByRole('textbox') as HTMLInputElement;

            await user.type(input, '{ArrowUp}');
            expect(input.value).toBe('11px');

            rerender(<CSSValueInput onSubmitValue={onSubmitValue} value="50px" />);
            expect(input.value).toBe('50px');

            await user.clear(input);
            await user.type(input, '99px');
            await user.keyboard('{Escape}');
            expect(input.value).toBe('50px');
            expect(onSubmitValue).toHaveBeenLastCalledWith('50px');
        });

        it('still reverts to the stepped value on Escape after being hidden and shown again in an Activity', async () => {
            const user = userEvent.setup();
            function ActivityCSSValueInput({
                mode,
                ...props
            }: Props & { mode: 'hidden' | 'visible' }) {
                return (
                    <Activity mode={mode}>
                        <CSSValueInput {...props} />
                    </Activity>
                );
            }
            const { rerender } = render(
                <ActivityCSSValueInput
                    mode="visible"
                    onSubmitValue={noop}
                    value="10px"
                />,
            );
            const input = screen.getByRole('textbox') as HTMLInputElement;

            await user.type(input, '{ArrowUp}');
            expect(input.value).toBe('11px');

            rerender(
                <ActivityCSSValueInput mode="hidden" onSubmitValue={noop} value="10px" />,
            );
            rerender(
                <ActivityCSSValueInput
                    mode="visible"
                    onSubmitValue={noop}
                    value="10px"
                />,
            );

            await user.clear(input);
            await user.type(input, '99px');
            await user.keyboard('{Escape}');
            expect(input.value).toBe('11px');
        });

        it.each([
            { init: { isComposing: true }, label: 'isComposing' },
            { init: { keyCode: 229 }, label: 'keyCode 229' },
        ])(
            'leaves an IME Escape alone and handles a plain Escape afterwards ($label)',
            async ({ init }) => {
                const user = userEvent.setup();
                const onChange = vi.fn<() => void>();
                const onKeyDown = vi.fn<(event: { key: string }) => void>();
                const onSubmitValue = vi.fn<(value: string) => void>();
                render(
                    <CSSValueInput
                        onChange={onChange}
                        onKeyDown={onKeyDown}
                        onSubmitValue={onSubmitValue}
                        value="10px"
                    />,
                );
                const input = screen.getByRole('textbox') as HTMLInputElement;

                await user.clear(input);
                await user.type(input, '42px');
                onChange.mockClear();
                onKeyDown.mockClear();

                fireEvent.keyDown(input, { ...init, key: 'Escape' });
                expect(onKeyDown).toHaveBeenCalledTimes(1);
                expect(onKeyDown).toHaveBeenCalledWith(
                    expect.objectContaining({ key: 'Escape' }),
                );
                expect(input.value).toBe('42px');
                expect(document.activeElement).toBe(input);
                expect(onChange).not.toHaveBeenCalled();
                expect(onSubmitValue).not.toHaveBeenCalled();

                fireEvent.keyDown(input, { key: 'Escape' });
                expect(input.value).toBe('10px');
                expect(document.activeElement).not.toBe(input);
                expect(onChange).toHaveBeenCalledTimes(1);
                expect(onSubmitValue).toHaveBeenCalledWith('10px');
            },
        );
    });
});
