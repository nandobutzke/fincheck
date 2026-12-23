import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent, KeyboardEvent, TransitionEvent } from 'react';
import { Cross2Icon, PaperPlaneIcon } from '@radix-ui/react-icons';
import { SparklesIcon } from '../../../components/icons/SparklesIcon';
import cn from '../../../../utils/cn';
import { useAskFincheck } from './useAskFincheck';
import { FinnyMark } from './FinnyMark';
import { GradientBorder } from './GradientBorder';
import { FinanceChatThread } from './thread/FinanceChatThread';

const PROMPT_ID = 'ask-fincheck';
const SLIDE_MS = 300;

type Phase = 'closed' | 'opening' | 'armed' | 'open' | 'closing';

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(prefersReducedMotion);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

function documentOffsetTop(node: HTMLElement) {
  let top = 0;
  let current: HTMLElement | null = node;
  while (current) {
    top += current.offsetTop;
    const parent = current.offsetParent;
    current = parent instanceof HTMLElement ? parent : null;
  }
  return top;
}

function revealComposer(composer: HTMLElement) {
  const top = documentOffsetTop(composer);
  const bottom = top + composer.offsetHeight;
  const visible = top >= window.scrollY && bottom <= window.scrollY + window.innerHeight;
  if (visible) return;
  composer.scrollIntoView({ block: 'end', inline: 'nearest' });
}

interface Shift {
  x: number;
  y: number;
}

const NO_SHIFT: Shift = { x: 0, y: 0 };

function chatField(form: HTMLElement | null) {
  const field = form?.querySelector('[data-chat-field]');
  return field instanceof HTMLElement ? field : null;
}

function readShift(node: HTMLElement): Shift {
  const raw = getComputedStyle(node).transform;
  if (!raw || raw === 'none') return NO_SHIFT;
  const matrix = new DOMMatrix(raw);
  return { x: matrix.m41, y: matrix.m42 };
}

function shiftBetween(field: HTMLElement, anchor: HTMLElement): Shift {
  const from = field.getBoundingClientRect();
  const to = anchor.getBoundingClientRect();
  return { x: to.left - from.left, y: to.top - from.top };
}

interface FinanceChatPanelProps {
  onCoverChange?: (covered: boolean) => void;
}

export function FinanceChatPanel({ onCoverChange }: FinanceChatPanelProps) {
  const titleId = useId();
  const descriptionId = useId();
  const promptRef = useRef<HTMLInputElement>(null);
  const askFormRef = useRef<HTMLFormElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const composerRef = useRef<HTMLFormElement>(null);
  const phaseRef = useRef<Phase>('closed');
  const pendingFocusAsk = useRef(false);
  const focusedSession = useRef(0);
  const seenRequest = useRef(0);

  const { draft, setDraft, request } = useAskFincheck();
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const [phase, setPhase] = useState<Phase>('closed');
  const [seed, setSeed] = useState('');
  const [seedId, setSeedId] = useState(0);
  const [session, setSession] = useState(0);
  const [shift, setShift] = useState<Shift>(NO_SHIFT);
  const [docked, setDocked] = useState(false);
  const [closeStage, setCloseStage] = useState<'idle' | 'hold' | 'run'>('idle');
  const [placed, setPlaced] = useState(false);
  const closeOriginRef = useRef<DOMRect | null>(null);
  const closeLayoutRef = useRef<Shift>(NO_SHIFT);
  const closeHoldRef = useRef<Shift | null>(null);
  const closeStageRef = useRef(closeStage);
  const reduceMotion = usePrefersReducedMotion();

  phaseRef.current = phase;
  closeStageRef.current = closeStage;
  const covered = phase !== 'closed';
  const revealed = phase === 'open';
  const composerSettled = phase === 'open';
  const composerAnimated = !reduceMotion && (
    phase === 'armed'
    || phase === 'open'
    || (phase === 'closing' && closeStage === 'run')
  );
  const composerDocked = docked && phase === 'closing';

  useLayoutEffect(() => {
    onCoverChange?.(covered);
  }, [covered, onCoverChange]);

  useEffect(() => () => onCoverChange?.(false), [onCoverChange]);

  useLayoutEffect(() => {
    const form = askFormRef.current;
    if (form) form.inert = covered;
  }, [covered]);

  useLayoutEffect(() => {
    const header = headerRef.current;
    if (header) header.inert = !revealed;
  }, [revealed]);

  useEffect(() => {
    if (phase !== 'closed' || !pendingFocusAsk.current) return;
    pendingFocusAsk.current = false;
    promptRef.current?.focus();
  }, [phase]);

  useLayoutEffect(() => {
    if (phase !== 'opening') return undefined;
    const shell = shellRef.current;
    const composer = composerRef.current;
    if (!shell || !composer) return undefined;

    if (prefersReducedMotion()) {
      setPlaced(true);
      setPhase('open');
      return undefined;
    }

    const field = chatField(composer);
    const anchor = chatField(askFormRef.current);
    const fixed = getComputedStyle(composer).position === 'fixed';
    setShift(field && anchor && !fixed ? shiftBetween(field, anchor) : NO_SHIFT);
    setPlaced(true);
    const frame = requestAnimationFrame(() => setPhase('armed'));
    return () => cancelAnimationFrame(frame);
  }, [phase]);

  useLayoutEffect(() => {
    if (phase !== 'armed') return undefined;
    const frame = requestAnimationFrame(() => setPhase('open'));
    return () => cancelAnimationFrame(frame);
  }, [phase]);

  useLayoutEffect(() => {
    if (phase !== 'closing' || closeStage !== 'hold') return undefined;
    const composer = composerRef.current;
    const field = chatField(composer);
    const origin = closeOriginRef.current;
    if (!composer || !field || !origin) return undefined;

    if (!closeHoldRef.current) {
      const applied = readShift(composer);
      const visual = field.getBoundingClientRect();
      const layout = {
        x: visual.left - applied.x,
        y: visual.top - applied.y,
      };
      closeLayoutRef.current = layout;
      closeHoldRef.current = {
        x: origin.left - layout.x,
        y: origin.top - layout.y,
      };
      setShift(closeHoldRef.current);
      return undefined;
    }

    const frame = requestAnimationFrame(() => {
      const anchor = chatField(askFormRef.current);
      if (!anchor || phaseRef.current !== 'closing') return;
      const anchorRect = anchor.getBoundingClientRect();
      const parked = closeLayoutRef.current;
      setShift({
        x: anchorRect.left - parked.x,
        y: anchorRect.top - parked.y,
      });
      setCloseStage('run');
    });
    return () => cancelAnimationFrame(frame);
  }, [phase, closeStage, shift]);

  useEffect(() => {
    if (phase !== 'closing') return undefined;
    const timeoutId = window.setTimeout(() => {
      if (phaseRef.current !== 'closing') return;
      pendingFocusAsk.current = true;
      phaseRef.current = 'closed';
      setDraft('');
      setDocked(false);
      setCloseStage('idle');
      setShift(NO_SHIFT);
      setPhase('closed');
    }, SLIDE_MS + 180);
    return () => window.clearTimeout(timeoutId);
  }, [phase, setDraft]);

  useLayoutEffect(() => {
    if (!placed || phase === 'closed' || phase === 'closing') return;
    if (focusedSession.current === session) return;
    const field = composerRef.current?.querySelector('textarea');
    if (!(field instanceof HTMLTextAreaElement)) return;
    focusedSession.current = session;
    field.focus();
    const end = field.value.length;
    field.setSelectionRange(end, end);
  }, [placed, phase, session]);

  useEffect(() => {
    if (phase !== 'open') return undefined;
    const composer = composerRef.current;
    if (!composer) return undefined;
    const frame = window.requestAnimationFrame(() => revealComposer(composer));
    return () => window.cancelAnimationFrame(frame);
  }, [phase]);

  function finishClose() {
    if (phaseRef.current === 'closed') return;
    phaseRef.current = 'closed';
    pendingFocusAsk.current = true;
    setDraft('');
    setDocked(false);
    setCloseStage('idle');
    setShift(NO_SHIFT);
    setPhase('closed');
  }

  function closeChat() {
    const current = phaseRef.current;
    if (current === 'closed' || current === 'closing') return;

    if (prefersReducedMotion()) {
      finishClose();
      return;
    }

    const composer = composerRef.current;
    if (!composer) {
      finishClose();
      return;
    }

    const fixed = getComputedStyle(composer).position === 'fixed';
    if (fixed) {
      setDocked(false);
      setShift(NO_SHIFT);
      setCloseStage('run');
      phaseRef.current = 'closing';
      setPhase('closing');
      return;
    }

    const field = chatField(composer);
    const anchor = chatField(askFormRef.current);
    if (!field || !anchor) {
      finishClose();
      return;
    }

    closeOriginRef.current = field.getBoundingClientRect();
    closeHoldRef.current = null;
    setShift(NO_SHIFT);
    setDocked(true);
    setCloseStage('hold');
    phaseRef.current = 'closing';
    setPhase('closing');
  }

  function beginOpen() {
    setSession((id) => id + 1);
    setShift(NO_SHIFT);
    setDocked(false);
    setCloseStage('idle');
    setPlaced(prefersReducedMotion());
    const nextPhase: Phase = prefersReducedMotion() ? 'open' : 'opening';
    phaseRef.current = nextPhase;
    setPhase(nextPhase);
  }

  function submitAsk(value: string) {
    const trimmed = value.trim();
    if (!trimmed) return;

    const current = phaseRef.current;
    if (current === 'opening' || current === 'armed' || current === 'open') return;

    setDraft('');
    setSeed(trimmed);
    setSeedId((id) => id + 1);
    beginOpen();
  }

  function openEmptyChat() {
    if (phaseRef.current !== 'closed') return;
    setSeed('');
    beginOpen();
  }

  const submitRef = useRef(submitAsk);
  const openEmptyRef = useRef(openEmptyChat);
  submitRef.current = submitAsk;
  openEmptyRef.current = openEmptyChat;

  useEffect(() => {
    if (!request || request.id === seenRequest.current) return;
    seenRequest.current = request.id;
    if (request.kind === 'open') {
      openEmptyRef.current();
      return;
    }
    submitRef.current(draftRef.current);
  }, [request]);

  function handlePromptChange(event: ChangeEvent<HTMLInputElement>) {
    setDraft(event.target.value);
  }

  function handlePromptKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape' && phaseRef.current !== 'closed') {
      event.preventDefault();
      closeChat();
      return;
    }
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    submitAsk(draft);
  }

  function handlePromptSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submitAsk(draft);
  }

  function handleShellKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    closeChat();
  }

  function handleComposerTransitionEnd(event: TransitionEvent<HTMLFormElement>) {
    if (event.target !== event.currentTarget) return;
    if (event.propertyName !== 'transform') return;
    if (phaseRef.current === 'closing') {
      if (closeStageRef.current !== 'run' || event.elapsedTime <= 0) return;
      finishClose();
      return;
    }
    if (phaseRef.current === 'open' && composerRef.current) {
      revealComposer(composerRef.current);
    }
  }

  return (
    <>
      <form
        ref={askFormRef}
        onSubmit={handlePromptSubmit}
        className={cn(
          'min-w-0 shrink-0 max-md:fixed max-md:bottom-4 max-md:left-4 max-md:right-20 max-md:z-30',
          covered && 'invisible pointer-events-none',
        )}
        aria-hidden={covered || undefined}
      >
        <label htmlFor={PROMPT_ID} className="sr-only">
          Pergunte ao Finny
        </label>
        <GradientBorder className="max-md:h-12">
          <div className="flex items-center gap-2 px-3 max-md:h-full md:h-12">
            <SparklesIcon className="h-5 w-5 shrink-0 text-teal-800" />
            <input
              ref={promptRef}
              id={PROMPT_ID}
              name="ask"
              value={draft}
              placeholder="Pergunte ao Finny…"
              autoComplete="off"
              enterKeyHint="send"
              onChange={handlePromptChange}
              onKeyDown={handlePromptKeyDown}
              className="h-full min-w-0 flex-1 bg-transparent text-sm tracking-[-0.5px] text-gray-800 [overflow-wrap:anywhere] placeholder:text-gray-600 focus-visible:outline-none"
            />
            {draft.trim() && (
              <button
                type="submit"
                aria-label="Enviar pergunta"
                className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full text-teal-900 hover:bg-teal-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900 md:flex"
              >
                <PaperPlaneIcon className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </GradientBorder>
      </form>

      {covered && (
        <div
          ref={shellRef}
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          data-chat-phase={phase}
          onKeyDown={handleShellKeyDown}
          className={cn(
            'absolute inset-0 z-20 flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl',
            !placed && 'invisible',
          )}
        >
          <div
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute inset-0 -z-10 rounded-2xl bg-gray-100 transition-opacity duration-300 ease-out motion-reduce:transition-none',
              revealed ? 'opacity-100' : 'opacity-0',
            )}
          />

          <header
            ref={headerRef}
            className={cn(
              'flex shrink-0 items-center justify-between gap-3 px-4 pb-3 pt-3 transition-opacity duration-200 ease-out motion-reduce:delay-0 motion-reduce:transition-none',
              revealed ? 'opacity-100 delay-150' : 'pointer-events-none opacity-0 delay-0',
            )}
          >
            <div className="flex min-w-0 items-center gap-3">
              <FinnyMark className="h-10" />
              <div className="min-w-0">
                <p id={titleId} className="text-lg font-bold tracking-[-1px] text-teal-900">
                  Finny
                </p>
                <p id={descriptionId} className="text-sm text-gray-600 [overflow-wrap:anywhere]">
                  Assistente das suas contas
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Fechar conversa"
              onClick={closeChat}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-800 hover:bg-gray-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900"
            >
              <Cross2Icon className="h-5 w-5" aria-hidden="true" />
            </button>
          </header>

          <div className="min-h-0 min-w-0 flex-1">
            <FinanceChatThread
              key={session}
              seed={seed}
              seedId={seedId}
              composerRef={composerRef}
              shift={shift}
              slideMs={SLIDE_MS}
              composerSettled={composerSettled}
              composerAnimated={composerAnimated}
              composerDocked={composerDocked}
              messagesRevealed={revealed}
              onComposerTransitionEnd={handleComposerTransitionEnd}
            />
          </div>
        </div>
      )}
    </>
  );
}
