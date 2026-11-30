import {expect, test, type Browser, type Page} from '@playwright/test';

import {api, login, newSession, openChannel, TEAM, waitFor} from './helpers';

// The member writes; the admin reads. Each test uses fresh channels so earlier runs don't leak.
async function setup(page: Page, browser: Browser, names: string[]) {
    const me = await login(page, 'admin');
    const team = await api(page, 'GET', `/teams/name/${TEAM}`);
    const member = await newSession(browser, 'member');
    const channels: Record<string, any> = {};
    for (const n of names) {
        const ch = await api(page, 'POST', '/channels', {team_id: team.id, name: `${n}-${Date.now()}`, display_name: `${n} ${Date.now() % 10000}`, type: 'O'});
        await api(member.page, 'POST', `/channels/${ch.id}/members`, {user_id: member.me.id});
        channels[n] = ch;
    }
    await openChannel(page, 'town-square');
    return {me, member, channels};
}

const post = (page: Page, channelId: string, message: string, rootId = '') => api(page, 'POST', '/posts', {channel_id: channelId, message, root_id: rootId});

// The admin's own view of a thread, straight from the server.
async function threadState(page: Page, rootId: string) {
    const team = await api(page, 'GET', `/teams/name/${TEAM}`);
    return api(page, 'GET', `/users/me/teams/${team.id}/threads/${rootId}`);
}

// The panel, opening it if a navigation closed it.
async function ensurePanel(page: Page) {
    const panel = page.locator('.au-panel');
    if (!(await panel.isVisible())) {
        await page.getByRole('button', {name: /All unreads/}).first().click();
    }
    await expect(panel).toBeVisible();
    return panel;
}

async function openActivity(page: Page) {
    const panel = await ensurePanel(page);
    await panel.getByRole('tab', {name: /Activity/}).click();
    return panel;
}

async function openPanel(page: Page) {
    await page.getByRole('button', {name: /All unreads/}).first().click();
    const panel = page.locator('.au-panel');
    await expect(panel).toBeVisible();
    return panel;
}

test.describe('All unreads', () => {
    test('lists unread messages grouped by channel, with mentions first', async ({page, browser}) => {
        const {member, channels} = await setup(page, browser, ['launch', 'random']);
        await post(member.page, channels.random.id, 'Lunch at 12:30?');
        await post(member.page, channels.launch.id, 'Release notes are ready');
        await post(member.page, channels.launch.id, '@admin can you approve the copy?');
        await member.context.close();

        await page.reload();
        await expect(page.locator('#post_textbox')).toBeVisible();
        const panel = await openPanel(page);

        const launch = panel.getByRole('region', {name: `~${channels.launch.display_name}`});
        const random = panel.getByRole('region', {name: `~${channels.random.display_name}`});
        await expect(launch).toContainText('Release notes are ready');
        await expect(launch).toContainText('can you approve the copy?');
        await expect(launch.locator('.au-pill--mention')).toHaveText('@1');
        await expect(random).toContainText('Lunch at 12:30?');

        // The channel with a mention comes first.
        const titles = await panel.locator('.au-group__title').allTextContents();
        expect(titles.indexOf(`~${channels.launch.display_name}`)).toBeLessThan(titles.indexOf(`~${channels.random.display_name}`));
        await expect(panel.locator('.au-summary')).toContainText(/unread messages? in \d+ channels?/);
    });

    test('mark one channel read, then mark all as read', async ({page, browser}) => {
        const {member, channels} = await setup(page, browser, ['alpha', 'beta']);
        await post(member.page, channels.alpha.id, 'alpha news');
        await post(member.page, channels.beta.id, 'beta news');
        await member.context.close();
        await page.reload();
        await expect(page.locator('#post_textbox')).toBeVisible();
        const panel = await openPanel(page);

        const alpha = panel.getByRole('region', {name: `~${channels.alpha.display_name}`});
        await alpha.getByRole('button', {name: 'Mark as read'}).click();
        await expect(alpha).toHaveCount(0);
        await waitFor(async () => {
            const m = await api(page, 'GET', `/channels/${channels.alpha.id}/members/me`);
            const c = await api(page, 'GET', `/channels/${channels.alpha.id}`);
            return m.msg_count >= c.total_msg_count;
        }, 20_000);

        await panel.getByRole('button', {name: 'Mark all as read'}).click();
        await panel.getByRole('alertdialog').getByRole('button', {name: 'Mark as read'}).click();
        await expect(panel.getByRole('region', {name: `~${channels.beta.display_name}`})).toHaveCount(0);
        await expect(panel).toContainText(/caught up|No unread channels/);
    });

    test('a new message shows up while the panel is open, and Open jumps to it', async ({page, browser}) => {
        const {member, channels} = await setup(page, browser, ['live']);
        const panel = await openPanel(page);

        const text = `Fresh update ${Date.now()}`;
        await post(member.page, channels.live.id, text);
        await member.context.close();

        const group = panel.getByRole('region', {name: `~${channels.live.display_name}`});
        await expect(group).toContainText(text, {timeout: 20_000});

        await group.getByRole('button', {name: 'Open'}).click();
        await expect(page.locator('.post-message__text').filter({hasText: text}).first()).toBeVisible();
        await expect(page).toHaveURL(new RegExp(channels.live.name));
        await expect(group).toHaveCount(0, {timeout: 20_000}); // reading the channel clears it
    });

    test('unread thread replies can be read in the panel without marking the thread read', async ({page, browser}) => {
        const {member, channels} = await setup(page, browser, ['talk']);
        const root = await post(page, channels.talk.id, `Plan for the launch ${Date.now()}`); // the admin follows it
        await post(member.page, channels.talk.id, 'First thought on the plan', root.id);
        await post(member.page, channels.talk.id, 'Second thought on the plan', root.id);
        await member.context.close();

        await page.reload();
        await expect(page.locator('#post_textbox')).toBeVisible();
        const panel = await openPanel(page);
        const thread = panel.getByRole('region', {name: `Thread by admin in ~${channels.talk.display_name}`});
        await expect(thread).toContainText(root.message);
        await expect(thread).toContainText('First thought on the plan');
        await expect(thread).toContainText('Second thought on the plan');
        await expect(thread.locator('.au-pill').last()).toHaveText('2 new replies');

        // Seeing the replies here changes nothing on the server.
        await page.waitForTimeout(3000);
        expect((await threadState(page, root.id)).unread_replies).toBe(2);

        await thread.getByRole('button', {name: 'Mark as read'}).click();
        await expect(thread).toHaveCount(0);
        await waitFor(async () => (await threadState(page, root.id)).unread_replies === 0, 20_000);
    });

    test('a new thread reply shows up while the panel is open, and Open goes to the thread', async ({page, browser}) => {
        const {member, channels} = await setup(page, browser, ['chat']);
        const root = await post(page, channels.chat.id, `Question for the team ${Date.now()}`);
        const panel = await openPanel(page);

        const text = `Live reply ${Date.now()}`;
        await post(member.page, channels.chat.id, text, root.id);
        await member.context.close();

        const thread = panel.getByRole('region', {name: `Thread by admin in ~${channels.chat.display_name}`});
        await expect(thread).toContainText(text, {timeout: 20_000});

        await thread.getByRole('button', {name: 'Open'}).click();
        await expect(page).toHaveURL(new RegExp(`/threads/${root.id}`));
        await waitFor(async () => (await threadState(page, root.id)).unread_replies === 0, 20_000); // opening it reads it
    });

    test('threads in direct messages are listed too', async ({page, browser}) => {
        const {me, member} = await setup(page, browser, []);
        const dm = await api(page, 'POST', '/channels/direct', [me.id, member.me.id]);
        const root = await post(page, dm.id, `Private question ${Date.now()}`);
        await post(member.page, dm.id, 'Answer in the DM thread', root.id);
        await member.context.close();

        await page.reload();
        await expect(page.locator('#post_textbox')).toBeVisible();
        const panel = await openPanel(page);
        const thread = panel.getByRole('region', {name: 'Thread by admin in @member'});
        await expect(thread).toContainText('Answer in the DM thread');
        await thread.getByRole('button', {name: 'Mark as read'}).click();
        await expect(thread).toHaveCount(0);
        await waitFor(async () => (await threadState(page, root.id)).unread_replies === 0, 20_000);
    });

    test('Activity keeps a mention after it is opened, until it is marked done', async ({page, browser}) => {
        const {member, channels} = await setup(page, browser, ['review']);
        const text = `@admin please review the deck ${Date.now()}`;
        await post(member.page, channels.review.id, text);
        await member.context.close();

        await page.reload();
        await expect(page.locator('#post_textbox')).toBeVisible();
        let panel = await openPanel(page);
        await expect(panel.getByRole('tab', {name: /Activity/})).toContainText(/\d/, {timeout: 20_000}); // the count
        panel = await openActivity(page);
        const card = panel.getByRole('region', {name: `Mention in ~${channels.review.display_name}`});
        await expect(card).toContainText('please review the deck', {timeout: 20_000});

        // Opening it reads the channel in Mattermost, but the mention stays in Activity.
        await card.getByRole('button', {name: 'Open'}).click();
        await expect(page.locator('.post-message__text').filter({hasText: 'please review the deck'}).first()).toBeVisible();
        panel = await openActivity(page);
        await page.waitForTimeout(3000); // reloads after a change are delayed by 2 s
        await expect(panel.getByRole('region', {name: `Mention in ~${channels.review.display_name}`})).toContainText('please review the deck');

        // Done: gone from "Not done", still listed (and undoable) under "All"; saved for every device.
        await panel.getByRole('region', {name: `Mention in ~${channels.review.display_name}`}).getByRole('button', {name: 'Done'}).click();
        await expect(panel.getByRole('region', {name: `Mention in ~${channels.review.display_name}`})).toHaveCount(0);
        await waitFor(async () => {
            const prefs = await api(page, 'GET', '/users/me/preferences/pp_all_unreads_done');
            return Array.isArray(prefs) && prefs.some((x: any) => x.name.startsWith('m:'));
        }, 20_000);
        await panel.getByRole('button', {name: 'All', exact: true}).click();
        const doneCard = panel.getByRole('region', {name: `Mention in ~${channels.review.display_name}`});
        await doneCard.getByRole('button', {name: 'Undo done'}).click();
        await panel.getByRole('button', {name: /Not done/}).click();
        await expect(panel.getByRole('region', {name: `Mention in ~${channels.review.display_name}`})).toBeVisible();
    });

    test('a followed thread marked done comes back with only the new reply', async ({page, browser}) => {
        const {member, channels} = await setup(page, browser, ['ops']);
        const root = await post(page, channels.ops.id, `Deploy checklist ${Date.now()}`);
        await post(member.page, channels.ops.id, 'Step one is finished', root.id);

        const panel = await openActivity(page);
        const card = panel.getByRole('region', {name: `Thread in ~${channels.ops.display_name}`});
        await expect(card).toContainText('Step one is finished', {timeout: 20_000});
        await card.getByRole('button', {name: 'Done'}).click();
        await expect(card).toHaveCount(0);

        await post(member.page, channels.ops.id, 'Step two is finished', root.id);
        await member.context.close();
        await expect(card).toContainText('Step two is finished', {timeout: 20_000});
        await expect(card).not.toContainText('Step one is finished');
    });

    test('direct messages are in Activity', async ({page, browser}) => {
        const {me, member} = await setup(page, browser, []);
        const dm = await api(page, 'POST', '/channels/direct', [me.id, member.me.id]);
        await post(member.page, dm.id, 'Can you call me back?');
        await member.context.close();

        const panel = await openActivity(page);
        await expect(panel.getByRole('region', {name: 'Message in @member'})).toContainText('Can you call me back?', {timeout: 20_000});
    });
});
