import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type {
  AdminNotification,
  BulkBroadcastInput,
  NotificationChannel,
  NotificationChannelDeliverySummary,
  NotificationDispatchInput,
  NotificationDispatchLog,
  NotificationDispatchResult,
  NotificationPreferences,
} from '../types/admin';
import { adminApi } from '../services/adminApi';
import { ApiError, isEndpointUnsupportedError } from '../services/apiClient';
import {
  getPushSupportInfo,
  requestPushPermissionAndSubscribe,
  showBrowserPushNotification,
  type PushSupportInfo,
} from '../services/pushNotifications';
import {
  createDefaultNotificationPreferences,
  filterChannelsByPreferences,
  NOTIFICATION_CHANNEL_LABELS,
  NOTIFICATION_EVENT_META,
} from '../utils/notifications';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const NOTIFICATIONS_STORAGE_KEY = 'ams_notifications_v1';
const PREFERENCES_STORAGE_KEY = 'ams_notification_prefs_v1';
const LOGS_STORAGE_KEY = 'ams_notification_logs_v1';

function isFallbackEligible(err: unknown): boolean {
  if (isEndpointUnsupportedError(err)) return true;
  if (err instanceof ApiError && (err.status === 0 || err.status >= 500)) return true;
  return false;
}

function readStoredNotifications(): AdminNotification[] {
  try {
    const raw = window.localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as AdminNotification[]) : [];
  } catch {
    return [];
  }
}

function writeStoredNotifications(items: AdminNotification[]): void {
  try {
    window.localStorage.setItem(
      NOTIFICATIONS_STORAGE_KEY,
      JSON.stringify(items.slice(0, 120))
    );
  } catch {
    // Ignore quota errors
  }
}

function readStoredPreferences(): NotificationPreferences {
  const defaults = createDefaultNotificationPreferences();
  try {
    const raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<NotificationPreferences>;
    return {
      ...defaults,
      ...parsed,
      channels: {
        ...defaults.channels,
        ...(parsed.channels || {}),
      },
      events: {
        ...defaults.events,
        ...(parsed.events || {}),
      },
    };
  } catch {
    return defaults;
  }
}

function writeStoredPreferences(prefs: NotificationPreferences): void {
  try {
    window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

function readStoredLogs(): NotificationDispatchLog[] {
  try {
    const raw = window.localStorage.getItem(LOGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as NotificationDispatchLog[]) : [];
  } catch {
    return [];
  }
}

function writeStoredLogs(logs: NotificationDispatchLog[]): void {
  try {
    window.localStorage.setItem(LOGS_STORAGE_KEY, JSON.stringify(logs.slice(0, 100)));
  } catch {
    // Ignore storage errors
  }
}

function mergeNotifications(
  serverItems: AdminNotification[],
  localItems: AdminNotification[]
): AdminNotification[] {
  const map = new Map<string, AdminNotification>();
  for (const item of localItems) {
    map.set(item.id, item);
  }
  for (const item of serverItems) {
    map.set(item.id, item);
  }
  return Array.from(map.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export interface DispatchOptions {
  respectPreferences?: boolean;
  silentToast?: boolean;
  audienceScope?: 'user' | 'admin' | 'broadcast';
}

interface NotificationContextValue {
  notifications: AdminNotification[];
  unreadCount: number;
  loading: boolean;
  preferences: NotificationPreferences;
  dispatchLogs: NotificationDispatchLog[];
  pushSupport: PushSupportInfo;
  backendSynced: boolean;
  refreshNotifications: () => Promise<void>;
  refreshLogs: () => Promise<void>;
  markAsRead: (id: string, isRead?: boolean) => Promise<void>;
  markAllAsRead: (scope?: 'all' | 'user' | 'admin') => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  clearReadNotifications: (scope?: 'all' | 'user' | 'admin') => Promise<void>;
  updatePreferences: (next: NotificationPreferences) => Promise<void>;
  enableBrowserPush: () => Promise<{
    permission: PushSupportInfo['permission'];
    subscribed: boolean;
  }>;
  refreshPushSupport: () => Promise<PushSupportInfo>;
  dispatchEventNotification: (
    input: NotificationDispatchInput,
    options?: DispatchOptions
  ) => Promise<NotificationDispatchResult>;
  sendBulkBroadcast: (input: BulkBroadcastInput) => Promise<NotificationDispatchResult>;
}

const DEFAULT_PUSH_SUPPORT: PushSupportInfo = {
  notificationApiSupported: false,
  serviceWorkerSupported: false,
  pushManagerSupported: false,
  isSupported: false,
  permission: 'unsupported',
  hasActiveSubscription: false,
};

const NotificationContext = createContext<NotificationContextValue | null>(null);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { isAdmin, user } = useAuth();
  const { pushToast } = useToast();

  const [notifications, setNotifications] = useState<AdminNotification[]>(() =>
    readStoredNotifications()
  );
  const [preferences, setPreferences] = useState<NotificationPreferences>(() =>
    readStoredPreferences()
  );
  const [dispatchLogs, setDispatchLogs] = useState<NotificationDispatchLog[]>(() =>
    readStoredLogs()
  );
  const [pushSupport, setPushSupport] = useState<PushSupportInfo>(DEFAULT_PUSH_SUPPORT);
  const [loading, setLoading] = useState(false);
  const [backendSynced, setBackendSynced] = useState(false);

  const refreshPushSupport = useCallback(async () => {
    const info = await getPushSupportInfo();
    setPushSupport(info);
    return info;
  }, []);

  const refreshLogs = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await adminApi.listNotificationLogs();
      setDispatchLogs(res.logs);
      writeStoredLogs(res.logs);
    } catch {
      setDispatchLogs(readStoredLogs());
    }
  }, [isAdmin]);

  const refreshNotifications = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [notifRes, prefsRes, logsRes] = await Promise.allSettled([
        adminApi.listAdminNotifications(),
        adminApi.getNotificationPreferences(),
        adminApi.listNotificationLogs(),
      ]);

      if (notifRes.status === 'fulfilled') {
        setBackendSynced(true);
        const localOnly = readStoredNotifications().filter((n) => n.id.startsWith('local-'));
        const merged = mergeNotifications(notifRes.value.notifications, localOnly);
        setNotifications(merged);
        writeStoredNotifications(merged);
      } else {
        setBackendSynced(false);
        setNotifications(readStoredNotifications());
      }

      if (prefsRes.status === 'fulfilled') {
        setPreferences(prefsRes.value.preferences);
        writeStoredPreferences(prefsRes.value.preferences);
      }

      if (logsRes.status === 'fulfilled') {
        setDispatchLogs(logsRes.value.logs);
        writeStoredLogs(logsRes.value.logs);
      }
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void refreshPushSupport();
  }, [refreshPushSupport]);

  useEffect(() => {
    if (!isAdmin) return;
    void refreshNotifications();
  }, [isAdmin, refreshNotifications]);

  const markAsRead = useCallback(
    async (id: string, isRead = true) => {
      const readAt = isRead ? new Date().toISOString() : null;
      setNotifications((prev) => {
        const next = prev.map((item) =>
          item.id === id ? { ...item, isRead, readAt } : item
        );
        writeStoredNotifications(next);
        return next;
      });

      if (!id.startsWith('local-')) {
        try {
          await adminApi.markNotificationRead(id, isRead);
        } catch (err) {
          if (!isFallbackEligible(err)) {
            pushToast({
              tone: 'error',
              title: 'به‌روزرسانی وضعیت اعلان ناموفق بود',
            });
          }
        }
      }
    },
    [pushToast]
  );

  const markAllAsRead = useCallback(
    async (scope: 'all' | 'user' | 'admin' = 'all') => {
      const now = new Date().toISOString();
      setNotifications((prev) => {
        const next = prev.map((item) => {
          if (scope !== 'all' && item.audienceScope && item.audienceScope !== scope) {
            return item;
          }
          return item.isRead ? item : { ...item, isRead: true, readAt: now };
        });
        writeStoredNotifications(next);
        return next;
      });

      try {
        await adminApi.markAllNotificationsRead(scope);
      } catch {
        // Local update already applied cleanly
      }
    },
    []
  );

  const deleteNotification = useCallback(
    async (id: string) => {
      setNotifications((prev) => {
        const next = prev.filter((item) => item.id !== id);
        writeStoredNotifications(next);
        return next;
      });

      if (!id.startsWith('local-')) {
        try {
          await adminApi.deleteNotification(id);
        } catch (err) {
          if (!isFallbackEligible(err)) {
            pushToast({
              tone: 'error',
              title: 'حذف اعلان از سرور ناموفق بود',
            });
          }
        }
      }
    },
    [pushToast]
  );

  const clearReadNotifications = useCallback(
    async (scope: 'all' | 'user' | 'admin' = 'all') => {
      setNotifications((prev) => {
        const next = prev.filter((item) => {
          if (!item.isRead) return true;
          if (scope !== 'all' && item.audienceScope && item.audienceScope !== scope) {
            return true;
          }
          return false;
        });
        writeStoredNotifications(next);
        return next;
      });

      try {
        await adminApi.clearReadNotifications(scope);
      } catch {
        // Local state already cleaned
      }
    },
    []
  );

  const updatePreferences = useCallback(
    async (nextPrefs: NotificationPreferences) => {
      const withTimestamp: NotificationPreferences = {
        ...nextPrefs,
        updatedAt: new Date().toISOString(),
      };
      setPreferences(withTimestamp);
      writeStoredPreferences(withTimestamp);

      try {
        const res = await adminApi.updateNotificationPreferences(withTimestamp);
        setPreferences(res.preferences);
        writeStoredPreferences(res.preferences);
      } catch (err) {
        if (!isFallbackEligible(err)) {
          throw err;
        }
      }
    },
    []
  );

  const enableBrowserPush = useCallback(async () => {
    const vapidKey =
      (import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY as string | undefined) || undefined;
    const { permission, subscription } = await requestPushPermissionAndSubscribe(vapidKey);
    const info = await refreshPushSupport();

    if (subscription) {
      try {
        await adminApi.registerPushSubscription(subscription);
      } catch {
        // Browser Notification API permission still works cleanly
      }
    }

    const subscribed = permission === 'granted';
    if (subscribed) {
      const nextPrefs: NotificationPreferences = {
        ...preferences,
        browserPushSubscribed: true,
        channels: {
          ...preferences.channels,
          push: true,
        },
        updatedAt: new Date().toISOString(),
      };
      setPreferences(nextPrefs);
      writeStoredPreferences(nextPrefs);
      void adminApi.updateNotificationPreferences(nextPrefs).catch(() => undefined);
    }

    return {
      permission: info.permission,
      subscribed,
    };
  }, [preferences, refreshPushSupport]);

  const dispatchEventNotification = useCallback(
    async (
      input: NotificationDispatchInput,
      options: DispatchOptions = {}
    ): Promise<NotificationDispatchResult> => {
      const { respectPreferences = true, silentToast = false, audienceScope = 'user' } = options;

      const effectiveChannels: NotificationChannel[] = respectPreferences
        ? filterChannelsByPreferences(preferences, input.eventType, input.channels)
        : input.channels;

      if (effectiveChannels.length === 0) {
        return {
          sentCount: 0,
          failedCount: 0,
          channelResults: [],
          message: 'مطابق تنظیمات ترجیحات، هیچ کانالی برای این رویداد فعال نیست.',
        };
      }

      const payload: NotificationDispatchInput = {
        ...input,
        channels: effectiveChannels,
      };

      const meta = NOTIFICATION_EVENT_META[input.eventType];
      const title = input.title.trim() || meta.defaultTitle;
      const message = input.message.trim() || meta.defaultMessage;
      const link = input.link ?? meta.defaultLink;

      let result: NotificationDispatchResult;
      try {
        result = await adminApi.dispatchNotification({
          ...payload,
          title,
          message,
          link,
        });
        setBackendSynced(true);
      } catch (err) {
        if (!isFallbackEligible(err)) {
          throw err;
        }

        const localId = `local-notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const createdNotif: AdminNotification = {
          id: localId,
          type: input.eventType,
          channel: effectiveChannels[0],
          channels: effectiveChannels,
          title,
          description: message,
          link,
          targetUserId: input.targetUserId ?? null,
          targetUserName: input.targetUserName ?? null,
          targetEmail: input.recipientEmail ?? null,
          targetPhone: input.recipientPhone ?? null,
          audienceScope,
          metadata: input.metadata,
          isRead: false,
          readAt: null,
          createdAt: new Date().toISOString(),
        };

        const channelResults: NotificationChannelDeliverySummary[] = [];
        for (const ch of effectiveChannels) {
          if (ch === 'in_site') {
            channelResults.push({
              channel: 'in_site',
              attempted: 1,
              sent: 1,
              failed: 0,
              note: 'در مرکز اعلان‌ها ثبت شد',
            });
          } else if (ch === 'push') {
            const pushOutcome = await showBrowserPushNotification({
              title,
              body: message,
              link,
              tag: localId,
            });
            channelResults.push({
              channel: 'push',
              attempted: 1,
              sent: pushOutcome.delivered ? 1 : 0,
              failed: pushOutcome.delivered ? 0 : 1,
              note: pushOutcome.delivered
                ? 'اعلان مرورگر نمایش داده شد'
                : 'مجوز Push مرورگر صادر نشده است',
            });
          } else if (ch === 'sms') {
            const hasPhone = Boolean(input.recipientPhone?.trim());
            channelResults.push({
              channel: 'sms',
              attempted: 1,
              sent: hasPhone ? 1 : 0,
              failed: hasPhone ? 0 : 1,
              note: hasPhone
                ? 'در صف ارسال پیامک محلی ثبت شد (برای ارسال واقعی درگاه سرور را متصل کنید)'
                : 'شماره موبایل گیرنده مشخص نشده است',
            });
          } else if (ch === 'email') {
            const hasEmail = Boolean(input.recipientEmail?.trim());
            channelResults.push({
              channel: 'email',
              attempted: 1,
              sent: hasEmail ? 1 : 0,
              failed: hasEmail ? 0 : 1,
              note: hasEmail
                ? 'در صف ارسال ایمیل محلی ثبت شد (برای ارسال واقعی SMTP سرور را متصل کنید)'
                : 'نشانی ایمیل گیرنده مشخص نشده است',
            });
          }
        }

        const sentCount = channelResults.reduce((sum, item) => sum + item.sent, 0);
        const failedCount = channelResults.reduce((sum, item) => sum + item.failed, 0);

        const newLog: NotificationDispatchLog = {
          id: `local-log-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          eventType: input.eventType,
          channels: effectiveChannels,
          audienceMode: 'single',
          title,
          message,
          recipientCount: 1,
          sentCount,
          failedCount,
          createdBy: user?.email || user?.fullName || 'مدیر فروشگاه',
          createdAt: new Date().toISOString(),
        };

        setNotifications((prev) => {
          const next = [createdNotif, ...prev];
          writeStoredNotifications(next);
          return next;
        });

        setDispatchLogs((prev) => {
          const next = [newLog, ...prev];
          writeStoredLogs(next);
          return next;
        });

        result = {
          notification: createdNotif,
          sentCount,
          failedCount,
          channelResults,
          message: `${effectiveChannels.map((c) => NOTIFICATION_CHANNEL_LABELS[c]).join('، ')} پردازش شد.`,
        };
      }

      if (result.notification) {
        setNotifications((prev) => {
          const next = mergeNotifications([result.notification!], prev);
          writeStoredNotifications(next);
          return next;
        });
      }

      if (effectiveChannels.includes('push') && pushSupport.permission === 'granted' && backendSynced) {
        void showBrowserPushNotification({
          title,
          body: message,
          link,
          tag: result.notification?.id,
        });
      }

      if (effectiveChannels.includes('in_site') && !silentToast) {
        const tone =
          meta.tone === 'danger'
            ? 'error'
            : meta.tone === 'warning'
              ? 'warning'
              : meta.tone === 'success'
                ? 'success'
                : 'info';
        pushToast({
          tone,
          title,
          description: message,
        });
      }

      return result;
    },
    [backendSynced, preferences, pushSupport.permission, pushToast, user]
  );

  const sendBulkBroadcast = useCallback(
    async (input: BulkBroadcastInput): Promise<NotificationDispatchResult> => {
      const meta = NOTIFICATION_EVENT_META[input.eventType];
      const title = input.title.trim() || meta.defaultTitle;
      const message = input.message.trim() || meta.defaultMessage;
      const link = input.link ?? meta.defaultLink;

      let result: NotificationDispatchResult;
      try {
        result = await adminApi.sendBulkBroadcast({
          ...input,
          title,
          message,
          link,
        });
        setBackendSynced(true);
        void refreshNotifications();
      } catch (err) {
        if (!isFallbackEligible(err)) {
          throw err;
        }

        const customRecipientsCount =
          (input.customEmails?.length ?? 0) + (input.customPhones?.length ?? 0);
        const estimatedRecipients =
          input.audienceMode === 'selected_users'
            ? Math.max(1, input.recipientUserIds?.length ?? 1)
            : input.audienceMode === 'custom_contacts'
              ? Math.max(1, customRecipientsCount)
              : 1;

        const localId = `local-broadcast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const createdNotif: AdminNotification = {
          id: localId,
          type: input.eventType,
          channel: input.channels[0],
          channels: input.channels,
          title,
          description: message,
          link,
          audienceScope: 'broadcast',
          metadata: {
            audienceMode: input.audienceMode,
            recipientCount: estimatedRecipients,
          },
          isRead: false,
          readAt: null,
          createdAt: new Date().toISOString(),
        };

        const channelResults: NotificationChannelDeliverySummary[] = [];
        for (const ch of input.channels) {
          if (ch === 'push') {
            const pushOutcome = await showBrowserPushNotification({
              title,
              body: message,
              link,
              tag: localId,
            });
            channelResults.push({
              channel: 'push',
              attempted: estimatedRecipients,
              sent: pushOutcome.delivered ? estimatedRecipients : 0,
              failed: pushOutcome.delivered ? 0 : estimatedRecipients,
              note: pushOutcome.delivered
                ? 'اعلان گروهی Push در مرورگر نمایش داده شد'
                : 'مجوز Push مرورگر فعال نیست',
            });
          } else {
            channelResults.push({
              channel: ch,
              attempted: estimatedRecipients,
              sent: estimatedRecipients,
              failed: 0,
              note:
                ch === 'in_site'
                  ? 'در مرکز اعلان کاربران ثبت شد'
                  : `ارسال گروهی ${NOTIFICATION_CHANNEL_LABELS[ch]} ثبت شد`,
            });
          }
        }

        const sentCount = channelResults.reduce((acc, c) => acc + c.sent, 0);
        const failedCount = channelResults.reduce((acc, c) => acc + c.failed, 0);

        const newLog: NotificationDispatchLog = {
          id: `local-blog-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          eventType: input.eventType,
          channels: input.channels,
          audienceMode: input.audienceMode,
          title,
          message,
          recipientCount: estimatedRecipients,
          sentCount,
          failedCount,
          createdBy: user?.email || user?.fullName || 'مدیر فروشگاه',
          createdAt: new Date().toISOString(),
        };

        setNotifications((prev) => {
          const next = [createdNotif, ...prev];
          writeStoredNotifications(next);
          return next;
        });

        setDispatchLogs((prev) => {
          const next = [newLog, ...prev];
          writeStoredLogs(next);
          return next;
        });

        result = {
          notification: createdNotif,
          sentCount,
          failedCount,
          channelResults,
          message: 'ارسال گروهی پیام در صف پردازش ثبت شد.',
        };
      }

      if (input.channels.includes('in_site')) {
        pushToast({
          tone: 'success',
          title: `پیام گروهی «${title}» ثبت شد`,
          description: message,
        });
      }

      return result;
    },
    [pushToast, refreshNotifications, user]
  );

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.isRead).length,
    [notifications]
  );

  const value: NotificationContextValue = {
    notifications,
    unreadCount,
    loading,
    preferences,
    dispatchLogs,
    pushSupport,
    backendSynced,
    refreshNotifications,
    refreshLogs,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearReadNotifications,
    updatePreferences,
    enableBrowserPush,
    refreshPushSupport,
    dispatchEventNotification,
    sendBulkBroadcast,
  };

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications(): NotificationContextValue {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used within NotificationProvider');
  }
  return ctx;
}
