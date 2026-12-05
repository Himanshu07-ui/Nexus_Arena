import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { api, formatIST } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';

export function NotificationsPage() {
  const { refreshUser } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await api.get('/notifications');
      setNotifications(res.notifications || []);
      await refreshUser();
    } finally {
      setLoading(false);
    }
  }, [refreshUser]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (id) => {
    await api.post(`/notifications/${id}/read`);
    await loadNotifications();
  };

  const handleMarkAll = async () => {
    await api.post('/notifications/read-all');
    await loadNotifications();
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex items-end justify-between border-b border-[#D4CCBD] pb-5">
        <div>
          <p className="text-xs font-medium text-[#A65E3C] mb-1">Inbox</p>
          <h1 className="font-display text-3xl font-bold">Notifications</h1>
        </div>
        {notifications.some((n) => !n.is_read) && (
          <button
            type="button"
            onClick={handleMarkAll}
            className="btn-ghost px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <CheckCheck className="w-4 h-4" /> Mark all as read
          </button>
        )}
      </div>

      {loading ? (
        <div className="editorial-panel p-6 text-sm text-[#77776D]">Loading notifications...</div>
      ) : notifications.length === 0 ? (
        <div className="editorial-panel p-10 text-center space-y-2">
          <Bell className="w-6 h-6 text-[#77776D] mx-auto" />
          <p className="font-display font-bold">No notifications yet</p>
          <p className="text-sm text-[#77776D]">
            Tournament updates, verification decisions, and recruitment offers will appear here.
          </p>
        </div>
      ) : (
        <div className="editorial-panel divide-y divide-[#D4CCBD]">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                n.is_read ? 'opacity-80' : 'bg-[#E9E2D3]/55'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {!n.is_read && <span className="w-2 h-2 bg-[#A65E3C] rounded-full" />}
                  <h2 className="font-display font-bold text-base">{n.title}</h2>
                </div>
                <p className="text-sm text-[#77776D]">{n.body}</p>
                <p className="text-[11px] text-[#77776D]">{formatIST(n.created_at)}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {n.link && (
                  <Link
                    to={n.link}
                    onClick={() => !n.is_read && handleMarkRead(n.id)}
                    className="btn-ghost px-3 py-1.5 text-xs"
                  >
                    Open
                  </Link>
                )}
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => handleMarkRead(n.id)}
                    className="text-xs underline text-[#77776D]"
                  >
                    Mark read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
