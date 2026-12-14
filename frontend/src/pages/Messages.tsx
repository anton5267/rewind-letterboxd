import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation, useSearchParams } from "react-router-dom";
import { getConversations, getMessages, isMessageAccessUnavailable, markConversationRead, startConversation, type Conversation, type Message } from "../api/messages.api";
import Pagination from "../components/Pagination";
import RetryNotice from "../components/RetryNotice";
import { useAuth } from "../context/AuthContext";
import { type MessageDraft, useMessageDrafts } from "../context/MessageDraftContext";
import { editorialText, formatDateTime, useLocale } from "../i18n";
import { getLastPageIndex, isPageOutOfRange } from "../utils/pagination";
import { getUserIdentity } from "../utils/userIdentity";
import { notifyUnreadCountsChanged } from "../utils/unreadEvents";
import type { Page } from "../api/types";
import { useMessageUpdates } from "../hooks/useMessageUpdates";
import styles from "./Messages.module.css";

// A view without data records a server response that denied access to the thread.
type MessageView = { ownerId: number; conversationId: number; page: number; data: Page<Message> | null };

export default function Messages() {
  const { isAuth, ready, user } = useAuth();
  const viewerId = isAuth ? user?.id ?? null : null;
  const { lang, path, t } = useLocale();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const targetUserId = Number(searchParams.get("user"));
  const validTargetUserId = Number.isSafeInteger(targetUserId) && targetUserId > 0;
  const historySelection = location.state?.messageSelection;
  const restoreId = historySelection?.ownerId === user?.id && Number.isSafeInteger(historySelection?.id) && historySelection.id > 0
    ? Number(historySelection.id) : null;
  const [conversations, setConversations] = useState<Page<Conversation> | null>(null);
  const [conversationPage, setConversationPage] = useState(() => {
    const page = historySelection?.page;
    return Number.isSafeInteger(page) && page > 0 ? Number(page) : 0;
  });
  const [conversationRevision, setConversationRevision] = useState(0);
  const [conversationsLoading, setConversationsLoading] = useState(true);
  const [conversationsError, setConversationsError] = useState(false);
  const [targetConversationLoading, setTargetConversationLoading] = useState(false);
  const [targetConversationError, setTargetConversationError] = useState(false);
  const [targetConversationAttempt, setTargetConversationAttempt] = useState(0);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [messageView, setMessageView] = useState<MessageView | null>(null);
  const [messagePage, setMessagePage] = useState(0);
  const [messageRevision, setMessageRevision] = useState(0);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messageLoadError, setMessagesError] = useState(false);
  const [readError, setReadError] = useState(false);
  const [readRetrying, setReadRetrying] = useState(false);
  const { drafts, deliveries, confirmedMessages, reconcileMessages, setDraft, sendDraft } = useMessageDrafts();
  const draft = selected ? drafts.get(selected.id) : undefined;
  const sendDenied = draft?.status === "unavailable";
  const messagesError = messageLoadError || (sendDenied && !messagesLoading);
  const threadView = messageView && messageView.ownerId === viewerId && messageView.conversationId === selected?.id ? messageView : null;
  const messages = !sendDenied && threadView?.page === messagePage ? threadView.data : null;
  const threadUnavailable = sendDenied || threadView?.data === null;
  const pendingMessages = selected && messagePage === 0 && !threadUnavailable
    ? confirmedMessages.get(selected.id)
    : undefined;
  const unseenMessages = pendingMessages?.filter(message => !messages?.content.some(item => item.id === message.id));
  const messageItems = unseenMessages?.length
    ? [...(messages?.content ?? []), ...unseenMessages].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id)
    : messages?.content ?? [];
  const body = draft?.text ?? "";
  const sending = draft?.status === "sending";
  const sendError = draft?.status === "failed";
  const seenDeliveries = useRef(deliveries);
  const justDelivered = selected !== null && deliveries.has(selected.id) &&
    deliveries.get(selected.id) !== seenDeliveries.current.get(selected.id);
  const targetConversationRequest = useRef(0);
  const activeUserId = useRef<number | null>(null);
  const activeConversationId = useRef<number | null>(null);
  const readRequest = useRef(0);
  const sendFocus = useRef<{ conversationId: number; origin: HTMLElement | null; composerOrigin: boolean } | null>(null);
  const retryFocus = useRef<{ target: "conversations" | "target-conversation" | "messages" | "read" | "refresh"; origin: HTMLElement | null } | null>(null);
  const conversationsPanel = useRef<HTMLElement | null>(null);
  const messagePanel = useRef<HTMLElement | null>(null);
  const scrollToLatest = useRef(false);
  const storeMessagePage = useCallback((ownerId: number, conversationId: number, page: number, data: Page<Message> | null, lockedDraft?: MessageDraft) => {
    setMessageView({ ownerId, conversationId, page, data });
    reconcileMessages(conversationId, data?.content ?? null, lockedDraft);
  }, [reconcileMessages]);
  const rememberConversation = useCallback((id: number, page: number) => {
    if (!user?.id) return;
    setSearchParams(params => {
      const next = new URLSearchParams(params);
      next.delete("user");
      return next;
    }, { replace: true, state: { messageSelection: { ownerId: user.id, id, page } } });
  }, [setSearchParams, user?.id]);

  useLayoutEffect(() => {
    if (justDelivered) scrollToLatest.current = true;
    if (!scrollToLatest.current || messagePage !== 0) return;
    const log = messagePanel.current?.querySelector<HTMLElement>("[role=log]");
    if (log) {
      log.scrollTop = log.scrollHeight;
      scrollToLatest.current = false;
    }
  }, [justDelivered, messagePage, messages, pendingMessages]);

  activeUserId.current = viewerId;
  activeConversationId.current = selected?.id ?? null;

  const focusRetryCompletion = (target: "conversations" | "target-conversation" | "messages" | "read" | "refresh", loading: boolean, failed: boolean, panel: HTMLElement | null) => {
    const pending = retryFocus.current;
    if (!pending || pending.target !== target || loading) return;
    retryFocus.current = null;
    const active = document.activeElement;
    if (active !== pending.origin && active !== document.body) return;
    if (failed) document.getElementById(`message-retry-${target}`)?.querySelector<HTMLButtonElement>("[data-retry-button]:not(:disabled)")?.focus();
    else panel?.querySelector<HTMLElement>("h2")?.focus();
  };

  useEffect(() => {
    focusRetryCompletion("conversations", conversationsLoading, conversationsError, conversationsPanel.current);
  }, [conversationsLoading, conversationsError]);

  useEffect(() => {
    focusRetryCompletion("target-conversation", targetConversationLoading, targetConversationError, messagePanel.current);
  }, [targetConversationLoading, targetConversationError]);

  useEffect(() => {
    focusRetryCompletion("messages", messagesLoading, messagesError, messagePanel.current);
  }, [messagesLoading, messagesError]);

  useEffect(() => {
    focusRetryCompletion("read", readRetrying, readError, messagePanel.current);
  }, [readRetrying, readError]);

  useEffect(() => {
    const previous = seenDeliveries.current;
    seenDeliveries.current = deliveries;
    if (previous === deliveries || deliveries.size === 0) return;
    if (selected && deliveries.get(selected.id) !== previous.get(selected.id) && deliveries.has(selected.id)) {
      setMessagePage(0);
      setMessageRevision(value => value + 1);
      setConversationPage(0);
    }
    setConversationRevision(value => value + 1);
  }, [deliveries, selected]);

  useEffect(() => {
    if (sending) return;
    const pending = sendFocus.current;
    if (!pending) return;
    sendFocus.current = null;
    if (selected?.id !== pending.conversationId) return;
    const active = document.activeElement;
    if (active !== pending.origin && active !== document.body) return;
    if (sendDenied) {
      const notice = messagePanel.current?.querySelector<HTMLElement>("#message-retry-messages");
      notice?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus({ preventScroll: true });
      notice?.scrollIntoView({ block: "center", behavior: "instant" });
      return;
    }
    if (sendError) {
      if (pending.composerOrigin) {
        messagePanel.current?.querySelector<HTMLInputElement>("form input")?.focus();
      } else {
        messagePanel.current?.querySelector<HTMLButtonElement>("form [data-retry-button]:not(:disabled)")?.focus();
      }
      return;
    }
    messagePanel.current?.querySelector<HTMLInputElement>("form input")?.focus();
  }, [sending, sendError, sendDenied, selected?.id]);

  useEffect(() => {
    readRequest.current += 1;
    setReadRetrying(false);
    setSelected(null);
    setConversations(null);
    setMessageView(null);
    setReadError(false);
    sendFocus.current = null;
  }, [isAuth, user?.id]);

  useEffect(() => {
    if (!isAuth) return;
    let current = true;
    setConversationsLoading(true);
    setConversationsError(false);
    getConversations(conversationPage)
      .then(({ data }) => {
        if (!current) return;
        if (isPageOutOfRange(conversationPage, data.totalPages)) {
          setConversationPage(getLastPageIndex(data.totalPages));
          return;
        }
        setConversations(data);
      })
      .catch(() => { if (current) setConversationsError(true); })
      .finally(() => { if (current) setConversationsLoading(false); });
    return () => { current = false; };
  }, [isAuth, conversationPage, conversationRevision, user?.id]);

  useEffect(() => {
    if (!isAuth || !validTargetUserId || targetUserId === user?.id) {
      readRequest.current += 1;
      setTargetConversationLoading(false);
      setTargetConversationError(false);
      return;
    }
    const requestId = ++targetConversationRequest.current;
    readRequest.current += 1;
    let current = true;
    sendFocus.current = null;
    setSelected(null);
    setTargetConversationLoading(true);
    setTargetConversationError(false);
    startConversation(targetUserId)
      .then(({ data }) => {
        if (!current || targetConversationRequest.current !== requestId) return;
        setSelected(data);
        setMessagePage(0);
        setConversationPage(0);
        setConversationRevision(value => value + 1);
        rememberConversation(data.id, 0);
      })
      .catch(() => { if (current && targetConversationRequest.current === requestId) setTargetConversationError(true); })
      .finally(() => { if (current && targetConversationRequest.current === requestId) setTargetConversationLoading(false); });
    return () => {
      current = false;
      if (targetConversationRequest.current === requestId) targetConversationRequest.current += 1;
    };
  }, [isAuth, rememberConversation, targetConversationAttempt, targetUserId, user?.id, validTargetUserId]);

  useEffect(() => {
    if (!isAuth || validTargetUserId || restoreId === null || selected || conversationsLoading || conversationsError || !conversations) return;
    const match = conversations.content.find(item => item.id === restoreId);
    if (match) {
      setSelected(match);
      return;
    }

    let current = true;
    setTargetConversationLoading(true);
    setTargetConversationError(false);
    const findConversation = async () => {
      try {
        for (let otherPage = 0; current && otherPage < conversations.totalPages; otherPage += 1) {
          if (otherPage === conversationPage) continue;
          const { data } = await getConversations(otherPage);
          if (!current) return;
          const match = data.content.find(item => item.id === restoreId);
          if (match) {
            setConversationPage(otherPage);
            setSelected(match);
            rememberConversation(match.id, otherPage);
            return;
          }
        }
        if (current) setTargetConversationError(true);
      } catch {
        if (current) setTargetConversationError(true);
      } finally {
        if (current) setTargetConversationLoading(false);
      }
    };
    void findConversation();
    return () => { current = false; };
  }, [conversationPage, conversations, conversationsError, conversationsLoading, isAuth, rememberConversation, restoreId, selected, targetConversationAttempt, validTargetUserId]);

  useEffect(() => {
    const readGeneration = ++readRequest.current;
    const requestUserId = activeUserId.current;
    const conversationId = selected?.id ?? null;
    const isCurrentRead = () => conversationId !== null
      && requestUserId !== null
      && activeUserId.current === requestUserId
      && activeConversationId.current === conversationId
      && readRequest.current === readGeneration;
    if (!selected || requestUserId === null) {
      setMessageView(null);
      setMessagesLoading(false);
      setMessagesError(false);
      return;
    }
    let current = true;
    setMessagesLoading(true);
    setMessagesError(false);
    setReadError(false);
    setReadRetrying(false);
    getMessages(selected.id, messagePage)
      .then(({ data }) => {
        if (!current) return;
        if (isPageOutOfRange(messagePage, data.totalPages)) {
          setMessagePage(getLastPageIndex(data.totalPages));
          return;
        }
        scrollToLatest.current = messagePage === 0;
        storeMessagePage(requestUserId, selected.id, messagePage, data, draft);
        if (isCurrentRead()) {
          void markConversationRead(selected.id)
            .then(() => { if (isCurrentRead()) notifyUnreadCountsChanged("messages"); })
            .catch(() => { if (isCurrentRead()) setReadError(true); });
        }
      })
      .catch(error => {
        if (!current) return;
        if (isMessageAccessUnavailable(error)) storeMessagePage(requestUserId, selected.id, messagePage, null);
        setMessagesError(true);
      })
      .finally(() => { if (current) setMessagesLoading(false); });
    return () => { current = false; };
  }, [messagePage, messageRevision, selected, storeMessagePage, viewerId]);

  const updates = useMessageUpdates({
    userId: ready && isAuth ? user?.id ?? null : null,
    conversationId: selected?.id ?? null,
    conversationPage,
    messagePage,
    latestMessageId: messages && messagePage === 0 ? messages.content[0]?.id ?? 0 : null,
    paused: conversationsLoading || conversationsError || targetConversationLoading || messagesLoading || messagesError || sending || readRetrying,
    readRequest,
    onConversations: data => {
      if (isPageOutOfRange(conversationPage, data.totalPages)) setConversationPage(getLastPageIndex(data.totalPages));
      else setConversations(data);
    },
    onMessages: data => {
      if (viewerId === null || !selected) return;
      const log = messagePanel.current?.querySelector<HTMLElement>("[role=log]");
      scrollToLatest.current = !log || log.scrollHeight - log.scrollTop - log.clientHeight < 32;
      storeMessagePage(viewerId, selected.id, messagePage, data);
    },
    onConversationsUnavailable: () => { setConversations(null); setConversationsError(true); },
    onMessagesUnavailable: () => {
      if (viewerId !== null && selected) storeMessagePage(viewerId, selected.id, messagePage, null);
      setMessagesError(true);
    },
    onReadError: setReadError,
  });
  useEffect(() => {
    focusRetryCompletion("refresh", updates.refreshing, updates.error, selected ? messagePanel.current : conversationsPanel.current);
  }, [updates.error, updates.refreshing, selected]);

  if (!ready) return <main className={styles.page} aria-labelledby="messages-title" aria-busy={!ready}><div className={styles.shell}><h1 id="messages-title" className="srOnly">{t("messages")}</h1><p className={styles.notice} role="status">{t("loading")}</p></div></main>;
  if (!isAuth) return <Navigate to={path("/login")} state={{ returnTo: `${location.pathname}${location.search}${location.hash}` }} replace />;

  const chooseConversation = (conversation: Conversation) => {
    targetConversationRequest.current += 1;
    readRequest.current += 1;
    setReadRetrying(false);
    sendFocus.current = null;
    setReadError(false);
    setTargetConversationLoading(false);
    setTargetConversationError(false);
    rememberConversation(conversation.id, conversationPage);
    setSelected(conversation);
    setMessagePage(0);
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    sendCurrentMessage();
  };

  const sendCurrentMessage = () => {
    if (!selected || !body.trim() || sending || threadUnavailable) return;
    const origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    sendFocus.current = { conversationId: selected.id, origin, composerOrigin: origin instanceof HTMLInputElement };
    void sendDraft(selected.id);
  };

  const retryMarkRead = async () => {
    if (!selected || readRetrying) return;
    const requestId = ++readRequest.current;
    const requestUserId = activeUserId.current;
    const conversationId = selected.id;
    const isCurrentRead = () => requestUserId !== null
      && activeUserId.current === requestUserId
      && activeConversationId.current === conversationId
      && readRequest.current === requestId;
    setReadRetrying(true);
    setReadError(false);
    try {
      await markConversationRead(conversationId);
      if (isCurrentRead()) notifyUnreadCountsChanged("messages");
    } catch {
      if (isCurrentRead()) setReadError(true);
    } finally {
      if (isCurrentRead()) setReadRetrying(false);
    }
  };

  const pageBusy = conversationsLoading || targetConversationLoading || messagesLoading || readRetrying || sending;

  return <main className={styles.page} aria-labelledby="messages-title" aria-busy={pageBusy}>
    <div className={styles.shell}>
      <section className={styles.hero}>
        <p className={styles.eyebrow}>{t("socialEyebrow")}</p>
        <h1 id="messages-title">{t("messages")}</h1>
        <p>{t("messagesIntro")}</p>
      </section>
      <div className={styles.layout}>
        <aside ref={conversationsPanel} className={styles.panel} aria-label={t("conversations")} aria-busy={conversationsLoading}>
          {!conversationsError && <h2 tabIndex={-1}>{t("conversations")}</h2>}
          {conversationsLoading && <p className={styles.notice} role="status">{t("loading")}</p>}
          {conversationsError && <RetryNotice id="message-retry-conversations" className={`${styles.error} ${styles.conversationError} ${lang === "en" ? styles.compactConversationError : ""}`} messageClassName={lang === "en" ? styles.compactConversationErrorText : styles.conversationErrorText} message={t("loadConversationsError")} retryLabel={t("retry")} onRetry={() => { retryFocus.current = { target: "conversations", origin: document.activeElement instanceof HTMLElement ? document.activeElement : null }; setConversationsLoading(true); setConversationsError(false); setConversationRevision(value => value + 1); }} />}
          {!conversationsLoading && !conversationsError && conversations?.content.length === 0 && <p className={styles.empty}>{t("noConversations")}</p>}
          {!conversationsLoading && !conversationsError && conversations && conversations.content.length > 0 && <ul className={styles.conversationList}>
            {conversations.content.map(item => {
              const name = getUserIdentity(item.otherUser, t("someone"));
              const unavailable = drafts.get(item.id)?.status === "unavailable" || (selected?.id === item.id && threadUnavailable);
              return <li key={item.id}><button className={`${styles.conversationButton} ${selected?.id === item.id ? styles.conversationButtonSelected : ""}`} type="button" disabled={sending} onClick={() => chooseConversation(item)} aria-pressed={selected?.id === item.id}><strong>{name}</strong>{!unavailable && item.lastMessage && <small>{editorialText(item.lastMessage.body, t("emptyMessageBody"))}</small>}</button></li>;
            })}
          </ul>}
          {conversations && <Pagination className={styles.pagination} page={conversationPage} totalPages={conversations.totalPages} label={t("conversationsPagination")} busy={conversationsLoading || sending} onPageChange={setConversationPage} />}
        </aside>
        <section ref={messagePanel} className={styles.panel} aria-labelledby={selected ? "conversation-title" : undefined} aria-label={selected ? undefined : t("messages")} aria-busy={messagesLoading || targetConversationLoading || sending}>
          {updates.error && <RetryNotice id="message-retry-refresh" className={`${styles.error} ${styles.mutedError} ${lang === "en" ? styles.compactError : ""}`} messageClassName={lang === "en" ? styles.compactErrorText : undefined} message={t("refreshMessagesError")} retryLabel={t("retry")}
            disabled={updates.refreshing} busy={updates.refreshing} onRetry={() => {
              retryFocus.current = { target: "refresh", origin: document.activeElement instanceof HTMLElement ? document.activeElement : null };
              updates.refresh();
            }} />}
          {!selected && targetConversationLoading && <div className={styles.panelState}><p className={styles.notice} role="status">{t("loading")}</p></div>}
          {!selected && targetConversationError && <div className={styles.panelState}><RetryNotice id="message-retry-target-conversation" className={styles.error} message={t("startConversationError")} retryLabel={t("retry")} onRetry={() => { retryFocus.current = { target: "target-conversation", origin: document.activeElement instanceof HTMLElement ? document.activeElement : null }; setTargetConversationLoading(true); setTargetConversationError(false); setTargetConversationAttempt(value => value + 1); }} /></div>}
          {!selected && !targetConversationLoading && !targetConversationError && <div className={styles.panelState}><p className={styles.empty}>{t("chooseConversation")}</p></div>}
          {selected && <>
            <h2 className={styles.conversationTitle} id="conversation-title" tabIndex={-1}><Link to={path(`/users/${selected.otherUser.id}`)}>{getUserIdentity(selected.otherUser, t("someone"))}</Link></h2>
            {messagesLoading && messageItems.length === 0 && <p className={styles.notice} role="status">{t("loading")}</p>}
            {messagesError && <RetryNotice id="message-retry-messages" className={styles.error} message={t(threadUnavailable ? "messageThreadUnavailable" : "loadMessagesError")} retryLabel={t("retry")} onRetry={() => { retryFocus.current = { target: "messages", origin: document.activeElement instanceof HTMLElement ? document.activeElement : null }; setMessagesLoading(true); setMessagesError(false); setMessageRevision(value => value + 1); }} />}
            {readError && <RetryNotice id="message-retry-read" className={`${styles.error} ${styles.mutedError} ${lang === "en" ? styles.compactError : ""}`} messageClassName={lang === "en" ? styles.compactErrorText : undefined} message={t("markMessagesReadError")} retryLabel={readRetrying ? t("loading") : t("retry")} disabled={readRetrying} busy={readRetrying} onRetry={() => { retryFocus.current = { target: "read", origin: document.activeElement instanceof HTMLElement ? document.activeElement : null }; void retryMarkRead(); }} />}
            {!messagesLoading && !messagesError && messages && messageItems.length === 0 && <p className={`${styles.empty} ${styles.emptyMessages}`}><span>{t("noMessages")}</span></p>}
            {messageItems.length > 0 && <ul className={styles.messageList} role="log" aria-label={t("messages")} aria-live="polite" aria-relevant="additions">
              {[...messageItems].reverse().map(item => <li className={`${styles.messageBubble} ${item.senderId === user?.id ? styles.messageBubbleOwn : ""}`} key={item.id}><div>{editorialText(item.body, t("emptyMessageBody"))}</div><small>{formatDateTime(item.createdAt, lang)}</small></li>)}
            </ul>}
            {updates.hasNewMessages && <button className={styles.newMessages} type="button" onClick={() => {
              retryFocus.current = { target: "messages", origin: document.activeElement instanceof HTMLElement ? document.activeElement : null };
              setMessagesLoading(true);
              setMessagePage(0);
            }}>{t("newMessagesAvailable")}</button>}
            {messages && <Pagination className={styles.pagination} page={messagePage} totalPages={messages.totalPages} label={t("messagesPagination")} busy={messagesLoading || sending} previousLabel={t("newerMessages")} nextLabel={t("olderMessages")} onPageChange={setMessagePage} />}
            <form className={styles.composer} onSubmit={submit} aria-busy={sending}>
              {draft?.status === "unconfirmed" && !threadUnavailable && <p className={styles.unconfirmed} role="alert">{t("messageDeliveryUnconfirmed")}</p>}
              {sendError && !threadUnavailable && <RetryNotice className={`${styles.error} ${styles.sendError} ${lang === "en" ? styles.compactSendError : ""}`} messageClassName={lang === "en" ? styles.compactSendErrorText : undefined} message={t("sendMessageError")} retryLabel={t("retry")} disabled={sending || !body.trim()} busy={sending} onRetry={sendCurrentMessage} />}
              <input aria-label={t("messageText")} aria-describedby={threadUnavailable && messagesError ? "message-retry-messages" : undefined} value={body} maxLength={2000} readOnly={sending || threadUnavailable} onChange={event => setDraft(selected.id, event.target.value)} placeholder={t("messageText")} />
              <button type="submit" aria-busy={sending} disabled={!body.trim() || sending || threadUnavailable}>{sending ? t("loading") : t("sendMessage")}</button>
            </form>
          </>}
        </section>
      </div>
    </div>
  </main>;
}
