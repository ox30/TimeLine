import { createHashRouter, RouterProvider } from 'react-router-dom';
import { Layout } from './components/layout';
import { TimelinePage } from './pages/timeline-page';

// Routage par hash (#/) : GitHub Pages ne sait pas rediriger les URL profondes
// vers index.html. Avec le hash, tout est gere cote client, aucun 404 possible.
const router = createHashRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      {
        index: true,
        element: <TimelinePage />,
      },
    ],
  },
]);

function App() {
  return <RouterProvider router={router} />;
}

export default App;
