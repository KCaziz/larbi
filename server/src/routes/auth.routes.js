import { Router } from 'express';
import { changePassword, forgotPassword, login, logout, me, postMfaDisable, postMfaEnable, postMfaSetup, postResetPassword, postSpace, putIdentity, register, updateMe } from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { authLimiter, newsletterLimiter, newsletterLinkLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { changePasswordSchema, forgotPasswordSchema, loginSchema, mfaCodeSchema, mfaDisableSchema, resetPasswordSchema, openSpaceSchema, registerSchema, updateMeSchema, identitySchema } from '../validation/auth.schemas.js';
import { emptyBodySchema } from '../validation/finNotification.schemas.js';

const router = Router();

router.post('/register', authLimiter, validateBody(registerSchema), register);
router.post('/login', authLimiter, validateBody(loginSchema), login);
// R36: « mot de passe oublié » — mails an address chosen by the caller, so limited like the newsletter.
router.post('/mot-de-passe-oublie', newsletterLimiter, validateBody(forgotPasswordSchema), forgotPassword);
router.post('/reinitialiser', newsletterLinkLimiter, validateBody(resetPasswordSchema), postResetPassword);
// Déconnexion : aucune donnée attendue. Le schéma vide refuse un corps
// inattendu au lieu de l'ignorer — voir l'audit P5-02.
router.post('/logout', validateBody(emptyBodySchema), logout);
router.get('/me', requireAuth, me);
router.patch('/me', requireAuth, validateBody(updateMeSchema), updateMe);
// 2026-12-12: an account made before completes its identity (names, professional identity).
router.put('/me/identite', requireAuth, validateBody(identitySchema), putIdentity);
router.post('/espaces', requireAuth, validateBody(openSpaceSchema), postSpace);
router.post('/password', requireAuth, authLimiter, validateBody(changePasswordSchema), changePassword);
// complement 3: two-factor sign-in.
router.post('/mfa/preparer', requireAuth, validateBody(emptyBodySchema), postMfaSetup);
router.post('/mfa/activer', requireAuth, authLimiter, validateBody(mfaCodeSchema), postMfaEnable);
router.post('/mfa/desactiver', requireAuth, authLimiter, validateBody(mfaDisableSchema), postMfaDisable);

export default router;
