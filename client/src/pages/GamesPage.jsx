import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { api } from '../lib/api.js';

export function GamesPage() {
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/games')
      .then((res) => setGames(res.games || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="border-b border-[#D4CCBD] pb-6">
        <p className="text-xs font-medium text-[#A65E3C] mb-1">Database-Driven Titles</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold">Games Directory</h1>
        <p className="text-sm text-[#77776D] mt-2 max-w-2xl">
          Dedicated competitive circuits for eFootball, Battlegrounds Mobile India (BGMI), and
          Garena Free Fire, architected to onboard additional titles seamlessly.
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="editorial-panel h-80 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {games.map((g) => (
            <Link
              key={g.id}
              to={`/games/${g.slug}`}
              className="editorial-panel overflow-hidden flex flex-col hover:border-[#252923] transition-colors"
            >
              <div className="aspect-[16/9] bg-[#252923] border-b border-[#D4CCBD]">
                <img
                  src={g.hero_image || '/images/game-efootball.svg'}
                  alt={g.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#77776D]">
                    <span>{g.publisher}</span>
                    <span>{g.platform}</span>
                  </div>
                  <h2 className="font-display text-2xl font-bold">{g.name}</h2>
                  <p className="text-sm text-[#77776D] leading-relaxed">{g.description}</p>
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {(g.supported_formats || []).map((fmt) => (
                      <span
                        key={fmt}
                        className="px-2 py-0.5 text-[11px] border border-[#D4CCBD] bg-[#E9E2D3] rounded-[2px]"
                      >
                        {fmt}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-[#D4CCBD] flex items-center justify-between text-xs font-medium">
                  <span>
                    {g.active_tournaments} Tournaments · {g.registered_teams} Teams
                  </span>
                  <span className="text-[#A65E3C] inline-flex items-center gap-1">
                    Open Hub <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
