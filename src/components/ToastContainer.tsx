import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { useGameStore } from '@/store';

export function ToastContainer() {
  const toasts = useGameStore((s) => s.toasts);
  const dismissToast = useGameStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-[76px] left-1/2 z-50 flex w-full max-w-[390px] -translate-x-1/2 flex-col gap-1.5 px-3">
      {toasts.map((toast) => {
        const toneClasses =
          toast.tone === 'success'
            ? 'border-emerald-400/60 bg-emerald-950/90 text-emerald-100'
            : toast.tone === 'error'
              ? 'border-red-400/60 bg-red-950/90 text-red-100'
              : toast.tone === 'warning'
                ? 'border-orange-400/60 bg-orange-950/90 text-orange-100'
                : 'border-amber-400/50 bg-slate-900/95 text-amber-100';

        return (
          <button
            key={toast.id}
            type="button"
            onClick={() => dismissToast(toast.id)}
            className={`pointer-events-auto flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold shadow-xl backdrop-blur-md transition ${toneClasses}`}
          >
            {toast.tone === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : toast.tone === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-amber-400" />
            )}
            <span className="flex-1">{toast.message}</span>
          </button>
        );
      })}
    </div>
  );
}
