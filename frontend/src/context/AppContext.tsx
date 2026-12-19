// Session state for the prototype: simulated role, conversations and the claim in focus.
// Held in memory only; a refresh resets it.
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import type { AppUser, ChatMessage, Conversation, Role } from "@/types";
import { USERS } from "@/data/users";
import { ApiError, ask } from "@/services/api";

interface State {
  role: Role;
  conversations: Conversation[];
  activeByRole: Record<Role, string>;
  focusClaimId: string | null;
  pendingConversationId: string | null;
  failNext: boolean;
}

interface AppContextValue {
  role: Role;
  user: AppUser;
  conversations: Conversation[];
  active: Conversation;
  focusClaimId: string | null;
  pending: boolean;
  failNext: boolean;
  setRole: (role: Role) => void;
  setFocusClaim: (id: string | null) => void;
  setFailNext: (v: boolean) => void;
  newConversation: () => void;
  selectConversation: (id: string) => void;
  send: (question: string, options?: { role?: Role; fresh?: boolean }) => Promise<void>;
  retry: (messageId: string) => Promise<void>;
}

const Ctx = createContext<AppContextValue | null>(null);

const blank = (id: string, role: Role): Conversation => ({ id, role, title: "New conversation", startedLabel: "Now", messages: [] });

function initialState(): State {
  return {
    role: "executive",
    conversations: [
      blank("conv-new-customer", "customer"),
      blank("conv-new-executive", "executive"),
      blank("conv-new-manager", "manager"),
    ],
    activeByRole: { customer: "conv-new-customer", executive: "conv-new-executive", manager: "conv-new-manager" },
    focusClaimId: null,
    pendingConversationId: null,
    failNext: false,
  };
}

const clock = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export function AppProvider({ children }: { children: ReactNode }) {
  const ref = useRef<State | null>(null);
  ref.current ??= initialState();
  const [state, setState] = useState<State>(ref.current);
  const counter = useRef(0);

  const update = useCallback((fn: (s: State) => State) => {
    const next = fn(ref.current ?? initialState());
    ref.current = next;
    setState(next);
  }, []);
  const nextId = useCallback((prefix: string) => {
    counter.current += 1;
    return `${prefix}-${counter.current}`;
  }, []);

  const appendMessage = useCallback(
    (conversationId: string, message: ChatMessage) =>
      update((s) => ({
        ...s,
        conversations: s.conversations.map((c) =>
          c.id === conversationId
            ? { ...c, title: c.messages.length === 0 ? message.text : c.title, messages: [...c.messages, message] }
            : c,
        ),
      })),
    [update],
  );

  const createConversation = useCallback(
    (role: Role) => {
      const id = nextId("conv");
      update((s) => ({
        ...s,
        conversations: [blank(id, role), ...s.conversations],
        activeByRole: { ...s.activeByRole, [role]: id },
      }));
      return id;
    },
    [nextId, update],
  );

  const setRole = useCallback((role: Role) => update((s) => ({ ...s, role, focusClaimId: null })), [update]);

  const runAsk = useCallback(
    async (conversationId: string, question: string, role: Role) => {
      const s = ref.current;
      if (!s) return;
      update((st) => ({ ...st, pendingConversationId: conversationId, failNext: false }));
      try {
        const answer = await ask({ question, role, userId: USERS[role].id, claimId: s.focusClaimId, conversationId });
        appendMessage(conversationId, { id: nextId("msg"), author: "assistant", text: answer.answer, time: clock(), answer, error: null });
      } catch (e) {
        const error = e instanceof ApiError ? e.message : "Something went wrong while getting the answer.";
        appendMessage(conversationId, { id: nextId("msg"), author: "assistant", text: question, time: clock(), answer: null, error });
      } finally {
        update((st) => ({ ...st, pendingConversationId: null }));
      }
    },
    [appendMessage, nextId, update],
  );

  const send = useCallback<AppContextValue["send"]>(
    async (question, options) => {
      const text = question.trim();
      const s = ref.current;
      if (!text || !s || s.pendingConversationId) return;
      const role = options?.role ?? s.role;
      if (role !== s.role) setRole(role);
      let conversationId = s.activeByRole[role];
      const current = s.conversations.find((c) => c.id === conversationId);
      if (options?.fresh && current && current.messages.length > 0) conversationId = createConversation(role);
      appendMessage(conversationId, { id: nextId("msg"), author: "user", text, time: clock(), answer: null, error: null });
      await runAsk(conversationId, text, role);
    },
    [appendMessage, createConversation, nextId, runAsk, setRole],
  );

  const retry = useCallback<AppContextValue["retry"]>(
    async (messageId) => {
      const s = ref.current;
      if (!s || s.pendingConversationId) return;
      const conversation = s.conversations.find((c) => c.messages.some((m) => m.id === messageId));
      const failed = conversation?.messages.find((m) => m.id === messageId);
      if (!conversation || !failed) return;
      update((st) => ({
        ...st,
        conversations: st.conversations.map((c) =>
          c.id === conversation.id ? { ...c, messages: c.messages.filter((m) => m.id !== messageId) } : c,
        ),
      }));
      await runAsk(conversation.id, failed.text, conversation.role);
    },
    [runAsk, update],
  );

  const value = useMemo<AppContextValue>(() => {
    const active =
      state.conversations.find((c) => c.id === state.activeByRole[state.role]) ?? blank(`conv-new-${state.role}`, state.role);
    return {
      role: state.role,
      user: USERS[state.role],
      conversations: state.conversations.filter((c) => c.role === state.role && c.messages.length > 0),
      active,
      focusClaimId: state.focusClaimId,
      pending: state.pendingConversationId === active.id,
      failNext: state.failNext,
      setRole,
      setFocusClaim: (id) => update((s) => ({ ...s, focusClaimId: id })),
      setFailNext: (v) => update((s) => ({ ...s, failNext: v })),
      newConversation: () => {
        const s = ref.current;
        const current = s?.conversations.find((c) => c.id === s.activeByRole[s.role]);
        if (s && current && current.messages.length > 0) createConversation(s.role);
      },
      selectConversation: (id) => update((s) => ({ ...s, activeByRole: { ...s.activeByRole, [s.role]: id } })),
      send,
      retry,
    };
  }, [state, setRole, update, createConversation, send, retry]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppContextValue {
  const value = useContext(Ctx);
  if (!value) throw new Error("useApp must be used inside AppProvider");
  return value;
}
