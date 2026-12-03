import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { messagePageSize, sendMessage, type Message } from "../api/messages.api";
import { useAuth } from "./AuthContext";

type MessageDraft = { text: string; status: "editing" | "sending" | "failed" };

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
  reconcileMessages: (conversationId: number, received: readonly Message[] | null) => void;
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

  const reconcileMessages = useCallback((conversationId: number, received: readonly Message[] | null) => {
    const receivedIds = received && new Set(received.map(message => message.id));
    setSession(current => {
      if (current.generation !== session.generation) return current;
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
      if (current.drafts.get(conversationId)?.status === "sending") return current;
      const drafts = new Map(current.drafts);
      if (text) drafts.set(conversationId, { text, status: "editing" });
      else drafts.delete(conversationId);
      return { ...current, drafts };
    });
  }

  async function sendDraft(conversationId: number) {
    const draft = session.drafts.get(conversationId);
    if (session.ownerId === null || !draft?.text.trim() || draft.status === "sending" || submittedDrafts.current.has(draft)) return;
    submittedDrafts.current.add(draft);
    const pending: MessageDraft = { text: draft.text, status: "sending" };
    setSession(current => {
      if (current.generation !== session.generation || current.drafts.get(conversationId) !== draft) return current;
      return { ...current, drafts: new Map(current.drafts).set(conversationId, pending) };
    });

    const settle = (delivered: boolean, message?: Message) => setSession(current => {
      if (current.generation !== session.generation || current.drafts.get(conversationId) !== pending) return current;
      const drafts = new Map(current.drafts);
      if (!delivered) {
        drafts.set(conversationId, { text: draft.text, status: "failed" });
        return { ...current, drafts };
      }
      drafts.delete(conversationId);
      const deliveries = new Map(current.deliveries);
      deliveries.set(conversationId, (deliveries.get(conversationId) ?? 0) + 1);
      let confirmedMessages = current.confirmedMessages;
      if (message && Number.isSafeInteger(message.id) && message.id > 0 &&
        message.conversationId === conversationId && message.senderId === current.ownerId) {
        const messages = current.confirmedMessages.get(conversationId) ?? [];
        confirmedMessages = new Map(confirmedMessages).set(conversationId, [...messages, message].slice(-messagePageSize));
      }
      return { ...current, drafts, deliveries, confirmedMessages };
    });

    try {
      const { data } = await sendMessage(conversationId, draft.text.trim());
      settle(true, data);
    } catch {
      settle(false);
    }
  }

  return <MessageDraftContext.Provider value={{ drafts: session.drafts, deliveries: session.deliveries, confirmedMessages: session.confirmedMessages, reconcileMessages, setDraft, sendDraft }}>{children}</MessageDraftContext.Provider>;
}

export function useMessageDrafts() {
  const context = useContext(MessageDraftContext);
  if (!context) throw new Error("useMessageDrafts requires MessageDraftProvider");
  return context;
}
