import { FileText } from 'lucide-react';
import LegalDocument from './LegalDocument.jsx';

// R35 (2026-12-06): the terms of use.
export default function TermsPage() {
  return <LegalDocument docKey="terms" icon={FileText} seoId="terms" />;
}
