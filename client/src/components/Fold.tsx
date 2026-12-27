import { useState, type ReactNode } from 'react';

export type FoldTone = 'open' | 'lesson' | 'done' | 'shut';

interface Props {
  tone: FoldTone;
  title: string;
  count: number;
  children: ReactNode;
  /** Long lists can start closed so the headings stay in view. */
  startOpen?: boolean;
}

/** A coloured heading that opens and closes its list. The colour always means the same thing across the app. */
export function Fold({ tone, title, count, children, startOpen = true }: Props) {
  const [open, setOpen] = useState(startOpen);
  return (
    <details className={`fold fold-${tone}`} open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="fold-title">{title}</span>
        <span className="fold-count">{count}</span>
      </summary>
      {children}
    </details>
  );
}
