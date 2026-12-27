/**
 * Small pieces used on several pages: status label, rendered markdown and error message.
 */
import Markdown from 'react-markdown';
import { Link } from 'react-router';
import remarkGfm from 'remark-gfm';
import { STATUSES, type Status } from '../lib/api';

export function StatusMark({ status, asAt }: { status: Status; asAt?: string }) {
  return (
    <span className={`status status-${status}`}>
      <span className="status-dot" aria-hidden="true" />
      {STATUSES[status]}
      {asAt ? <span className="quiet"> in {asAt}</span> : null}
    </span>
  );
}

export function MarkdownView({ children }: { children: string }) {
  return (
    <div className="markdown">
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href = '', children: text }) =>
            href.startsWith('/') ? (
              <Link to={href}>{text}</Link>
            ) : (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {text}
              </a>
            ),
        }}
      >
        {children}
      </Markdown>
    </div>
  );
}

export function Problem({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="problem" role="alert">
      {message}
      {retry ? (
        <button type="button" className="button" onClick={retry}>
          Try again
        </button>
      ) : null}
    </div>
  );
}
