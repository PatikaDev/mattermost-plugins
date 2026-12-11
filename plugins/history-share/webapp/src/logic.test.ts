// Copyright (c) 2026-present Patika. All Rights Reserved.
// See LICENSE for license information.

import {CONTINUED_WITHIN_MS, JUST_ADDED_MS, addedUserIds, channelSlug, continuedFrom, defaultDisplayName, earlierCandidates, hasMessages, isStrictSubset, justAdded, type Group} from './logic';

const g = (id: string, over: Partial<Group> = {}): Group => ({id, type: 'G', create_at: 1000, last_post_at: 1000, total_msg_count: 5, ...over});
const NOW = 10_000_000;

describe('membership', () => {
    it('needs the old group inside the new one, with someone more', () => {
        expect(isStrictSubset(['a', 'b'], ['a', 'b', 'c'])).toBe(true);
        expect(isStrictSubset(['a', 'b'], ['b', 'a'])).toBe(false);
        expect(isStrictSubset(['a', 'x'], ['a', 'b', 'c'])).toBe(false);
        expect(addedUserIds(['a', 'b'], ['a', 'b', 'c', 'd'])).toEqual(['c', 'd']);
    });
});

describe('hasMessages', () => {
    it('works without total_msg_count, which newer servers leave out of the store', () => {
        expect(hasMessages({id: 'x', type: 'G', create_at: 100, last_post_at: 200})).toBe(true);
        expect(hasMessages({id: 'x', type: 'G', create_at: 100, last_post_at: 100})).toBe(false);
        expect(hasMessages({id: 'x', type: 'G', create_at: 100})).toBe(false);
        expect(hasMessages({id: 'x', type: 'G', create_at: 100, total_msg_count: 2})).toBe(true);
    });
});

describe('justAdded', () => {
    const prev = g('old', {create_at: NOW - 1e6});
    const current = g('new', {create_at: NOW - 5000, total_msg_count: 0});

    it('is the moment after "Add Members": a brand-new group with the old people plus more', () => {
        expect(justAdded(prev, ['me', 'b'], current, ['me', 'b', 'c'], NOW)).toBe(true);
    });

    it('is not an older group, an empty old group, a channel, or the same people', () => {
        expect(justAdded(prev, ['me', 'b'], {...current, create_at: NOW - JUST_ADDED_MS - 1}, ['me', 'b', 'c'], NOW)).toBe(false);
        expect(justAdded({...prev, total_msg_count: 0}, ['me', 'b'], current, ['me', 'b', 'c'], NOW)).toBe(false);
        expect(justAdded({...prev, type: 'P'}, ['me', 'b'], current, ['me', 'b', 'c'], NOW)).toBe(false);
        expect(justAdded(prev, ['me', 'b', 'c'], current, ['me', 'b', 'c'], NOW)).toBe(false);
    });
});

describe('earlier groups', () => {
    it('lists your older groups with messages, most recently active first', () => {
        const current = g('new', {create_at: 5000});
        const list = earlierCandidates(current, [
            g('a', {create_at: 100, last_post_at: 4000}),
            g('b', {create_at: 200, last_post_at: 4500}),
            g('empty', {create_at: 300, last_post_at: 300, total_msg_count: 0}),
            g('later', {create_at: 6000}),
            g('chan', {type: 'P'}),
            g('new', {create_at: 5000}),
        ], 10);
        expect(list.map((x) => x.id)).toEqual(['b', 'a']);
    });

    it('counts as continued only when the old group was active shortly before', () => {
        const current = g('new', {create_at: CONTINUED_WITHIN_MS * 2});
        expect(continuedFrom(current.create_at - 60_000, current)).toBe(true);
        expect(continuedFrom(current.create_at - CONTINUED_WITHIN_MS - 1, current)).toBe(false);
        expect(continuedFrom(undefined, current)).toBe(false);
    });
});

describe('names', () => {
    it('makes a URL name from the display name, Turkish letters included', () => {
        expect(channelSlug('Beyza, Sude, Aleyna')).toBe('beyza-sude-aleyna');
        expect(channelSlug('Çağrı, Gülşen, İsmail, Özgür')).toBe('cagri-gulsen-ismail-ozgur');
        expect(channelSlug('!!')).toBe('group');
        expect(channelSlug('Design team', 'x7k2')).toBe('design-team-x7k2');
        expect(channelSlug('a'.repeat(80)).length).toBe(50);
    });

    it('keeps the default display name within 64 characters', () => {
        expect(defaultDisplayName(['Beyza', 'Sude'])).toBe('Beyza, Sude');
        const long = defaultDisplayName(['Alexandria', 'Bartholomew', 'Christopher', 'Dominique', 'Evangeline', 'Fitzgerald', 'Gwendolyn']);
        expect(long.length).toBeLessThanOrEqual(64);
        expect(long.endsWith('…')).toBe(true);
    });
});
