import { Scale } from 'lucide-react';
import LegalDocument from './LegalDocument.jsx';

// R35 (2026-12-06): the full legal notice (publisher, host, intellectual property, liability…).
export default function LegalNoticePage() {
  return <LegalDocument docKey="notice" icon={Scale} seoId="legal" />;
}
