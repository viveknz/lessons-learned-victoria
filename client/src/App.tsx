import '@fontsource-variable/overpass';
import { createBrowserRouter, NavLink, Outlet, RouterProvider } from 'react-router';
import './app.css';
import { AskPage } from './pages/AskPage';
import { LakebasePage } from './pages/lakebase/LakebasePage';
import { MapPage } from './pages/MapPage';
import { NotesPage } from './pages/NotesPage';
import { StatusPage } from './pages/StatusPage';

function Layout() {
  return (
    <div className="shell">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="top">
        <NavLink to="/" className="brand">
          Lessons Learned Victoria
        </NavLink>
        <nav aria-label="Main">
          <NavLink to="/" end>
            Map
          </NavLink>
          <NavLink to="/notes">Notes</NavLink>
          <NavLink to="/status">Status board</NavLink>
          <NavLink to="/ask">Ask</NavLink>
          <NavLink to="/lakebase">To-do</NavLink>
        </nav>
      </header>
      <main id="main">
        <Outlet />
      </main>
      <footer>
        <p>
          <strong>Planning and learning aid. Not for emergency warnings.</strong> For live warnings use{' '}
          <a href="https://emergency.vic.gov.au" target="_blank" rel="noopener noreferrer">
            VicEmergency
          </a>
          .
        </p>
        <details>
          <summary>Sources and licences</summary>
          <p>
            Notes summarise reports by the State of Victoria (Inspector-General for Emergency Management, and Emergency
            Management Victoria) and the Australian Institute for Disaster Resilience, used under Creative Commons
            Attribution licences. Each note names its report, page and licence. Region boundaries are simplified from
            Vicmap Admin, © State of Victoria, CC BY 4.0. Regions are matched to each emergency from the place names in
            its report, so treat the shading as a guide. This app is independent and not endorsed by any of them.
          </p>
        </details>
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
      { path: '/ask', element: <AskPage /> },
      { path: '/lakebase', element: <LakebasePage /> },
      { path: '*', element: <p>That page doesn&apos;t exist. Use the menu above to get back.</p> },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
