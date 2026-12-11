import {expect, test, type Page} from '@playwright/test';

import {PASSWORD, TEAM, api, login, newSession} from './helpers';

type Channel = {id: string; name: string; type: string; display_name: string};
type User = {id: string; username: string};

// Group messages are keyed by their members, so every test makes its own people.
async function freshUsers(page: Page, n: number): Promise<User[]> {
    const team = await api(page, 'GET', `/teams/name/${TEAM}`);
    const tag = Math.random().toString(36).slice(2, 7);
    const out: User[] = [];
    for (let i = 0; i < n; i++) {
        const username = `u${tag}${i}`;
        const user = await api<User>(page, 'POST', '/users', {email: `${username}@example.com`, username, password: PASSWORD});
        await api(page, 'POST', `/teams/${team.id}/members`, {team_id: team.id, user_id: user.id});
        out.push(user);
    }
    return out;
}

const group = (page: Page, userIds: string[]) => api<Channel>(page, 'POST', '/channels/group', userIds);
const post = (page: Page, channelId: string, message: string) => api(page, 'POST', '/posts', {channel_id: channelId, message});

// Switch channels the way the web app does after "Add Members" (no page load).
async function switchTo(page: Page, path: string) {
    await page.evaluate((p) => (window as any).WebappUtils.browserHistory.push(p), path);
}

const message = (page: Page, text: string) => page.locator('.post-message__text', {hasText: text});
const dialog = (page: Page) => page.getByRole('dialog', {name: 'Include conversation history?'});
const bar = (page: Page) => page.getByRole('region', {name: 'Earlier conversation'});

test('Add Members, then Include history: the new person sees the earlier messages', async ({browser, page}) => {
    const admin = await login(page, 'admin');
    const [a, b, c] = await freshUsers(page, 3);
    const old = await group(page, [admin.id, a.id, b.id]);
    await post(page, old.id, 'Before you joined: plan A');

    await page.goto(`/${TEAM}/messages/${old.name}`);
    await expect(message(page, 'Before you joined: plan A')).toBeVisible();

    // Mattermost's own flow: channel menu → Members → Add → pick someone → Go (makes a new group).
    await page.locator('#channelHeaderTitle').click();
    await page.getByText('Members', {exact: true}).click();
    await page.locator('#sidebar-right').getByRole('button', {name: 'Add'}).click();
    const picker = page.locator('#moreDmModal');
    await picker.locator('#selectItems input').fill(c.username);
    await expect(picker.getByText(`@${c.username}`)).toBeVisible();
    await page.keyboard.press('Enter');
    await picker.getByRole('button', {name: 'Go'}).click();

    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page)).toContainText(`${c.username} can't see your earlier messages`);
    const name = dialog(page).getByLabel('Channel name');
    await expect(name).not.toHaveValue('');
    await name.fill(`Plan room ${c.username}`);
    await dialog(page).getByRole('button', {name: 'Include history'}).click();

    await page.waitForURL(new RegExp(`/channels/plan-room-${c.username}$`));
    await expect(dialog(page)).toBeHidden();
    const converted = await api<Channel>(page, 'GET', `/channels/${old.id}`);
    expect(converted).toMatchObject({type: 'P', name: `plan-room-${c.username}`, display_name: `Plan room ${c.username}`});
    const membership = await api(page, 'GET', `/channels/${old.id}/members/${c.id}`);
    expect(membership.user_id).toBe(c.id);

    // The empty new group is hidden from the sidebar.
    const hidden = await api<{name: string; value: string}[]>(page, 'GET', `/users/me/preferences/group_channel_show`);
    expect(hidden.some((p) => p.value === 'false' && p.name !== old.id)).toBe(true);

    const newcomer = await newSession(browser, c.username);
    await newcomer.page.goto(`/${TEAM}/channels/plan-room-${c.username}`);
    await expect(message(newcomer.page, 'Before you joined: plan A')).toBeVisible();
    await newcomer.context.close();
});

test('Keep it new: nothing changes and the offer does not come back', async ({page}) => {
    const admin = await login(page, 'admin');
    const [a, b, c] = await freshUsers(page, 3);
    const old = await group(page, [admin.id, a.id, b.id]);
    await post(page, old.id, 'Only for the three of us');

    await page.goto(`/${TEAM}/messages/${old.name}`);
    await expect(message(page, 'Only for the three of us')).toBeVisible();
    const fresh = await group(page, [admin.id, a.id, b.id, c.id]);
    await switchTo(page, `/${TEAM}/messages/${fresh.name}`);

    await expect(dialog(page)).toBeVisible();
    await dialog(page).getByRole('button', {name: 'Keep it new'}).click();
    await expect(dialog(page)).toBeHidden();
    await expect(bar(page)).toBeHidden();

    expect((await api<Channel>(page, 'GET', `/channels/${old.id}`)).type).toBe('G');
    const pref = await api(page, 'GET', `/users/me/preferences/pp_history_share/name/${fresh.id}`);
    expect(pref.value).toBe('dismissed');

    await page.reload();
    await expect(page.locator('#post_textbox')).toBeVisible();
    await expect(dialog(page)).toBeHidden();
    await expect(bar(page)).toBeHidden();
});

test('an earlier group can still be shared later, by any member', async ({browser, page}) => {
    const admin = await login(page, 'admin');
    const [a, b, c] = await freshUsers(page, 3);
    const old = await group(page, [admin.id, a.id, b.id]);
    await post(page, old.id, 'Earlier: the budget is 10k');
    const fresh = await group(page, [admin.id, a.id, b.id, c.id]);
    await post(page, fresh.id, 'Welcome!');

    // A regular member opens the new group directly, some time later.
    const member = await newSession(browser, a.username);
    const p = member.page;
    await p.goto(`/${TEAM}/messages/${fresh.name}`);
    await expect(message(p, 'Welcome!')).toBeVisible();
    await expect(bar(p)).toContainText(`${c.username} can’t see it`);

    // Escape means "later": the bar stays.
    await bar(p).getByRole('button', {name: 'Share history…'}).click();
    await expect(dialog(p)).toBeVisible();
    await p.keyboard.press('Escape');
    await expect(dialog(p)).toBeHidden();
    await expect(bar(p)).toBeVisible();

    await bar(p).getByRole('button', {name: 'Share history…'}).click();
    await dialog(p).getByLabel('Channel name').fill('Budget');
    await dialog(p).getByRole('button', {name: 'Include history'}).click();
    await p.waitForURL(/\/channels\/budget/);
    await expect(message(p, 'Earlier: the budget is 10k')).toBeVisible();
    // The new group already had a message, so it stays in the sidebar.
    const shown = await api<{name: string; value: string}[]>(p, 'GET', '/users/me/preferences/group_channel_show');
    expect(shown.some((x) => x.name === fresh.id && x.value === 'false')).toBe(false);
    await member.context.close();

    expect((await api<Channel>(page, 'GET', `/channels/${old.id}`)).type).toBe('P');
    expect((await api(page, 'GET', `/channels/${old.id}/members/${c.id}`)).user_id).toBe(c.id);
});
