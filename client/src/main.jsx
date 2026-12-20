import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Typographies de la charte officielle (P1-13) : Sora pour les titres, Inter
// pour le contenu et les données. Auto-hébergées via npm, jamais depuis un CDN
// tiers : la règle de P1-11 est qu'aucune adresse IP de visiteur ne parte vers
// un tiers pour afficher une police.
//
// IBM Plex Sans Arabic reste chargée, et ce n'est pas un reste : ni Sora ni
// Inter ne couvrent l'alphabet arabe.
import '@fontsource-variable/sora'
import '@fontsource-variable/inter'
import '@fontsource/ibm-plex-sans-arabic/400.css'
import '@fontsource/ibm-plex-sans-arabic/500.css'
import '@fontsource/ibm-plex-sans-arabic/600.css'
import i18n, { loadExtraTexts, loadLanguage } from './i18n/index.js'
import { isApplicationPath } from './i18n/localePath.js'
import './index.css'
import { installMissingFieldMarks } from './lib/missingFields.js'
import './styles/buttonSpacing.css'
// Mode clair « Lagon » d’après les maquettes du client (2026-11-17), après index.css.
import './theme/lagoon.css'
import App from './App.jsx'
import { AuthProvider } from './auth/AuthContext.jsx'
import { ThemeProvider } from './theme/ThemeContext.jsx'
import ConfirmHost from './components/ui/ConfirmDialog.jsx'

// The texts of the visitor's language are downloaded before the first render
// (P12-06): French is in the main bundle, the others are fetched on demand.
// Until then, #root shows the readable version of the page sent by the server.
// 2026-12-12: inside the applications, their extra texts too (i18n/index.js).
// 2026-12-20: the missing fields of every form are flagged (lib/missingFields.js).
installMissingFieldMarks()

loadLanguage(i18n.language)
  .catch(() => 'fr')
  .then((lng) => Promise.all([i18n.changeLanguage(lng), isApplicationPath(window.location.pathname) ? loadExtraTexts(lng).catch(() => null) : null]))
  .finally(() => {
    createRoot(document.getElementById('root')).render(
      <StrictMode>
        <ThemeProvider>
          <AuthProvider>
            <App />
            <ConfirmHost />
          </AuthProvider>
        </ThemeProvider>
      </StrictMode>,
    )
  })
