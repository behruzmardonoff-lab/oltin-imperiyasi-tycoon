import { useGameStore } from '@/store';

/**
 * Minimal mobile-first (9:16 portrait) bootstrap shell.
 * Full 5-screen game UI will be implemented after foundational docs and core engine.
 */
export function App() {
  const cash = useGameStore((s) => s.game.cash);
  const activeScene = useGameStore((s) => s.activeScene);

  return (
    <div className="flex h-dvh w-full items-center justify-center bg-slate-950">
      <main className="relative flex h-full w-full max-w-[430px] flex-col items-center justify-between border-x border-slate-800 bg-slate-900 p-6 text-center text-slate-100 shadow-2xl">
        <header className="w-full rounded-xl bg-slate-800/80 px-4 py-3 text-left">
          <p className="text-xs uppercase tracking-wider text-amber-400">
            Oltin Imperiyasi
          </p>
          <p className="text-lg font-bold text-white">
            ${cash.toLocaleString('en-US')}
          </p>
        </header>

        <section className="space-y-2">
          <h1 className="text-2xl font-extrabold tracking-tight text-amber-300">
            Oltin Imperiyasi
          </h1>
          <p className="text-sm text-slate-400">
            Loyiha asosi tayyorlandi (faol sahna: <span className="font-mono text-slate-200">{activeScene}</span>)
          </p>
        </section>

        <footer className="w-full rounded-xl bg-slate-800/60 px-4 py-3 text-xs text-slate-400">
          9:16 Portrait • Vite + React + TypeScript + Tailwind + Zustand + Capacitor
        </footer>
      </main>
    </div>
  );
}
