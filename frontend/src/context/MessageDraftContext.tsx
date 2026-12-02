import { createContext, useContext, useState, type ReactNode } from "react";
import { useAuth } from "./AuthContext";

type MessageDraft = { text: string };

type DraftSession = {
  ownerId: number | null;
  generation: symbol;
  drafts: ReadonlyMap<number, MessageDraft>;
};

type MessageDrafts = {
  drafts: DraftSession["drafts"];
  setDraft: (conversationId: number, text: string, submittedDraft?: MessageDraft) => void;
};

const MessageDraftContext = createContext<MessageDrafts | null>(null);

function createDraftSession(ownerId: number | null): DraftSession {
  return { ownerId, generation: Symbol(), drafts: new Map() };
}

export function MessageDraftProvider({ children }: { children: ReactNode }) {
  const { isAuth, user } = useAuth();
  const ownerId = isAuth ? user?.id ?? null : null;
  const [session, setSession] = useState(() => createDraftSession(ownerId));
  if (session.ownerId !== ownerId) setSession(createDraftSession(ownerId));

  function setDraft(conversationId: number, text: string, submittedDraft?: MessageDraft) {
    setSession(current => {
      if (current.ownerId === null || current.generation !== session.generation) return current;
      if (submittedDraft && current.drafts.get(conversationId) !== submittedDraft) return current;
      const drafts = new Map(current.drafts);
      if (text) drafts.set(conversationId, { text });
      else drafts.delete(conversationId);
      return { ...current, drafts };
    });
  }

  return <MessageDraftContext.Provider value={{ drafts: session.drafts, setDraft }}>{children}</MessageDraftContext.Provider>;
}

export function useMessageDrafts() {
  const context = useContext(MessageDraftContext);
  if (!context) throw new Error("useMessageDrafts requires MessageDraftProvider");
  return context;
}
