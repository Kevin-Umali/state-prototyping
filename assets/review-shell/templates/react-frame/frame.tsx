// Loaded by the shell with ?state, ?theme (light or dark) and ?reset.
// Before renders the production view; After renders the mirror copy. Both get a view model built from state.fixture.
import { createRoot } from 'react-dom/client';
import { states } from '../states.js';

const params = new URLSearchParams(location.search);
document.documentElement.dataset.theme = params.get('theme') === 'dark' ? 'dark' : 'light';

const root = createRoot(document.getElementById('root')!);
const selectState = (id: string) => parent.postMessage({ type: 'prototype:select-state', id }, location.origin);
const render = (id: string | null) => {
  const state = states.find((candidate) => candidate.id === id) ?? states[0];
  // Pass the fixture to the real view. Keep the same root and component across states.
  root.render(
    <main>
      <h1>{state.label}</h1>
      <pre>{JSON.stringify(state.fixture, null, 2)}</pre>
      {state.transitions?.map(({ action, to, afterMs }) => afterMs === undefined && (
        <button key={action} type="button" onClick={() => selectState(to)}>{action}</button>
      ))}
    </main>
  );
};
document.documentElement.dataset.liveStates = 'true';
window.addEventListener('prototype:render-state', (event) => render((event as CustomEvent<string>).detail));
render(params.get('state'));
