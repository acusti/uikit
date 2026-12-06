// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import MatchmakingRanking, { ITEMS } from './MatchmakingRanking.js';

afterEach(cleanup);

describe('the matchmaking ranking', () => {
    it('ranks every item, then only matches with excludeMismatches', () => {
        render(<MatchmakingRanking />);
        const list = () => screen.getByRole('list', { name: /best match first/ });
        expect(list().children).toHaveLength(ITEMS.length);
        expect(list().children[0].textContent).toContain('Futura');
        expect(list().children[0].textContent).toContain('best');
        fireEvent.click(screen.getByRole('checkbox', { name: 'excludeMismatches' }));
        expect(list().children).toHaveLength(1);
        expect(list().children[0].textContent).toContain('Futura');
    });
});
