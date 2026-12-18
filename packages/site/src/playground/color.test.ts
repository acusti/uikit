import { describe, expect, it } from 'vitest';

import {
    fromPickerColor,
    getContrastInk,
    isTransparentColor,
    toPickerHex,
} from './color.js';

describe('isTransparentColor', () => {
    it('recognises 0-alpha values without catching opaque colours whose last channel is 0', () => {
        for (const value of [
            'transparent',
            '#0000',
            '#00000000',
            '#ff009000',
            'rgba(0, 0, 0, 0)',
            'hsla(0, 0%, 0%, 0)',
            'rgb(0 0 0 / 0)',
            'rgb(0 0 0 / 0%)',
            'hsl(0 0% 0% / 0)',
            'color(srgb 0 0 0 / 0)',
            'color(srgb 0 0 0 / 0.0)',
        ]) {
            expect(isTransparentColor(value), value).toBe(true);
        }
        for (const value of [
            '#000',
            '#000000',
            '#000000ff',
            'rgb(255, 0, 0)',
            'rgb(0, 0, 0)',
            'hsl(0, 0%, 0%)',
            'rgba(0, 0, 0, 0.5)',
            'hsla(0, 0%, 0%, 0.5)',
            'color(srgb 0 0 0 / 0.25)',
        ]) {
            expect(isTransparentColor(value), value).toBe(false);
        }
    });
});

describe('fromPickerColor', () => {
    it('normalises hex, color(srgb …) and rgb()/rgba() picker values to hex', () => {
        expect(fromPickerColor('#FF0090')).toBe('#ff0090');
        expect(fromPickerColor('#f09')).toBe('#ff0099');
        expect(fromPickerColor('#f098')).toBe('#ff009988');
        expect(fromPickerColor('#ff0090ff')).toBe('#ff0090');
        expect(fromPickerColor('#ff009080')).toBe('#ff009080');
        expect(fromPickerColor('color(srgb 1 0 0.564706)')).toBe('#ff0090');
        expect(fromPickerColor('color(srgb 0.078431 0.078431 0.078431)')).toBe('#141414');
        expect(fromPickerColor('color(srgb 1 0 0.564706 / 0.501961)')).toBe('#ff009080');
        expect(fromPickerColor('color(srgb 1 0 0.564706 / 1)')).toBe('#ff0090');
        expect(fromPickerColor('color(srgb 100% 0% 50% / 50%)')).toBe('#ff008080');
        expect(fromPickerColor('color(srgb none 0.5 1)')).toBe('#0080ff');
        expect(fromPickerColor('color(srgb 1.2 -0.1 0.5)')).toBe('#ff0080');
        expect(fromPickerColor('rgb(255, 0, 0)')).toBe('#ff0000');
        expect(fromPickerColor('rgb(0, 0, 0)')).toBe('#000000');
        expect(fromPickerColor('rgb(255, 0, 144)')).toBe('#ff0090');
        expect(fromPickerColor('rgba(255, 0, 144, 0.5)')).toBe('#ff009080');
        expect(fromPickerColor('rgb(255 0 144 / 50%)')).toBe('#ff009080');
    });

    it('returns null for empty and 0-alpha values', () => {
        for (const value of [
            '',
            'transparent',
            '#0000',
            '#00000000',
            '#ff009000',
            'rgba(0, 0, 0, 0)',
            'color(srgb 0 0 0 / 0)',
            'color(srgb 1 0 0 / 0%)',
        ]) {
            expect(fromPickerColor(value), value).toBeNull();
        }
    });

    it('passes through non-sRGB colours unchanged', () => {
        expect(fromPickerColor('hsl(0, 0%, 0%)')).toBe('hsl(0, 0%, 0%)');
        expect(fromPickerColor('color(display-p3 1 0 0)')).toBe(
            'color(display-p3 1 0 0)',
        );
    });
});

describe('toPickerHex', () => {
    it('keeps alpha only when the picker supports it, and returns null when unrepresentable', () => {
        expect(toPickerHex('#ff009080', true)).toBe('#ff009080');
        expect(toPickerHex('#ff009080', false)).toBe('#ff0090');
        expect(toPickerHex('#f09', false)).toBe('#ff0099');
        expect(toPickerHex('rgb(255, 0, 0)', false)).toBe('#ff0000');
        expect(toPickerHex('color(srgb 0 1 0)', false)).toBe('#00ff00');
        expect(toPickerHex('hsl(330 100% 50%)', true)).toBeNull();
        expect(toPickerHex('tomato', true)).toBeNull();
        expect(toPickerHex('none', false)).toBeNull();
        expect(toPickerHex('', true)).toBeNull();
    });
});

describe('getContrastInk', () => {
    it('returns white on dark backgrounds and ink on light ones, compositing alpha over paper', () => {
        expect(getContrastInk('#141414')).toBe('#ffffff');
        expect(getContrastInk('#ffffff')).toBe('#141414');
        expect(getContrastInk('#ffe600')).toBe('#141414');
        expect(getContrastInk('#000080')).toBe('#ffffff');
        // translucent dark/red colours composite lighter over the white preview paper
        expect(getContrastInk('#14141480')).toBe('#141414');
        expect(getContrastInk('#ff000080')).toBe('#141414');
        expect(getContrastInk('#141414d0')).toBe('#ffffff');
    });
});
