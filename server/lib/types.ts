export type Row = Record<string, unknown>;
export type Query = (text: string, params?: unknown[]) => Promise<{ rows: Row[] }>;
export type Embed = (texts: string[]) => Promise<number[][]>;
export interface ChatTurn {
  role: 'system' | 'user' | 'assistant';
  content: string;
}
export type Chat = (messages: ChatTurn[]) => Promise<string>;
export interface Deps {
  query: Query;
  embed: Embed;
  chat: Chat;
}
