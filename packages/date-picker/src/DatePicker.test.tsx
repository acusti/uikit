// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import DatePicker from './DatePicker.js';
import { getMonthFromDate } from './utils.js';

const noop = () => {}; // eslint-disable-line no-empty-function

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

const getMonthTitles = () =>
    screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);

const MAY_2027 = getMonthFromDate(new Date(2027, 4, 1));
const SEPTEMBER_2027 = getMonthFromDate(new Date(2027, 8, 1));

describe('DatePicker.tsx', () => {
    it('opens two-up on the last two months when the start date is in the last', () => {
        render(
            <DatePicker
                defaultDateStart="2027-09-14T12:00:00"
                isTwoUp
                monthLimitFirst={MAY_2027}
                monthLimitLast={SEPTEMBER_2027}
                onChange={noop}
            />,
        );
        expect(getMonthTitles()).toEqual(['August 2027', 'September 2027']);
    });

    it('opens two-up on the last two months when the start date is past the last', () => {
        render(
            <DatePicker
                defaultDateStart="2027-12-01T12:00:00"
                isTwoUp
                monthLimitLast={SEPTEMBER_2027}
                onChange={noop}
            />,
        );
        expect(getMonthTitles()).toEqual(['August 2027', 'September 2027']);
    });

    it('stops two-up at the last month', () => {
        render(
            <DatePicker
                defaultDateStart="2027-07-14T12:00:00"
                isTwoUp
                monthLimitLast={SEPTEMBER_2027}
                onChange={noop}
            />,
        );
        expect(getMonthTitles()).toEqual(['July 2027', 'August 2027']);
        fireEvent.click(screen.getByRole('button', { name: 'Next Month' }));
        expect(getMonthTitles()).toEqual(['August 2027', 'September 2027']);
        fireEvent.click(screen.getByRole('button', { name: 'Next Month' }));
        expect(getMonthTitles()).toEqual(['August 2027', 'September 2027']);
    });

    it('opens two-up on the last two months with no date, when today is in the last', () => {
        vi.useFakeTimers({ now: new Date(2027, 8, 14, 12), toFake: ['Date'] });
        render(<DatePicker isTwoUp monthLimitLast={SEPTEMBER_2027} onChange={noop} />);
        expect(getMonthTitles()).toEqual(['August 2027', 'September 2027']);
    });

    it('opens two-up on the last two months from an initialMonth past the last', () => {
        render(
            <DatePicker
                initialMonth={SEPTEMBER_2027 + 3}
                isTwoUp
                monthLimitLast={SEPTEMBER_2027}
                onChange={noop}
            />,
        );
        expect(getMonthTitles()).toEqual(['August 2027', 'September 2027']);
    });

    it('opens one-up on the last month when the start date is past it', () => {
        render(
            <DatePicker
                defaultDateStart="2027-12-01T12:00:00"
                monthLimitLast={SEPTEMBER_2027}
                onChange={noop}
            />,
        );
        expect(getMonthTitles()).toEqual(['September 2027']);
    });
});
