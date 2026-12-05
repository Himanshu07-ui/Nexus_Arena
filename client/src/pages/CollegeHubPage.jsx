import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function CollegeHubPage() {
  const { showToast } = useToast();
  const [colleges, setColleges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    name: '',
    shortName: '',
    city: '',
    state: '',
    clubName: '',
    description: '',
    website: '',
  });

  const [memberForm, setMemberForm] = useState({
    collegeId: '',
    gamerId: '',
    memberType: 'enrolled_student',
    studentIdRef: '',
    department: '',
  });

  const loadManaged = useCallback(async () => {
    try {
      const res = await api.get('/colleges/me/managed');
      setColleges(res.colleges || []);
      if (res.colleges?.length > 0) {
        setMemberForm((prev) => ({ ...prev, collegeId: prev.collegeId || res.colleges[0].id }));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadManaged();
  }, [loadManaged]);

  const handleSubmitCollege = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/colleges', form);
      showToast('College submitted for platform verification.');
      setForm({ name: '', shortName: '', city: '', state: '', clubName: '', description: '', website: '' });
      await loadManaged();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post(`/colleges/${memberForm.collegeId}/members`, memberForm);
      showToast('College member affiliation recorded.');
      setMemberForm((prev) => ({ ...prev, gamerId: '', studentIdRef: '', department: '' }));
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <div className="border-b border-[#D4CCBD] pb-6">
        <p className="text-xs font-medium text-[#A65E3C] mb-1">Institutional Console</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold">College Management Hub</h1>
        <p className="text-sm text-[#77776D] mt-1 max-w-2xl">
          Submit your college esports club for authorised reviewer verification, manage enrolled
          students separately from external guest representatives, and field Nexus League teams.
        </p>
      </div>

      {/* Managed Colleges */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">Your Managed Institutions</h2>
        {loading ? (
          <div className="editorial-panel p-6 text-sm text-[#77776D]">Loading...</div>
        ) : colleges.length === 0 ? (
          <div className="editorial-panel p-6 text-sm text-[#77776D]">
            You do not manage any college club yet. Submit your institution below for verification.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {colleges.map((c) => (
              <div key={c.id} className="editorial-panel p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <Link to={`/colleges/${c.slug}`} className="font-display text-lg font-bold hover:text-[#A65E3C]">
                    {c.name}
                  </Link>
                  <StatusBadge status={c.verification_status} />
                </div>
                <p className="text-xs text-[#77776D]">
                  {c.club_name} · {c.city}, {c.state}
                </p>
                <div className="pt-2 flex flex-wrap gap-3 text-xs">
                  <Link to={`/colleges/${c.slug}`} className="underline text-[#252923]">
                    View Public College Page
                  </Link>
                  <Link to="/teams" className="underline text-[#A65E3C]">
                    Manage College Squads
                  </Link>
                  <button
                    type="button"
                    onClick={async () => {
                      const nextDesc = window.prompt('Update college esports club description:', c.description || '');
                      if (nextDesc === null) return;
                      try {
                        await api.patch(`/colleges/${c.id}`, { description: nextDesc });
                        showToast('College club description updated.');
                        await loadManaged();
                      } catch (err) {
                        showToast(err.message, 'error');
                      }
                    }}
                    className="underline text-[#77776D] hover:text-[#252923]"
                  >
                    Edit Info
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Submit College for Verification */}
        <form onSubmit={handleSubmitCollege} className="editorial-panel p-6 space-y-4">
          <h2 className="font-display text-xl font-bold">Submit College for Verification</h2>
          <p className="text-xs text-[#77776D]">
            Verified institutional status is granted only after review by Nexus Arena administrators.
          </p>
          <div>
            <label className="block text-xs font-medium mb-1">Full Institution Name</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="input-editorial"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Short Name</label>
              <input
                type="text"
                value={form.shortName}
                onChange={(e) => setForm({ ...form, shortName: e.target.value })}
                placeholder="e.g. COEP Tech"
                className="input-editorial"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Esports Club Name</label>
              <input
                type="text"
                value={form.clubName}
                onChange={(e) => setForm({ ...form, clubName: e.target.value })}
                className="input-editorial"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">City</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="input-editorial"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">State</label>
              <input
                type="text"
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                className="input-editorial"
                required
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Club Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="input-editorial"
            />
          </div>
          <button type="submit" disabled={busy} className="btn-primary w-full py-2.5 text-sm">
            Submit for Verification
          </button>
        </form>

        {/* Add Enrolled Student vs External Guest */}
        <form onSubmit={handleAddMember} className="editorial-panel p-6 space-y-4">
          <h2 className="font-display text-xl font-bold">Add Student or External Guest</h2>
          <p className="text-xs text-[#77776D]">
            Recruited non-students are tagged as External Guest Representatives and never
            automatically marked as enrolled students.
          </p>
          {colleges.length === 0 ? (
            <p className="text-xs text-[#77776D]">Register a college first to add members.</p>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium mb-1">College</label>
                <select
                  value={memberForm.collegeId}
                  onChange={(e) => setMemberForm({ ...memberForm, collegeId: e.target.value })}
                  className="input-editorial"
                >
                  {colleges.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Universal Gamer ID</label>
                  <input
                    type="text"
                    value={memberForm.gamerId}
                    onChange={(e) => setMemberForm({ ...memberForm, gamerId: e.target.value })}
                    placeholder="NX-IND-000108"
                    className="input-editorial font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Member Classification</label>
                  <select
                    value={memberForm.memberType}
                    onChange={(e) => setMemberForm({ ...memberForm, memberType: e.target.value })}
                    className="input-editorial"
                  >
                    <option value="enrolled_student">Enrolled Student</option>
                    <option value="external_guest">External Guest Representative</option>
                    <option value="club_admin">Club Admin</option>
                  </select>
                </div>
              </div>
              {memberForm.memberType === 'enrolled_student' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Student Roll / ID *</label>
                    <input
                      type="text"
                      value={memberForm.studentIdRef}
                      onChange={(e) =>
                        setMemberForm({ ...memberForm, studentIdRef: e.target.value })
                      }
                      className="input-editorial"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Department</label>
                    <input
                      type="text"
                      value={memberForm.department}
                      onChange={(e) => setMemberForm({ ...memberForm, department: e.target.value })}
                      className="input-editorial"
                    />
                  </div>
                </div>
              )}
              <button type="submit" disabled={busy} className="btn-secondary w-full py-2.5 text-sm">
                Assign Affiliation
              </button>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
