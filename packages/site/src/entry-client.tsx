import { hydrateRoot } from 'react-dom/client';

import App from './App.js';

hydrateRoot(document, <App pathname={window.location.pathname} />);
