/** Shapes shared by the server files. The three functions in Deps are swapped for stand-ins in tests. */
export type Row = Record<string, unknown>;
export type Query = <T = Row>(text: string, params?: unknown[]) => Promise<{ rows: T[] }>;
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
