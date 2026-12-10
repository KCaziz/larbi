// R42-04 (2026-12-10): the « Démarches » of the auto-entrepreneur (01_FINCLUDIA_Auto_Entrepreneurs, ECR-0036 to
// ECR-0038 and ECR-0201). FINCLUDIA does not register anyone (« FINCLUDIA n'effectue pas l'inscription publique »):
// the steps below are a checklist that the person validates by hand, with the date. No official condition, list
// or delay is written here: the official list of activities is not loaded yet, so an activity stays « déclarée »
// as written on the card, never « confirmée ».
export const AE_STEPS = ['activite', 'pieces', 'depot', 'carte', 'casnos', 'compte'];
export const AE_RESIDENCES = ['resident', 'non_resident'];
// ECR-0038 « Expiration future proche : rappel » — the card is flagged from this many days before it ends.
export const AE_CARD_WARNING_DAYS = 60;
