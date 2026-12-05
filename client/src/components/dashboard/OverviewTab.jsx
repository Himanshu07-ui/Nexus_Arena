import { Link } from 'react-router-dom';
import { StatusBadge } from '../StatusBadge.jsx';

export function OverviewTab({
  dash,
  profileForm,
  setProfileForm,
  onSaveProfile,
  busy,
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      <form onSubmit={onSaveProfile} className="lg:col-span-7 editorial-panel p-6 space-y-4">
        <h2 className="font-display text-xl font-bold">Passport &amp; Recruitment Availability</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Display Name</label>
            <input
              type="text"
              value={profileForm.displayName}
              onChange={(e) => setProfileForm({ ...profileForm, displayName: e.target.value })}
              className="input-editorial"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Primary Competitive Role</label>
            <input
              type="text"
              value={profileForm.primaryRole}
              onChange={(e) => setProfileForm({ ...profileForm, primaryRole: e.target.value })}
              placeholder="e.g. IGL / 1v1 Striker / Rusher"
              className="input-editorial"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">City</label>
            <input
              type="text"
              value={profileForm.city}
              onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
              className="input-editorial"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">State</label>
            <input
              type="text"
              value={profileForm.state}
              onChange={(e) => setProfileForm({ ...profileForm, state: e.target.value })}
              className="input-editorial"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">Player Bio</label>
          <textarea
            rows={3}
            value={profileForm.bio}
            onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
            placeholder="Briefly describe your playstyle, availability in IST, and experience..."
            className="input-editorial"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#D4CCBD]">
          <div>
            <label className="block text-xs font-medium mb-1">Recruitment Status</label>
            <select
              value={profileForm.recruitmentStatus}
              onChange={(e) =>
                setProfileForm({ ...profileForm, recruitmentStatus: e.target.value })
              }
              className="input-editorial"
            >
              <option value="available">Available for recruitment</option>
              <option value="open_paid">Open to paid opportunities</option>
              <option value="open_unpaid">Open to unpaid opportunities</option>
              <option value="not_looking">Not currently looking</option>
            </select>
          </div>
          <div className="flex items-end pb-2">
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={profileForm.recruitmentVisible}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, recruitmentVisible: e.target.checked })
                }
              />
              <span>Show my recruitment status publicly on my Passport</span>
            </label>
          </div>
        </div>

        <button type="submit" disabled={busy} className="btn-primary px-5 py-2.5 text-sm">
          {busy ? 'Saving...' : 'Save Passport Details'}
        </button>
      </form>

      <div className="lg:col-span-5 space-y-5">
        <div className="editorial-panel p-6 space-y-4">
          <h2 className="font-display text-xl font-bold">Find Opportunities</h2>
          <p className="text-sm text-[#77776D] leading-relaxed">
            Your Gamer ID (<span className="font-mono text-[#252923]">{dash.profile.gamer_id}</span>)
            lets you apply to paid independent teams and collegiate guest openings across India.
          </p>
          <div className="space-y-2">
            <Link
              to="/recruitment?paid=true"
              className="block p-3 bg-[#E9E2D3] border border-[#D4CCBD] hover:border-[#252923] text-sm font-medium rounded-[2px]"
            >
              Browse Paid Roster Openings →
            </Link>
            <Link
              to="/recruitment"
              className="block p-3 bg-[#E9E2D3] border border-[#D4CCBD] hover:border-[#252923] text-sm font-medium rounded-[2px]"
            >
              Explore College &amp; Free-Agent Trials →
            </Link>
            <Link
              to="/tournaments"
              className="block p-3 bg-[#E9E2D3] border border-[#D4CCBD] hover:border-[#252923] text-sm font-medium rounded-[2px]"
            >
              Register for Upcoming Tournaments →
            </Link>
          </div>
        </div>

        <div className="editorial-panel p-6 space-y-3">
          <h3 className="font-display text-lg font-bold">Per-Game Verification Summary</h3>
          {dash.gameProfiles.length === 0 ? (
            <p className="text-xs text-[#77776D]">
              No game identities linked yet. Switch to the Game Profiles tab to connect eFootball,
              BGMI, or Free Fire.
            </p>
          ) : (
            <div className="space-y-2">
              {dash.gameProfiles.map((gp) => (
                <div
                  key={gp.id}
                  className="flex items-center justify-between p-2.5 bg-[#E9E2D3]/60 border border-[#D4CCBD] rounded-[2px]"
                >
                  <div>
                    <p className="text-xs font-semibold">{gp.game_name}</p>
                    <p className="text-xs text-[#77776D]">{gp.in_game_username}</p>
                  </div>
                  <StatusBadge status={gp.verification_status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
