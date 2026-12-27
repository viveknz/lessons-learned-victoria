/**
 * Markdown editor with a live preview. Warns before unsaved changes are lost.
 */
import { Bold, Heading2, Link2, List, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useBlocker, useNavigate } from 'react-router';
import { MarkdownView, Problem } from '../components/bits';
import { api, messageOf, STATUSES, TYPES, type EventItem, type Note, type Priority, type Tag } from '../lib/api';

interface Props {
  note?: Note;
  events: EventItem[];
  tags: Tag[];
  onSaved: () => void;
}

export function NoteEditor({ note, events, tags, onSaved }: Props) {
  const [form, setForm] = useState({
    title: note?.title ?? '',
    body: note?.body ?? '',
    type: note?.type ?? 'note',
    status: note?.status ?? 'not_stated',
    as_at: note?.as_at ?? '',
    priority: note?.priority ?? '',
    event_id: note?.event_id ? String(note.event_id) : '',
    tags: note?.tags ?? [],
    source_title: note?.source_title ?? '',
    source_url: note?.source_url ?? '',
    source_page: note?.source_page ?? '',
  });
  const [newTag, setNewTag] = useState('');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const saved = useRef(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const navigate = useNavigate();
  const blocker = useBlocker(() => dirty && !saved.current);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  function set<K extends keyof typeof form>(name: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [name]: value }));
    setDirty(true);
  }
  function addTag(raw: string) {
    const name = raw.trim().toLowerCase();
    if (name && !form.tags.includes(name)) set('tags', [...form.tags, name]);
    setNewTag('');
  }
  function format(before: string, after = '', sample = 'text') {
    const el = area.current;
    if (!el) return;
    const { selectionStart: start, selectionEnd: end, value } = el;
    const middle = value.slice(start, end) || sample;
    set('body', value.slice(0, start) + before + middle + after + value.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + middle.length);
    });
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setProblem('');
    const pending = newTag.trim().toLowerCase();
    try {
      const result = await api<Note>(note ? 'PUT' : 'POST', note ? `/api/notes/${note.id}` : '/api/notes', {
        ...form,
        tags: pending && !form.tags.includes(pending) ? [...form.tags, pending] : form.tags,
        as_at: form.as_at || null,
        priority: form.priority || null,
        event_id: form.event_id ? Number(form.event_id) : null,
        source_title: form.source_title || null,
        source_url: form.source_url || null,
        source_page: form.source_page || null,
      });
      saved.current = true;
      onSaved();
      await navigate(`/notes/${result.id}`);
    } catch (err) {
      setProblem(messageOf(err));
      setSaving(false);
    }
  }

  return (
    <form className="editor" onSubmit={(e) => void save(e)}>
      <div className="reader-head">
        <h2>{note ? 'Edit note' : 'New note'}</h2>
        <div className="reader-actions">
          <button type="submit" className="button button-main" disabled={saving}>
            {saving ? 'Saving' : 'Save note'}
          </button>
          <button type="button" className="button" onClick={() => void navigate(note ? `/notes/${note.id}` : '/notes')}>
            Cancel
          </button>
        </div>
      </div>
      {blocker.state === 'blocked' ? (
        <div className="problem" role="alert">
          You have changes that aren&apos;t saved.
          <button type="button" className="button" onClick={() => blocker.reset()}>
            Keep editing
          </button>
          <button type="button" className="button button-danger" onClick={() => blocker.proceed()}>
            Discard changes
          </button>
        </div>
      ) : null}
      {problem ? <Problem message={problem} /> : null}
      <label className="field">
        Title
        <input value={form.title} maxLength={200} required onChange={(e) => set('title', e.target.value)} />
      </label>
      <div className="write">
        <div className="write-half">
          <div className="toolbar" role="toolbar" aria-label="Formatting">
            <button
              type="button"
              className="icon-button"
              aria-label="Heading"
              onClick={() => format('## ', '', 'Heading')}
            >
              <Heading2 size={18} aria-hidden="true" />
            </button>
            <button type="button" className="icon-button" aria-label="Bold" onClick={() => format('**', '**')}>
              <Bold size={18} aria-hidden="true" />
            </button>
            <button type="button" className="icon-button" aria-label="List" onClick={() => format('- ', '', 'item')}>
              <List size={18} aria-hidden="true" />
            </button>
            <button type="button" className="icon-button" aria-label="Link" onClick={() => format('[', '](https://)')}>
              <Link2 size={18} aria-hidden="true" />
            </button>
          </div>
          <textarea
            ref={area}
            aria-label="Note text, in markdown"
            value={form.body}
            onChange={(e) => set('body', e.target.value)}
            placeholder={'Write in markdown.\n\n## A heading\n- a list item\n**bold words**'}
          />
        </div>
        <div className="write-half preview" aria-label="Preview">
          <span className="quiet">Preview</span>
          <MarkdownView>{form.body || '*The preview shows here as you type.*'}</MarkdownView>
        </div>
      </div>
      <div className="field">
        <span id="tags-label">Tags</span>
        <div className="tag-box">
          {form.tags.map((t) => (
            <span key={t} className="tag">
              {t}
              <button
                type="button"
                aria-label={`Remove tag ${t}`}
                onClick={() =>
                  set(
                    'tags',
                    form.tags.filter((x) => x !== t)
                  )
                }
              >
                <X size={14} aria-hidden="true" />
              </button>
            </span>
          ))}
          <input
            aria-labelledby="tags-label"
            list="known-tags"
            value={newTag}
            maxLength={40}
            placeholder="Type a tag and press Enter"
            onChange={(e) => {
              setNewTag(e.target.value);
              setDirty(true);
            }}
            onKeyDown={(e: KeyboardEvent) => {
              if (e.key !== 'Enter' && e.key !== ',') return;
              e.preventDefault();
              addTag(newTag);
            }}
          />
          <datalist id="known-tags">
            {tags.map((t) => (
              <option key={t.id} value={t.name} />
            ))}
          </datalist>
        </div>
      </div>
      <div className="field-grid">
        <label className="field">
          Priority
          <select value={form.priority} onChange={(e) => set('priority', e.target.value as Priority | '')}>
            <option value="">Not set</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </label>
        <label className="field">
          Emergency
          <select value={form.event_id} onChange={(e) => set('event_id', e.target.value)}>
            <option value="">None</option>
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Type
          <select value={form.type} onChange={(e) => set('type', e.target.value as typeof form.type)}>
            {Object.entries(TYPES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Status
          <select value={form.status} onChange={(e) => set('status', e.target.value as typeof form.status)}>
            {Object.entries(STATUSES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Status was true on
          <input type="date" value={form.as_at} onChange={(e) => set('as_at', e.target.value)} />
        </label>
      </div>
      <div className="field-grid">
        <label className="field">
          Report name
          <input value={form.source_title} onChange={(e) => set('source_title', e.target.value)} />
        </label>
        <label className="field">
          Report link
          <input type="url" value={form.source_url} onChange={(e) => set('source_url', e.target.value)} />
        </label>
        <label className="field">
          Page
          <input value={form.source_page} maxLength={30} onChange={(e) => set('source_page', e.target.value)} />
        </label>
      </div>
    </form>
  );
}
