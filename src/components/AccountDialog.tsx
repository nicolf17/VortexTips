import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { AccountStore } from '../utils/useAccount';
import { useFullPage } from '../utils/useFullPage';

const SCRIPT = 'https://accounts.google.com/gsi/client';

function loadGoogle(): Promise<any> {
  const known = (window as any).google?.accounts?.id;
  if (known) return Promise.resolve(known);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => resolve((window as any).google.accounts.id);
    script.onerror = () => {
      script.remove();
      reject(new Error('No se pudo cargar el acceso de Google. Revisa tu conexión o el bloqueador de anuncios.'));
    };
    document.head.append(script);
  });
}

const SYNC_TEXT = { idle: '', saving: 'Guardando...', saved: 'Todo guardado en tu cuenta.', error: 'No se pudo guardar. Se intenta de nuevo solo.' };

export const Avatar: React.FC<{ name: string; picture: string | null; className?: string }> = ({ name, picture, className = 'w-8 h-8' }) =>
  picture ? (
    <img src={picture} alt="" referrerPolicy="no-referrer" className={`${className} rounded-full`} />
  ) : (
    <span className={`${className} rounded-full bg-sky-700 text-white text-sm font-bold flex items-center justify-center`}>{name[0]?.toUpperCase()}</span>
  );

export const AccountDialog: React.FC<{ store: AccountStore; onClose: () => void }> = ({ store, onClose }) => {
  const { account, config, syncState, signIn, signOut, deleteData } = store;
  const [error, setError] = useState<string>('');
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const button = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useFullPage(onClose);
  useEffect(() => closeButton.current?.focus(), []);

  const attempt = async (run: () => Promise<unknown>) => {
    setError('');
    setIsBusy(true);
    try {
      await run();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar. Inténtalo de nuevo.');
    } finally {
      setIsBusy(false);
    }
  };

  useEffect(() => {
    if (account || !config?.googleClientId) return;
    let cancelled = false;
    loadGoogle()
      .then((google) => {
        if (cancelled || !button.current) return;
        google.initialize({ client_id: config.googleClientId, callback: (r: { credential: string }) => attempt(() => signIn(r.credential)) });
        google.renderButton(button.current, { theme: 'filled_blue', size: 'large', text: 'continue_with', locale: 'es', width: 260 });
      })
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [account, config?.googleClientId]);

  return (
    <div className="fixed inset-0 z-[70] bg-black/70 flex items-end sm:items-center justify-center p-3" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="account-title" className="w-full max-w-sm rounded-2xl bg-[#141f33] border border-slate-700 p-5 space-y-4 text-sm text-slate-300">
        <div className="flex items-start justify-between gap-3">
          <h2 id="account-title" className="text-lg font-bold text-white">{account ? `Hola, ${account.name}` : 'Guarda tus datos en tu cuenta'}</h2>
          <button ref={closeButton} type="button" onClick={onClose} aria-label="Cerrar" className="p-1 -m-1 text-slate-400 hover:text-white cursor-pointer"><X className="w-5 h-5" /></button>
        </div>
        {account ? (
          <>
            <div className="flex items-center gap-3">
              <Avatar name={account.name} picture={account.picture} className="w-11 h-11" />
              <p role="status" className={syncState === 'error' ? 'text-amber-200' : ''}>{SYNC_TEXT[syncState] || 'Sesión iniciada con Google.'}</p>
            </div>
            <p>Tus picks, partidos seguidos y ligas favoritas son los mismos en todos los dispositivos donde entres con esta cuenta.</p>
            <button type="button" disabled={isBusy} onClick={() => attempt(signOut)} className="w-full py-2.5 rounded-lg border border-slate-600 hover:bg-slate-800 text-white font-semibold cursor-pointer disabled:opacity-50">
              Cerrar sesión
            </button>
            <p className="text-xs text-slate-400">Al cerrar sesión, tus datos se quitan de este dispositivo y siguen en tu cuenta.</p>
            <button
              type="button" disabled={isBusy}
              onClick={() => window.confirm('¿Borrar de la nube tus picks y partidos seguidos? En este dispositivo se conservan.') && attempt(deleteData)}
              className="text-xs text-slate-400 hover:text-white underline cursor-pointer"
            >
              Borrar mis datos de la nube
            </button>
          </>
        ) : (
          <>
            <p>Entra con Google para no perder tus picks y partidos seguidos, y verlos igual en el celular y el computador. Lo que ya tienes aquí se suma a tu cuenta.</p>
            <div ref={button} className="min-h-11 flex justify-center" />
            <p className="text-xs text-slate-400">Solo guardamos tu nombre, tu foto y lo que marques en la app. Tu correo no se guarda.</p>
          </>
        )}
        {error && <p role="alert" className="text-amber-200">{error}</p>}
      </div>
    </div>
  );
};
