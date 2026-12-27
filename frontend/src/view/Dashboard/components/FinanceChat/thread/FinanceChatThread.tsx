import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent, RefObject, TransitionEvent } from 'react';
import { CrossCircledIcon, PaperPlaneIcon } from '@radix-ui/react-icons';
import { Button } from '../../../../components/Button';
import { SparklesIcon } from '../../../../components/icons/SparklesIcon';
import { GradientBorder } from '../GradientBorder';
import { useDashboard } from '../../DasboardContext/useDashboard';
import cn from '../../../../../utils/cn';
import type { AssistantThreadItem, ErrorThreadItem, ThreadItem } from './types';
import { createMockReply, isAbortError, replyErrorMessage, revealReplyText } from './mockReplies';

const EXAMPLE_QUESTION = 'Qual é o saldo das minhas contas?';

function createId() {
  return crypto.randomUUID();
}

function retryElementId(uid: string, itemId: string) {
  return `${uid}-retry-${itemId}`;
}

function upsertAssistant(
  items: ThreadItem[],
  id: string,
  text: string,
  streaming: boolean,
): ThreadItem[] {
  const next: AssistantThreadItem = {
    id, kind: 'assistant', text, streaming,
  };
  if (!items.some((item) => item.id === id)) return [...items, next];
  return items.map((item) => (item.id === id ? next : item));
}

function withFailedReply(items: ThreadItem[], errorId: string, retryText: string, text: string): ThreadItem[] {
  const exists = items.some((item) => item.id === errorId && item.kind === 'error');

  if (!exists) {
    return [...items, {
      id: errorId, kind: 'error', text, retryText,
    }];
  }

  return items.map((item) => {
    if (item.id !== errorId || item.kind !== 'error') return item;
    return { ...item, text, retryText };
  });
}

interface EmptyThreadProps {
  onUseExample: (question: string) => void;
}

function EmptyThread({ onUseExample }: EmptyThreadProps) {
  return (
    <div className="flex h-full min-h-full flex-col justify-center px-4 py-6">
      <div className="flex min-w-0 items-start gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold tracking-[-0.5px] text-teal-900">Finny</p>
          <p className="mt-1 text-sm tracking-[-0.5px] text-gray-800 [overflow-wrap:anywhere]">
            Posso falar do saldo das suas contas e dos lançamentos deste mês.
          </p>
          <Button
            type="button"
            variant="ghost"
            className="mt-3 h-auto min-h-12 w-fit max-w-full justify-start whitespace-normal px-4 py-3 text-left text-sm tracking-[-0.5px]"
            aria-label={`Perguntar ao Finny: ${EXAMPLE_QUESTION}`}
            onClick={() => onUseExample(EXAMPLE_QUESTION)}
          >
            {EXAMPLE_QUESTION}
          </Button>
        </div>
      </div>
    </div>
  );
}

interface ThreadItemViewProps {
  item: ThreadItem;
  retryDomId: string;
  retryDisabled: boolean;
  areValuesVisible: boolean;
  onRetry: (item: ErrorThreadItem) => void;
}

function ThreadItemView({
  item, retryDomId, retryDisabled, areValuesVisible, onRetry,
}: ThreadItemViewProps) {
  if (item.kind === 'error') {
    return (
      <li className="flex min-w-0 items-start gap-3">
        <div className="flex w-fit min-w-0 max-w-[calc(100%-3.5rem)] flex-col rounded-2xl border border-red-900 bg-white px-4 py-3 text-sm tracking-[-0.5px] text-gray-800 [overflow-wrap:anywhere]">
          <p className="text-xs font-bold tracking-[-0.5px] text-teal-900">Finny</p>
          <p role="alert" className="mt-1 min-w-0 whitespace-pre-wrap">
            {item.text}
          </p>
          <Button
            type="button"
            variant="ghost"
            id={retryDomId}
            className="mt-3 px-4"
            disabled={retryDisabled}
            aria-label={`Tentar de novo a mensagem: ${item.retryText}`}
            onClick={() => onRetry(item)}
          >
            Tentar de novo
          </Button>
        </div>
      </li>
    );
  }

  const isUser = item.kind === 'user';
  const streaming = item.kind === 'assistant' && Boolean(item.streaming);

  if (!isUser) {
    return (
      <li className="flex min-w-0 items-start gap-3">
        <div className="min-w-0 max-w-[calc(100%-3.5rem)]">
          <p className="text-xs font-bold tracking-[-0.5px] text-teal-900">Finny</p>
          <p
            aria-busy={streaming || undefined}
            aria-hidden={streaming || undefined}
            className={cn(
              'mt-1 w-fit min-w-0 max-w-full whitespace-pre-wrap rounded-2xl bg-white px-4 py-3 text-sm tracking-[-0.5px] text-gray-800 [overflow-wrap:anywhere]',
              !areValuesVisible && 'blur-md select-none',
            )}
          >
            {item.text}
          </p>
        </div>
      </li>
    );
  }

  return (
    <li className="flex min-w-0 justify-end">
      <p className="w-fit min-w-0 max-w-[85%] whitespace-pre-wrap rounded-2xl bg-teal-900 px-4 py-3 text-sm tracking-[-0.5px] text-white [overflow-wrap:anywhere]">
        <span className="sr-only">Você: </span>
        {item.text}
      </p>
    </li>
  );
}

interface ComposerShift {
  x: number;
  y: number;
}

interface FinanceChatThreadProps {
  seed?: string;
  seedId?: number;
  composerRef: RefObject<HTMLFormElement>;
  shift: ComposerShift;
  slideMs: number;
  composerSettled: boolean;
  composerAnimated: boolean;
  composerDocked: boolean;
  messagesRevealed: boolean;
  onComposerTransitionEnd: (event: TransitionEvent<HTMLFormElement>) => void;
}

export function FinanceChatThread({
  seed = '',
  seedId = 0,
  composerRef,
  shift,
  slideMs,
  composerSettled,
  composerAnimated,
  composerDocked,
  messagesRevealed,
  onComposerTransitionEnd,
}: FinanceChatThreadProps): JSX.Element {
  const uid = useId();
  const fieldId = `${uid}-message`;
  const fieldErrorId = `${uid}-error`;
  const listRef = useRef<HTMLDivElement>(null);
  const isPendingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const focusTargetRef = useRef<string | null>(null);
  const runReplyRef = useRef<(text: string, errorItemId?: string) => Promise<void>>(async () => undefined);
  const { areValuesVisible } = useDashboard();
  const areValuesVisibleRef = useRef(areValuesVisible);

  const openingText = seed.trim();
  const [items, setItems] = useState<ThreadItem[]>(() => (
    openingText ? [{ id: `seed-${seedId}`, kind: 'user', text: openingText }] : []
  ));
  const [draft, setDraft] = useState('');
  const [seenSeedId, setSeenSeedId] = useState(seedId);
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [isPending, setIsPending] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [replyAnnouncement, setReplyAnnouncement] = useState('');

  if (seedId !== seenSeedId) {
    setSeenSeedId(seedId);
    setDraft(seed.trim() ? '' : seed);
    setFieldError(undefined);
  }

  useEffect(() => {
    areValuesVisibleRef.current = areValuesVisible;
  }, [areValuesVisible]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  useLayoutEffect(() => {
    const node = listRef.current;
    if (!node) return;
    node.inert = !messagesRevealed;
    node.scrollTop = node.scrollHeight;
  }, [items, isPending, isThinking, messagesRevealed]);

  useEffect(() => {
    if (isPending) return;
    const targetId = focusTargetRef.current;
    if (!targetId) return;
    focusTargetRef.current = null;
    document.getElementById(targetId)?.focus();
  }, [isPending, items]);

  async function runReply(text: string, errorItemId?: string) {
    if (isPendingRef.current) return;

    const controller = new AbortController();
    abortRef.current = controller;
    isPendingRef.current = true;
    setIsPending(true);
    setIsThinking(true);
    setReplyAnnouncement('Finny está pensando…');

    const assistantId = errorItemId ?? createId();

    try {
      const reply = await createMockReply(text, controller.signal);
      if (!mountedRef.current || controller.signal.aborted) return;

      setIsThinking(false);

      await revealReplyText(reply, (visible) => {
        if (!mountedRef.current || controller.signal.aborted) return;
        setItems((current) => upsertAssistant(current, assistantId, visible, visible !== reply));
      }, controller.signal);

      if (!mountedRef.current || controller.signal.aborted) return;
      setItems((current) => upsertAssistant(current, assistantId, reply, false));
      setReplyAnnouncement(
        areValuesVisibleRef.current
          ? reply
          : 'Finny respondeu. Os valores estão ocultos.',
      );
      focusTargetRef.current = fieldId;
    } catch (error) {
      if (!mountedRef.current || controller.signal.aborted || isAbortError(error)) return;
      const errorId = errorItemId ?? createId();
      setReplyAnnouncement('');
      setItems((current) => withFailedReply(current, errorId, text, replyErrorMessage(error)));
      focusTargetRef.current = retryElementId(uid, errorId);
    } finally {
      if (abortRef.current === controller) {
        isPendingRef.current = false;
        if (mountedRef.current) {
          setIsPending(false);
          setIsThinking(false);
        }
      }
    }
  }

  runReplyRef.current = runReply;

  useEffect(() => {
    const trimmed = seed.trim();
    if (!trimmed) return undefined;

    void runReplyRef.current(trimmed);

    return () => {
      abortRef.current?.abort();
      isPendingRef.current = false;
    };
  }, [seed]);

  function handleUseExample(question: string) {
    setDraft(question);
    setFieldError(undefined);
    document.getElementById(fieldId)?.focus();
  }

  function handleDraftChange(value: string) {
    setDraft(value);
    if (value.trim()) setFieldError(undefined);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPendingRef.current) return;

    const trimmed = draft.trim();

    if (!trimmed) {
      setFieldError('Escreva uma mensagem para enviar.');
      document.getElementById(fieldId)?.focus();
      return;
    }

    setFieldError(undefined);
    setDraft('');
    setReplyAnnouncement('');
    setItems((current) => [...current, { id: createId(), kind: 'user', text: trimmed }]);
    void runReply(trimmed);
  }

  function handleRetry(item: ErrorThreadItem) {
    if (isPendingRef.current) return;
    void runReply(item.retryText, item.id);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }

  const composerStyle = {
    transform: composerSettled
      ? 'translate3d(0, 0, 0)'
      : `translate3d(${shift.x}px, ${shift.y}px, 0)`,
    transitionProperty: 'transform',
    transitionDuration: composerAnimated ? `${slideMs}ms` : '0ms',
    transitionTimingFunction: 'cubic-bezier(0, 0, 0.2, 1)',
  };

  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden">
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {replyAnnouncement}
      </p>
      <div
        ref={listRef}
        role="log"
        aria-label="Conversa"
        aria-busy={isThinking}
        tabIndex={0}
        className={cn(
          'min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain pb-4 transition-opacity duration-300 ease-out motion-reduce:delay-0 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-teal-900 max-md:pb-24',
          messagesRevealed ? 'opacity-100 delay-100' : 'pointer-events-none opacity-0 delay-0',
        )}
      >
        {items.length === 0 && !isThinking ? (
          <EmptyThread onUseExample={handleUseExample} />
        ) : (
          <>
            {!areValuesVisible && items.some((item) => item.kind === 'assistant') && (
              <p className="px-4 pt-4 text-xs tracking-[-0.5px] text-gray-600">
                Os valores estão ocultos.
              </p>
            )}
            <ol className="flex flex-col gap-3 px-4 py-4">
              {items.map((item) => (
                <ThreadItemView
                  key={item.id}
                  item={item}
                  retryDomId={retryElementId(uid, item.id)}
                  retryDisabled={isPending}
                  areValuesVisible={areValuesVisible}
                  onRetry={handleRetry}
                />
              ))}
              {isThinking && (
                <li aria-hidden="true" className="flex min-w-0 items-start gap-3">
                  <p className="w-fit min-w-0 max-w-[calc(100%-3.5rem)] rounded-2xl bg-white px-4 py-3 text-sm tracking-[-0.5px] text-gray-600">
                    Finny está pensando…
                  </p>
                </li>
              )}
            </ol>
          </>
        )}
      </div>

      <form
        ref={composerRef}
        style={composerStyle}
        className={cn(
          'relative z-10 flex min-w-0 shrink-0 flex-col max-md:fixed max-md:bottom-4 max-md:left-4 max-md:right-20 max-md:z-30 max-md:gap-0 max-md:border-0 max-md:bg-transparent max-md:p-0 max-md:!transform-none',
          composerDocked
            ? 'gap-0 border-0 bg-transparent p-0'
            : 'gap-2 border-t border-gray-200 bg-white py-3 pl-4 pr-20',
        )}
        onSubmit={handleSubmit}
        onTransitionEnd={onComposerTransitionEnd}
        aria-busy={isThinking}
      >
        <label htmlFor={fieldId} className="sr-only">
          Mensagem para o Finny
        </label>
        <GradientBorder className={cn('max-md:h-12', fieldError && 'from-red-900 via-red-400 to-red-900')}>
          <div className={cn(
            'flex gap-2 rounded-[15px] px-3 max-md:h-full max-md:items-center max-md:py-0',
            composerDocked ? 'h-12 items-center py-0' : 'items-start py-3',
            isThinking && 'bg-gray-100',
          )}
          >
            <SparklesIcon className={cn('h-5 w-5 shrink-0 text-teal-800 max-md:mt-0', composerDocked ? 'mt-0' : 'mt-0.5')} />
            <textarea
              id={fieldId}
              name="message"
              rows={2}
              value={draft}
              placeholder="Pergunte ao Finny…"
              disabled={isThinking}
              autoComplete="off"
              enterKeyHint="send"
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={fieldError ? fieldErrorId : undefined}
              onChange={(event) => handleDraftChange(event.target.value)}
              onKeyDown={handleKeyDown}
              className={cn(
                'w-full min-w-0 flex-1 resize-none bg-transparent text-sm leading-5 tracking-[-0.5px] text-gray-800 [overflow-wrap:anywhere] placeholder:text-gray-600 focus-visible:outline-none disabled:cursor-not-allowed disabled:text-gray-400 max-md:h-5 max-md:max-h-5 max-md:min-h-0 max-md:overflow-hidden max-md:py-0',
                composerDocked
                  ? 'h-5 max-h-5 min-h-0 overflow-hidden py-0'
                  : 'max-h-32 overflow-y-auto py-0.5 md:min-h-[44px]',
              )}
            />
            {draft.trim() && (
              <button
                type="submit"
                aria-label="Enviar mensagem"
                disabled={isPending}
                className={cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-teal-900 hover:bg-teal-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900 disabled:cursor-not-allowed disabled:text-gray-400 max-md:mt-0',
                  composerDocked ? 'mt-0' : 'mt-auto',
                )}
              >
                <PaperPlaneIcon className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </GradientBorder>

        {fieldError && (
          <p id={fieldErrorId} role="alert" className={cn('flex items-start gap-2 text-xs text-red-900 max-md:absolute max-md:bottom-full max-md:left-0 max-md:right-0 max-md:mb-1', composerDocked && 'md:hidden')}>
            <CrossCircledIcon aria-hidden="true" className="mt-0.5 shrink-0" />
            <span className="min-w-0 [overflow-wrap:anywhere]">{fieldError}</span>
          </p>
        )}
      </form>
    </div>
  );
}
