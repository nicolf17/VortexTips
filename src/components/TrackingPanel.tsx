import React, { useState } from 'react';
import { Bell, ChevronRight, X } from 'lucide-react';
import { LiveMatch } from '../types/live';
import { getTodayTabInfo } from '../utils/dateUtils';
import { columnsOf, findPlayer, lineupText } from '../utils/live';
import { FollowedPlayer, startOf, TrackedMatch } from '../utils/alerts';
import { useTracking } from '../utils/useTracking';
import { PickProgressRow } from './PickProgress';
import { LiveScore } from './Visuals';

const PlayerRow: React.FC<{ player: FollowedPlayer; live: LiveMatch | undefined }> = ({ player, live }) => {
  const found = live && findPlayer(live, player.id);
  const hasNumbers = live && live.state !== 'pre' && found && found.state !== 'bench';
  return (
    <div className="text-sm">
      <p className="font-semibold text-white">
        {player.name}
        {live && <span className="ml-2 text-xs font-normal text-slate-300">{lineupText(live, player.id)}</span>}
      </p>
      {hasNumbers && (
        <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-300">
          {columnsOf(live.leagueSlug).map((c) => (
            <div key={c.id} className="flex gap-1">
              <dt>{c.label}</dt>
              <dd className={`font-bold tabular-nums ${found.stats[c.id] ? 'text-white' : 'text-slate-400'}`}>{found.stats[c.id] ?? '–'}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
};

const MatchCard: React.FC<{ match: TrackedMatch; onOpen: () => void }> = ({ match, onOpen }) => {
  const { live: all, unfollow } = useTracking();
  const live = all[match.id];
  const isToday = match.dateKey === getTodayTabInfo().dateKey;
  const when = `${isToday ? 'Hoy' : match.dateKey.split('-').slice(1).reverse().join('/')} ${match.kickoffTime}`;
  const lineup = live?.hasLineup ? 'alineaciones publicadas' : 'alineaciones sin publicar';
  return (
    <li className="bg-[#111D30] rounded-xl border border-slate-750 p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-xs ${live?.state === 'in' ? 'font-bold text-emerald-300' : 'text-slate-400'}`}>
            {!live || live.state === 'pre' ? `${when} • ${lineup}` : live.state === 'in' ? `En vivo • ${live.clock}` : live.clock}
          </p>
          <p className="font-bold text-white text-sm mt-0.5">
            {match.homeName}{' '}
            {live && live.home.score !== null ? <><LiveScore value={live.home.score} className="px-0.5" /> - <LiveScore value={live.away.score} className="px-0.5" /></> : 'vs'}{' '}
            {match.awayName}
          </p>
        </div>
        {match.isFollowed && (
          <button type="button" onClick={() => unfollow(match.id)} aria-label={`Dejar de seguir ${match.homeName} vs ${match.awayName}`} title="Dejar de seguir" className="p-1.5 -m-1.5 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      {match.picks.map((p) => <PickProgressRow key={p.id} pick={p} live={live} />)}
      {match.players.map((p) => <PlayerRow key={p.id} player={p} live={live} />)}
      <button type="button" onClick={onOpen} className="flex items-center gap-1 text-xs font-bold text-sky-300 hover:text-sky-200 cursor-pointer">
        {live?.hasLineup ? 'Ver todos los jugadores' : 'Ver partido'} <ChevronRight className="w-4 h-4" />
      </button>
    </li>
  );
};

const PERMISSION_TEXT = {
  granted: 'Te avisamos cuando salgan las alineaciones y cuando un pick se cumpla o se pierda. Deja esta pestaña abierta, aunque sea minimizada.',
  default: 'Activa los avisos para enterarte de las alineaciones aunque estés en otra ventana.',
  denied: 'Los avisos están bloqueados en este navegador. Puedes permitirlos desde el candado de la barra de direcciones; mientras tanto salen dentro de la app.',
  unsupported: 'Este navegador no permite avisos fuera de la app desde esta dirección. Verás los avisos aquí dentro.',
  'home-screen': 'En iPhone, para recibir avisos toca Compartir y luego “Agregar a inicio”. Después abre VortexTips desde ese icono y activa los avisos.',
};
const DEVICE_TEXT = 'Avisos activos en este dispositivo: te llegan las alineaciones y lo que pase con tus picks, aunque la app esté cerrada.';

/** Followed matches of today and the next days, with the players and picks that matter to the user. */
export const TrackingPanel: React.FC<{ onOpen: (m: TrackedMatch) => void }> = ({ onOpen }) => {
  const { tracked, live, permission, askPermission, testAlert, hasDevice } = useTracking();
  const [test, setTest] = useState<string>('');
  const runTest = async () => {
    setTest(hasDevice ? 'Cierra la app o bloquea la pantalla: el aviso llega en unos 10 segundos.' : '');
    try {
      await testAlert();
    } catch (e) {
      setTest(e instanceof Error ? e.message : 'El aviso de prueba no se pudo enviar.');
    }
  };
  const today = getTodayTabInfo().dateKey;
  const shown = tracked
    .filter((m) => m.dateKey >= today || live[m.id]?.state === 'in')
    .sort((a, b) => Number(live[b.id]?.state === 'in') - Number(live[a.id]?.state === 'in') || (startOf(a) ?? 0) - (startOf(b) ?? 0));
  return (
    <section aria-label="Seguimiento" className="space-y-3">
      <h3 className="font-bold text-white text-base">Seguimiento</h3>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#141f33] px-4 py-3 text-xs text-slate-300">
        <p className="flex items-start gap-2 flex-1 min-w-56"><Bell className="w-4 h-4 shrink-0 text-sky-300" /> <span>{hasDevice ? DEVICE_TEXT : PERMISSION_TEXT[permission]}{test && <strong role="status" className="block mt-1 text-white">{test}</strong>}</span></p>
        {permission === 'default' && <button type="button" onClick={askPermission} className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-600 text-white font-bold cursor-pointer">Activar avisos</button>}
        {permission === 'granted' && <button type="button" onClick={runTest} className="px-3 py-1.5 rounded-lg border border-slate-600 hover:bg-slate-800 text-slate-100 font-semibold cursor-pointer">Probar aviso</button>}
      </div>
      {shown.length === 0 ? (
        <p className="rounded-xl bg-[#111D30] border border-slate-750 p-5 text-sm text-slate-300">
          No sigues ningún partido. Abre uno y toca “Avisarme”, o márcalo con la estrella en la cartelera. Los partidos con un pick pendiente se siguen solos.
        </p>
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
          {shown.map((m) => <MatchCard key={m.id} match={m} onOpen={() => onOpen(m)} />)}
        </ul>
      )}
    </section>
  );
};
