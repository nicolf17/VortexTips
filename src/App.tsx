import React, { useState, useMemo, useEffect, useRef } from 'react';
import { BasicMarkets, Match } from './types/football';
import { COMPETITIONS_SIDEBAR } from './data/competitions';
import { fetchDayMarkets, fetchLiveFootballMatches, fetchNbaGames } from './services/api';
import { Header } from './components/Header';
import { DayRadarBanner } from './components/DayRadarBanner';
import { CompactLeagueMatchList } from './components/CompactLeagueMatchList';
import { CompetitionsModal } from './components/CompetitionsModal';
import { FlashscoreDetailModal } from './components/FlashscoreDetailModal';
import { PicksModule } from './components/PicksModule';
import { MobileNav } from './components/MobileNav';
import { SearchModule } from './components/SearchModule';
import { BestOfDayModule } from './components/BestOfDayModule';
import { NbaModule } from './components/NbaModule';
import { StandingsModal } from './components/StandingsModal';
import { Footer } from './components/Footer';
import { getTodayTabInfo, getDynamicDaysCarousel, getColombiaCurrentTimeStr, hasKickedOff } from './utils/dateUtils';
import { getLeagueMeta } from './utils/leagueUtils';
import { LIVE_REFRESH_MS } from './utils/useMatchSummary';
import { usePicks } from './utils/usePicks';
import { useAccount } from './utils/useAccount';
import { AccountDialog } from './components/AccountDialog';
import { TrackedMatch } from './utils/alerts';
import { TrackingContext, useTrackingState } from './utils/useTracking';
import { AlertToasts } from './components/AlertToasts';
import { NbaGamePage } from './components/NbaGamePage';
import type { NbaGame } from './types/nba';
import { CountryFlag } from './components/CountryFlag';
import {
  Trophy,
  ChevronDown,
  RefreshCw,
  Search,
  X,
  Calendar,
  Flame,
  Star,
} from 'lucide-react';

export default function App() {
  const todayInfo = getTodayTabInfo();
  const carouselDays = getDynamicDaysCarousel();

  const [activeModule, setActiveModule] = useState<string>('partidos');
  const handleModuleChange = (modName: string) => {
    if (modName === activeModule) return;
    setActiveModule(modName);
    window.scrollTo(0, 0);
  };

  const [selectedDate, setSelectedDate] = useState<string>(todayInfo.label);
  const [selectedLeague, setSelectedLeague] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<'ALL' | 'LIVE' | 'FAVORITES'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  
  // Real match state
  const [baseMatches, setMatches] = useState<Match[]>([]);
  const [dayMarkets, setDayMarkets] = useState<Record<string, BasicMarkets>>({});

  // Extra markets arrive after the matches, so the list never waits for them
  const matches = useMemo(
    () =>
      baseMatches.map((m) => {
        const extra = dayMarkets[m.id];
        return extra
          ? {
              ...m,
              odds: {
                ...m.odds,
                bttsYes: extra.btts?.yes ?? null,
                bttsNo: extra.btts?.no ?? null,
                corners: extra.corners,
              },
            }
          : m;
      }),
    [baseMatches, dayMarkets]
  );

  const loadDayMarkets = (dateKey: string) =>
    fetchDayMarkets(dateKey)
      .then((markets) => setDayMarkets((prev) => ({ ...prev, ...markets })))
      .catch((e) => console.error('Extra markets not loaded:', e));
  const [isLoadingMatches, setIsLoadingMatches] = useState<boolean>(true);
  const [hasLoadError, setHasLoadError] = useState<boolean>(false);
  const latestRequest = useRef(0);
  const [lastApiSync, setLastApiSync] = useState<string>(getColombiaCurrentTimeStr());

  // Favourites are the followed matches; these are the ones saved before, still without their details
  const [legacyFavorites, setLegacyFavorites] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('vortextips_fav_matches') || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('vortextips_fav_matches', JSON.stringify(legacyFavorites));
    } catch (e) {
      console.error(e);
    }
  }, [legacyFavorites]);

  // Modals state
  const [selectedMatchForModal, setSelectedMatchForModal] = useState<Match | null>(null);
  const [opensOnPlayers, setOpensOnPlayers] = useState<boolean>(false);
  const [openedGame, setOpenedGame] = useState<{ game: NbaGame; date: string } | null>(null);
  const [openError, setOpenError] = useState<string>('');
  const openMatch = (m: Match) => {
    setOpensOnPlayers(false);
    setSelectedMatchForModal(m);
  };
  const [isCompetitionsModalOpen, setIsCompetitionsModalOpen] = useState<boolean>(false);
  const [standingsLeague, setStandingsLeague] = useState<{ slug: string; name: string } | null>(null);
  const [favoriteLeagues, setFavoriteLeagues] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('vortextips_fav_leagues') || 'null');
      if (Array.isArray(saved)) return saved;
    } catch (e) {
      console.error(e);
    }
    return ['COL', 'UCL', 'EPL', 'ESP'];
  });

  useEffect(() => {
    try {
      localStorage.setItem('vortextips_fav_leagues', JSON.stringify(favoriteLeagues));
    } catch (e) {
      console.error(e);
    }
  }, [favoriteLeagues]);

  // An open match follows the live list instead of the copy taken when it was clicked
  const current = (m: Match | null) => (m && matches.find((x) => x.id === m.id)) || m;

  // Ctrl+K / ⌘K opens the search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k') return;
      e.preventDefault();
      setSelectedMatchForModal(null);
      setStandingsLeague(null);
      setIsCompetitionsModalOpen(false);
      setActiveModule('buscador');
      document.getElementById('match-search')?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleToggleFavoriteLeague = (leagueId: string) => {
    setFavoriteLeagues((prev) =>
      prev.includes(leagueId) ? prev.filter((id) => id !== leagueId) : [...prev, leagueId]
    );
  };

  /** Opens a followed match straight on its players, whatever day it is. */
  const openTracked = async (t: TrackedMatch) => {
    setOpenError('');
    try {
      if (t.leagueSlug === 'nba') {
        const game = (await fetchNbaGames(t.dateKey)).find((g) => g.id === t.id);
        if (!game) throw new Error('NBA game not found');
        setSelectedMatchForModal(null);
        setOpenedGame({ game, date: t.dateKey });
      } else {
        const found = matches.find((m) => m.id === t.id) || (await fetchLiveFootballMatches(t.dateKey)).find((m) => m.id === t.id);
        if (!found) throw new Error('Match not found');
        setOpenedGame(null);
        setOpensOnPlayers(true);
        setSelectedMatchForModal(found);
      }
    } catch (e) {
      console.error('Followed match not opened:', e);
      setActiveModule('picks'); // where the message is shown
      setOpenError(`No se pudo abrir ${[t.homeName, t.awayName].filter(Boolean).join(' vs ')}. Inténtalo de nuevo.`);
    }
  };
  const picks = usePicks();
  const tracking = useTrackingState(picks.picks, openTracked);
  const accountStore = useAccount(
    { picks: picks.picks, followed: tracking.followed, leagues: favoriteLeagues },
    (change) => {
      const next = change({ picks: picks.picks, followed: tracking.followed, leagues: favoriteLeagues });
      picks.setPicks(next.picks);
      tracking.setFollowed(next.followed);
      setFavoriteLeagues(next.leagues);
    }
  );
  const [isAccountOpen, setIsAccountOpen] = useState<boolean>(false);
  const pushKey = accountStore.config?.pushKey ?? null;
  const accountId = accountStore.account?.sub;
  useEffect(() => {
    if (!accountStore.config) return;
    const timer = setTimeout(() => tracking.connectDevice(pushKey), 1500);
    return () => clearTimeout(timer);
  }, [accountStore.config, pushKey, tracking.permission, accountId, tracking.tracked]);

  // An alert opens its match: "?ver=eng.1:123:2026-12-29", or a message when the app was already open
  const openFromAlert = useRef<(url: string) => void>(() => undefined);
  openFromAlert.current = (url) => {
    const [leagueSlug, id, dateKey] = (new URL(url, window.location.origin).searchParams.get('ver') || '').split(':');
    if (!/^[a-z0-9._]+$/i.test(leagueSlug) || !/^\d+$/.test(id || '') || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey || '')) return;
    const known = tracking.tracked.find((m) => m.id === id);
    openTracked(known || { id, leagueSlug, dateKey, kickoffTime: '', homeName: 'el partido', awayName: '', players: [], picks: [], isFollowed: false });
  };
  useEffect(() => {
    openFromAlert.current(window.location.href);
    if (window.location.search.includes('ver=')) window.history.replaceState(null, '', '/');
    const onMessage = (e: MessageEvent) => e.data?.type === 'open' && openFromAlert.current(String(e.data.url));
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage);
  }, []);
  const favoriteMatchIds = useMemo(() => [...legacyFavorites, ...tracking.tracked.filter((m) => m.isFollowed).map((m) => m.id)], [legacyFavorites, tracking.tracked]);

  // Favourites saved before following existed only had an id: they are completed when their match shows up
  useEffect(() => {
    const known = baseMatches.filter((m) => legacyFavorites.includes(m.id));
    if (known.length === 0) return;
    tracking.addMatches(known);
    setLegacyFavorites((prev) => prev.filter((id) => !known.some((m) => m.id === id)));
  }, [baseMatches, legacyFavorites]);

  const handleToggleFavoriteMatch = (matchId: string) => {
    const match = matches.find((m) => m.id === matchId);
    if (match) tracking.toggleMatch(match);
  };

  // Load matches anchored to current day
  const loadMatches = async (dateLabel: string) => {
    const request = ++latestRequest.current; // ignore answers for a day the user already left
    setIsLoadingMatches(true);
    setHasLoadError(false);
    try {
      const matchedDay = carouselDays.find((d) => d.label === dateLabel) || todayInfo;
      const apiDate = matchedDay.dateKey;
      const liveData = await fetchLiveFootballMatches(apiDate);
      if (request !== latestRequest.current) return;
      setMatches(liveData);
      loadDayMarkets(apiDate);
      setLastApiSync(getColombiaCurrentTimeStr());
    } catch (e) {
      if (request !== latestRequest.current) return;
      console.error('Error fetching real matches:', e);
      setMatches([]);
      setHasLoadError(true);
    } finally {
      if (request === latestRequest.current) setIsLoadingMatches(false);
    }
  };

  // Load matches whenever the selected date changes
  useEffect(() => {
    loadMatches(selectedDate);
  }, [selectedDate]);

  // Silent background revalidation when user returns to tab / window focus ("cuando uno salga y vuelva ya esten las cosas al tanto")
  useEffect(() => {
    const handleSyncOnReturn = () => {
      if (document.visibilityState === 'visible') {
        const matchedDay = carouselDays.find((d) => d.label === selectedDate) || todayInfo;
        const request = latestRequest.current;
        fetchLiveFootballMatches(matchedDay.dateKey)
          .then((fresh) => {
            if (request === latestRequest.current) {
              setMatches(fresh);
              loadDayMarkets(matchedDay.dateKey);
              setHasLoadError(false);
              setLastApiSync(getColombiaCurrentTimeStr());
            }
          })
          .catch((e) => console.log('Silent sync in background:', e));
      }
    };

    document.addEventListener('visibilitychange', handleSyncOnReturn);
    window.addEventListener('focus', handleSyncOnReturn);
    return () => {
      document.removeEventListener('visibilitychange', handleSyncOnReturn);
      window.removeEventListener('focus', handleSyncOnReturn);
    };
  }, [selectedDate, carouselDays, todayInfo]);

  // While something is being played (or should have kicked off), refresh quietly
  const hasMatchesInPlay = () =>
    baseMatches.some((m) => m.status === 'LIVE' || (m.status === 'SCHEDULED' && hasKickedOff(m.dateKey, m.kickoffTime)));
  const inPlayRef = useRef(hasMatchesInPlay);
  inPlayRef.current = hasMatchesInPlay;
  useEffect(() => {
    const dateKey = (carouselDays.find((d) => d.label === selectedDate) || todayInfo).dateKey;
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible' || !inPlayRef.current()) return;
      const request = latestRequest.current;
      fetchLiveFootballMatches(dateKey)
        .then((fresh) => request === latestRequest.current && setMatches(fresh))
        .catch((e) => console.error('Live refresh failed:', e));
    }, LIVE_REFRESH_MS);
    return () => clearInterval(timer);
  }, [selectedDate]);

  // Current day metadata object
  const currentSelectedDayObj = useMemo(() => {
    return carouselDays.find((d) => d.label === selectedDate) || todayInfo;
  }, [selectedDate, carouselDays, todayInfo]);

  // Dynamic status counts for matches of the selected day
  const counts = useMemo(() => {
    const dayPool = matches.filter((m) => {
      if (m.dateKey && currentSelectedDayObj.dateKey) {
        return m.dateKey === currentSelectedDayObj.dateKey;
      }
      return m.dateFormatted.includes(selectedDate);
    });
    const pool = dayPool.length > 0 ? dayPool : matches;

    const live = pool.filter((m) => m.status === 'LIVE').length;
    const scheduled = pool.filter((m) => m.status === 'SCHEDULED').length;
    const finished = pool.filter((m) => m.status === 'FINISHED').length;
    const favorites = matches.filter((m) => favoriteMatchIds.includes(m.id)).length;
    return {
      all: pool.length,
      live,
      scheduled,
      finished,
      favorites,
    };
  }, [matches, currentSelectedDayObj, selectedDate, favoriteMatchIds]);

  // Dynamic counts per competition league for selected day
  const countsByLeague = useMemo(() => {
    const acc: Record<string, number> = {};
    const dayPool = matches.filter((m) => {
      if (m.dateKey && currentSelectedDayObj.dateKey) {
        return m.dateKey === currentSelectedDayObj.dateKey;
      }
      return m.dateFormatted.includes(selectedDate);
    });
    const pool = dayPool.length > 0 ? dayPool : matches;

    pool.forEach((m) => {
      const code = m.leagueCode;
      acc[code] = (acc[code] || 0) + 1;
    });
    return acc;
  }, [matches, currentSelectedDayObj, selectedDate]);

  // Selected competition metadata with flag
  const selectedLeagueObj = useMemo(() => {
    if (selectedLeague === 'ALL') {
      return { id: 'ALL', name: 'Todas las ligas', icon: '🌐' };
    }
    if (selectedLeague === 'FAVORITES') {
      return { id: 'FAVORITES', name: 'Mis Ligas Favoritas', icon: '⭐' };
    }
    const found = COMPETITIONS_SIDEBAR.find((c) => c.id === selectedLeague);
    if (found) return found;
    const meta = getLeagueMeta(selectedLeague, selectedLeague);
    return { id: meta.code, name: meta.name, icon: meta.icon };
  }, [selectedLeague]);

  // Quick league shortcuts with official country flags and tournament symbols
  const quickLeagueShortcuts = useMemo(() => {
    return [
      { code: 'ALL', name: 'Todas', icon: '🌐', country: '' },
      { code: 'COL', name: 'Liga BetPlay', icon: '🇨🇴', country: 'Colombia' },
      { code: 'EPL', name: 'Premier League', icon: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', country: 'Inglaterra' },
      { code: 'ESP', name: 'LaLiga', icon: '🇪🇸', country: 'España' },
      { code: 'UCL', name: 'Champions League', icon: '⭐', country: 'Europa' },
      { code: 'ITA', name: 'Serie A', icon: '🇮🇹', country: 'Italia' },
      { code: 'GER', name: 'Bundesliga', icon: '🇩🇪', country: 'Alemania' },
      { code: 'FRA', name: 'Ligue 1', icon: '🇫🇷', country: 'Francia' },
      { code: 'LIB', name: 'Libertadores', icon: '🏆', country: 'Sudamérica' },
      { code: 'LMX', name: 'Liga MX', icon: '🇲🇽', country: 'México' },
    ];
  }, []);

  // Select league reliably from any component
  const handleSelectLeagueAction = (leagueCode: string) => {
    setSelectedLeague(leagueCode);
    setActiveModule('partidos');
  };

  // Return to main menu from VortexTips logo
  const handleResetToHome = () => {
    setActiveModule('partidos');
    setSelectedLeague('ALL');
    setSelectedStatus('ALL');
    setSearchQuery('');
    setSelectedDate(todayInfo.label);
    setIsCompetitionsModalOpen(false);
    setSelectedMatchForModal(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Filter matches based on selected Date, League, Status, and Search Query
  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      // 1. Status filter: FAVORITES shows all favorited matches
      if (selectedStatus === 'FAVORITES') {
        if (!favoriteMatchIds.includes(m.id)) {
          return false;
        }
      } else {
        // Date filter for regular tabs
        if (selectedDate && currentSelectedDayObj) {
          const matchesDateKey = m.dateKey && currentSelectedDayObj.dateKey && m.dateKey === currentSelectedDayObj.dateKey;
          const matchesDateFormatted = m.dateFormatted && m.dateFormatted.includes(selectedDate);
          if (!matchesDateKey && !matchesDateFormatted) {
            // If match belongs to another specific carousel date, filter it out
            const isBelongingToOtherCarouselDay = carouselDays.some(
              (cd) => cd.label !== selectedDate && (m.dateKey === cd.dateKey || m.dateFormatted.includes(cd.label))
            );
            if (isBelongingToOtherCarouselDay) {
              return false;
            }
          }
        }

        // Live filter
        if (selectedStatus === 'LIVE' && m.status !== 'LIVE') {
          return false;
        }
      }

      // 3. League filter
      if (selectedLeague === 'FAVORITES') {
        const meta = getLeagueMeta(m.league, m.leagueCode);
        if (!favoriteLeagues.includes(m.leagueCode) && !favoriteLeagues.includes(meta.code)) {
          return false;
        }
      } else if (selectedLeague !== 'ALL') {
        const meta = getLeagueMeta(m.league, m.leagueCode);
        if (m.leagueCode !== selectedLeague && meta.code !== selectedLeague) {
          return false;
        }
      }

      // 4. Search Query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const home = m.homeTeam?.name?.toLowerCase() || '';
        const away = m.awayTeam?.name?.toLowerCase() || '';
        const homeShort = m.homeTeam?.shortName?.toLowerCase() || '';
        const awayShort = m.awayTeam?.shortName?.toLowerCase() || '';
        const league = m.league?.toLowerCase() || '';
        const referee = m.refereeInfo?.name?.toLowerCase() || '';
        if (
          !home.includes(q) &&
          !away.includes(q) &&
          !homeShort.includes(q) &&
          !awayShort.includes(q) &&
          !league.includes(q) &&
          !referee.includes(q)
        ) {
          return false;
        }
      }

      return true;
    });
  }, [matches, selectedDate, currentSelectedDayObj, selectedStatus, selectedLeague, searchQuery, carouselDays]);

  return (
    <TrackingContext.Provider value={tracking}>
    <div className="min-h-screen bg-[#080D18] text-slate-100 flex flex-col pb-16 lg:pb-0 w-full max-w-full overflow-x-hidden selection:bg-sky-500/30 selection:text-sky-200 relative">
      {/* Top Header: VortexTips, Live COT clock & Quick Search */}
      <Header
        activeModule={activeModule}
        onChangeModule={handleModuleChange}
        onOpenSearch={() => handleModuleChange('buscador')}
        onRefreshData={() => loadMatches(selectedDate)}
        isRefreshing={isLoadingMatches}
        onResetToHome={handleResetToHome}
        account={accountStore.config?.googleClientId ? { user: accountStore.account, onOpen: () => setIsAccountOpen(true) } : null}
      />

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-5 min-w-0 overflow-hidden">
        {/* MODULE 1: CARTELERA DE PARTIDOS */}
        {activeModule === 'partidos' && (
          <div className="w-full min-w-0 space-y-4 overflow-hidden">
            {/* Dynamic 7-Day Date Carousel */}
            <div>
              <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar">
                {carouselDays.map((d) => {
                  const isActive = selectedDate === d.label;
                  return (
                    <button
                      key={d.dateKey}
                      onClick={() => setSelectedDate(d.label)}
                      className={`flex-1 min-w-[85px] sm:min-w-[110px] py-2 px-2.5 rounded-xl text-center transition-all cursor-pointer ${
                        isActive
                          ? 'bg-[#17365f] text-white'
                          : 'bg-[#111D30] hover:bg-slate-800 text-slate-300 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span className={`text-xs font-semibold block ${d.isToday ? 'text-sky-300' : ''}`}>
                          {d.dayName}
                        </span>
                      </div>
                      <div className={`text-sm font-bold mt-0.5 ${isActive ? 'text-white' : 'text-slate-100'}`}>
                        {d.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* DayRadarBanner: Strictly showing hottest real markets for the selected day */}
            <DayRadarBanner
              selectedDate={selectedDate}
              onOpenMatch={openMatch}
              matches={matches}
              store={picks}
            />

            {/* Interactive Filters & Controls Bar */}
            <div className="space-y-3">
              {/* Row 1: Competition Dropdown Trigger + Status Filters */}
              <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
                {/* Competition Dropdown Trigger */}
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={() => setIsCompetitionsModalOpen(true)}
                    className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#19283E] hover:bg-slate-800 text-white font-bold text-xs sm:text-sm border border-slate-700 hover:border-slate-600 transition-all cursor-pointer group active:scale-95 shadow-sm"
                    title="Abrir menú y buscador de competiciones"
                  >
                    <Trophy className="w-4 h-4 text-slate-300 shrink-0" />
                    <span>Competiciones & Ligas</span>
                    <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#19283E] text-slate-200 font-mono text-xs border border-slate-700">
                      <CountryFlag leagueCode={selectedLeagueObj.id} icon={selectedLeagueObj.icon} className="w-4 h-2.5" /> {selectedLeagueObj?.name || 'Todas'}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:translate-y-0.5 transition-transform shrink-0" />
                  </button>

                  {/* Active filter badge if league is filtered */}
                  {selectedLeague !== 'ALL' && (
                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0f2442] border border-sky-500/50 text-xs font-bold text-sky-200 shadow-sm">
                      <CountryFlag leagueCode={selectedLeagueObj.id} icon={selectedLeagueObj.icon} className="w-4 h-2.5" />
                      <span>{selectedLeagueObj?.name}</span>
                      <button
                        onClick={() => setSelectedLeague('ALL')}
                        className="p-0.5 rounded hover:bg-sky-900/60 text-sky-300 hover:text-white ml-1 cursor-pointer"
                        title="Quitar filtro de liga"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Status Quick Pills: Todos, En Vivo, and ⭐ Favoritos */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-xs font-bold">
                  <button
                    onClick={() => setSelectedStatus('ALL')}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer shrink-0 ${
                      selectedStatus === 'ALL'
                        ? 'bg-[#0f2442] text-sky-100 border border-sky-500/50 shadow-sm'
                        : 'bg-[#111D30] hover:bg-slate-800 text-slate-300 hover:text-white border border-transparent'
                    }`}
                  >
                    Todos ({counts.all})
                  </button>

                  <button
                    onClick={() => setSelectedStatus('LIVE')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer shrink-0 ${
                      selectedStatus === 'LIVE'
                        ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-800/60 shadow-sm'
                        : 'bg-[#111D30] hover:bg-slate-800 text-slate-300 hover:text-white border border-transparent'
                    }`}
                  >
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span>En Vivo ({counts.live})</span>
                  </button>

                  <button
                    onClick={() => setSelectedStatus('FAVORITES')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer shrink-0 ${
                      selectedStatus === 'FAVORITES'
                        ? 'bg-[#0f2442] text-sky-100 border border-sky-500/50 shadow-sm'
                        : 'bg-[#111D30] hover:bg-slate-800 text-slate-300 hover:text-white border border-transparent'
                    }`}
                    title="Ver todos los partidos guardados en favoritos"
                  >
                    <Star className={`w-3.5 h-3.5 ${selectedStatus === 'FAVORITES' || favoriteMatchIds.length > 0 ? 'fill-amber-400 text-amber-400' : 'text-slate-400'}`} />
                    <span>Favoritos ({counts.favorites})</span>
                  </button>
                </div>
              </div>

              {/* Row 2: Active Competitions & Leagues for Selected Day (with clear country flags) */}
              <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar py-0.5">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                  <span className="text-[11px] font-semibold text-slate-400 shrink-0 hidden sm:inline mr-1">
                    Competiciones del día:
                  </span>
                  {quickLeagueShortcuts
                    .filter((ql) => ql.code === 'ALL' || (countsByLeague[ql.code] && countsByLeague[ql.code] > 0))
                    .map((ql) => {
                      const active = selectedLeague === ql.code;
                      const matchCount = ql.code === 'ALL' ? counts.all : (countsByLeague[ql.code] || 0);

                      return (
                        <button
                          key={ql.code}
                          onClick={() => handleSelectLeagueAction(ql.code)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                            active
                              ? 'bg-[#0f2442] text-sky-100 border border-sky-500/50 shadow-sm'
                              : 'bg-[#111D30] text-slate-300 hover:text-white hover:bg-slate-800 border border-transparent'
                          }`}
                          title={`Filtrar por ${ql.name}`}
                        >
                          {ql.code !== 'ALL' && ql.country ? (
                            <CountryFlag country={ql.country} leagueCode={ql.code} icon={ql.icon} className="w-4 h-2.5 shadow-2xs shrink-0" />
                          ) : (
                            <span>{ql.icon}</span>
                          )}
                          <span>{ql.name}</span>
                          {matchCount > 0 && (
                            <span className={`text-[11px] font-mono px-1 rounded ${active ? 'bg-[#0c1d36] text-sky-200' : 'bg-slate-800 text-slate-400'}`}>
                              {matchCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                </div>

                {/* Minimalist Manual Refresh Button (internal sync without visible badge texts) */}
                <button
                  onClick={() => loadMatches(selectedDate)}
                  disabled={isLoadingMatches}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#19283E] hover:bg-slate-800 text-slate-300 hover:text-white font-bold transition-all cursor-pointer text-xs border border-slate-750 shrink-0"
                  title="Actualizar partidos del día"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingMatches ? 'animate-spin text-slate-300' : 'text-slate-400'}`} />
                  <span>Actualizar</span>
                </button>
              </div>
            </div>

            {/* Clean Matches of the Day List: Compact Flashscore Layout Grouped by League */}
            <div className="space-y-3 w-full min-w-0">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-white text-base tracking-tight flex items-center gap-2">
                  {selectedStatus === 'FAVORITES' ? (
                    <>
                      <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                      <span>Partidos Favoritos ({filteredMatches.length})</span>
                    </>
                  ) : (
                    <>
                      <CountryFlag leagueCode={selectedLeagueObj.id} icon={selectedLeagueObj.icon} className="w-4 h-2.5" />
                      <span>
                        {selectedLeague === 'ALL'
                          ? `Cartelera de Partidos (${filteredMatches.length} partidos)`
                          : `${selectedLeagueObj?.name} (${filteredMatches.length} partidos)`}
                      </span>
                    </>
                  )}
                </h3>
              </div>

              {isLoadingMatches ? (
                <div className="p-12 text-center rounded-2xl bg-[#111D30] border border-slate-750 text-xs sm:text-sm text-slate-300 flex flex-col items-center justify-center gap-2 font-bold">
                  <RefreshCw className="w-6 h-6 animate-spin text-sky-400" />
                  <span>Sincronizando partidos oficiales (Hora Colombia)...</span>
                </div>
              ) : hasLoadError ? (
                <div role="alert" className="p-8 sm:p-10 rounded-2xl bg-[#111D30] border border-amber-600/50 text-center space-y-3">
                  <p className="text-sm font-bold text-white">No se pudieron cargar los partidos</p>
                  <p className="text-xs text-slate-300">
                    Falló la conexión con el servidor o con ESPN. Revisa tu internet e inténtalo de nuevo.
                  </p>
                  <button
                    onClick={() => loadMatches(selectedDate)}
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer"
                  >
                    Reintentar
                  </button>
                </div>
              ) : filteredMatches.length === 0 ? (
                <div className="p-8 sm:p-10 rounded-2xl bg-[#111D30] border border-slate-750 text-center text-xs sm:text-sm text-slate-300 space-y-3">
                  <p className="font-medium text-slate-300 max-w-lg mx-auto">
                    {selectedStatus === 'FAVORITES' && favoriteMatchIds.length > 0 ? (
                      'Ninguno de tus favoritos juega en el día seleccionado. Prueba con otro día.'
                    ) : selectedStatus === 'FAVORITES' ? (
                      <>
                        No tienes partidos marcados como <strong className="text-sky-300">Favoritos</strong> todavía.
                        <br className="hidden sm:inline" /> Haz clic en la estrella <span className="text-amber-400 font-bold">⭐</span> de cualquier partido en la cartelera para agregarlo aquí.
                      </>
                    ) : (
                      'No hay partidos disponibles para esta fecha'
                    )}
                  </p>
                  <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
                    <button
                      onClick={() => {
                        setSelectedLeague('ALL');
                        setSelectedStatus('ALL');
                        setSearchQuery('');
                      }}
                      className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs transition-all cursor-pointer shadow-sm"
                    >
                      Ver todos los partidos ({matches.length})
                    </button>
                  </div>
                </div>
              ) : (
                <CompactLeagueMatchList
                  matches={filteredMatches}
                  onOpenAnalysis={openMatch}
                  onOpenStandings={setStandingsLeague}
                  favoriteMatchIds={favoriteMatchIds}
                  onToggleFavorite={handleToggleFavoriteMatch}
                />
              )}
            </div>
          </div>
        )}

        {/* MODULE 2: BUSCADOR INTEGRAL */}
        {activeModule === 'buscador' && (
          <SearchModule onSelectMatch={openMatch} />
        )}

        {activeModule === 'picks' && <PicksModule store={picks} onOpenMatches={() => handleModuleChange('partidos')} onOpenTracked={openTracked} openError={openError} isInAccount={Boolean(accountStore.account)} />}

        {activeModule === 'nba' && <NbaModule store={picks} />}
        {activeModule === 'mejores' && <BestOfDayModule store={picks} onOpenMatch={openMatch} />}
      </main>

      {/* Global Desktop & Tablet Footer with Functional Search & Ligas */}
      <Footer
        onSelectLeague={handleSelectLeagueAction}
        onOpenSearch={() => setActiveModule('buscador')}
        onOpenNba={() => setActiveModule('nba')}
        onOpenToday={() => {
          setSelectedDate(todayInfo.label);
          setActiveModule('partidos');
        }}
        onResetToHome={handleResetToHome}
      />

      {/* POPUP / MODAL WINDOW FOR COMPETITIONS & MATCHES */}
      <CompetitionsModal
        isOpen={isCompetitionsModalOpen}
        onClose={() => setIsCompetitionsModalOpen(false)}
        selectedLeague={selectedLeague}
        onSelectLeague={handleSelectLeagueAction}
        selectedStatus={selectedStatus}
        onSelectStatus={(status) => {
          if (status === 'ALL' || status === 'LIVE' || status === 'FAVORITES') {
            setSelectedStatus(status);
          } else {
            setSelectedStatus('ALL');
          }
        }}
        countsByLeague={countsByLeague}
        totalMatchesCount={matches.length}
        liveMatchesCount={counts.live}
        onNavigateToMatches={() => handleModuleChange('partidos')}
        favoriteLeagues={favoriteLeagues}
        onToggleFavoriteLeague={handleToggleFavoriteLeague}
      />

      {/* Flashscore Complete Match Stats Modal */}
      <FlashscoreDetailModal
        match={current(selectedMatchForModal)}
        isOpen={Boolean(selectedMatchForModal)}
        onClose={() => setSelectedMatchForModal(null)}
        opensOnPlayers={opensOnPlayers}
        picks={picks}
      />

      {standingsLeague && <StandingsModal league={standingsLeague} onClose={() => setStandingsLeague(null)} />}

      {/* Mobile Bottom Navigation (Strictly Analytical, No Bet Slips) */}
      <MobileNav
        activeModule={activeModule}
        setActiveModule={handleModuleChange}
        liveCount={counts.live}
      />

      {openedGame && <NbaGamePage key={openedGame.game.id} game={openedGame.game} date={openedGame.date} onClose={() => setOpenedGame(null)} store={picks} />}
      <AlertToasts onOpen={openTracked} />
      {isAccountOpen && <AccountDialog store={accountStore} onClose={() => setIsAccountOpen(false)} />}
    </div>
    </TrackingContext.Provider>
  );
}
