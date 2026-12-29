import React from 'react';

const SHOWN_AFTER_MS = 60 * 1000;

/** Says how old the data on screen is while newer data is on its way, or when it could not be loaded. */
export const DataAge: React.FC<{ at: number | null; isLoading: boolean; error: string }> = ({ at, isLoading, error }) => {
  if (at === null || (!error && (!isLoading || Date.now() - at < SHOWN_AFTER_MS))) return null;
  const time = new Date(at).toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit' });
  return (
    <p role="status" className={`text-xs ${error && !isLoading ? 'text-amber-200' : 'text-slate-400'}`}>
      {isLoading ? `Datos de las ${time}. Actualizando...` : `No se pudo actualizar. Datos de las ${time}.`}
    </p>
  );
};
