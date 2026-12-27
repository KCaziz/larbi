// The educational layer of a person (P8-17): their profile, their parcours,
// what to learn next. Everything here only READS what the e-learning already
// writes (Enrollment, CourseProgress, Certification) — no table of its own.
import { recommendCourses } from '../utils/courseRecommendation.js';
import { EDUCATION_PROFILES, EDUCATION_SOURCE, educationProfileByCode } from '../constants/finEducation.js';
import { EDUCATION_PROFILE_CODES, finPublicByCode, isCollectivePublic } from '../constants/finPublics.js';
import { listMissionsFor } from './finMission.service.js';

// How many formations the « recommandées » list shows.
const RECOMMENDED_MAX = 12;

const withLabel = (profile) => ({ ...profile, label: finPublicByCode(profile.code)?.label ?? profile.code });

/** Where a person stands in one formation: done courses over its courses, and its certificate. */
async function standing(prisma, userId, formationId) {
  const enrollment = await prisma.enrollment.findFirst({
    where: { userId, formationId },
    select: { id: true, completedAt: true, certification: { select: { certificateNumber: true, issuedAt: true, revokedAt: true } } },
  });
  const total = await prisma.course.count({ where: { formationId } });
  if (!enrollment) return { inscrit: false, termine: false, cours: { faits: 0, total }, certificat: null };
  const done = await prisma.courseProgress.count({ where: { enrollmentId: enrollment.id, status: 'completed' } });
  const certificate = enrollment.certification && !enrollment.certification.revokedAt ? enrollment.certification : null;
  return {
    inscrit: true,
    termine: Boolean(enrollment.completedAt),
    cours: { faits: done, total },
    certificat: certificate ? { numero: certificate.certificateNumber, delivreLe: certificate.issuedAt } : null,
  };
}

export async function educationView(prisma, user) {
  // A profile of the former collective publics, or none yet: the person
  // chooses one of the six (P8-17); until then, the complete library.
  const mustChoose = !user.finPublic || isCollectivePublic(user.finPublic);
  const profile = mustChoose ? educationProfileByCode('AUT') : (educationProfileByCode(user.finPublic) ?? educationProfileByCode('AUT'));

  let parcours = null;
  if (profile.parcours) {
    const formation = await prisma.formation.findFirst({
      where: { slug: profile.parcours.slug, status: 'published' },
      select: { id: true, slug: true, title: true, certificationTitle: true },
    });
    parcours = {
      ...profile.parcours,
      certificat: profile.certificate,
      // Being written by the client (his answer E): said, not hidden.
      formation: formation ? { slug: formation.slug, title: formation.title, ...(await standing(prisma, user.id, formation.id)) } : null,
      statut: formation ? 'publie' : 'en_preparation',
    };
  }

  const formations = await prisma.formation.findMany({
    where: { status: 'published', ownerSpaceId: null },
    select: { id: true, slug: true, title: true, subtitle: true, level: true, educationProfiles: true },
    orderBy: { publishedAt: 'desc' },
  });
  // Recommended to this profile first, then to everyone; « autre / libre »
  // is offered the complete library.
  const forProfile = (row) => (row.educationProfiles ?? []).includes(profile.code);
  const forEveryone = (row) => (row.educationProfiles ?? []).length === 0;
  const ordered = profile.code === 'AUT' ? formations : [...formations.filter(forProfile), ...formations.filter((row) => !forProfile(row) && forEveryone(row))];
  // CAL-0678: the same person and the same catalogue always give the same list — the profile's own first, then by level; a
  // formation of a higher level waits for one finished at the level below.
  const standings = [];
  for (const row of ordered.filter((item) => item.slug !== parcours?.formation?.slug)) {
    standings.push({ row, ...(await standing(prisma, user.id, row.id)) });
  }
  const { recommended: open, locked } = recommendCourses(standings.map((s) => ({ slug: s.row.slug, title: s.row.title, level: s.row.level, forProfile: forProfile(s.row), termine: s.termine, _s: s })));
  const recommended = open.slice(0, RECOMMENDED_MAX).map((f) => ({ slug: f._s.row.slug, title: f._s.row.title, subtitle: f._s.row.subtitle, level: f._s.row.level, pourVous: f.forProfile, inscrit: f._s.inscrit, termine: f._s.termine, cours: f._s.cours, certificat: f._s.certificat }));

  const missionsCount = (await listMissionsFor(prisma, user)).length;

  return {
    profil: withLabel(profile),
    aChoisir: mustChoose,
    profils: EDUCATION_PROFILES.filter((row) => EDUCATION_PROFILE_CODES.includes(row.code)).map(withLabel),
    parcours,
    recommandees: recommended,
    // The ones that open after a formation of the level below is finished.
    aDebloquer: locked.slice(0, RECOMMENDED_MAX),
    // Missions (P2-10, taken up again): their scenarios are the client's to
    // write (answer E) and an administrator enters them. Until one is published
    // for this profile, the screen says they are being prepared.
    missions: missionsCount > 0 ? { statut: 'publiees', total: missionsCount, source: 'client' } : { statut: 'en_preparation', source: 'client' },
    source: EDUCATION_SOURCE,
  };
}
