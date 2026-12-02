import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { sendMessage } from "../api/messages.api";
import { useAuth } from "./AuthContext";

type MessageDraft = { text: string; status: "editing" | "sending" | "failed" };

type DraftSession = {
  ownerId: number | null;
  generation: symbol;
  drafts: ReadonlyMap<number, MessageDraft>;
  deliveries: ReadonlyMap<number, number>;
};

type MessageDrafts = {
  drafts: DraftSession["drafts"];
  deliveries: DraftSession["deliveries"];
  setDraft: (conversationId: number, text: string) => void;
  sendDraft: (conversationId: number) => Promise<void>;
};

const MessageDraftContext = createContext<MessageDrafts | null>(null);

function createDraftSession(ownerId: number | null): DraftSession {
  return { ownerId, generation: Symbol(), drafts: new Map(), deliveries: new Map() };
}

export function MessageDraftProvider({ children }: { children: ReactNode }) {
  const { isAuth, user } = useAuth();
  const ownerId = isAuth ? user?.id ?? null : null;
  const [session, setSession] = useState(() => createDraftSession(ownerId));
  const submittedDrafts = useRef(new WeakSet<MessageDraft>());
  if (session.ownerId !== ownerId) setSession(createDraftSession(ownerId));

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

    const settle = (delivered: boolean) => setSession(current => {
      if (current.generation !== session.generation || current.drafts.get(conversationId) !== pending) return current;
      const drafts = new Map(current.drafts);
      if (!delivered) {
        drafts.set(conversationId, { text: draft.text, status: "failed" });
        return { ...current, drafts };
      }
      drafts.delete(conversationId);
      const deliveries = new Map(current.deliveries);
      deliveries.set(conversationId, (deliveries.get(conversationId) ?? 0) + 1);
      return { ...current, drafts, deliveries };
    });

    try {
      await sendMessage(conversationId, draft.text.trim());
      settle(true);
    } catch {
      settle(false);
    }
  }

  return <MessageDraftContext.Provider value={{ drafts: session.drafts, deliveries: session.deliveries, setDraft, sendDraft }}>{children}</MessageDraftContext.Provider>;
}

export function useMessageDrafts() {
  const context = useContext(MessageDraftContext);
  if (!context) throw new Error("useMessageDrafts requires MessageDraftProvider");
  return context;
}
