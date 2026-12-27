import { REGULATORY_KEYS } from '../../constants/regulatoryParams.js';
import { confirmRegulatoryParam, createVersion, listRegulatoryParams, listVersions, moveVersion } from '../../services/regulatoryParams.service.js';
import { checkRegulatoryValue } from '../../validation/regulatoryParams.schemas.js';
import { HttpError } from '../../utils/httpError.js';

// P13-05: the regulatory values the client is asked to confirm.
export async function listRegulatory(req, res) {
  res.json(await listRegulatoryParams());
}

// R60-5: the versions of one value and their four steps.
const knownKey = (key) => {
  if (!REGULATORY_KEYS.includes(key)) throw new HttpError(404, 'Unknown parameter');
  return key;
};
export async function getRegulatoryVersions(req, res) {
  res.json(await listVersions(knownKey(req.params.key)));
}
export async function postRegulatoryVersion(req, res) {
  const key = knownKey(req.params.key);
  const value = checkRegulatoryValue(key, req.body.value);
  if (value === null) throw new HttpError(422, 'Invalid value', { reason: 'invalidValue' });
  res.status(201).json({ version: await createVersion(key, { ...req.body, value }, req.user.id) });
}
export async function postRegulatoryVersionStep(req, res) {
  res.json({ version: await moveVersion(knownKey(req.params.key), req.params.id, req.params.step, req.user.id, req.body.comment ?? null) });
}

export async function confirmRegulatory(req, res) {
  const { key } = req.params;
  if (!REGULATORY_KEYS.includes(key)) throw new HttpError(404, 'Unknown parameter');
  const value = checkRegulatoryValue(key, req.body.value);
  if (value === null) throw new HttpError(422, 'Invalid value', { reason: 'invalidValue' });
  const decision = await confirmRegulatoryParam(key, { value, effectiveFrom: req.body.effectiveFrom }, req.user.id);
  res.json({ key, status: 'confirmed', value: decision.value, effectiveFrom: decision.effectiveFrom, confirmedAt: decision.confirmedAt });
}
