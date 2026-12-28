import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Alert, TrackedMatch } from '../utils/alerts';
import { useTracking } from '../utils/useTracking';

const SECONDS = 12;

const Toast: React.FC<{ alert: Alert; onOpen: () => void; onClose: () => void }> = ({ alert, onOpen, onClose }) => {
  const [left, setLeft] = useState<number>(SECONDS);
  // Time only runs while the app is being looked at, so none is missed while away
  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === 'visible' && document.hasFocus() && setLeft((n) => n - 1), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (left <= 0) onClose();
  }, [left]);
  return (
    <div className="pointer-events-auto rounded-xl bg-[#1b2c47] border border-sky-500/50 shadow-lg p-3 flex items-start gap-2">
      <button type="button" onClick={onOpen} className="flex-1 min-w-0 text-left cursor-pointer">
        <span className="block text-sm font-bold text-white">{alert.title}</span>
        <span className="block text-xs text-slate-200 whitespace-pre-line mt-0.5">{alert.body}</span>
        <span className="block text-xs font-bold text-sky-300 mt-1">Ver partido</span>
      </button>
      <button type="button" aria-label="Cerrar aviso" onClick={onClose} className="p-1 text-slate-300 hover:text-white cursor-pointer">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

/** Alerts inside the app, the latest two at a time. */
export const AlertToasts: React.FC<{ onOpen: (m: TrackedMatch) => void }> = ({ onOpen }) => {
  const { toasts, dismiss } = useTracking();
  return (
    <div role="status" className="fixed z-[60] inset-x-3 bottom-20 sm:left-auto sm:right-5 lg:bottom-5 sm:w-80 space-y-2 pointer-events-none">
      {toasts.slice(-2).map((a) => (
        <Toast
          key={a.key} alert={a} onClose={() => dismiss(a.key)}
          onOpen={() => {
            // Opening the match answers everything it had to say
            toasts.filter((t) => t.match.id === a.match.id).forEach((t) => dismiss(t.key));
            onOpen(a.match);
          }}
        />
      ))}
    </div>
  );
};
