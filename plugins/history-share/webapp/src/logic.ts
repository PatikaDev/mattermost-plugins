// Copyright (c) 2026-present Patika. All Rights Reserved.
// See LICENSE for license information.

// Pure rules: which earlier group message a new group continues, and the private channel's names.
// Mattermost's "Add Members" on a group message never adds anyone: it starts a new group with the
// old members plus the new people, so the new people can't see the earlier conversation.

export type Group = {
    id: string;
    type: string;
    create_at: number;
    delete_at?: number;
    last_post_at?: number;
    total_msg_count?: number;
};

// After "Add Members", Mattermost opens the new group straight away.
export const JUST_ADDED_MS = 2 * 60 * 1000;

// An older group counts as "the conversation this group continued" only if it had a message this
// soon before the new group was made. Otherwise it's just an overlapping group (a team group and
// a three-person group inside it), and suggesting to open it up would be wrong.
export const CONTINUED_WITHIN_MS = 24 * 60 * 60 * 1000;

const isGroup = (c: Group | undefined): c is Group => Boolean(c && c.type === 'G' && !c.delete_at);

// Newer servers leave total_msg_count out of the channels in the web app's store; a message after
// the group was made always moves last_post_at past create_at.
export const hasMessages = (g: Group | undefined): boolean => Boolean(g && ((g.total_msg_count || 0) > 0 || (g.last_post_at || 0) > g.create_at));

export function isStrictSubset(small: string[], big: string[]): boolean {
    const set = new Set(big);
    return small.length < set.size && small.every((id) => set.has(id));
}

// People in the new group who weren't in the old one.
export function addedUserIds(oldMembers: string[], newMembers: string[]): string[] {
    const old = new Set(oldMembers);
    return newMembers.filter((id) => !old.has(id));
}

// You came from `prev` into `current`, a group created moments ago with prev's people and more:
// what Mattermost does right after "Add Members".
export function justAdded(prev: Group | undefined, prevMembers: string[], current: Group | undefined, currentMembers: string[], now: number): boolean {
    return isGroup(prev) && isGroup(current) &&
        now - current.create_at <= JUST_ADDED_MS &&
        prev.create_at < current.create_at &&
        hasMessages(prev) &&
        isStrictSubset(prevMembers, currentMembers);
}

// Your older groups with messages that `current` could have grown out of, most recently active first.
export function earlierCandidates(current: Group, groups: Group[], limit: number): Group[] {
    return groups.
        filter((g) => isGroup(g) && g.id !== current.id && g.create_at < current.create_at && hasMessages(g)).
        sort((a, b) => (b.last_post_at || 0) - (a.last_post_at || 0)).
        slice(0, limit);
}

// `lastBefore` is the old group's newest message from before `current` was created.
export function continuedFrom(lastBefore: number | undefined, current: Group): boolean {
    return Boolean(lastBefore) && lastBefore! < current.create_at && current.create_at - lastBefore! <= CONTINUED_WITHIN_MS;
}

const TURKISH: Record<string, string> = {ç: 'c', ğ: 'g', ı: 'i', İ: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'c', Ğ: 'g', Ö: 'o', Ş: 's', Ü: 'u'};

// The channel's URL name: "Beyza, Sude, Aleyna" → "beyza-sude-aleyna".
export function channelSlug(displayName: string, suffix = ''): string {
    let slug = displayName.
        replace(/[çğıİöşüÇĞÖŞÜ]/g, (ch) => TURKISH[ch]).
        normalize('NFKD').replace(/[̀-ͯ]/g, '').
        toLowerCase().
        replace(/[^a-z0-9]+/g, '-').
        replace(/^-+|-+$/g, '').
        slice(0, 50).
        replace(/-+$/, '');
    if (slug.length < 2) {
        slug = 'group';
    }
    return suffix ? `${slug}-${suffix}` : slug;
}

// Everyone's first names, within Mattermost's 64-character display name limit.
export function defaultDisplayName(names: string[]): string {
    const full = names.join(', ');
    return full.length <= 64 ? full : `${full.slice(0, 63).replace(/,?\s*\S*$/, '')}…`;
}
