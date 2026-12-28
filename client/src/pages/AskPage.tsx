/**
 * The assistant. Shows each answer with its sources, and how the answer was found.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { MarkdownView, Problem } from '../components/bits';
import { api, messageOf, type Answer, type Citation, type Trace } from '../lib/api';

interface Turn {
  role: 'user' | 'assistant';
  content: string;
  citations: Citation[];
  trace?: Trace;
}

const SUGGESTIONS = [
  'What did people complain about most in the 2019-20 evacuations?',
  'Did Victoria finish the pollen monitoring that was recommended?',
  'How were lessons from the June 2021 storms used later?',
  'What helped speed up water rescues in 2022?',
  'What happened to Triple Zero during COVID-19, and was it fixed?',
  'How many recommendations are still open?',
];
const CHAT_KEY = 'lessons-chat-id';

function readChatId(): string {
  try {
    const saved = sessionStorage.getItem(CHAT_KEY);
    if (saved) return saved;
  } catch {
    // Storage can be blocked. The chat still works, but won't survive a reload.
  }
  return startChatId();
}
function startChatId(): string {
  const id = crypto.randomUUID();
  try {
    sessionStorage.setItem(CHAT_KEY, id);
  } catch {
    // See above.
  }
  return id;
}

export function AskPage() {
  const [chatId, setChatId] = useState(readChatId);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState('');
  const [waiting, setWaiting] = useState('');
  const [problem, setProblem] = useState('');
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let current = true;
    api<Turn[]>('GET', `/api/chat/${chatId}`)
      .then((saved) => current && setTurns(saved))
      .catch((err: unknown) => current && setProblem(messageOf(err)));
    return () => {
      current = false;
    };
  }, [chatId]);
  useEffect(() => {
    if (turns.length || waiting) end.current?.scrollIntoView({ block: 'nearest' });
  }, [turns, waiting]);

  async function ask(text: string) {
    const clean = text.trim();
    if (!clean || waiting) return;
    setWaiting(clean);
    setProblem('');
    setQuestion('');
    try {
      const reply = await api<Answer>('POST', '/api/ask', { chatId, question: clean });
      setTurns((t) => [
        ...t,
        { role: 'user', content: clean, citations: [] },
        { role: 'assistant', content: reply.answer, citations: reply.citations, trace: reply.trace },
      ]);
    } catch (err) {
      setProblem(messageOf(err));
      setQuestion(clean);
    } finally {
      setWaiting('');
    }
  }

  return (
    <div className="ask-page">
      <div className="list-head">
        <h1>Ask the notes</h1>
        {turns.length ? (
          <button
            type="button"
            className="button"
            onClick={() => {
              setTurns([]);
              setChatId(startChatId());
            }}
          >
            New chat
          </button>
        ) : null}
      </div>
      <p className="page-question">What do you want to know?</p>
      <p className="lead">
        Answers come only from the notes, with the report and page for each fact. When you save a note, it can be used
        in the next answer.
      </p>
      {turns.length === 0 && !waiting ? <h2 className="ask-start">Try one of these</h2> : null}
      {turns.length === 0 && !waiting ? (
        <ul className="suggestions">
          {SUGGESTIONS.map((s) => (
            <li key={s}>
              <button type="button" onClick={() => void ask(s)}>
                {s}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {turns.length === 0 && !waiting ? <HowItWorks /> : null}
      <div className="turns" aria-live="polite">
        {turns.map((t, i) =>
          t.role === 'user' ? (
            <p key={i} className="question">
              {t.content}
            </p>
          ) : (
            <AnswerView key={i} turn={t} />
          )
        )}
        {waiting ? (
          <>
            <p className="question">{waiting}</p>
            <p className="quiet">Reading the notes</p>
          </>
        ) : null}
        <div ref={end} />
      </div>
      {problem ? <Problem message={problem} /> : null}
      <form
        className="ask-form"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void ask(question);
        }}
      >
        <input
          aria-label="Your question"
          placeholder="Ask about a past emergency"
          value={question}
          maxLength={500}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <button type="submit" className="button button-main" disabled={!question.trim() || Boolean(waiting)}>
          Ask
        </button>
      </form>
    </div>
  );
}

/** Counts come from the status board rather than one note. */
const pathOf = (c: Citation) => (c.noteId ? `/notes/${c.noteId}` : '/status');

function AnswerView({ turn }: { turn: Turn }) {
  const linked = turn.content.replace(/\[(\d+)\]/g, (match, digits: string) => {
    const source = turn.citations.find((c) => c.number === Number(digits));
    return source ? `[\\[${digits}\\]](${pathOf(source)})` : match;
  });
  return (
    <div className="answer">
      <MarkdownView>{linked}</MarkdownView>
      {turn.citations.length ? (
        <ol className="citations">
          {turn.citations.map((c) => (
            <li key={c.number}>
              <Link to={pathOf(c)}>{c.title}</Link>
              {c.sourceTitle ? (
                <span className="quiet">
                  {c.sourceUrl ? (
                    <a href={c.sourceUrl} target="_blank" rel="noopener noreferrer">
                      {c.sourceTitle}
                    </a>
                  ) : (
                    c.sourceTitle
                  )}
                  {c.sourcePage ? `, page ${c.sourcePage}` : ''}
                </span>
              ) : (
                <span className="quiet">Your own note</span>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="quiet">
          Try other words, or <Link to="/notes/new">add a note</Link> that covers it. If you are in danger, call 000.
          For live warnings use{' '}
          <a href="https://emergency.vic.gov.au" target="_blank" rel="noopener noreferrer">
            VicEmergency
          </a>
          .
        </p>
      )}
      {turn.trace ? <HowFound trace={turn.trace} /> : null}
    </div>
  );
}

/** The steps behind every answer, in plain words. */
function HowItWorks() {
  return (
    <details className="how">
      <summary>How the assistant works</summary>
      <ol>
        <li>
          <strong>Every note is made searchable by meaning.</strong> When a note is saved, a model turns its text into a
          list of 1,024 numbers, called a vector. Notes about similar things get similar numbers.
        </li>
        <li>
          <strong>Your question is searched the same way.</strong> The database finds the passages closest in meaning,
          even when the words are different.
        </li>
        <li>
          <strong>A second model writes the answer from those passages only.</strong> It is told not to use anything it
          knows from elsewhere.
        </li>
        <li>
          <strong>The app checks the sources.</strong> An answer without a source is not shown. You see &ldquo;The notes
          don&apos;t cover this&rdquo; instead.
        </li>
      </ol>
      <p>
        This is called retrieval-augmented generation, or RAG. Totals are different: the database counts them, because a
        model only sees the notes the search found.
      </p>
    </details>
  );
}

/** What the search returned for one answer, closest first, and which notes the answer used. */
function HowFound({ trace }: { trace: Trace }) {
  return (
    <details className="how">
      <summary>How this answer was found</summary>
      <p>
        Searched {trace.searched} passages. These notes were the closest in meaning. {trace.model} wrote the answer from
        them.
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">Note</th>
            <th scope="col">Closeness</th>
            <th scope="col">In the answer</th>
          </tr>
        </thead>
        <tbody>
          {trace.found.map((f) => (
            <tr key={f.noteId} className={f.used ? 'is-used' : ''}>
              <td>
                <Link to={f.noteId ? `/notes/${f.noteId}` : '/status'}>{f.title}</Link>
              </td>
              <td>{f.score === null ? 'Counted' : f.score.toFixed(2)}</td>
              <td>{f.used ? 'Used' : 'Not used'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="quiet">A higher number means a closer meaning. An exact match would be 1.</p>
    </details>
  );
}
