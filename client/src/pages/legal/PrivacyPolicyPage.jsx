import { ShieldCheck } from 'lucide-react';
import LegalDocument from './LegalDocument.jsx';

// R35 (2026-12-06): the full privacy policy (loi n° 18-07, RGPD for EU residents).
export default function PrivacyPolicyPage() {
  return <LegalDocument docKey="privacy" icon={ShieldCheck} seoId="privacy" />;
}
