// Académie FINCLUDIA (2026-12-07): a space of its own for learning, reached directly — every public's parcours,
// the person's own first, with the formations recommended to each public. Reads only what the e-learning writes.
import { ACADEMY_BUSINESS_TRACKS, ACADEMY_PATHS } from '../constants/finAcademy.js';
import { EDUCATION_PROFILES } from '../constants/finEducation.js';
import { isCollectivePublic } from '../constants/finPublics.js';

const PER_TRACK = 6;

export async function academyView(prisma, user) {
  const individual = EDUCATION_PROFILES.filter((p) => p.parcours).map((p) => ({ code: p.code, group: 'particulier', slug: p.parcours.slug }));
  const tracks = [...individual, ...ACADEMY_BUSINESS_TRACKS];

  // The person's publics: their profile (and complementary ones), and the publics of their organisations.
  const memberships = await prisma.finOrganizationMember.findMany({ where: { userId: user.id, status: 'active' }, select: { business: { select: { publicKey: true } } } });
  const secondary = Array.isArray(user.finSecondaryPublics) ? user.finSecondaryPublics : [];
  const mine = new Set([user.finPublic, ...secondary, ...memberships.map((m) => m.business?.publicKey)].filter((code) => code && !isCollectivePublic(code)));

  const formations = await prisma.formation.findMany({
    where: { status: 'published', ownerSpaceId: null },
    select: { id: true, slug: true, title: true, subtitle: true, level: true, educationProfiles: true },
    orderBy: { publishedAt: 'desc' },
  });
  const enrollments = await prisma.enrollment.findMany({ where: { userId: user.id }, select: { formationId: true, completedAt: true } });
  const state = new Map(enrollments.map((e) => [e.formationId, e.completedAt ? 'termine' : 'en_cours']));
  const card = (f) => ({ slug: f.slug, title: f.title, subtitle: f.subtitle, level: f.level, etat: state.get(f.id) ?? null });

  // 2026-12-09: a parcours is the ordered list of the referential's thematic formations for its public
  // (ACADEMY_PATHS); a formation written by the client at the parcours' own address comes first. The button
  // opens the first formation not finished yet.
  const bySlug = new Map(formations.map((f) => [f.slug, f]));
  const views = tracks.map((track) => {
    const path = ACADEMY_PATHS[track.code] ?? { niveau: null, formations: [] };
    const steps = [track.slug, ...path.formations].map((slug) => bySlug.get(slug)).filter(Boolean).map(card);
    const inSteps = new Set(steps.map((f) => f.slug));
    const recommended = formations.filter((f) => !inSteps.has(f.slug) && (f.educationProfiles ?? []).includes(track.code)).slice(0, PER_TRACK);
    const next = steps.find((f) => f.etat !== 'termine') ?? steps[0] ?? null;
    const etat = steps.length === 0 ? null : steps.every((f) => f.etat === 'termine') ? 'termine' : steps.some((f) => f.etat) ? 'en_cours' : null;
    return {
      code: track.code,
      groupe: track.group,
      niveau: path.niveau,
      pourVous: mine.has(track.code),
      statut: steps.length > 0 ? 'publie' : 'en_preparation',
      parcours: next ? { ...next, etat } : null,
      etapes: steps,
      formations: recommended.map(card),
    };
  });
  const inSomePath = new Set(views.flatMap((v) => v.etapes.map((f) => f.slug)));
  return {
    mesParcours: views.filter((v) => v.pourVous).map((v) => v.code),
    parcours: [...views.filter((v) => v.pourVous), ...views.filter((v) => !v.pourVous)],
    // Formations for every public: the open library, without those already in a parcours.
    pourTous: formations.filter((f) => (f.educationProfiles ?? []).length === 0 && !inSomePath.has(f.slug)).slice(0, 12).map(card),
    totalFormations: formations.length,
  };
}
