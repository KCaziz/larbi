import { prisma } from '../../config/prisma.js';
import { articleReadiness, formationReadiness } from '../../services/readiness.service.js';
import { listSources } from '../../services/finRegWatch.service.js';

// Numbers and shortcuts for the administration home page (P3-11): what exists, what is
// waiting for a review, and what still misses something before it can be published.

const missing = (readiness) => readiness.items.filter((i) => !i.ok).map((i) => i.key);
const countBy = (groups, key = 'status') => Object.fromEntries(groups.map((g) => [g[key], g._count._all]));

export async function getDashboard(req, res) {
  const [formationGroups, articleGroups, enrollments, completed, subscribers, formations, articles] = await Promise.all([
    prisma.formation.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.article.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.enrollment.count(),
    prisma.enrollment.count({ where: { status: 'completed' } }),
    prisma.newsletterSubscriber.count({ where: { status: 'confirmed' } }),
    prisma.formation.findMany({
      orderBy: { updatedAt: 'desc' },
      take: 6,
      include: { courses: { include: { media: { select: { id: true } } } }, _count: { select: { enrollments: true } } },
    }),
    prisma.article.findMany({ orderBy: { updatedAt: 'desc' }, take: 6 }),
  ]);
  // R25 (2026-12-02): the regulatory watch has no scheduled task on the host,
  // so its reminders are read here, each time the administration opens: the
  // sources due for a check, the rules waiting for a validation or a publication.
  const [sources, toValidate, toPublish] = await Promise.all([
    listSources(prisma),
    prisma.finRegRule.count({ where: { status: 'submitted' } }),
    prisma.finRegRule.count({ where: { status: 'approved' } }),
  ]);

  res.json({
    formations: { byStatus: { draft: 0, in_review: 0, published: 0, archived: 0, ...countBy(formationGroups) } },
    articles: { byStatus: { draft: 0, published: 0, ...countBy(articleGroups) } },
    learning: { enrollments, completed },
    newsletter: { confirmed: subscribers },
    veille: { staleSources: sources.filter((s) => s.active && s.stale).length, toValidate, toPublish },
    dataRequests: { open: await prisma.dataRequest.count({ where: { status: { in: ['received', 'in_progress'] } } }) },
    // 2026-12-08 (audit of the administration): the forum's moderation queue was told nowhere.
    forum: {
      held: (await prisma.forumThread.count({ where: { status: 'held' } })) + (await prisma.forumPost.count({ where: { status: 'held' } })),
      reports: await prisma.forumReport.count({ where: { status: 'open' } }),
    },
    recentFormations: formations.map((f) => ({
      id: f.id,
      title: f.title,
      status: f.status,
      enrollmentCount: f._count.enrollments,
      missing: missing(formationReadiness(f)),
      updatedAt: f.updatedAt,
    })),
    recentArticles: articles.map((a) => ({
      id: a.id,
      title: a.title,
      status: a.status,
      missing: missing(articleReadiness(a)),
      updatedAt: a.updatedAt,
    })),
  });
}
