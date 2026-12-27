import '../helpers/setup-env.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mailHtml } from '../../src/services/mailLayout.js';
import { outbox, sendMail } from '../../src/services/mail.service.js';

// 27/12: every e-mail carries a designed HTML version built from its text.
test('the HTML version has the FINCLUDIA header, the escaped text, a button for a lone link and a signature', () => {
  const html = mailHtml({ subject: 'Objet <test>', text: 'Bonjour <b>Amel</b>,\n\nOuvrez ce lien :\nhttps://exemple.dz/a?b=1&c=2\n\nMerci', lang: 'fr' });
  assert.match(html, /FINCLUDIA/);
  assert.match(html, /Objet &lt;test&gt;/);
  assert.match(html, /Bonjour &lt;b&gt;Amel&lt;\/b&gt;/);
  assert.match(html, /<a href="https:\/\/exemple\.dz\/a\?b=1&amp;c=2" style="display:inline-block/);
  assert.match(html, /L’équipe FINCLUDIA/);
  assert.match(html, /contact@fincludia\.com/);
});

test('Arabic reads right to left; an unknown language falls back to French', () => {
  assert.match(mailHtml({ subject: 's', text: 't', lang: 'ar' }), /dir="rtl"/);
  assert.match(mailHtml({ subject: 's', text: 't', lang: 'xx' }), /lang="fr"/);
});

test('sendMail keeps the plain text and adds the HTML version', async () => {
  await sendMail({ to: 'a@example.com', subject: 'Sujet', text: 'Texte simple' });
  const last = outbox.at(-1);
  assert.equal(last.text, 'Texte simple');
  assert.match(last.html, /Texte simple/);
});
