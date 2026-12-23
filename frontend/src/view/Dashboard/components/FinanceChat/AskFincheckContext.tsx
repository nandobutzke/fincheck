import { useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AskFincheckContext } from './askFincheckState';
import type { AskRequest } from './askFincheckState';

export function AskFincheckProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState('');
  const [request, setRequest] = useState<AskRequest | null>(null);
  const nextId = useRef(0);

  const value = useMemo(() => ({
    draft,
    setDraft,
    request,
    send: () => {
      nextId.current += 1;
      setRequest({ id: nextId.current, kind: 'send' as const });
    },
    openChat: () => {
      nextId.current += 1;
      setRequest({ id: nextId.current, kind: 'open' as const });
    },
  }), [draft, request]);

  return (
    <AskFincheckContext.Provider value={value}>
      {children}
    </AskFincheckContext.Provider>
  );
}
