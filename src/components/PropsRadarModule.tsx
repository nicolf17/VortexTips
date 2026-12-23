import React from 'react';
import { Target } from 'lucide-react';

// No connected source provides per-player stats or prop odds yet
export const PropsRadarModule: React.FC = () => (
  <div className="p-5 sm:p-6 rounded-3xl bg-[#101c2e] border border-sky-500/30 space-y-2">
    <h2 className="text-xl sm:text-2xl font-extrabold text-white flex items-center gap-2">
      <Target className="w-5 h-5 text-sky-400 shrink-0" />
      Props de Jugadores
    </h2>
    <p className="text-sm text-slate-300">Estadísticas de jugadores no disponibles por ahora.</p>
  </div>
);
