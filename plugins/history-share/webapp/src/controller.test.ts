// Copyright (c) 2026-present Patika. All Rights Reserved.
// See LICENSE for license information.

import * as api from './api';
import {PREF_CATEGORY, closeDialog, share, start, testing} from './controller';

jest.mock('./api', () => {
    const actual = jest.requireActual('./api');
    return {
        ...actual,
        memberIds: jest.fn(),
        postsSince: jest.fn(),
        convertToChannel: jest.fn(),
        addMembers: jest.fn(),
        savePreferences: jest.fn(),
        usersByIds: jest.fn(),
    };
});
const mocked = api as jest.Mocked<typeof api>;

const NOW = Date.now();
const HOUR = 3600_000;

function makeStore(channels: Record<string, any>, prefs: Record<string, unknown> = {}) {
    const state = {
        entities: {
            users: {currentUserId: 'me', profiles: {}},
            channels: {channels, myMembers: Object.fromEntries(Object.keys(channels).map((id) => [id, {}])), currentChannelId: ''},
            preferences: {myPreferences: prefs},
            teams: {currentTeamId: 't1', teams: {t1: {name: 'patika'}}},
        },
    };
    return {getState: () => state, subscribe: () => () => undefined, dispatch: jest.fn()} as any;
}

const members: Record<string, string[]> = {
    old: ['b', 'me'],
    fresh: ['b', 'c', 'me'],
    sub: ['me', 'x'],
};

beforeEach(() => {
    testing.reset();
    jest.clearAllMocks();
    mocked.memberIds.mockImplementation(async (id) => members[id] || []);
    mocked.postsSince.mockResolvedValue([]);
    mocked.savePreferences.mockResolvedValue(undefined);
});

describe('when to offer', () => {
    it('opens the dialog right after "Add Members"', async () => {
        start(makeStore({
            old: {id: 'old', type: 'G', create_at: NOW - (10 * HOUR), last_post_at: NOW - 60_000, total_msg_count: 12},
            fresh: {id: 'fresh', type: 'G', create_at: NOW - 5000, last_post_at: NOW - 5000, total_msg_count: 0},
        }));
        await testing.check('old', 'fresh');
        expect(testing.state.offer).toMatchObject({mode: 'just-added', oldId: 'old', newId: 'fresh'});
        expect(testing.state.dialogOpen).toBe(true);

        closeDialog(); // "later": the offer stays as the bar
        expect(testing.state).toMatchObject({dialogOpen: false, offer: {mode: 'earlier'}});
    });

    it('offers it later in a group that continued an earlier one', async () => {
        start(makeStore({
            old: {id: 'old', type: 'G', create_at: NOW - (30 * HOUR), last_post_at: NOW - (3 * HOUR), total_msg_count: 12},
            fresh: {id: 'fresh', type: 'G', create_at: NOW - (2 * HOUR), last_post_at: NOW, total_msg_count: 4},
        }));
        mocked.postsSince.mockResolvedValue([{id: 'p', create_at: NOW - (2.5 * HOUR), type: ''}]);
        await testing.check('', 'fresh');
        expect(testing.state.offer).toMatchObject({mode: 'earlier', oldId: 'old'});
        expect(testing.state.dialogOpen).toBe(false);
    });

    it('stays quiet for an overlapping group that just happens to share people', async () => {
        start(makeStore({
            old: {id: 'old', type: 'G', create_at: NOW - (900 * HOUR), last_post_at: NOW - (800 * HOUR), total_msg_count: 12},
            fresh: {id: 'fresh', type: 'G', create_at: NOW - (2 * HOUR), last_post_at: NOW, total_msg_count: 4},
        }));
        await testing.check('', 'fresh');
        expect(testing.state.offer).toBeNull();
    });

    it('stays quiet once someone chose, and in groups you were not part of', async () => {
        const channels = {
            old: {id: 'old', type: 'G', create_at: NOW - (10 * HOUR), last_post_at: NOW - 60_000, total_msg_count: 12},
            fresh: {id: 'fresh', type: 'G', create_at: NOW - 5000, total_msg_count: 0},
        };
        start(makeStore(channels, {[`${PREF_CATEGORY}--fresh`]: {value: 'dismissed'}}));
        await testing.check('old', 'fresh');
        expect(testing.state.offer).toBeNull();

        testing.reset();
        members.old = ['b', 'c'];
        start(makeStore(channels));
        await testing.check('', 'fresh');
        expect(testing.state.offer).toBeNull();
        members.old = ['b', 'me'];
    });
});

describe('share', () => {
    const offer = {mode: 'just-added' as const, oldId: 'old', newId: 'fresh', oldMembers: ['b', 'me'], newMembers: ['b', 'c', 'me']};

    it('converts the earlier group, adds the new people and hides the empty new group', async () => {
        start(makeStore({fresh: {id: 'fresh', type: 'G', create_at: NOW, total_msg_count: 0}}));
        mocked.convertToChannel.mockResolvedValue({id: 'old', name: 'beyza-sude-aleyna', display_name: 'x', type: 'P', team_id: 't1'});
        const path = await share(offer, 'Beyza, Sude, Aleyna');
        expect(mocked.convertToChannel).toHaveBeenCalledWith('old', 't1', 'beyza-sude-aleyna', 'Beyza, Sude, Aleyna');
        expect(mocked.addMembers).toHaveBeenCalledWith('old', ['c']);
        expect(mocked.savePreferences.mock.calls[0][1]).toEqual([
            {user_id: 'me', category: PREF_CATEGORY, name: 'fresh', value: 'shared'},
            {user_id: 'me', category: 'group_channel_show', name: 'fresh', value: 'false'},
        ]);
        expect(path).toBe('/patika/channels/beyza-sude-aleyna');
        expect(testing.state.offer).toBeNull();
    });

    it('picks another URL name when the first is taken', async () => {
        start(makeStore({fresh: {id: 'fresh', type: 'G', create_at: NOW, total_msg_count: 3}}));
        mocked.convertToChannel.
            mockRejectedValueOnce(new api.ApiError('A channel with that name already exists on the same team.', 'store.sql_channel.save_channel.exists.app_error')).
            mockResolvedValueOnce({id: 'old', name: 'design-ab12', display_name: 'Design', type: 'P', team_id: 't1'});
        await share(offer, 'Design');
        expect(mocked.convertToChannel.mock.calls[1][2]).toMatch(/^design-[a-z0-9]{1,4}$/);
        expect(mocked.savePreferences.mock.calls[0][1]).toHaveLength(1); // the new group has messages: keep it visible
    });

    it('passes other errors through', async () => {
        start(makeStore({}));
        mocked.convertToChannel.mockRejectedValue(new api.ApiError('You do not have the appropriate permissions.', 'api.context.permissions.app_error'));
        await expect(share(offer, 'Design')).rejects.toThrow('permissions');
        expect(mocked.convertToChannel).toHaveBeenCalledTimes(1);
    });
});
