import { ShieldCheck, Upload } from 'lucide-react';
import { formatIST } from '../../lib/api.js';
import { StatusBadge } from '../StatusBadge.jsx';

export function GameVerificationTab({
  dash,
  games,
  selectedGameSlug,
  setSelectedGameSlug,
  gpForm,
  setGpForm,
  onSaveGameProfile,
  verifForm,
  setVerifForm,
  setProfileShot,
  setHistoryShot,
  onSubmitVerification,
  busy,
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      <form onSubmit={onSaveGameProfile} className="lg:col-span-5 editorial-panel p-6 space-y-4">
        <h2 className="font-display text-xl font-bold">Connect Game Identity</h2>
        <p className="text-xs text-[#77776D]">
          Each game is stored and verified separately. Nexus Arena never asks for game passwords
          or OTPs.
        </p>

        <div>
          <label className="block text-xs font-medium mb-1">Select Game</label>
          <select
            value={selectedGameSlug}
            onChange={(e) => setSelectedGameSlug(e.target.value)}
            className="input-editorial"
          >
            {games.map((g) => (
              <option key={g.id} value={g.slug}>
                {g.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">Exact In-Game Username</label>
          <input
            type="text"
            value={gpForm.inGameUsername}
            onChange={(e) => setGpForm({ ...gpForm, inGameUsername: e.target.value })}
            className="input-editorial"
            required
          />
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">
            {games.find((g) => g.slug === selectedGameSlug)?.identifier_label ||
              'Public Player ID / UID'}
          </label>
          <input
            type="text"
            value={gpForm.publicPlayerId}
            onChange={(e) => setGpForm({ ...gpForm, publicPlayerId: e.target.value })}
            className="input-editorial"
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Peak Rank</label>
            <input
              type="text"
              value={gpForm.peakRank}
              onChange={(e) => setGpForm({ ...gpForm, peakRank: e.target.value })}
              placeholder="e.g. Division 1 / Ace"
              className="input-editorial"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Preferred Role</label>
            <input
              type="text"
              value={gpForm.preferredRole}
              onChange={(e) => setGpForm({ ...gpForm, preferredRole: e.target.value })}
              className="input-editorial"
            />
          </div>
        </div>

        <button type="submit" disabled={busy} className="btn-secondary w-full py-2 text-sm">
          Save Game Profile
        </button>
      </form>

      <form
        onSubmit={onSubmitVerification}
        className="lg:col-span-7 editorial-panel p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-bold">Submit Manual Verification Evidence</h2>
            <p className="text-xs text-[#77776D] mt-1">
              Verification is performed per game. Accepted formats: JPG, JPEG, PNG, WEBP (max 5 MB).
            </p>
          </div>
          <ShieldCheck className="w-5 h-5 text-[#777B63] shrink-0" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Game to Verify</label>
            <select
              value={verifForm.gameSlug}
              onChange={(e) => setVerifForm({ ...verifForm, gameSlug: e.target.value })}
              className="input-editorial"
            >
              {games.map((g) => (
                <option key={g.id} value={g.slug}>
                  {g.short_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Exact In-Game Name</label>
            <input
              type="text"
              value={verifForm.inGameUsername}
              onChange={(e) => setVerifForm({ ...verifForm, inGameUsername: e.target.value })}
              className="input-editorial"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Public Player ID / UID</label>
            <input
              type="text"
              value={verifForm.publicPlayerId}
              onChange={(e) => setVerifForm({ ...verifForm, publicPlayerId: e.target.value })}
              className="input-editorial"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">
              In-Game Profile Screenshot *
            </label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setProfileShot(e.target.files?.[0] || null)}
              className="input-editorial text-xs"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">
              Match History / Result Evidence *
            </label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setHistoryShot(e.target.files?.[0] || null)}
              className="input-editorial text-xs"
              required
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">Explanatory Notes (Optional)</label>
          <input
            type="text"
            value={verifForm.notes}
            onChange={(e) => setVerifForm({ ...verifForm, notes: e.target.value })}
            placeholder="Context for reviewers..."
            className="input-editorial"
          />
        </div>

        <p className="text-[11px] text-[#77776D]">
          Evidence files are stored privately and visible only to you and authorised Nexus Arena
          reviewers. Verification confirms submitted evidence was reviewed under platform guidelines.
        </p>

        <button
          type="submit"
          disabled={busy}
          className="btn-primary px-5 py-2.5 text-sm inline-flex items-center gap-2"
        >
          <Upload className="w-4 h-4" />
          <span>{busy ? 'Uploading Evidence...' : 'Submit for Manual Review'}</span>
        </button>

        {dash.verificationSubmissions.length > 0 && (
          <div className="pt-4 border-t border-[#D4CCBD] space-y-2">
            <p className="text-xs font-semibold text-[#77776D]">Verification History</p>
            {dash.verificationSubmissions.map((s) => (
              <div
                key={s.id}
                className="p-3 bg-[#E9E2D3]/60 border border-[#D4CCBD] rounded-[2px] text-xs space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold">
                    {s.game_name} — {s.submitted_username} ({s.submitted_player_id})
                  </span>
                  <StatusBadge status={s.status} />
                </div>
                <p className="text-[#77776D]">Submitted {formatIST(s.submitted_at)}</p>
                {s.latest_explanation && (
                  <p className="text-[#252923]">Reviewer Note: {s.latest_explanation}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </form>
    </div>
  );
}
