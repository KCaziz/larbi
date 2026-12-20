import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { tipsKeyFor } from '../../lib/pageTips.js';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ChevronRight, Lightbulb, ListTree, MessageCircleQuestion, Search, X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { ASSISTANT_OPEN_EVENT } from '../../lib/finControls.js';
import { useSharedApi } from '../../lib/useSharedApi.js';
import { contentLanguage, textDirection } from '../../lib/contentLanguage.js';
import RichContent from '../ui/RichContent.jsx';
import './ChatbotWidget.css';

// Guided assistant (P3-07) and FINCLUDIA deterministic assistant (P3-19): a
// floating button that opens a panel. Below the questions an administrator
// published (P3-07, click to read), a free-text field tries the FINCLUDIA
// resolver — still no AI: a closed list of intentions matched by keyword, pre-
// written answers, never a generated one. Nothing is shown when neither has
// any published content, nor inside the administration.
export default function ChatbotWidget() {
  const { pathname } = useLocation();
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return null;
  return <Assistant />;
}

function Assistant() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const lang = contentLanguage(i18n.language) ?? 'fr';
  // P11-02: inside the application, the application's questions; elsewhere, the site's.
  const audience = pathname.startsWith('/app') ? 'app' : 'site';
  // Fetched once per visit and shared by every page (useSharedApi): they only
  // change when an administrator publishes.
  // R25-05 (2026-12-02): loaded the first time the assistant is opened (or
  // hovered), not on every page: three requests fewer on each first visit.
  const [wanted, setWanted] = useState(false);
  const entries = useSharedApi(wanted ? `/chatbot/entries?lang=${lang}&audience=${audience}` : null, { ttl: 300_000 });
  // The deterministic resolver (P3-19) is content of its own: the panel must
  // be reachable when an administrator published intents but no predefined
  // question yet. Without this, the free-text field could never be used.
  const intents = useSharedApi(wanted ? `/fin-assistant/intents?lang=${lang}` : null, { ttl: 300_000 });
  // Guided paths an administrator published (R11-03): a question, then the next.
  const flows = useSharedApi(wanted ? '/fin-assistant/flows' : null, { ttl: 300_000 });
  const [flow, setFlow] = useState(null); // { flow, stepKey } | { flow, ended: true }
  const [open, setOpen] = useState(false);
  // Opening the panel (from its button or from the top bar) asks for its content.
  useEffect(() => {
    if (open) setWanted(true);
  }, [open]);
  const [selectedId, setSelectedId] = useState(null);
  const [query, setQuery] = useState('');
  const [resolving, setResolving] = useState(false);
  const [resolved, setResolved] = useState(null); // { type: 'intent' | 'fallback', ... }
  const toggleRef = useRef(null);
  const headingRef = useRef(null);
  const panelId = useId();
  const titleId = useId();

  const list = entries.status === 'ready' ? entries.data.entries : [];
  const tipsKey = tipsKeyFor(pathname);
  const tipsRaw = tipsKey ? t(`tips.${tipsKey}`, { returnObjects: true }) : [];
  const tips = Array.isArray(tipsRaw) ? tipsRaw : [];
  const hasResolver = intents.status === 'ready' && intents.data.intents.length > 0;
  const flowList = flows.status === 'ready' ? flows.data.flows : [];
  const selected = list.find((e) => e.id === selectedId) ?? null;

  // Focus follows what the panel shows: its heading on open and on every
  // change of view, so a screen reader announces the new content.
  useEffect(() => {
    if (open) headingRef.current?.focus();
  }, [open, selectedId, resolved, flow]);

  // The top bar also opens the assistant (P1-12: « aide / assistant » is one of
  // the four entries the client puts there). The panel is not a route, so the
  // header cannot link to it; it announces the intent instead and the widget —
  // the one place that owns this state — answers.
  //
  // A DOM event rather than lifted state or a context: the two components have
  // no common ancestor other than the layout, and threading a boolean through
  // it would make every page re-render when the panel opens.
  // 2026-12-20 (the client): « quand je clique sur Aide & support la section sort, quand je reclique elle rentre » —
  // the sidebar entry and the top bar button toggle the panel. The latest `close` is read through a ref.
  const closeRef = useRef(null);
  closeRef.current = close;
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => {
    const onRequest = () => (openRef.current ? closeRef.current?.() : setOpen(true));
    document.addEventListener(ASSISTANT_OPEN_EVENT, onRequest);
    return () => document.removeEventListener(ASSISTANT_OPEN_EVENT, onRequest);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  function close() {
    setOpen(false);
    setSelectedId(null);
    setResolved(null);
    setFlow(null);
    setQuery('');
    toggleRef.current?.focus();
  }

  function backToList() {
    setSelectedId(null);
    setResolved(null);
    setFlow(null);
  }

  async function startFlow(key) {
    try {
      const data = await api.get(`/fin-assistant/flows/${key}`);
      if (data.flow.steps.length) setFlow({ flow: data.flow, stepKey: data.flow.steps[0].stepKey });
    } catch {
      setFlow(null);
    }
  }

  // A choice leads to another step, to an automatic answer, or ends the path.
  function choose(option) {
    const next = option.nextStepKey && flow.flow.steps.find((step) => step.stepKey === option.nextStepKey);
    if (next) return setFlow({ flow: flow.flow, stepKey: next.stepKey });
    const intent = option.intentCode && intents.status === 'ready' ? intents.data.intents.find((i) => i.code === option.intentCode) : null;
    if (intent) {
      setFlow(null);
      return setResolved({ type: 'intent', intent });
    }
    return setFlow({ flow: flow.flow, ended: true });
  }

  async function submitSearch(event) {
    event.preventDefault();
    if (!query.trim() || resolving) return;
    setResolving(true);
    try {
      const data = await api.post('/fin-assistant/resolve', { query: query.trim(), lang });
      setResolved(data);
    } catch {
      // A network or server hiccup is the same as "not understood": the
      // client never invents an answer either way.
      setResolved({ type: 'fallback', categories: [] });
    } finally {
      setResolving(false);
    }
  }

  function openDeepLink(path) {
    close();
    navigate(path);
  }

  // Nothing published on either side: no floating button, as the comment above
  // says. One of the two is enough to make the assistant useful.
  //
  // The panel itself still opens when the TOP BAR asks for it (P1-12): a help
  // entry the client puts in the bar permanently cannot be a button that does
  // nothing on the days nothing is published. With no content the panel is its
  // own empty state — the footer offers the contact page in every state, which
  // is the way out a person actually needs.
  const empty = list.length === 0 && !hasResolver && flowList.length === 0;
  // Before its content is asked for, the button shows; once read and empty, it hides.
  const loaded = entries.status !== 'loading' && intents.status !== 'loading' && flows.status !== 'loading';
  if (wanted && loaded && empty && !open) return null;

  const showingResolvedIntent = resolved?.type === 'intent';
  const showingFallback = resolved?.type === 'fallback';
  const step = flow && !flow.ended ? flow.flow.steps.find((s) => s.stepKey === flow.stepKey) : null;

  return (
    <div className="chatbot" dir={textDirection(lang)}>
      {open && (
        <section id={panelId} className="chatbot-panel" role="dialog" aria-labelledby={titleId}>
          <header className="chatbot-header">
            <span className="chatbot-header-icon" aria-hidden="true">
              <MessageCircleQuestion size={18} strokeWidth={1.8} />
            </span>
            <h2 id={titleId}>{t('chatbot.title')}</h2>
            <button type="button" className="chatbot-close" onClick={close} aria-label={t('chatbot.close')} title={t('chatbot.close')}>
              <X size={18} strokeWidth={2} aria-hidden="true" />
            </button>
          </header>

          <div className="chatbot-body">
            {flow ? (
              <>
                <button type="button" className="chatbot-back" onClick={backToList}>
                  <ArrowLeft className="icon-dir" size={16} strokeWidth={2} aria-hidden="true" />
                  {t('chatbot.back')}
                </button>
                <h3 ref={headingRef} tabIndex={-1} className="chatbot-question">
                  {flow.flow.name}
                </h3>
                {step ? (
                  <>
                    <p className="chatbot-answer">{step.prompt}</p>
                    <ul className="chatbot-list">
                      {step.options.map((option, index) => (
                        <li key={index}>
                          <button type="button" onClick={() => choose(option)}>
                            <span>{option.label}</span>
                            <ChevronRight className="icon-dir" size={16} strokeWidth={2} aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                    {step.options.length === 0 && <p className="chatbot-intro">{t('chatbot.flowEnd')}</p>}
                  </>
                ) : (
                  <p className="chatbot-intro">{t('chatbot.flowEnd')}</p>
                )}
              </>
            ) : selected ? (
              <>
                <button type="button" className="chatbot-back" onClick={backToList}>
                  <ArrowLeft className="icon-dir" size={16} strokeWidth={2} aria-hidden="true" />
                  {t('chatbot.back')}
                </button>
                <h3 ref={headingRef} tabIndex={-1} className="chatbot-question">
                  {selected.question}
                </h3>
                <RichContent html={selected.answer} className="chatbot-answer" />
              </>
            ) : showingResolvedIntent ? (
              <>
                <button type="button" className="chatbot-back" onClick={backToList}>
                  <ArrowLeft className="icon-dir" size={16} strokeWidth={2} aria-hidden="true" />
                  {t('chatbot.back')}
                </button>
                <h3 ref={headingRef} tabIndex={-1} className="chatbot-question">
                  {resolved.intent.label}
                </h3>
                <RichContent html={resolved.intent.responseTemplate} className="chatbot-answer" />
                {resolved.intent.deepLinkPath && (
                  <button type="button" className="chatbot-open-link" onClick={() => openDeepLink(resolved.intent.deepLinkPath)}>
                    {t('chatbot.openScreen')}
                    <ChevronRight className="icon-dir" size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                )}
              </>
            ) : showingFallback ? (
              <>
                <button type="button" className="chatbot-back" onClick={backToList}>
                  <ArrowLeft className="icon-dir" size={16} strokeWidth={2} aria-hidden="true" />
                  {t('chatbot.back')}
                </button>
                {/* Client's own wording (screen C26): "Je n'ai pas compris. Choisissez une option…" */}
                <p ref={headingRef} tabIndex={-1} className="chatbot-fallback-intro">
                  {t('chatbot.notUnderstood')}
                </p>
                {resolved.categories.length > 0 ? (
                  <ul className="chatbot-list">
                    {resolved.categories.map((cat) => (
                      <li key={cat.code}>
                        <button type="button" onClick={() => setResolved({ type: 'intent', intent: cat })}>
                          <span>{cat.label}</span>
                          <ChevronRight className="icon-dir" size={16} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="chatbot-intro">{t('chatbot.notFound')}</p>
                )}
              </>
            ) : (
              <>
                <p ref={headingRef} tabIndex={-1} className="chatbot-intro">
                  {t('chatbot.intro')}
                </p>
                {hasResolver && (
                <form className="chatbot-search" onSubmit={submitSearch}>
                  <Search size={16} strokeWidth={2} aria-hidden="true" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t('chatbot.searchPlaceholder')}
                    aria-label={t('chatbot.searchPlaceholder')}
                    maxLength={200}
                  />
                  <button type="submit" disabled={!query.trim() || resolving}>
                    {t('chatbot.searchGo')}
                  </button>
                </form>
                )}
                {entries.status === 'ready' && entries.data.fallback && <p className="chatbot-intro">{t('chatbot.fallbackNote')}</p>}
                {flowList.length > 0 && (
                  <section className="chatbot-flows" aria-label={t('chatbot.flowsTitle')}>
                    <h3 className="chatbot-faq-title">{t('chatbot.flowsTitle')}</h3>
                    <ul className="chatbot-list">
                      {flowList.map((item) => (
                        <li key={item.key}>
                          <button type="button" onClick={() => startFlow(item.key)}>
                            <span>
                              <ListTree size={15} aria-hidden="true" /> {item.name}
                            </span>
                            <ChevronRight className="icon-dir" size={16} strokeWidth={2} aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {/* Tips for the page open behind the panel (R4-05): they open in place, they never leave it. */}
                {tips.length > 0 && (
                  <section className="chatbot-tips" aria-label={t('chatbot.tipsTitle')}>
                    <h3>{t('chatbot.tipsTitle')}</h3>
                    {tips.map((tip) => (
                      <details key={tip.title}>
                        <summary>
                          <Lightbulb size={15} aria-hidden="true" /> {tip.title}
                        </summary>
                        <p>{tip.body}</p>
                      </details>
                    ))}
                  </section>
                )}
                {tips.length > 0 && list.length > 0 && <h3 className="chatbot-faq-title">{t('chatbot.title')}</h3>}
                <ul className="chatbot-list">
                  {list.map((entry) => (
                    <li key={entry.id}>
                      <button type="button" onClick={() => setSelectedId(entry.id)}>
                        <span>{entry.question}</span>
                        <ChevronRight className="icon-dir" size={16} strokeWidth={2} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <footer className="chatbot-footer">
            <span>{t('chatbot.notFound')}</span>
            <Link to="/contact" onClick={close}>
              {t('chatbot.contact')}
            </Link>
          </footer>
        </section>
      )}

      {/* The floating launcher appears only when there is something to launch;
          the panel above answers the top bar either way. */}
      {/* While its content loads the button stays (it is also the one that closes the panel). */}
      {(!empty || !wanted || !loaded) && (
        <button
          ref={toggleRef}
          type="button"
          className="chatbot-toggle"
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onMouseEnter={() => setWanted(true)}
          onFocus={() => setWanted(true)}
          onClick={() => (open ? close() : setOpen(true))}
        >
          {open ? <X size={20} strokeWidth={2} aria-hidden="true" /> : <MessageCircleQuestion size={20} strokeWidth={1.9} aria-hidden="true" />}
          <span>{open ? t('chatbot.close') : t('chatbot.open')}</span>
        </button>
      )}
    </div>
  );
}
