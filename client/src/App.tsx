/**
 * The frame around every page: header, side panel, footer and the list of page addresses.
 */
import '@fontsource-variable/public-sans';
import { ClipboardCheck, Map as MapIcon, Menu, MessageCircleQuestion, NotebookText } from 'lucide-react';
import { useState } from 'react';
import { createBrowserRouter, NavLink, Outlet, RouterProvider } from 'react-router';
import './app.css';
import { SidePanel } from './components/SidePanel';
import { AskPage } from './pages/AskPage';
import { LakebasePage } from './pages/lakebase/LakebasePage';
import { FixesPage } from './pages/FixesPage';
import { MapPage } from './pages/MapPage';
import { NotesPage } from './pages/NotesPage';
import { StatusPage } from './pages/StatusPage';

const PANEL_KEY = 'side-panel';
const WIDE = 1280;

function startOpen(): boolean {
  if (window.innerWidth < WIDE) return false;
  try {
    return localStorage.getItem(PANEL_KEY) !== 'closed';
  } catch {
    return true;
  }
}

function Layout() {
  const [panel, setPanel] = useState(startOpen);
  function togglePanel(open: boolean) {
    setPanel(open);
    try {
      localStorage.setItem(PANEL_KEY, open ? 'open' : 'closed');
    } catch {
      // Storage can be blocked. The panel still works, but the choice isn't remembered.
    }
  }
  return (
    <div className="shell">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="top">
        <button
          type="button"
          className="panel-toggle"
          aria-expanded={panel}
          aria-controls="side-panel"
          aria-label={panel ? 'Close side panel' : 'Open side panel'}
          onClick={() => togglePanel(!panel)}
        >
          <Menu size={24} aria-hidden="true" />
        </button>
        <NavLink to="/" className="brand">
          <img src="/favicon.svg" alt="" width="38" height="38" />
          Lessons Learned Victoria
        </NavLink>
        <nav aria-label="Main">
          <NavLink to="/" end>
            <MapIcon size={18} aria-hidden="true" /> Map
          </NavLink>
          <NavLink to="/notes">
            <NotebookText size={18} aria-hidden="true" /> Notes
          </NavLink>
          <NavLink to="/status">
            <ClipboardCheck size={18} aria-hidden="true" /> Status board
          </NavLink>
          <NavLink to="/ask">
            <MessageCircleQuestion size={18} aria-hidden="true" /> Ask
          </NavLink>
        </nav>
      </header>
      <div className={`body ${panel ? 'has-panel' : ''}`}>
        {panel ? <SidePanel onClose={() => togglePanel(false)} /> : null}
        <main id="main">
          <Outlet />
        </main>
      </div>
      <footer>
        <p>
          <strong>Planning and learning aid. Not for emergency warnings.</strong> If you are in danger, call 000. For
          live warnings use{' '}
          <a href="https://emergency.vic.gov.au" target="_blank" rel="noopener noreferrer">
            VicEmergency
          </a>
          .
        </p>
        <p>Built for Databricks AppQuest, run by AngelHack.</p>
      </footer>
    </div>
  );
}

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <MapPage /> },
      { path: '/notes', element: <NotesPage /> },
      { path: '/notes/:id', element: <NotesPage /> },
      { path: '/status', element: <StatusPage /> },
      { path: '/fixes', element: <FixesPage /> },
      { path: '/ask', element: <AskPage /> },
      // The Quest 4 page. It is not in the menu, but its address still works.
      { path: '/lakebase', element: <LakebasePage /> },
      { path: '*', element: <p>That page doesn&apos;t exist. Use the menu above to get back.</p> },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
