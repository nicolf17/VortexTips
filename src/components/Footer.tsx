import React from 'react';
import { Activity } from 'lucide-react';

interface FooterProps {
  onResetToHome: () => void;
}

export const Footer: React.FC<FooterProps> = ({ onResetToHome }) => (
  <footer className="bg-[#121826] border-t border-slate-800 mt-6 lg:mt-12 text-slate-400 text-xs">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-3">
      <button
        onClick={onResetToHome}
        className="flex items-center gap-2 text-sm font-extrabold text-white cursor-pointer"
      >
        <Activity className="w-4 h-4 text-slate-300" />
        VORTEXTIPS
      </button>
      <p className="leading-relaxed">
        Datos y cuotas publicados por ESPN, normalmente de DraftKings. Pueden diferir de los de tu casa de apuestas.
        Horarios de Colombia (UTC-5).
      </p>
      <p className="leading-relaxed text-slate-300">
        <strong className="text-amber-300">+18</strong> Solo para mayores de edad. Las estadísticas y los análisis no
        garantizan resultados. Apuesta con responsabilidad y solo dinero que puedas permitirte perder.
      </p>
      <p className="text-[11px]">© {new Date().getFullYear()} VortexTips • By Nicolas Lopez Forero</p>
    </div>
  </footer>
);
