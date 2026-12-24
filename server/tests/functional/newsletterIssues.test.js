import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { outbox } from '../../src/services/mail.service.js';

// SRV-0016, 0038, 0150, 0188 (2026-12-24): an edition of the newsletter is frozen, approved by ANOTHER administrator, then
// sent once to each confirmed subscriber, with their personal unsubscribe link.

let t;
before(async () => {
  t = await boot();
});
beforeEach(async () => {
  await t.reset();
  outbox.length = 0;
});
after(() => t.close());

describe('newsletter editions', () => {
  test('frozen, approved by a second administrator, sent once per confirmed subscriber, resumable, never to an unsubscribed address', async () => {
    const first = await t.admin();
    const second = await t.admin();
    await t.article({ title: 'Bien tenir sa trésorerie', author: first });
    await t.prisma.newsletterSubscriber.createMany({
      data: [
        { email: 'un@example.com', status: 'confirmed', locale: 'fr', confirmedAt: new Date() },
        { email: 'deux@example.com', status: 'confirmed', locale: 'ar', confirmedAt: new Date() },
        { email: 'parti@example.com', status: 'unsubscribed', locale: 'fr', confirmedAt: new Date(), unsubscribedAt: new Date() },
        { email: 'attente@example.com', status: 'pending', locale: 'fr' },
      ],
    });
    const as = (user, method, path, json) => t.request(method, `/admin${path}`, { user, json });

    const made = await as(first, 'POST', '/newsletter/editions', { limit: 5 });
    assert.equal(made.status, 201, JSON.stringify(made.body).slice(0, 300));
    const id = made.body.edition.id;
    assert.match(made.body.edition.empreinte, /^[0-9a-f]{64}$/);

    const early = await as(first, 'POST', `/newsletter/editions/${id}/envoyer`, {});
    assert.equal(early.status, 409, 'not sent before approval');
    assert.equal(early.body.error.details.reason, 'issueNotApproved');
    const self = await as(first, 'POST', `/newsletter/editions/${id}/approuver`, {});
    assert.equal(self.body.error.details.reason, 'secondPersonRequired', 'never approved by the one who prepared it');
    const ok = await as(second, 'POST', `/newsletter/editions/${id}/approuver`, {});
    assert.equal(ok.status, 200);
    assert.equal(ok.body.edition.approuveePar, second.id);

    const sent = await as(first, 'POST', `/newsletter/editions/${id}/envoyer`, {});
    assert.equal(sent.status, 200, JSON.stringify(sent.body).slice(0, 300));
    assert.deepEqual([sent.body.envoyes, sent.body.reste], [2, 0]);
    assert.deepEqual(outbox.map((m) => m.to).sort(), ['deux@example.com', 'un@example.com'], 'confirmed only');
    const mine = outbox.find((m) => m.to === 'un@example.com');
    assert.match(mine.text, /desinscription\?token=/);
    assert.equal(mine.text.includes('{{unsubscribeUrl}}'), false, 'the personal link is filled in');
    assert.match(mine.headers['List-Unsubscribe'], /desinscription/);

    const again = await as(first, 'POST', `/newsletter/editions/${id}/envoyer`, {});
    assert.deepEqual([again.body.envoyes, again.body.reste], [0, 0]);
    assert.equal(outbox.length, 2, 'never twice');
    const list = (await as(first, 'GET', '/newsletter/editions')).body.editions;
    assert.equal(list[0].statut, 'sent');
    assert.equal(list[0].envois.envoyes, 2);
  });
});
