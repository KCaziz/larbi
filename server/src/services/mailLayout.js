import { env } from '../config/env.js';

/**
 * 27/12 (the user: « met du design dans nos mails, une entête FINCLUDIA, une signature »): every e-mail goes out
 * with an HTML version built from its plain text — a FINCLUDIA header with the mark, the message in a card, a
 * signature and a footer. The plain text stays the reference (it is also sent, and the tests read it).
 * Inline styles and tables only: that is what mail programs render.
 */

const SIGN = {
  fr: { team: 'L’équipe FINCLUDIA', tagline: 'Votre plateforme de gestion financière', auto: 'Ce message vous est envoyé automatiquement par FINCLUDIA.', contact: 'Une question ? Écrivez-nous à' },
  en: { team: 'The FINCLUDIA team', tagline: 'Your financial management platform', auto: 'This message was sent to you automatically by FINCLUDIA.', contact: 'A question? Write to us at' },
  ar: { team: 'فريق FINCLUDIA', tagline: 'منصتك للتسيير المالي', auto: 'أُرسلت إليك هذه الرسالة تلقائيا من طرف FINCLUDIA.', contact: 'لديك سؤال؟ راسلنا على' },
};
const CONTACT = 'contact@fincludia.com';

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// A URL alone on its line becomes a button; a URL inside a sentence becomes a link.
const URL_RE = /(https?:\/\/[^\s<>"']+)/g;
function lineHtml(line) {
  const trimmed = line.trim();
  if (/^https?:\/\/\S+$/.test(trimmed)) {
    const url = escapeHtml(trimmed);
    return `<a href="${url}" style="display:inline-block;margin:6px 0;padding:11px 20px;border-radius:8px;background:#055686;color:#ffffff;font-weight:600;text-decoration:none;">${url.length > 60 ? `${url.slice(0, 57)}…` : url}</a>`;
  }
  return escapeHtml(line).replace(URL_RE, (url) => `<a href="${url}" style="color:#055686;text-decoration:underline;">${url}</a>`);
}

function bodyHtml(text) {
  return String(text ?? '')
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p style="margin:0 0 14px;line-height:1.6;">${block.split('\n').map(lineHtml).join('<br>')}</p>`)
    .join('');
}

export function mailHtml({ subject, text, lang = 'fr' }) {
  const l = SIGN[lang] ? lang : 'fr';
  const s = SIGN[l];
  const dir = l === 'ar' ? 'rtl' : 'ltr';
  const align = l === 'ar' ? 'right' : 'left';
  const site = env.publicUrl;
  const logo = `${site}/apple-touch-icon.png`;
  return `<!DOCTYPE html>
<html lang="${l}" dir="${dir}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject ?? 'FINCLUDIA')}</title></head>
<body style="margin:0;padding:0;background:#f2f7fa;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f7fa;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;font-family:Arial,Helvetica,sans-serif;color:#41586d;font-size:15px;text-align:${align};" dir="${dir}">
<tr><td style="padding:20px 24px;border-radius:12px 12px 0 0;background:#055686;background-image:linear-gradient(135deg,#055686 0%,#10a9b6 55%,#4fe5d3 100%);">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle;"><img src="${logo}" width="40" height="40" alt="" style="display:block;border-radius:10px;border:0;"></td>
<td style="vertical-align:middle;padding:0 12px;"><span style="font-size:22px;font-weight:700;letter-spacing:1px;color:#ffffff;">FINCLUDIA</span><br><span style="font-size:12px;color:#e6fbf8;">${escapeHtml(s.tagline)}</span></td>
</tr></table>
</td></tr>
<tr><td style="padding:28px 24px 8px;background:#ffffff;border-left:1px solid #d5e3ea;border-right:1px solid #d5e3ea;">
${subject ? `<h1 style="margin:0 0 18px;font-size:19px;line-height:1.35;color:#102a43;">${escapeHtml(subject)}</h1>` : ''}
${bodyHtml(text)}
</td></tr>
<tr><td style="padding:8px 24px 24px;background:#ffffff;border-left:1px solid #d5e3ea;border-right:1px solid #d5e3ea;border-bottom:1px solid #d5e3ea;border-radius:0 0 12px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding-top:16px;border-top:1px solid #e3edf2;">
<p style="margin:0;font-weight:700;color:#102a43;">${escapeHtml(s.team)}</p>
<p style="margin:2px 0 0;font-size:13px;"><a href="${escapeHtml(site)}" style="color:#055686;text-decoration:none;">${escapeHtml(site.replace(/^https?:\/\//, ''))}</a></p>
</td></tr></table>
</td></tr>
<tr><td style="padding:16px 24px;font-size:12px;line-height:1.5;color:#6b7f90;text-align:center;">
${escapeHtml(s.auto)}<br>${escapeHtml(s.contact)} <a href="mailto:${CONTACT}" style="color:#055686;">${CONTACT}</a>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}
