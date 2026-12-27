/**
 * Calls the two Databricks models: one turns text into vectors for search, the other writes answers.
 * The app signs in as its own service principal, so there are no tokens in the code or settings.
 */
import { WorkspaceClient } from '@databricks/sdk-experimental';
import type { Chat, Embed } from './types';

export const EMBEDDING_ENDPOINT = process.env.EMBEDDING_ENDPOINT ?? 'databricks-gte-large-en';
export const CHAT_ENDPOINT = process.env.CHAT_ENDPOINT ?? 'databricks-gpt-oss-120b';
export const EMBEDDING_DIMENSION = 1024;

let client: WorkspaceClient | undefined;

/** Calls a model endpoint. A busy or failing endpoint is tried three times before giving up. */
async function invoke(endpoint: string, payload: unknown): Promise<unknown> {
  client ??= new WorkspaceClient({});
  const host = (await client.config.getHost()).toString();
  const headers = new Headers({ 'content-type': 'application/json' });
  await client.config.authenticate(headers);
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(new URL(`/serving-endpoints/${endpoint}/invocations`, host), {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(60_000),
    });
    if (response.ok) return response.json();
    const body = (await response.text()).slice(0, 300);
    if (attempt < 3 && (response.status === 429 || response.status >= 500)) {
      await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
      continue;
    }
    throw new Error(`Model endpoint ${endpoint} returned ${response.status}: ${body}`);
  }
}

/** Turns text into vectors, 16 passages at a time. */
export const embed: Embed = async (texts) => {
  if (texts.length === 0) return [];
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += 16) {
    const result = (await invoke(EMBEDDING_ENDPOINT, { input: texts.slice(i, i + 16) })) as {
      data: { embedding: number[] }[];
    };
    out.push(...result.data.map((d) => d.embedding));
  }
  return out;
};

/** Gets one finished reply. Temperature 0 keeps answers steady. Some models reply in parts, so parts are joined. */
export const chat: Chat = async (messages) => {
  const result = (await invoke(CHAT_ENDPOINT, { messages, max_tokens: 1500, temperature: 0 })) as {
    choices: { message: { content: string | { type: string; text?: string }[] } }[];
  };
  const content = result.choices[0]?.message.content ?? '';
  return typeof content === 'string' ? content : content.map((part) => part.text ?? '').join('');
};
