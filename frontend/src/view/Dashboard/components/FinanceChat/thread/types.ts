export interface UserThreadItem {
  id: string;
  kind: 'user';
  text: string;
}

export interface AssistantThreadItem {
  id: string;
  kind: 'assistant';
  text: string;
  streaming?: boolean;
}

export interface ErrorThreadItem {
  id: string;
  kind: 'error';
  text: string;
  retryText: string;
}

export type ThreadItem = UserThreadItem | AssistantThreadItem | ErrorThreadItem;
