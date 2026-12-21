// SRV-0016 / 0038 / 0113 / 0150: the history of consents. A line is added each time a person asks,
// gives or withdraws a consent; nothing is overwritten, so the proof of a consent survives a later
// unsubscription and a new request.
export const CONSENT_CHANNELS = ['newsletter', 'regwatch'];
export const CONSENT_KINDS = ['requested', 'given', 'withdrawn'];

export async function recordConsent(db, channel, subjectId, kind, locale = null) {
  return db.consentEvent.create({ data: { channel, subjectId, kind, locale } });
}

export async function consentHistory(db, channel, subjectId) {
  return db.consentEvent.findMany({ where: { channel, subjectId }, orderBy: { createdAt: 'asc' }, select: { kind: true, locale: true, createdAt: true } });
}

// The person is erased: so is the history of their consents.
export async function eraseConsents(db, channel, subjectId) {
  await db.consentEvent.deleteMany({ where: { channel, subjectId } });
}
