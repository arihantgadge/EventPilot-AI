"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { CheckCircle, WarningCircle, Info, X } from "@phosphor-icons/react/dist/ssr";

type ToastKind = "success" | "error" | "info";
interface Toast { id: number; kind: ToastKind; message: string }

const ToastContext = createContext<{ show: (message: string, kind?: ToastKind) => void }>({ show: () => {} });

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const show = useCallback((message: string, kind: ToastKind = "success") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, kind, message }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 7000 : 4500);
  }, []);
  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[90] flex flex-col items-center gap-2 px-4 md:bottom-6 md:items-end md:pr-6" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="pointer-events-auto flex w-full max-w-sm animate-[rise_500ms_var(--ease-out-expo)_both] items-start gap-3 rounded-xl bg-plum-950 px-4 py-3 text-ivory-50 shadow-xl" role={t.kind === "error" ? "alert" : "status"}>
            {t.kind === "success" ? <CheckCircle size={20} weight="fill" className="mt-0.5 shrink-0 text-marigold-400" /> : t.kind === "error" ? <WarningCircle size={20} weight="fill" className="mt-0.5 shrink-0 text-red-300" /> : <Info size={20} weight="fill" className="mt-0.5 shrink-0 text-plum-200" />}
            <p className="body-6 flex-1">{t.message}</p>
            <button onClick={() => setToasts((all) => all.filter((x) => x.id !== t.id))} className="rounded p-0.5 text-ivory-300 hover:text-white" aria-label="Dismiss notification">
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
