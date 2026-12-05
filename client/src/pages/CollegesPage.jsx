import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Search, MapPin } from 'lucide-react';
import { api } from '../lib/api.js';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function CollegesPage() {
  const [colleges, setColleges] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (statusFilter) qs.set('status', statusFilter);
    api
      .get(`/colleges?${qs.toString()}`)
      .then((res) => setColleges(res.colleges || []))
      .finally(() => setLoading(false));
  }, [search, statusFilter]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#D4CCBD] pb-6">
        <div>
          <p className="text-xs font-medium text-[#A65E3C] mb-1">Campus Esports Directory</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">Colleges &amp; Universities</h1>
          <p className="text-sm text-[#77776D] mt-1 max-w-2xl">
            Verified collegiate esports clubs, active institutional squads, and Nexus League contenders.
          </p>
        </div>
        <Link to="/college-hub" className="btn-secondary px-4 py-2 text-sm shrink-0">
          Submit a College Club
        </Link>
      </div>

      <div className="editorial-panel p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-[#77776D] absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search college, city, or club name..."
            className="input-editorial pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-editorial"
        >
          <option value="">All Verification States</option>
          <option value="verified">Verified Colleges Only</option>
          <option value="pending">Pending Verification</option>
        </select>
      </div>

      {loading ? (
        <div className="editorial-panel p-8 text-sm text-[#77776D]">Loading colleges...</div>
      ) : colleges.length === 0 ? (
        <div className="editorial-panel p-10 text-center text-sm text-[#77776D]">
          No colleges match your search.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {colleges.map((c) => (
            <Link
              key={c.id}
              to={`/colleges/${c.slug}`}
              className="editorial-panel p-6 flex flex-col justify-between gap-4 hover:border-[#252923] transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  {c.verification_status === 'verified' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#777B63]">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Verified Institution
                    </span>
                  ) : (
                    <StatusBadge status={c.verification_status} />
                  )}
                  <span className="text-xs text-[#77776D] inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> {c.city}
                  </span>
                </div>
                <h2 className="font-display text-xl font-bold leading-snug">{c.name}</h2>
                <p className="text-xs font-medium text-[#A65E3C]">{c.club_name}</p>
                <p className="text-sm text-[#77776D] line-clamp-2">{c.description}</p>
              </div>

              <div className="pt-3 border-t border-[#D4CCBD] flex items-center justify-between text-xs">
                <span>{c.team_count} Squads</span>
                <span>{c.member_count} Members</span>
                <span>{c.open_recruitments} Trials</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
