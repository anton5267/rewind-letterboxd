import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { isMessageAccessUnavailable, messagePageSize, sendMessage, type Message } from "../api/messages.api";
import { useAuth } from "./AuthContext";

export type MessageDraft = { text: string; status: "editing" | "sending" | "failed" | "unavailable" | "unconfirmed" };

type DraftSession = {
  ownerId: number | null;
  generation: symbol;
  drafts: ReadonlyMap<number, MessageDraft>;
  deliveries: ReadonlyMap<number, number>;
  confirmedMessages: ReadonlyMap<number, readonly Message[]>;
};

type MessageDrafts = {
  drafts: DraftSession["drafts"];
  deliveries: DraftSession["deliveries"];
  confirmedMessages: DraftSession["confirmedMessages"];
  reconcileMessages: (conversationId: number, received: readonly Message[] | null, lockedDraft?: MessageDraft) => void;
  setDraft: (conversationId: number, text: string) => void;
  sendDraft: (conversationId: number) => Promise<void>;
};

const MessageDraftContext = createContext<MessageDrafts | null>(null);

function createDraftSession(ownerId: number | null): DraftSession {
  return { ownerId, generation: Symbol(), drafts: new Map(), deliveries: new Map(), confirmedMessages: new Map() };
}

export function MessageDraftProvider({ children }: { children: ReactNode }) {
  const { isAuth, user } = useAuth();
  const ownerId = isAuth ? user?.id ?? null : null;
  const [session, setSession] = useState(() => createDraftSession(ownerId));
  const submittedDrafts = useRef(new WeakSet<MessageDraft>());
  if (session.ownerId !== ownerId) setSession(createDraftSession(ownerId));

  const reconcileMessages = useCallback((conversationId: number, received: readonly Message[] | null, lockedDraft?: MessageDraft) => {
    const receivedIds = received && new Set(received.map(message => message.id));
    setSession(current => {
      if (current.generation !== session.generation) return current;
      // Only a read started after this exact denial can unlock the composer.
      if (received && lockedDraft?.status === "unavailable" && current.drafts.get(conversationId) === lockedDraft) {
        const drafts = new Map(current.drafts);
        drafts.set(conversationId, { ...lockedDraft, status: "editing" });
        current = { ...current, drafts };
      }
      const confirmed = current.confirmedMessages.get(conversationId);
      if (!confirmed) return current;
      const remaining = receivedIds ? confirmed.filter(message => !receivedIds.has(message.id)) : [];
      if (remaining.length === confirmed.length) return current;
      const confirmedMessages = new Map(current.confirmedMessages);
      if (remaining.length > 0) confirmedMessages.set(conversationId, remaining);
      else confirmedMessages.delete(conversationId);
      return { ...current, confirmedMessages };
    });
  }, [session.generation]);

  function setDraft(conversationId: number, text: string) {
    setSession(current => {
      if (current.ownerId === null || current.generation !== session.generation) return current;
      const status = current.drafts.get(conversationId)?.status;
      if (status === "sending" || status === "unavailable") return current;
      const drafts = new Map(current.drafts);
      if (text) drafts.set(conversationId, { text, status: "editing" });
      else drafts.delete(conversationId);
      return { ...current, drafts };
    });
  }

  async function sendDraft(conversationId: number) {
    const draft = session.drafts.get(conversationId);
    if (session.ownerId === null || !draft?.text.trim() || draft.status === "sending" || draft.status === "unavailable" || submittedDrafts.current.has(draft)) return;
    submittedDrafts.current.add(draft);
    const pending: MessageDraft = { text: draft.text, status: "sending" };
    setSession(current => {
      if (current.generation !== session.generation || current.drafts.get(conversationId) !== draft) return current;
      return { ...current, drafts: new Map(current.drafts).set(conversationId, pending) };
    });

    const settle = (result: Message | "failed" | "unavailable" | "unconfirmed") => setSession(current => {
      if (current.generation !== session.generation || current.drafts.get(conversationId) !== pending) return current;
      const drafts = new Map(current.drafts);
      if (typeof result === "string") {
        drafts.set(conversationId, { text: draft.text, status: result });
        if (result === "unavailable") {
          const confirmedMessages = new Map(current.confirmedMessages);
          confirmedMessages.delete(conversationId);
          return { ...current, drafts, confirmedMessages };
        }
        return { ...current, drafts };
      }
      drafts.delete(conversationId);
      const deliveries = new Map(current.deliveries);
      deliveries.set(conversationId, (deliveries.get(conversationId) ?? 0) + 1);
      const messages = current.confirmedMessages.get(conversationId) ?? [];
      const confirmedMessages = new Map(current.confirmedMessages).set(conversationId, [...messages, result].slice(-messagePageSize));
      return { ...current, drafts, deliveries, confirmedMessages };
    });

    try {
      const text = draft.text.trim();
      const { data } = await sendMessage(conversationId, text);
      const confirmed = data && Number.isSafeInteger(data.id) && data.id > 0 &&
        data.conversationId === conversationId && data.senderId === session.ownerId && data.body === text;
      settle(confirmed ? data : "unconfirmed");
    } catch (error) {
      settle(isMessageAccessUnavailable(error) ? "unavailable" : "failed");
    }
  }

  return <MessageDraftContext.Provider value={{ drafts: session.drafts, deliveries: session.deliveries, confirmedMessages: session.confirmedMessages, reconcileMessages, setDraft, sendDraft }}>{children}</MessageDraftContext.Provider>;
}

export function useMessageDrafts() {
  const context = useContext(MessageDraftContext);
  if (!context) throw new Error("useMessageDrafts requires MessageDraftProvider");
  return context;
}
