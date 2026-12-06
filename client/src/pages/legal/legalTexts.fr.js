// R35 (2026-12-06): the four legal documents, in French. Structure inspired by the client's reference
// (bridgchannel.app/fr/cookies): numbered sections, a table of contents, the date of the last change.
// A block is a paragraph (string), { h3 }, { list }, { table: { head, rows } }, { link: { to, label },
// before, after }, or { identity: 'editor' | 'host' } (the details of legalIdentity.js, only those
// filled). {{brand}}, {{site}} and {{email}} are replaced by the details of legalIdentity.js.
export default {
  common: {
    updated: 'Dernière mise à jour : {{date}}',
    print: 'Imprimer',
    toc: 'Sommaire',
    otherDocs: 'Autres documents',
    fields: {
      companyName: 'Raison sociale',
      legalForm: 'Forme juridique',
      capital: 'Capital social',
      address: 'Siège social',
      rc: 'Registre du commerce',
      nif: 'NIF',
      nis: 'NIS',
      director: 'Directeur de la publication',
      email: 'Contact',
      site: 'Site',
      hostName: 'Hébergeur',
      hostAddress: 'Adresse',
      hostSite: 'Site',
    },
  },
  notice: {
    title: 'Mentions légales',
    subtitle: 'Qui édite et héberge {{brand}}, et les règles d’usage du site.',
    badges: ['Loi n° 18-05 (commerce électronique)', 'Loi n° 18-07 (données personnelles)'],
    sections: [
      { id: 'editeur', title: 'Éditeur du site', blocks: ['Le site {{site}} et l’application {{brand}} sont édités par :', { identity: 'editor' }] },
      { id: 'hebergement', title: 'Hébergement', blocks: ['Le site et les données sont hébergés par :', { identity: 'host' }] },
      {
        id: 'propriete',
        title: 'Propriété intellectuelle',
        blocks: [
          'Les textes, formations, vidéos, illustrations, logos, la marque {{brand}}, les outils de calcul et le code du site sont protégés par le droit d’auteur et le droit des marques (ordonnance n° 03-05 relative aux droits d’auteur et aux droits voisins, ordonnance n° 03-06 relative aux marques).',
          'Toute reproduction, représentation ou diffusion, totale ou partielle, sans autorisation écrite préalable est interdite. Les contenus que vous saisissez (vos comptes, vos budgets, vos documents) restent les vôtres.',
        ],
      },
      {
        id: 'responsabilite',
        title: 'Responsabilité',
        blocks: [
          '{{brand}} est un outil d’éducation et de gestion financière. Les chiffres, simulations et indicateurs sont calculés à partir des données que vous saisissez et des règles affichées avec chaque calcul : ils éclairent une décision, ils ne remplacent pas le conseil d’un professionnel (banquier, expert-comptable, conseiller fiscal ou juridique).',
          'L’éditeur s’efforce de tenir le site exact et disponible, sans pouvoir garantir l’absence d’erreur ou d’interruption.',
        ],
      },
      { id: 'donnees', title: 'Données personnelles', blocks: [{ before: 'Le traitement de vos données est décrit dans la ', link: { to: '/confidentialite', label: 'politique de confidentialité' }, after: '.' }] },
      { id: 'cookies', title: 'Cookies', blocks: [{ before: 'Les cookies utilisés et vos choix sont décrits sur la page ', link: { to: '/cookies', label: 'Paramètres des cookies' }, after: ', où vous pouvez les modifier à tout moment.' }] },
      { id: 'liens', title: 'Liens hypertextes', blocks: ['Le site peut renvoyer vers des sites tiers (organismes publics, banques, partenaires). L’éditeur n’en contrôle pas le contenu et n’en répond pas. Un lien vers {{site}} est libre, à condition de ne pas laisser croire à un partenariat qui n’existe pas.'] },
      { id: 'droit', title: 'Droit applicable et juridiction compétente', blocks: ['Les présentes mentions sont régies par le droit algérien. À défaut d’accord amiable, tout litige relève des juridictions algériennes compétentes.'] },
      { id: 'contact', title: 'Contact', blocks: [{ before: 'Pour toute question : {{email}}, ou le ', link: { to: '/contact', label: 'formulaire de contact' }, after: '.' }] },
    ],
  },
  privacy: {
    title: 'Politique de confidentialité',
    subtitle: 'Quelles données {{brand}} traite, pourquoi, combien de temps, et vos droits.',
    badges: ['Loi n° 18-07 (Algérie)', 'RGPD 2016/679 (résidents de l’UE)'],
    intro: 'Deux cadres s’appliquent : la loi algérienne n° 18-07 du 10 juin 2018 relative à la protection des personnes physiques dans le traitement des données à caractère personnel, et, pour les personnes qui résident dans l’Union européenne (diaspora notamment), le règlement général sur la protection des données (RGPD).',
    sections: [
      { id: 'responsable', title: 'Responsable du traitement', blocks: ['Le responsable du traitement est l’éditeur de {{brand}} :', { identity: 'editor' }] },
      {
        id: 'donnees-collectees',
        title: 'Données collectées',
        blocks: [
          { h3: '2.1 Données que vous nous fournissez' },
          {
            list: [
              'Votre compte : nom, adresse e-mail, mot de passe (jamais conservé en clair : seule une empreinte chiffrée est gardée).',
              'Votre profil : tranche d’âge, pays, devise, type de compte (salarié, indépendant, PME…), langue.',
              'Vos données financières, que vous saisissez vous-même : comptes et soldes, mouvements, budgets, objectifs, dettes, patrimoine, calendrier.',
              'Pour un espace professionnel : organisation, factures, devis, clients, fournisseurs, stock et, si vous l’utilisez, la paie de vos salariés.',
              'Pour un espace partagé : les dépenses et remboursements entre ses membres.',
              'Votre parcours de formation : progression, réponses aux quiz, certificats.',
              'Vos messages : formulaire de contact, questions à l’assistant, demandes sur vos données.',
            ],
          },
          { h3: '2.2 Données collectées automatiquement' },
          {
            list: [
              'Un cookie de session, indispensable pour rester connecté.',
              'Des journaux techniques (adresse IP, date, navigateur) pour la sécurité et la correction des erreurs.',
              'Une mesure d’audience (Google Analytics), seulement si vous l’acceptez.',
            ],
          },
          { h3: '2.3 Ce que nous ne collectons pas' },
          {
            list: [
              'Aucun accès à vos comptes bancaires : les montants sont ceux que vous saisissez.',
              'Aucun numéro de carte : un paiement passe par un prestataire de paiement agréé.',
              'Aucune vente ni location de vos données, aucune publicité ciblée.',
            ],
          },
        ],
      },
      {
        id: 'finalites',
        title: 'Finalités et bases légales',
        blocks: [
          {
            table: {
              head: ['Finalité', 'Base légale'],
              rows: [
                ['Créer et gérer votre compte, vous connecter', 'Exécution du service que vous demandez'],
                ['Calculer vos budgets, synthèses, indicateurs et simulations', 'Exécution du service'],
                ['Formations, quiz et certificats', 'Exécution du service'],
                ['Facturation d’une offre payante', 'Exécution du contrat, obligations légales'],
                ['Sécurité, prévention des abus, journaux techniques', 'Intérêt légitime, obligations légales'],
                ['Newsletter', 'Votre consentement (confirmé par e-mail, retirable à tout moment)'],
                ['Mesure d’audience', 'Votre consentement'],
              ],
            },
          },
        ],
      },
      { id: 'hebergement', title: 'Hébergement et localisation', blocks: ['Les données sont hébergées par :', { identity: 'host' }, 'Les échanges entre votre navigateur et le site sont chiffrés (HTTPS).'] },
      {
        id: 'conservation',
        title: 'Durée de conservation',
        blocks: [
          {
            list: [
              'Données du compte et données saisies : tant que votre compte existe. Elles sont supprimées quand vous supprimez votre compte, sauf ce que la loi oblige à conserver (par exemple les factures émises).',
              'Cookie de session : 7 jours au plus.',
              'Choix sur les cookies : dans votre navigateur, jusqu’à ce que vous le changiez.',
              'Cookies de mesure d’audience (si acceptés) : 2 ans au plus.',
              'Newsletter : jusqu’à votre désinscription.',
            ],
          },
        ],
      },
      {
        id: 'destinataires',
        title: 'Destinataires',
        blocks: [
          {
            list: [
              'Les personnes habilitées de {{brand}}, pour le support et la maintenance, dans la limite de leur besoin.',
              'Les membres d’un espace partagé ou d’une organisation que vous avez rejoint, selon le rôle que vous leur donnez.',
              'Nos prestataires techniques (hébergement, envoi d’e-mails, paiement) et, si vous l’acceptez, Google pour la mesure d’audience.',
              'Les autorités, sur demande légale.',
            ],
          },
        ],
      },
      {
        id: 'droits',
        title: 'Vos droits',
        blocks: [
          'Vous disposez des droits d’information, d’accès, de rectification, d’opposition et d’effacement (loi n° 18-07). Si vous résidez dans l’Union européenne, vous disposez aussi des droits à la limitation et à la portabilité (RGPD).',
          'Vous pouvez retirer à tout moment un consentement donné (newsletter, mesure d’audience), sans effet sur ce qui a été fait avant.',
        ],
      },
      {
        id: 'exercer',
        title: 'Exercer vos droits',
        blocks: [
          { before: 'Faites votre demande depuis la page ', link: { to: '/mes-donnees', label: 'Mes données' }, after: ', ou écrivez à {{email}}. Une réponse vous est apportée dans les délais prévus par la loi.' },
          'Vous pouvez aussi saisir l’Autorité nationale de protection des données à caractère personnel (ANPDP) ou, dans l’Union européenne, l’autorité de protection de votre pays.',
        ],
      },
      {
        id: 'securite',
        title: 'Sécurité',
        blocks: ['Mots de passe chiffrés, connexion sécurisée, droits vérifiés à chaque consultation, espaces cloisonnés : une personne ne voit jamais les données d’une autre, et un membre d’organisation ne voit que ce que son rôle permet.'],
      },
      { id: 'mineurs', title: 'Mineurs', blocks: ['Le parcours d’éducation financière est ouvert aux jeunes. Les fonctions de gestion qui engagent de l’argent réel (patrimoine, dettes, financements) sont réservées aux adultes, selon la tranche d’âge déclarée.'] },
      { id: 'transferts', title: 'Transferts internationaux', blocks: ['La mesure d’audience, si vous l’acceptez, est assurée par Google, qui peut traiter ces données hors d’Algérie. Sans votre accord, rien n’est envoyé.'] },
      { id: 'modifications', title: 'Modifications', blocks: ['Cette politique peut évoluer. La date de dernière mise à jour figure en haut de la page ; un changement important vous est signalé.'] },
      { id: 'contact', title: 'Contact', blocks: ['Pour toute question sur vos données : {{email}}.'] },
    ],
  },
  terms: {
    title: 'Conditions d’utilisation',
    subtitle: 'Les règles d’utilisation de {{brand}}, gratuites comme payantes.',
    badges: ['Loi n° 18-05 (commerce électronique)', 'Loi n° 18-07 (données personnelles)', 'Code civil algérien'],
    sections: [
      { id: 'objet', title: 'Objet', blocks: ['Les présentes conditions encadrent l’utilisation du site {{site}} et de l’application {{brand}} : éducation financière, gestion budgétaire personnelle, gestion commune, espace professionnel (de l’auto-entrepreneur à la PMI), commerce international et diaspora.'] },
      {
        id: 'definitions',
        title: 'Définitions',
        blocks: [
          {
            list: [
              'Utilisateur : toute personne qui utilise le site, avec ou sans compte.',
              'Compte : l’accès personnel créé avec une adresse e-mail et un mot de passe.',
              'Espace : une partie de l’application (gestion budgétaire, gestion commune, professionnel, international).',
              'Offre Premium : les fonctions payantes, décrites avant tout paiement.',
            ],
          },
        ],
      },
      { id: 'acceptation', title: 'Acceptation', blocks: ['Créer un compte ou utiliser le site vaut acceptation des présentes conditions et de la politique de confidentialité. Si vous ne les acceptez pas, n’utilisez pas le service.'] },
      {
        id: 'compte',
        title: 'Accès et compte',
        blocks: [
          'Vous fournissez des informations exactes et gardez votre mot de passe secret : une action faite avec votre compte est réputée faite par vous. Prévenez-nous à {{email}} si vous pensez qu’il a été utilisé par un tiers.',
          'Certaines fonctions sont réservées aux adultes, selon la tranche d’âge déclarée.',
        ],
      },
      {
        id: 'service',
        title: 'Nature du service',
        blocks: [
          'Les calculs, indicateurs, simulations et recommandations sont produits à partir des données que vous saisissez et des règles affichées avec chacun. Ils ont une valeur éducative et indicative : ils ne constituent ni un conseil en investissement, ni un conseil fiscal, comptable ou juridique, ni une offre de crédit.',
          'Les informations réglementaires sont suivies et datées ; vérifiez auprès de l’organisme concerné avant une décision importante.',
        ],
      },
      {
        id: 'offres',
        title: 'Offres gratuites et Premium',
        blocks: [
          'Une partie du service est gratuite. Les fonctions Premium, leur prix, leur durée et leurs conditions de renouvellement sont affichés avant tout paiement.',
          'Le paiement passe par un prestataire de paiement agréé ; {{brand}} ne reçoit pas vos numéros de carte. L’accès Premium est ouvert dès la confirmation du paiement par le prestataire.',
        ],
      },
      {
        id: 'obligations',
        title: 'Vos engagements',
        blocks: [
          {
            list: [
              'Ne pas tenter d’accéder aux données d’une autre personne ni de contourner les contrôles d’accès.',
              'Ne pas publier de contenu illicite, trompeur ou injurieux (forum, messages, documents).',
              'Ne pas utiliser le service pour une activité frauduleuse.',
              'Respecter les droits des membres des espaces partagés et des organisations que vous rejoignez.',
            ],
          },
        ],
      },
      { id: 'propriete', title: 'Propriété intellectuelle', blocks: ['Les contenus et outils de {{brand}} restent sa propriété (voir les mentions légales). Vous gardez la propriété des données que vous saisissez et pouvez en demander une copie.'] },
      { id: 'donnees', title: 'Données personnelles', blocks: [{ before: 'Vos données sont traitées comme le décrit la ', link: { to: '/confidentialite', label: 'politique de confidentialité' }, after: '.' }] },
      {
        id: 'responsabilite',
        title: 'Responsabilité',
        blocks: ['{{brand}} met en œuvre les moyens raisonnables pour fournir un service exact et disponible. Sa responsabilité ne peut être engagée pour une décision prise sur la seule base d’un calcul indicatif, ni pour une erreur venant de données saisies inexactement.'],
      },
      { id: 'disponibilite', title: 'Disponibilité', blocks: ['Le service peut être interrompu pour maintenance ou mise à jour ; une maintenance prévue est annoncée sur le site.'] },
      {
        id: 'resiliation',
        title: 'Suppression du compte et résiliation',
        blocks: [
          'Vous pouvez supprimer votre compte à tout moment depuis vos paramètres ; vos données sont alors supprimées comme le prévoit la politique de confidentialité.',
          'En cas de manquement grave aux présentes conditions, l’accès peut être suspendu après information de l’utilisateur, sauf urgence liée à la sécurité.',
        ],
      },
      { id: 'modifications', title: 'Modifications', blocks: ['Ces conditions peuvent évoluer ; la date de dernière mise à jour figure en haut de la page. Un changement important vous est signalé avant de s’appliquer.'] },
      { id: 'droit', title: 'Droit applicable et juridiction compétente', blocks: ['Les présentes conditions sont régies par le droit algérien. À défaut d’accord amiable, tout litige relève des juridictions algériennes compétentes.'] },
      { id: 'contact', title: 'Contact', blocks: [{ before: '{{email}}, ou le ', link: { to: '/contact', label: 'formulaire de contact' }, after: '.' }] },
    ],
  },
  cookies: {
    title: 'Paramètres des cookies',
    subtitle: 'Les cookies et traceurs utilisés par {{brand}}, et vos choix.',
    badges: ['Loi n° 18-07 (Algérie)', 'RGPD 2016/679 (résidents de l’UE)'],
    intro: 'Vous pouvez accepter ou refuser les cookies qui ne sont pas indispensables. Refuser est aussi simple qu’accepter, et ne change rien à votre accès au site.',
    panel: {
      title: 'Vos choix',
      essential: { title: 'Cookies essentiels', tag: 'Toujours actifs', body: 'Indispensables au fonctionnement : rester connecté, garder votre langue, votre thème et votre choix sur les cookies. Ils ne servent à aucun suivi.' },
      audience: { title: 'Mesure d’audience', tag: 'Consentement requis', body: 'Compter les visites avec Google Analytics pour savoir quelles pages sont utiles. Rien n’est chargé sans votre accord.' },
      marketing: { title: 'Cookies publicitaires', tag: 'Non utilisés', body: '{{brand}} n’utilise aucun cookie publicitaire ni de réseau social.' },
      on: 'Activé',
      off: 'Désactivé',
      acceptAll: 'Tout accepter',
      refuseAll: 'Tout refuser',
      save: 'Enregistrer mes choix',
      saved: 'Vos choix sont enregistrés dans ce navigateur.',
      current: 'Choix actuel : {{state}}.',
      none: 'aucun choix enregistré',
      granted: 'mesure d’audience acceptée',
      denied: 'mesure d’audience refusée',
      inactive: 'La mesure d’audience n’est pas activée sur le site pour le moment : votre choix sera appliqué si elle l’est.',
    },
    sections: [
      {
        id: 'detail',
        title: 'Détail des cookies et traceurs',
        blocks: [
          { h3: 'Essentiels — base légale : nécessaires au service' },
          {
            table: {
              head: ['Nom', 'Finalité', 'Durée'],
              rows: [
                ['session', 'Vous garder connecté (cookie sécurisé, illisible par les scripts)', '7 jours'],
                ['lang', 'Langue choisie (stockage local)', 'Jusqu’à modification'],
                ['theme', 'Thème clair ou sombre (stockage local)', 'Jusqu’à modification'],
                ['fincludia.analytics', 'Votre choix sur la mesure d’audience (stockage local)', 'Jusqu’à modification'],
                ['fincludia.space, fincludia.organisation, fincludia.public…', 'Espace, organisation et vue choisis dans l’application (stockage local)', 'Jusqu’à modification'],
                ['invoice-draft', 'Brouillon de facture en cours (stockage local)', 'Jusqu’à l’envoi'],
              ],
            },
          },
          { h3: 'Mesure d’audience — base légale : votre consentement' },
          {
            table: {
              head: ['Nom', 'Finalité', 'Durée'],
              rows: [
                ['_ga', 'Distinguer les visiteurs (Google Analytics)', '2 ans'],
                ['_ga_<identifiant>', 'Garder l’état de la visite (Google Analytics)', '2 ans'],
              ],
            },
          },
        ],
      },
      { id: 'definition', title: 'Qu’est-ce qu’un cookie ?', blocks: ['Un cookie est un petit fichier déposé dans votre navigateur par un site. Le « stockage local » joue un rôle voisin : il garde une préférence dans votre navigateur, sans être envoyé au serveur.'] },
      { id: 'consentement', title: 'Base légale et consentement', blocks: ['Les cookies essentiels ne demandent pas de consentement : sans eux, le service ne fonctionne pas. La mesure d’audience n’est chargée qu’après votre accord, que vous pouvez retirer ici à tout moment ; ses cookies sont alors effacés.'] },
      { id: 'navigateur', title: 'Depuis votre navigateur', blocks: ['Vous pouvez aussi supprimer ou bloquer les cookies dans les réglages de votre navigateur. Bloquer le cookie de session empêche de rester connecté.'] },
      { id: 'droits', title: 'Vos droits', blocks: [{ before: 'Pour vos droits sur vos données, voir la ', link: { to: '/confidentialite', label: 'politique de confidentialité' }, after: ' ou écrire à {{email}}.' }] },
    ],
  },
};
