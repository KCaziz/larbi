// R35 (2026-12-06): the four legal documents, in English (same structure as legalTexts.fr.js).
export default {
  common: {
    updated: 'Last updated: {{date}}',
    print: 'Print',
    toc: 'Contents',
    otherDocs: 'Other documents',
    fields: {
      companyName: 'Company name',
      legalForm: 'Legal form',
      capital: 'Share capital',
      address: 'Registered office',
      rc: 'Trade register',
      nif: 'Tax ID (NIF)',
      nis: 'Statistical ID (NIS)',
      director: 'Director of publication',
      email: 'Contact',
      site: 'Website',
      hostName: 'Host',
      hostAddress: 'Address',
      hostSite: 'Website',
    },
  },
  notice: {
    title: 'Legal notice',
    subtitle: 'Who publishes and hosts {{brand}}, and the rules for using the site.',
    badges: ['Law No. 18-05 (e-commerce)', 'Law No. 18-07 (personal data)'],
    sections: [
      { id: 'editeur', title: 'Publisher', blocks: ['The website {{site}} and the {{brand}} application are published by:', { identity: 'editor' }] },
      { id: 'hebergement', title: 'Hosting', blocks: ['The site and its data are hosted by:', { identity: 'host' }] },
      {
        id: 'propriete',
        title: 'Intellectual property',
        blocks: [
          'Texts, courses, videos, illustrations, logos, the {{brand}} brand, the calculation tools and the site’s code are protected by copyright and trademark law (Ordinance No. 03-05 on copyright and related rights, Ordinance No. 03-06 on trademarks).',
          'Any reproduction, representation or distribution, in whole or in part, without prior written permission is prohibited. The content you enter (your accounts, budgets, documents) remains yours.',
        ],
      },
      {
        id: 'responsabilite',
        title: 'Liability',
        blocks: [
          '{{brand}} is a financial education and management tool. Figures, simulations and indicators are calculated from the data you enter and the rules shown with each calculation: they inform a decision, they do not replace the advice of a professional (banker, accountant, tax or legal adviser).',
          'The publisher strives to keep the site accurate and available, without being able to guarantee the absence of errors or interruptions.',
        ],
      },
      { id: 'donnees', title: 'Personal data', blocks: [{ before: 'How your data is processed is described in the ', link: { to: '/confidentialite', label: 'privacy policy' }, after: '.' }] },
      { id: 'cookies', title: 'Cookies', blocks: [{ before: 'The cookies used and your choices are described on the ', link: { to: '/cookies', label: 'Cookie settings' }, after: ' page, where you can change them at any time.' }] },
      { id: 'liens', title: 'Hyperlinks', blocks: ['The site may link to third-party sites (public bodies, banks, partners). The publisher does not control their content and is not responsible for it. Linking to {{site}} is free, provided it does not suggest a partnership that does not exist.'] },
      { id: 'droit', title: 'Governing law and jurisdiction', blocks: ['This notice is governed by Algerian law. Failing an amicable settlement, any dispute falls under the competent Algerian courts.'] },
      { id: 'contact', title: 'Contact', blocks: [{ before: 'For any question: {{email}}, or the ', link: { to: '/contact', label: 'contact form' }, after: '.' }] },
    ],
  },
  privacy: {
    title: 'Privacy policy',
    subtitle: 'What data {{brand}} processes, why, for how long, and your rights.',
    badges: ['Law No. 18-07 (Algeria)', 'GDPR 2016/679 (EU residents)'],
    intro: 'Two frameworks apply: Algerian Law No. 18-07 of 10 June 2018 on the protection of natural persons in the processing of personal data and, for people living in the European Union (the diaspora in particular), the General Data Protection Regulation (GDPR).',
    sections: [
      { id: 'responsable', title: 'Data controller', blocks: ['The data controller is the publisher of {{brand}}:', { identity: 'editor' }] },
      {
        id: 'donnees-collectees',
        title: 'Data collected',
        blocks: [
          { h3: '2.1 Data you give us' },
          {
            list: [
              'Your account: name, e-mail address, password (never stored in clear: only an encrypted fingerprint is kept).',
              'Your profile: age bracket, country, currency, account type (employee, self-employed, SME…), language.',
              'Your financial data, entered by you: accounts and balances, movements, budgets, goals, debts, assets, calendar.',
              'For a business space: organisation, invoices, quotes, customers, suppliers, stock and, if you use it, your employees’ payroll.',
              'For a shared space: expenses and repayments between its members.',
              'Your learning path: progress, quiz answers, certificates.',
              'Your messages: contact form, questions to the assistant, requests about your data.',
            ],
          },
          { h3: '2.2 Data collected automatically' },
          {
            list: [
              'A session cookie, needed to stay signed in.',
              'Technical logs (IP address, date, browser) for security and fixing errors.',
              'Audience measurement (Google Analytics), only if you accept it.',
            ],
          },
          { h3: '2.3 What we do not collect' },
          {
            list: [
              'No access to your bank accounts: amounts are the ones you enter.',
              'No card numbers: a payment goes through an approved payment provider.',
              'No sale or rental of your data, no targeted advertising.',
            ],
          },
        ],
      },
      {
        id: 'finalites',
        title: 'Purposes and legal bases',
        blocks: [
          {
            table: {
              head: ['Purpose', 'Legal basis'],
              rows: [
                ['Create and manage your account, sign you in', 'Performance of the service you request'],
                ['Calculate your budgets, summaries, indicators and simulations', 'Performance of the service'],
                ['Courses, quizzes and certificates', 'Performance of the service'],
                ['Billing of a paid offer', 'Performance of the contract, legal obligations'],
                ['Security, abuse prevention, technical logs', 'Legitimate interest, legal obligations'],
                ['Newsletter', 'Your consent (confirmed by e-mail, withdrawable at any time)'],
                ['Audience measurement', 'Your consent'],
              ],
            },
          },
        ],
      },
      { id: 'hebergement', title: 'Hosting and location', blocks: ['The data is hosted by:', { identity: 'host' }, 'Exchanges between your browser and the site are encrypted (HTTPS).'] },
      {
        id: 'conservation',
        title: 'Retention',
        blocks: [
          {
            list: [
              'Account data and data you enter: as long as your account exists. They are deleted when you delete your account, except what the law requires to keep (for instance issued invoices).',
              'Session cookie: 7 days at most.',
              'Cookie choice: in your browser, until you change it.',
              'Audience measurement cookies (if accepted): 2 years at most.',
              'Newsletter: until you unsubscribe.',
            ],
          },
        ],
      },
      {
        id: 'destinataires',
        title: 'Recipients',
        blocks: [
          {
            list: [
              'Authorised {{brand}} staff, for support and maintenance, only as far as needed.',
              'Members of a shared space or organisation you joined, according to the role you give them.',
              'Our technical providers (hosting, e-mail delivery, payment) and, if you accept it, Google for audience measurement.',
              'Authorities, upon lawful request.',
            ],
          },
        ],
      },
      {
        id: 'droits',
        title: 'Your rights',
        blocks: [
          'You have the rights of information, access, rectification, objection and erasure (Law No. 18-07). If you live in the European Union, you also have the rights to restriction and portability (GDPR).',
          'You can withdraw a consent at any time (newsletter, audience measurement), without affecting what was done before.',
        ],
      },
      {
        id: 'exercer',
        title: 'Exercising your rights',
        blocks: [
          { before: 'Make your request from the ', link: { to: '/mes-donnees', label: 'My data' }, after: ' page, or write to {{email}}. You will receive an answer within the time limits set by law.' },
          'You may also refer the matter to the Algerian National Authority for the Protection of Personal Data (ANPDP) or, in the European Union, to your country’s data protection authority.',
        ],
      },
      { id: 'securite', title: 'Security', blocks: ['Encrypted passwords, secure connection, rights checked on every access, separated spaces: nobody ever sees another person’s data, and an organisation member only sees what their role allows.'] },
      { id: 'mineurs', title: 'Minors', blocks: ['The financial education path is open to young people. Management features involving real money (assets, debts, financing) are reserved for adults, according to the declared age bracket.'] },
      { id: 'transferts', title: 'International transfers', blocks: ['Audience measurement, if you accept it, is provided by Google, which may process this data outside Algeria. Without your consent, nothing is sent.'] },
      { id: 'modifications', title: 'Changes', blocks: ['This policy may change. The date of the last update is shown at the top of the page; an important change is announced to you.'] },
      { id: 'contact', title: 'Contact', blocks: ['For any question about your data: {{email}}.'] },
    ],
  },
  terms: {
    title: 'Terms of use',
    subtitle: 'The rules for using {{brand}}, free or paid.',
    badges: ['Law No. 18-05 (e-commerce)', 'Law No. 18-07 (personal data)', 'Algerian Civil Code'],
    sections: [
      { id: 'objet', title: 'Purpose', blocks: ['These terms govern the use of the website {{site}} and the {{brand}} application: financial education, personal budgeting, shared management, business space (from the self-employed to the SMI), international trade and diaspora.'] },
      {
        id: 'definitions',
        title: 'Definitions',
        blocks: [
          {
            list: [
              'User: any person who uses the site, with or without an account.',
              'Account: the personal access created with an e-mail address and a password.',
              'Space: a part of the application (budgeting, shared management, business, international).',
              'Premium offer: the paid features, described before any payment.',
            ],
          },
        ],
      },
      { id: 'acceptation', title: 'Acceptance', blocks: ['Creating an account or using the site means accepting these terms and the privacy policy. If you do not accept them, do not use the service.'] },
      {
        id: 'compte',
        title: 'Access and account',
        blocks: [
          'You provide accurate information and keep your password secret: an action taken with your account is deemed taken by you. Tell us at {{email}} if you think it was used by someone else.',
          'Some features are reserved for adults, according to the declared age bracket.',
        ],
      },
      {
        id: 'service',
        title: 'Nature of the service',
        blocks: [
          'Calculations, indicators, simulations and recommendations are produced from the data you enter and the rules shown with each. They are educational and indicative: they are neither investment advice, nor tax, accounting or legal advice, nor a credit offer.',
          'Regulatory information is monitored and dated; check with the body concerned before an important decision.',
        ],
      },
      {
        id: 'offres',
        title: 'Free and Premium offers',
        blocks: [
          'Part of the service is free. Premium features, their price, duration and renewal terms are shown before any payment.',
          'Payment goes through an approved payment provider; {{brand}} does not receive your card numbers. Premium access opens as soon as the provider confirms the payment.',
        ],
      },
      {
        id: 'obligations',
        title: 'Your commitments',
        blocks: [
          {
            list: [
              'Do not try to access another person’s data or to bypass access controls.',
              'Do not publish unlawful, misleading or abusive content (forum, messages, documents).',
              'Do not use the service for fraudulent activity.',
              'Respect the rights of the members of the shared spaces and organisations you join.',
            ],
          },
        ],
      },
      { id: 'propriete', title: 'Intellectual property', blocks: ['The content and tools of {{brand}} remain its property (see the legal notice). You keep ownership of the data you enter and may request a copy of it.'] },
      { id: 'donnees', title: 'Personal data', blocks: [{ before: 'Your data is processed as described in the ', link: { to: '/confidentialite', label: 'privacy policy' }, after: '.' }] },
      { id: 'responsabilite', title: 'Liability', blocks: ['{{brand}} uses reasonable means to provide an accurate and available service. It cannot be held liable for a decision taken solely on the basis of an indicative calculation, nor for an error coming from inaccurately entered data.'] },
      { id: 'disponibilite', title: 'Availability', blocks: ['The service may be interrupted for maintenance or updates; planned maintenance is announced on the site.'] },
      {
        id: 'resiliation',
        title: 'Account deletion and termination',
        blocks: [
          'You can delete your account at any time from your settings; your data is then deleted as set out in the privacy policy.',
          'In case of serious breach of these terms, access may be suspended after informing the user, except in a security emergency.',
        ],
      },
      { id: 'modifications', title: 'Changes', blocks: ['These terms may change; the date of the last update is shown at the top of the page. An important change is announced to you before it applies.'] },
      { id: 'droit', title: 'Governing law and jurisdiction', blocks: ['These terms are governed by Algerian law. Failing an amicable settlement, any dispute falls under the competent Algerian courts.'] },
      { id: 'contact', title: 'Contact', blocks: [{ before: '{{email}}, or the ', link: { to: '/contact', label: 'contact form' }, after: '.' }] },
    ],
  },
  cookies: {
    title: 'Cookie settings',
    subtitle: 'The cookies and trackers used by {{brand}}, and your choices.',
    badges: ['Law No. 18-07 (Algeria)', 'GDPR 2016/679 (EU residents)'],
    intro: 'You can accept or refuse the cookies that are not essential. Refusing is as easy as accepting, and does not change your access to the site.',
    panel: {
      title: 'Your choices',
      essential: { title: 'Essential cookies', tag: 'Always on', body: 'Needed for the site to work: staying signed in, keeping your language, your theme and your cookie choice. They are not used for any tracking.' },
      audience: { title: 'Audience measurement', tag: 'Consent required', body: 'Counting visits with Google Analytics to know which pages are useful. Nothing is loaded without your consent.' },
      marketing: { title: 'Advertising cookies', tag: 'Not used', body: '{{brand}} uses no advertising or social network cookies.' },
      on: 'On',
      off: 'Off',
      acceptAll: 'Accept all',
      refuseAll: 'Refuse all',
      save: 'Save my choices',
      saved: 'Your choices are saved in this browser.',
      current: 'Current choice: {{state}}.',
      none: 'no choice saved',
      granted: 'audience measurement accepted',
      denied: 'audience measurement refused',
      inactive: 'Audience measurement is not enabled on the site at the moment: your choice will apply if it is.',
    },
    sections: [
      {
        id: 'detail',
        title: 'Cookies and trackers in detail',
        blocks: [
          { h3: 'Essential — legal basis: needed for the service' },
          {
            table: {
              head: ['Name', 'Purpose', 'Duration'],
              rows: [
                ['session', 'Keep you signed in (secure cookie, unreadable by scripts)', '7 days'],
                ['lang', 'Chosen language (local storage)', 'Until changed'],
                ['theme', 'Light or dark theme (local storage)', 'Until changed'],
                ['fincludia.analytics', 'Your audience measurement choice (local storage)', 'Until changed'],
                ['fincludia.space, fincludia.organisation, fincludia.public…', 'Space, organisation and view chosen in the application (local storage)', 'Until changed'],
                ['invoice-draft', 'Invoice draft in progress (local storage)', 'Until sent'],
              ],
            },
          },
          { h3: 'Audience measurement — legal basis: your consent' },
          {
            table: {
              head: ['Name', 'Purpose', 'Duration'],
              rows: [
                ['_ga', 'Distinguish visitors (Google Analytics)', '2 years'],
                ['_ga_<identifier>', 'Keep the state of the visit (Google Analytics)', '2 years'],
              ],
            },
          },
        ],
      },
      { id: 'definition', title: 'What is a cookie?', blocks: ['A cookie is a small file placed in your browser by a website. “Local storage” plays a similar role: it keeps a preference in your browser, without being sent to the server.'] },
      { id: 'consentement', title: 'Legal basis and consent', blocks: ['Essential cookies need no consent: without them, the service does not work. Audience measurement is only loaded after your consent, which you can withdraw here at any time; its cookies are then erased.'] },
      { id: 'navigateur', title: 'From your browser', blocks: ['You can also delete or block cookies in your browser settings. Blocking the session cookie prevents you from staying signed in.'] },
      { id: 'droits', title: 'Your rights', blocks: [{ before: 'For your rights over your data, see the ', link: { to: '/confidentialite', label: 'privacy policy' }, after: ' or write to {{email}}.' }] },
    ],
  },
};
