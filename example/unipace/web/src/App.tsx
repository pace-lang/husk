import { Title } from '@solidjs/meta';
import { Loading } from 'solid-js';
import { Router } from './router';
import './App.css';

export default function App() {
  return (
    <Router>
      {(props) => (
        <>
          <Title>UniPace — Office Suite</Title>
          <Loading
            fallback={
              <main class="flex h-screen w-screen flex-col items-center justify-center gap-3 bg-background text-muted-foreground">
                <img
                  src="/unipace.png"
                  alt="UniPace"
                  class="size-10 rounded-md object-contain opacity-90"
                />
                <div class="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-primary" />
              </main>
            }
          >
            {props.children}
          </Loading>
        </>
      )}
    </Router>
  );
}
