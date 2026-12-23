import { createContext } from 'react';

export interface AskRequest {
  id: number;
  kind: 'send' | 'open';
}

export interface AskFincheckValue {
  draft: string;
  setDraft: (value: string) => void;
  request: AskRequest | null;
  send: () => void;
  openChat: () => void;
}

export const AskFincheckContext = createContext<AskFincheckValue | null>(null);
