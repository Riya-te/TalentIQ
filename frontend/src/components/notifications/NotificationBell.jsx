import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { notificationsService } from '../../services/notifications.service';
import { extractErrorMessage } from '../../services/api';
import { formatDateTime } from '../../utils/formatters';

export function NotificationBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [markingAll, setMarkingAll] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await notificationsService.listMyNotifications({ page: 1, limit: 15 });
      setItems(result.items);
      setUnreadCount(result.unreadCount);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load notifications.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadNotifications();
    });
    return () => {
      active = false;
    };
  }, [loadNotifications]);

  const handleToggle = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      loadNotifications();
    }
  };

  const handleSelectNotification = async (notif) => {
    if (!notif.isRead) {
      try {
        const res = await notificationsService.markAsRead(notif._id);
        setItems((prev) =>
          prev.map((n) => (n._id === notif._id ? { ...n, isRead: true, readAt: res?.notification?.readAt || new Date().toISOString() } : n))
        );
        setUnreadCount(res?.unreadCount ?? Math.max(0, unreadCount - 1));
      } catch {
        // Navigate cleanly even if optimistic read state fails to update immediately
      }
    }
    setOpen(false);
    if (notif.relatedApplicationId) {
      navigate(`/candidate/applications/${notif.relatedApplicationId}`);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      await notificationsService.markAllAsRead();
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to mark notifications as read.'));
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-blue-200 hover:bg-[#EEF3FF] hover:text-[#3563F6]"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span
            data-testid="notification-badge"
            className="absolute -top-1 -right-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#3563F6] px-1 text-[10px] font-bold text-white shadow-xs tabular-nums"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="animate-tiq-panel-in absolute right-0 z-20 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-96">
            <div className="flex items-center justify-between border-b border-slate-100 bg-[#F5F7FC] px-4 py-3">
              <div>
                <p className="text-sm font-bold text-[#0B1020]">Notifications</p>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  {unreadCount} unread update{unreadCount === 1 ? '' : 's'}
                </p>
              </div>
              <div className="flex items-center gap-1">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    disabled={markingAll}
                    onClick={handleMarkAllRead}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#3563F6] transition hover:bg-[#EEF3FF] disabled:opacity-50"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark all read
                  </button>
                )}
                <button
                  type="button"
                  onClick={loadNotifications}
                  disabled={loading}
                  aria-label="Refresh notifications"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/60 hover:text-[#0B1020] disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            <div className="max-h-96 overflow-y-auto">
              {loading && items.length === 0 ? (
                <div className="space-y-2 p-4">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />
                  ))}
                </div>
              ) : error ? (
                <div className="px-4 py-6 text-center text-xs text-rose-600">
                  <p>{error}</p>
                  <button
                    type="button"
                    onClick={loadNotifications}
                    className="mt-2 font-semibold underline"
                  >
                    Retry
                  </button>
                </div>
              ) : items.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <Bell className="mx-auto h-6 w-6 text-slate-300" />
                  <p className="mt-2 text-xs font-semibold text-slate-700">No notifications yet</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    You will be notified here whenever a recruiter updates your application status.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {items.map((notif) => (
                    <li key={notif._id}>
                      <button
                        type="button"
                        onClick={() => handleSelectNotification(notif)}
                        className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 ${
                          notif.isRead ? 'bg-white' : 'bg-[#EEF3FF]/50'
                        }`}
                      >
                        <span
                          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                            notif.isRead ? 'bg-transparent' : 'bg-[#3563F6]'
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-[#0B1020]">{notif.title}</p>
                          <p className="mt-0.5 text-xs leading-4.5 text-slate-600">
                            {notif.message}
                          </p>
                          <p className="mt-1 text-[10px] text-slate-400 tabular-nums">
                            {formatDateTime(notif.createdAt)}
                          </p>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
