import type { BankAccount } from '../../../../../app/entities/BankAccount';
import type { Transaction } from '../../../../../app/entities/Transaction';
import { TransactionType } from '../../../../../enums/TransactionType';
import { bankAccountsService } from '../../../../../services/bankAccountsService';
import { transactionsService } from '../../../../../services/transactionsService';
import { formatCurrency } from '../../../../../utils/formatCurrency';

const MOCK_REPLY_DELAY_MS = 600;
const CHUNK_REVEAL_MS = 80
const WORDS_PER_CHUNK = 3;
const SIMULATED_ERROR = 'simular erro';
const CONSULT_FAILED = 'Não consegui consultar suas contas e os lançamentos deste mês.';
const CAN_ANSWER = 'Posso falar do saldo atual das suas contas e dos lançamentos deste mês.';

class MockReplyError extends Error {
  constructor() {
    super(CONSULT_FAILED);
    this.name = 'MockReplyError';
  }
}

interface AccountSnapshot {
  name: string;
  balance: number;
}

interface MovementSnapshot {
  name: string;
  value: number;
  type: Transaction['type'];
}

type Topic = 'balance' | 'accounts' | 'income' | 'expenses';

const TOPIC_RULES: Array<{ topic: Topic; pattern: RegExp }> = [
  { topic: 'balance', pattern: /\b(saldo|saldos|dinheiro|quanto tenho|quanto eu tenho)\b/ },
  { topic: 'accounts', pattern: /\bcontas?\b/ },
  { topic: 'income', pattern: /\b(receitas?|recebi|recebemos|ganhos?|ganhei|entradas?|entrou|entraram)\b/ },
  { topic: 'expenses', pattern: /\b(despesas?|gast\w*)\b/ },
];

function wait(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }

    const timeoutId = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    function onAbort() {
      window.clearTimeout(timeoutId);
      reject(abortError());
    }

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function abortError() {
  return new DOMException('A consulta foi cancelada.', 'AbortError');
}

export function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === 'AbortError';
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function splitReplyChunks(text: string) {
  const words = text.match(/\S+\s*/g);
  if (!words) return text ? [text] : [];

  const chunks: string[] = [];
  let current = '';
  let count = 0;

  for (const word of words) {
    current += word;
    count += 1;
    const token = word.trim();
    const endedPhrase = /[.!?;:,]$/.test(token);
    if (count >= WORDS_PER_CHUNK || endedPhrase) {
      chunks.push(current);
      current = '';
      count = 0;
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

export async function revealReplyText(
  text: string,
  onChunk: (visible: string) => void,
  signal?: AbortSignal,
) {
  if (signal?.aborted) throw abortError();

  if (prefersReducedMotion()) {
    onChunk(text);
    return;
  }

  const chunks = splitReplyChunks(text);
  if (chunks.length === 0) {
    onChunk(text);
    return;
  }

  let visible = '';
  for (let index = 0; index < chunks.length; index += 1) {
    if (signal?.aborted) throw abortError();
    visible += chunks[index] ?? '';
    onChunk(visible);
    if (index < chunks.length - 1) {
      await wait(CHUNK_REVEAL_MS, signal);
    }
  }
}

export function replyErrorMessage(error: unknown) {
  if (error instanceof MockReplyError) return error.message;
  return CONSULT_FAILED;
}

function normalize(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function detectTopics(text: string): Topic[] {
  return TOPIC_RULES
    .filter((rule) => rule.pattern.test(text))
    .map((rule) => rule.topic);
}

function asksToChangeData(text: string) {
  return /\b(atualize|atualiza|atualizar|altere|altera|alterar|mude|muda|mudar|corrija|corrige|corrigir|apague|apaga|apagar|exclua|exclui|excluir|delete|deleta|deletar|remova|remove|remover|cadastre|cadastra|cadastrar|registre|registra|registrar|lance|lanca|lancar)\b/.test(text);
}

function asksForExtract(text: string) {
  return /\b(extrato|pdf)\b/.test(text);
}

function isOutsideProduct(text: string) {
  return /\b(orcamento|orcamentos|meta|metas|fatura|faturas|previsao|previsoes|prever|transferencia|transferencias|transferir|open finance|parcelamento|parcela|parcelas|recorrencia|recorrente|conciliacao)\b/.test(text);
}

function joinList(items: string[]) {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`;
}

function joinSentences(parts: Array<string | undefined>) {
  return parts
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .join(' ');
}

function periodLabel(date: Date) {
  const month = new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(date);
  return `${month} de ${date.getFullYear()}`;
}

function toAccountSnapshots(accounts: BankAccount[]): AccountSnapshot[] {
  return accounts.map((account) => ({
    name: account.name,
    balance: account.balance,
  }));
}

function toMovements(transactions: Transaction[]): MovementSnapshot[] {
  return transactions.map((transaction) => ({
    name: transaction.name,
    value: transaction.value,
    type: transaction.type,
  }));
}

function accountLabel(account: AccountSnapshot) {
  return account.name.trim() || 'Conta sem nome';
}

function describeBalances(accounts: AccountSnapshot[]) {
  const total = formatCurrency(accounts.reduce((sum, account) => sum + account.balance, 0));
  const listed = accounts.map((account) => (
    `${accountLabel(account)}, saldo atual ${formatCurrency(account.balance)}`
  ));

  return `Saldo total de ${total}. ${joinList(listed)}.`;
}

function describeMovement(
  movements: MovementSnapshot[],
  type: TransactionType,
  period: string,
  hasAccounts: boolean,
) {
  const matching = movements.filter((movement) => movement.type === type);
  const isExpense = type === TransactionType.EXPENSE;
  const plural = isExpense ? 'despesas' : 'receitas';
  const singular = isExpense ? 'despesa' : 'receita';

  if (matching.length === 0) {
    const nextStep = hasAccounts
      ? `Registre uma ${singular}.`
      : `Cadastre uma conta e registre uma ${singular}.`;
    return `Não há ${plural} em ${period}. ${nextStep}`;
  }

  const total = formatCurrency(matching.reduce((sum, movement) => sum + movement.value, 0));
  const [only] = matching;

  if (matching.length === 1 && only) {
    const name = only.name.trim() || singular;
    return `Em ${period}, a ${singular} ${name} foi de ${total}.`;
  }

  const count = `${matching.length} lançamentos`;
  if (matching.length <= 3) {
    const names = joinList(matching.map((movement) => movement.name.trim() || singular));
    return `Em ${period}, as ${plural} somam ${total} em ${count}: ${names}.`;
  }

  return `Em ${period}, as ${plural} somam ${total} em ${count}.`;
}

function describeMonthTotals(movements: MovementSnapshot[], period: string) {
  const income = movements
    .filter((movement) => movement.type === TransactionType.INCOME)
    .reduce((sum, movement) => sum + movement.value, 0);
  const expenses = movements
    .filter((movement) => movement.type === TransactionType.EXPENSE)
    .reduce((sum, movement) => sum + movement.value, 0);

  return `Em ${period}, as receitas somam ${formatCurrency(income)} e as despesas somam ${formatCurrency(expenses)}.`;
}

function summarize(accounts: AccountSnapshot[], movements: MovementSnapshot[], period: string) {
  if (accounts.length === 0 && movements.length === 0) {
    return 'Você ainda não tem contas nem lançamentos neste mês. Cadastre uma conta e registre uma receita ou uma despesa.';
  }

  const parts: string[] = [];

  if (accounts.length === 0) {
    parts.push('Você ainda não tem contas. Cadastre uma conta para eu falar do saldo atual.');
  } else {
    parts.push(describeBalances(accounts));
  }

  if (movements.length === 0) {
    parts.push(`Não há lançamentos em ${period}. Registre uma receita ou uma despesa.`);
  } else {
    parts.push(describeMonthTotals(movements, period));
  }

  return parts.join(' ');
}

function answerTopics(
  topics: Topic[],
  accounts: AccountSnapshot[],
  movements: MovementSnapshot[],
  period: string,
) {
  const parts: string[] = [];
  const hasAccounts = accounts.length > 0;

  if (topics.includes('balance') || topics.includes('accounts')) {
    parts.push(hasAccounts
      ? describeBalances(accounts)
      : 'Você ainda não tem contas. Cadastre uma conta para eu falar do saldo atual.');
  }

  if (topics.includes('income')) {
    parts.push(describeMovement(movements, TransactionType.INCOME, period, hasAccounts));
  }

  if (topics.includes('expenses')) {
    parts.push(describeMovement(movements, TransactionType.EXPENSE, period, hasAccounts));
  }

  return parts.join(' ');
}

function buildReply(
  message: string,
  accounts: BankAccount[],
  transactions: Transaction[],
  now: Date,
) {
  const normalized = normalize(message);
  const topics = detectTopics(normalized);
  const period = periodLabel(now);
  const accountSnapshots = toAccountSnapshots(Array.isArray(accounts) ? accounts : []);
  const movements = toMovements(Array.isArray(transactions) ? transactions : []);
  const preface = asksToChangeData(normalized) ? 'Não altero saldo nem lançamento.' : '';

  if (topics.length === 0 && asksForExtract(normalized)) {
    return joinSentences([preface, 'Não gero o PDF do extrato por aqui.', CAN_ANSWER]);
  }

  if (topics.length === 0 && isOutsideProduct(normalized)) {
    return joinSentences([preface, 'Não consulto isso.', CAN_ANSWER]);
  }

  const body = topics.length === 0
    ? summarize(accountSnapshots, movements, period)
    : answerTopics(topics, accountSnapshots, movements, period);

  return joinSentences([preface, body]) || CAN_ANSWER;
}

export async function createMockReply(message: string, signal?: AbortSignal) {
  const trimmed = message.trim();

  await wait(MOCK_REPLY_DELAY_MS, signal);

  if (signal?.aborted) throw abortError();

  if (trimmed === SIMULATED_ERROR) {
    throw new MockReplyError();
  }

  const now = new Date();
  const [accounts, transactions] = await Promise.all([
    bankAccountsService.getAll(),
    transactionsService.getAll({
      month: now.getMonth(),
      year: now.getFullYear(),
    }),
  ]);

  if (signal?.aborted) throw abortError();

  return buildReply(trimmed, accounts, transactions, now);
}
