// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import ParsingStream, { getOutcomes, getSpan, INITIAL_STEP } from './ParsingStream.js';
import { getFencedText, RESPONSE, TOKENS } from './response.js';

afterEach(cleanup);

describe('the streaming response', () => {
    it('splits the response into tokens that rejoin to it', () => {
        expect(TOKENS.join('')).toBe(RESPONSE);
        expect(TOKENS.length).toBeGreaterThan(INITIAL_STEP);
    });

    it('reads the code block the way a hand-rolled reader would', () => {
        expect(getFencedText('Sure:\n```json\n{"a": 1}\n```\nDone')).toBe('{"a": 1}');
        expect(getFencedText('Sure:')).toBe('');
    });

    it('has a value from parseAsJSON at far more steps than from JSON.parse', () => {
        const outcomes = getOutcomes();
        const naive = outcomes.filter((outcome) => outcome.naive).length;
        const parsed = outcomes.filter((outcome) => outcome.parsed).length;
        // JSON.parse only once the object is closed
        expect(outcomes.findIndex((outcome) => outcome.naive)).toBeGreaterThan(
            TOKENS.length - 15,
        );
        expect(parsed).toBeGreaterThan(naive * 5);
    });

    it('moves through the stream with the scrubber', () => {
        render(<ParsingStream />);
        const range = screen.getByRole('slider', { name: 'Tokens received' });
        fireEvent.change(range, { target: { value: String(TOKENS.length) } });
        expect(screen.getByText('✓ Parsed')).toBeDefined();
        fireEvent.change(range, { target: { value: '20' } });
        expect(screen.getByText('✕ Throws')).toBeDefined();
    });

    it('says where each reader first had a value, and from where it kept one', () => {
        const outcomes = getOutcomes();
        expect(getSpan(outcomes, 'parsed')).toEqual({ first: 13, steady: 13 });
        // JSON.parse drops its value while the closing fence arrives
        expect(getSpan(outcomes, 'naive')).toEqual({ first: 117, steady: 120 });
        render(<ParsingStream />);
        expect(document.querySelector('.parsing-tally')!.textContent).toBe(
            'JSON.parse first has a value at token 117, loses it while the closing fence arrives a backtick at a time, and has it again from token 120. parseAsJSON has one from token 13, and keeps it to the end.',
        );
    });
});
