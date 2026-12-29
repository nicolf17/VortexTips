import React from 'react';
import { Bell, BellRing } from 'lucide-react';
import { PickMatch } from '../utils/usePicks';
import { useTracking } from '../utils/useTracking';

/** Follows a match: alerts for its lineups and a place in "Mis picks". */
export const FollowButton: React.FC<{ match: PickMatch }> = ({ match }) => {
  const { isFollowed, toggleMatch } = useTracking();
  const isOn = isFollowed(match.id);
  return (
    <button
      type="button"
      aria-pressed={isOn}
      onClick={() => toggleMatch(match)}
      title={isOn ? 'Dejar de seguir este partido' : 'Te avisa cuando salgan las alineaciones'}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer shrink-0 ${
        isOn ? 'border-emerald-700 bg-emerald-950/60 text-emerald-200' : 'border-sky-500/50 bg-[#0e2747] hover:bg-[#153866] text-sky-100'
      }`}
    >
      {isOn ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />} {isOn ? 'Siguiendo' : 'Avisarme'}
    </button>
  );
};
