// Copyright (c) 2026-present Patika. All Rights Reserved.
// See LICENSE for license information.

import {ACTIVITY_MS, DONE_CATEGORY, buildActivity, directItem, doneFromPreferences, expiredDone, isDone, mentionTerms, shownPosts, threadItem} from './activity';
import type {Post} from './unreads';

const p = (id: string, over: Partial<Post> = {}): Post => ({id, user_id: 'bob', channel_id: 'c1', root_id: '', message: id, type: '', create_at: 100, delete_at: 0, ...over});
const SINCE = 10;

describe('mentionTerms', () => {
    it('searches like Recent mentions: custom keys, first name if it notifies, the username; no channel-wide keys', () => {
        expect(mentionTerms({username: 'ana', first_name: 'Ana', notify_props: {mention_keys: 'ana,design,@channel', first_name: 'true'}})).toBe('"ana" "design" "Ana" "@ana"');
        expect(mentionTerms({username: 'ana', first_name: 'Ana', notify_props: {first_name: 'false'}})).toBe('"@ana"');
    });
});

describe('threadItem', () => {
    const root = p('root', {create_at: 50});

    it('keeps the replies by others from the window, oldest first, dated by the newest', () => {
        const item = threadItem(root, [
            root,
            p('r2', {root_id: 'root', create_at: 300}),
            p('r1', {root_id: 'root', create_at: 200}),
            p('mine', {root_id: 'root', create_at: 400, user_id: 'me'}),
            p('old', {root_id: 'root', create_at: 5}),
            p('gone', {root_id: 'root', create_at: 350, delete_at: 360}),
        ], 'me', SINCE);
        expect(item?.key).toBe('t:root');
        expect(item?.posts.map((x) => x.id)).toEqual(['r1', 'r2']);
        expect(item?.at).toBe(300);
        expect(item?.root?.id).toBe('root');
    });

    it('is nothing when only you replied', () => {
        expect(threadItem(root, [root, p('mine', {root_id: 'root', user_id: 'me'})], 'me', SINCE)).toBeNull();
    });
});

describe('directItem', () => {
    it('keeps messages by others; replies belong to threads when collapsed threads are on', () => {
        const posts = [p('a', {channel_id: 'dm', create_at: 100}), p('reply', {channel_id: 'dm', root_id: 'a', create_at: 200}), p('mine', {channel_id: 'dm', user_id: 'me', create_at: 300})];
        expect(directItem('dm', posts, 'me', SINCE, true)?.posts.map((x) => x.id)).toEqual(['a']);
        expect(directItem('dm', posts, 'me', SINCE, false)?.posts.map((x) => x.id)).toEqual(['a', 'reply']);
        expect(directItem('dm', [posts[2]], 'me', SINCE, true)).toBeNull();
    });
});

describe('buildActivity', () => {
    it('lists mentions, threads and direct messages newest first, without listing a message twice', () => {
        const thread = threadItem(p('root', {create_at: 50}), [p('r1', {root_id: 'root', create_at: 200})], 'me', SINCE)!;
        const direct = directItem('dm', [p('d1', {channel_id: 'dm', create_at: 150})], 'me', SINCE, true)!;
        const items = buildActivity({
            mentions: [
                p('m1', {create_at: 300}),
                p('r1', {root_id: 'root', create_at: 200}), // already in the thread's item
                p('d1', {channel_id: 'dm', create_at: 150}), // already in the direct message's item
                p('m1', {create_at: 300}), // duplicate search result
                p('mine', {user_id: 'me', create_at: 400}),
            ],
            threads: [thread],
            directs: [direct],
            me: 'me',
            since: SINCE,
        });
        expect(items.map((i) => i.key)).toEqual(['m:m1', 't:root', 'd:dm']);
        expect(items.map((i) => i.mentioned)).toEqual([true, true, true]);
    });
});

describe('done marks', () => {
    const item = threadItem(p('root'), [p('r1', {root_id: 'root', create_at: 200}), p('r2', {root_id: 'root', create_at: 300})], 'me', SINCE)!;

    it('is done until a newer message arrives, and then shows only what is new', () => {
        expect(isDone(item, {})).toBe(false);
        expect(isDone(item, {'t:root': 300})).toBe(true);
        expect(isDone(item, {'t:root': 250})).toBe(false);
        expect(shownPosts(item, {'t:root': 250}, true, 5).map((x) => x.id)).toEqual(['r2']);
        expect(shownPosts(item, {'t:root': 250}, false, 5).map((x) => x.id)).toEqual(['r1', 'r2']);
    });

    it('reads its own preferences and finds the expired ones', () => {
        const done = doneFromPreferences({
            [`${DONE_CATEGORY}--t:root`]: {category: DONE_CATEGORY, name: 't:root', value: '300'},
            'display_settings--use_military_time': {category: 'display_settings', name: 'use_military_time', value: 'true'},
        });
        expect(done).toEqual({'t:root': 300});
        const now = ACTIVITY_MS + 1000;
        expect(expiredDone({old: 500, fresh: now - 5}, now)).toEqual(['old']);
    });
});
