import { describe, expect, it } from 'vitest';

import {
    getDateFromMonthAndDay,
    getLastDateFromMonth,
    getMonthAbbreviationFromMonth,
    getMonthFromDate,
    getMonthNameFromMonth,
    getYearFromMonth,
} from './utils.js';

const INVALID_DATE = new Date('');

describe('@acusti/date-picker', () => {
    describe('utils', () => {
        describe('getMonthFromDate', () => {
            it('returns the correct month digit for a post-unix epoch month', () => {
                expect(getMonthFromDate(new Date(1970, 0, 8))).toBe(0); // january 8, 1970
                expect(getMonthFromDate(new Date(1971, 11, 1))).toBe(23); // november 1, 1971
            });

            it('returns the correct month digit for a pre-unix epoch month', () => {
                expect(getMonthFromDate(new Date(1969, 11, 31))).toBe(-1); // december 31, 1969
                expect(getMonthFromDate(new Date(1968, 3, 30))).toBe(-21); // april 30, 1968
            });

            it('returns the correct month digit based on UTC time if asUTC is true', () => {
                const date = new Date('1970-01-01T00:00:00.000Z');
                expect(getMonthFromDate(date, true)).toBe(0);
                // if test is run in a timezone behind UTC, ommitting asUTC returns -1
                // if not, the month should be the same with or without asUTC flag
                expect(getMonthFromDate(date)).toBe(
                    date.getTimezoneOffset() >= 60 ? -1 : 0,
                );
            });

            it('returns NaN for an Invalid Date', () => {
                expect(getMonthFromDate(INVALID_DATE)).toBe(NaN);
            });
        });

        describe('getYearFromMonth', () => {
            it('returns the correct year for a post-unix epoch date', () => {
                expect(getYearFromMonth(getMonthFromDate(new Date(1970, 0, 1)))).toBe(
                    1970,
                );
                expect(getYearFromMonth(getMonthFromDate(new Date(2048, 4, 31)))).toBe(
                    2048,
                );
            });

            it('returns the correct year digit for a pre-unix epoch date', () => {
                expect(getYearFromMonth(getMonthFromDate(new Date(1970, 0, 0)))).toBe(
                    1969,
                );
                expect(getYearFromMonth(getMonthFromDate(new Date(100, 11, 31)))).toBe(
                    100,
                );
            });

            it('returns NaN for an Invalid Date', () => {
                expect(getYearFromMonth(getMonthFromDate(INVALID_DATE))).toBe(NaN);
            });
        });

        describe('getMonthNameFromMonth', () => {
            it('returns the correct month name for a post-unix epoch month', () => {
                expect(
                    getMonthNameFromMonth(getMonthFromDate(new Date(2023, 5, 19))),
                ).toBe('June');
            });

            it('returns the correct month name for a pre-unix epoch month', () => {
                expect(
                    getMonthNameFromMonth(getMonthFromDate(new Date(1865, 5, 2))),
                ).toBe('June');
            });

            it('returns an empty string if given NaN (e.g. if dealing with an Invalid Date)', () => {
                expect(getMonthNameFromMonth(getMonthFromDate(INVALID_DATE))).toBe('');
            });
        });

        describe('getMonthNameFromMonth in a locale', () => {
            it('names the month in the locale it is given', () => {
                const month = getMonthFromDate(new Date(2023, 1, 19));
                expect(getMonthNameFromMonth(month, 'fr-FR')).toBe('février');
            });

            // a month before the epoch counts back from December
            it('names a pre-unix epoch month in the locale', () => {
                expect(getMonthNameFromMonth(-1, 'de-DE')).toBe('Dezember');
            });
        });

        describe('getMonthAbbreviationFromMonth', () => {
            it('abbreviates the month in en-US by default', () => {
                expect(
                    getMonthAbbreviationFromMonth(getMonthFromDate(new Date(2023, 8, 1))),
                ).toBe('Sep');
            });

            it('abbreviates the month in the locale it is given', () => {
                expect(
                    getMonthAbbreviationFromMonth(
                        getMonthFromDate(new Date(2023, 1, 1)),
                        'fr-FR',
                    ),
                ).toBe('févr.');
            });

            it('returns an empty string if given NaN', () => {
                expect(getMonthAbbreviationFromMonth(NaN)).toBe('');
            });

            // Intl throws on the invalid date an infinite month would make
            it('returns an empty string if given an infinite month', () => {
                expect(getMonthAbbreviationFromMonth(Infinity)).toBe('');
                expect(getMonthNameFromMonth(-Infinity)).toBe('');
            });
        });

        describe('getDateFromMonthAndDay', () => {
            it('returns the date of the specified day for a post-unix epoch month', () => {
                expect(
                    getDateFromMonthAndDay(getMonthFromDate(new Date(2008, 2, 13)), 1),
                ).toEqual(new Date(2008, 2, 1));
                expect(
                    getDateFromMonthAndDay(getMonthFromDate(new Date(1999, 11, 1)), 31),
                ).toEqual(new Date(1999, 11, 31));
                expect(
                    getDateFromMonthAndDay(getMonthFromDate(new Date(2000, 0, 0)), 31),
                ).toEqual(new Date(1999, 11, 31));
            });

            it('returns the correct date for a pre-unix epoch month', () => {
                expect(
                    getDateFromMonthAndDay(getMonthFromDate(new Date(1865, 5, 2)), 30),
                ).toEqual(new Date(1865, 5, 30));
                expect(
                    getDateFromMonthAndDay(getMonthFromDate(new Date(101, 0, 0)), 1),
                ).toEqual(new Date(100, 11, 1));
            });

            it('returns date for start of day as UTC time if asUTC is true', () => {
                expect(
                    getDateFromMonthAndDay(
                        getMonthFromDate(new Date(1865, 5, 2)),
                        30,
                        true,
                    ),
                ).toEqual(new Date(Date.UTC(1865, 5, 30)));
                expect(
                    getDateFromMonthAndDay(
                        getMonthFromDate(new Date(101, 0, 0)),
                        1,
                        true,
                    ),
                ).toEqual(new Date(Date.UTC(100, 11, 1)));
            });

            // the Date constructor and Date.UTC read years 0–99 as 1900–1999, and
            // year 0 has a February 29 where 1900 has none
            it('keeps a year from 0 to 99 as it is', () => {
                const expected = new Date(0);
                expected.setFullYear(0, 1, 29);
                expected.setHours(0, 0, 0, 0);
                const month = getMonthFromDate(expected);
                expect(getDateFromMonthAndDay(month, 29)).toEqual(expected);
                const expectedUTC = new Date(0);
                expectedUTC.setUTCFullYear(0, 1, 29);
                expect(getDateFromMonthAndDay(month, 29, true)).toEqual(expectedUTC);
            });

            it('returns an invalid date if given NaN (e.g. if dealing with an Invalid Date)', () => {
                expect(getDateFromMonthAndDay(getMonthFromDate(INVALID_DATE), 1)).toEqual(
                    INVALID_DATE,
                );
            });
        });

        describe('getLastDateFromMonth', () => {
            it('returns the date of the last day for a post-unix epoch month', () => {
                expect(
                    getLastDateFromMonth(getMonthFromDate(new Date(2008, 2, 13))),
                ).toEqual(new Date(2008, 2, 31));
                // february in a leap year
                expect(
                    getLastDateFromMonth(getMonthFromDate(new Date(2024, 1, 23))),
                ).toEqual(new Date(2024, 1, 29));
                // february in a non-leap year
                expect(
                    getLastDateFromMonth(getMonthFromDate(new Date(1985, 1, 1))),
                ).toEqual(new Date(1985, 1, 28));
            });

            it('returns the correct date for a pre-unix epoch month', () => {
                expect(
                    getLastDateFromMonth(getMonthFromDate(new Date(1865, 5, 2))),
                ).toEqual(new Date(1865, 5, 30));
            });

            it('returns date for start of day as UTC time if asUTC is true', () => {
                expect(
                    getLastDateFromMonth(getMonthFromDate(new Date(1865, 5, 2)), true),
                ).toEqual(new Date(Date.UTC(1865, 5, 30)));
            });

            it('returns an invalid date if given NaN (e.g. if dealing with an Invalid Date)', () => {
                expect(getLastDateFromMonth(getMonthFromDate(INVALID_DATE))).toEqual(
                    INVALID_DATE,
                );
            });
        });
    });
});
