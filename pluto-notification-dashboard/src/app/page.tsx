'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { 
  BellIcon, 
  DevicePhoneMobileIcon, 
  UserGroupIcon,
  ServerIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  ArrowPathIcon,
  MegaphoneIcon,
  PaperAirplaneIcon,
  SparklesIcon,
  GiftIcon,
  InformationCircleIcon
} from '@heroicons/react/24/outline';
import Image from 'next/image';
import { notificationApi, NotificationType, SCREEN_OPTIONS, PRIORITY_OPTIONS } from '@/lib/api';

const quickNotificationSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  body: z.string().min(1, 'Message is required'),
  userId: z.string().optional(),
  screen: z.string().optional(),
  priority: z.enum(['default', 'normal', 'high']),
});

type QuickNotificationData = z.infer<typeof quickNotificationSchema>;

interface DashboardStats {
  pushTokens: number;
  uniqueUsers: number;
  totalSent: number;
  loading: boolean;
  error: string | null;
}

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats>({
    pushTokens: 0,
    uniqueUsers: 0,
    totalSent: 0,
    loading: true,
    error: null,
  });

  const [notificationTypes, setNotificationTypes] = useState<NotificationType[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string; data?: any } | null>(null);
  const [serverStatus, setServerStatus] = useState<'online' | 'offline' | 'checking'>('checking');

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
    watch,
  } = useForm<QuickNotificationData>({
    resolver: zodResolver(quickNotificationSchema),
    defaultValues: {
      priority: 'normal',
    },
  });

  const userId = watch('userId');

  useEffect(() => {
    async function fetchData() {
      try {
        setStats(prev => ({ ...prev, loading: true, error: null }));
        setServerStatus('checking');
        
        const pushTokensRes = await notificationApi.getPushTokenStats();
        const typesRes = await notificationApi.getNotificationTypes();

        if (pushTokensRes.data.success) {
          const tokenData = pushTokensRes.data.data;
          setStats({
            pushTokens: tokenData?.total_active || 0,
            uniqueUsers: tokenData?.unique_users || 0,
            totalSent: 0,
            loading: false,
            error: null,
          });
          setServerStatus('online');
        } else {
          throw new Error('Failed to fetch push token data');
        }

        if (typesRes.data.success && typesRes.data.data) {
          setNotificationTypes(typesRes.data.data.filter((type: NotificationType) => type.is_active));
        }

      } catch (error) {
        console.error('Error fetching dashboard data:', error);
        setStats(prev => ({
          ...prev,
          loading: false,
          error: 'Failed to connect to server. Please check if the backend is running.',
        }));
        setServerStatus('offline');
      }
    }

    fetchData();
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, []);

  const onSubmit = async (data: QuickNotificationData) => {
    setIsLoading(true);
    setResult(null);

    try {
      const payload = {
        title: data.title,
        body: data.body,
        priority: data.priority,
        sound: 'default' as const,
        data: data.screen ? { screen: data.screen } : undefined,
      };

      let response;
      if (data.userId && data.userId.trim()) {
        response = await notificationApi.sendToUser(data.userId.trim(), payload);
      } else {
        response = await notificationApi.broadcast(payload);
      }

      if (response.data.success) {
        setResult({
          success: true,
          message: `Notification sent successfully! ${response.data.result?.totalSent || 1} notifications delivered.`,
          data: response.data.result,
        });
        reset();
      } else {
        setResult({
          success: false,
          message: response.data.message || 'Failed to send notification',
          data: response.data.result,
        });
      }
    } catch (error: any) {
      console.error('Error sending notification:', error);
      setResult({
        success: false,
        message: error.response?.data?.message || 'Network error. Check if server is running.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const sendQuickNotification = async (type: 'welcome' | 'update' | 'promo') => {
    const notifications = {
      welcome: {
        title: 'Welcome to Pluto',
        body: 'Start trading with the best DeFi protocols on Solana',
        screen: 'MainTabs',
      },
      update: {
        title: 'App Updated',
        body: 'New features and improvements are now available',
        screen: 'MainTabs',
      },
      promo: {
        title: 'Special Offer',
        body: 'Get 50% discount on trading fees this week',
        screen: 'SwapScreen',
      },
    };

    const notification = notifications[type];
    setIsLoading(true);
    setResult(null);

    try {
      const response = await notificationApi.broadcast({
        title: notification.title,
        body: notification.body,
        priority: 'normal',
        sound: 'default',
        data: { screen: notification.screen },
      });

      if (response.data.success) {
        setResult({
          success: true,
          message: `${type} notification sent to all users! ${response.data.result?.totalSent || 0} notifications delivered.`,
          data: response.data.result,
        });
      }
    } catch (error) {
      setResult({
        success: false,
        message: 'Failed to send quick notification',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const statCards = [
    {
      name: 'Active Push Tokens',
      value: stats.pushTokens,
      icon: DevicePhoneMobileIcon,
      gradient: 'from-cyan-400 to-blue-500',
      glowColor: 'shadow-cyan-500/20',
    },
    {
      name: 'Unique Users',
      value: stats.uniqueUsers,
      icon: UserGroupIcon,
      gradient: 'from-emerald-400 to-green-500',
      glowColor: 'shadow-emerald-500/20',
    },
    {
      name: 'Server Status',
      value: serverStatus === 'online' ? 'Online' : 'Offline',
      icon: ServerIcon,
      gradient: serverStatus === 'online' ? 'from-emerald-400 to-green-500' : 'from-red-400 to-red-500',
      glowColor: serverStatus === 'online' ? 'shadow-emerald-500/20' : 'shadow-red-500/20',
    },
  ];

  if (stats.loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="relative">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-cyan-500"></div>
          <div className="absolute inset-0 animate-ping rounded-full h-12 w-12 border border-cyan-500/30"></div>
        </div>
        <span className="ml-4 text-gray-300 font-medium">Loading dashboard...</span>
      </div>
    );
  }

  return (
    <div className="space-y-8 p-6">
      {/* Header */}
      <div className="glass-card p-8 gradient-border">
        <div className="flex items-center space-x-4">
          <div className="relative">
            <div className="flex-shrink-0 rounded-2xl p-4 bg-gradient-to-br from-cyan-500/20 to-blue-600/20 backdrop-blur-sm border border-white/10">
              <Image
                src="/blue.png"
                alt="Pluto Logo"
                width={32}
                height={32}
                className="rounded-lg"
              />
            </div>
            <div className="absolute -top-1 -right-1 w-4 h-4 bg-gradient-to-r from-cyan-400 to-blue-500 rounded-full animate-pulse"></div>
          </div>
          <div>
            <h1 className="text-3xl font-bold gradient-text">Pluto Notification Dashboard</h1>
            <p className="text-gray-400 mt-1">Manage and send notifications to your users</p>
          </div>
        </div>
      </div>

      {/* Server Status Banner */}
      <div className={`glass-card p-4 border-l-4 ${
        serverStatus === 'online' 
          ? 'border-l-emerald-500 bg-emerald-500/5' 
          : 'border-l-red-500 bg-red-500/5'
      }`}>
        <div className="flex items-center">
          {serverStatus === 'online' ? (
            <CheckCircleIcon className="h-6 w-6 text-emerald-400" />
          ) : (
            <ExclamationCircleIcon className="h-6 w-6 text-red-400" />
          )}
          <span className={`ml-3 font-semibold ${
            serverStatus === 'online' ? 'text-emerald-400' : 'text-red-400'
          }`}>
            Server Status: {serverStatus === 'online' ? 'Connected' : 'Disconnected'}
          </span>
          {serverStatus === 'offline' && (
            <span className="ml-3 text-gray-400">
              Check if the backend server is running on localhost:8080
            </span>
          )}
        </div>
      </div>

      {stats.error ? (
        <div className="glass-card p-6 border-l-4 border-l-red-500 bg-red-500/5">
          <div className="flex">
            <ExclamationCircleIcon className="h-6 w-6 text-red-400" />
            <div className="ml-4">
              <h3 className="font-semibold text-red-400">Connection Error</h3>
              <p className="mt-1 text-gray-300">{stats.error}</p>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Stats Cards */}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
            {statCards.map((stat, index) => (
              <div key={stat.name} className={`glass-card-hover p-6 ${stat.glowColor} stat-glow`} style={{ animationDelay: `${index * 0.2}s` }}>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-400 mb-1">{stat.name}</p>
                    <p className={`text-3xl font-bold bg-gradient-to-r ${stat.gradient} bg-clip-text text-transparent`}>
                      {stat.value}
                    </p>
                  </div>
                  <div className={`rounded-2xl p-4 bg-gradient-to-br ${stat.gradient} bg-opacity-20 backdrop-blur-sm`}>
                    <stat.icon className={`h-8 w-8 bg-gradient-to-r ${stat.gradient} bg-clip-text text-transparent`} />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Main Content */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
            {/* Quick Actions */}
            <div className="glass-card p-6">
              <div className="flex items-center mb-6">
                <SparklesIcon className="h-6 w-6 text-cyan-400 mr-3" />
                <h3 className="text-xl font-bold text-white">Quick Actions</h3>
              </div>
              <div className="space-y-4">
                <button
                  onClick={() => sendQuickNotification('welcome')}
                  disabled={isLoading}
                  className="w-full glass-button-primary flex items-center justify-center group"
                >
                  <PaperAirplaneIcon className="h-5 w-5 mr-3 group-hover:translate-x-1 transition-transform" />
                  Welcome Message
                </button>
                <button
                  onClick={() => sendQuickNotification('update')}
                  disabled={isLoading}
                  className="w-full glass-button-secondary flex items-center justify-center group"
                >
                  <InformationCircleIcon className="h-5 w-5 mr-3 group-hover:scale-110 transition-transform" />
                  App Update
                </button>
                <button
                  onClick={() => sendQuickNotification('promo')}
                  disabled={isLoading}
                  className="w-full glass-button-accent flex items-center justify-center group"
                >
                  <GiftIcon className="h-5 w-5 mr-3 group-hover:rotate-12 transition-transform" />
                  Promotional Offer
                </button>
              </div>
            </div>

            {/* Custom Notification Form */}
            <div className="xl:col-span-2 glass-card p-6">
              <div className="flex items-center mb-6">
                <MegaphoneIcon className="h-6 w-6 text-purple-400 mr-3" />
                <h3 className="text-xl font-bold text-white">Send Custom Notification</h3>
              </div>
              
              {/* Result Banner */}
              {result && (
                <div className={`glass-card p-4 mb-6 border-l-4 ${
                  result.success 
                    ? 'border-l-emerald-500 bg-emerald-500/5' 
                    : 'border-l-red-500 bg-red-500/5'
                }`}>
                  <div className="flex items-start">
                    {result.success ? (
                      <CheckCircleIcon className="h-6 w-6 text-emerald-400 mt-0.5" />
                    ) : (
                      <ExclamationCircleIcon className="h-6 w-6 text-red-400 mt-0.5" />
                    )}
                    <div className="ml-3">
                      <h3 className={`font-semibold ${
                        result.success ? 'text-emerald-400' : 'text-red-400'
                      }`}>
                        {result.success ? 'Notification Sent' : 'Send Failed'}
                      </h3>
                      <p className="mt-1 text-gray-300">{result.message}</p>
                    </div>
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-semibold text-gray-300 mb-3">
                      Title *
                    </label>
                    <input
                      type="text"
                      {...register('title')}
                      className="glass-input"
                      placeholder="Transaction Confirmed"
                    />
                    {errors.title && (
                      <p className="mt-2 text-sm text-red-400">{errors.title.message}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-300 mb-3">
                      User ID (Optional)
                    </label>
                    <input
                      type="text"
                      {...register('userId')}
                      className="glass-input"
                      placeholder="Leave empty to broadcast to all"
                    />
                    <p className="mt-2 text-xs text-gray-400">
                      {userId && userId.trim() ? 'Will send to specific user' : 'Will broadcast to all users'}
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-300 mb-3">
                    Message *
                  </label>
                  <textarea
                    {...register('body')}
                    rows={3}
                    className="glass-textarea"
                    placeholder="Your SOL to USDC swap has been completed successfully!"
                  />
                  {errors.body && (
                    <p className="mt-2 text-sm text-red-400">{errors.body.message}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-semibold text-gray-300 mb-3">
                      Open Screen (Optional)
                    </label>
                    <select {...register('screen')} className="glass-select">
                      <option value="">No specific screen</option>
                      {SCREEN_OPTIONS.slice(0, 10).map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-300 mb-3">
                      Priority
                    </label>
                    <select {...register('priority')} className="glass-select">
                      {PRIORITY_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex justify-end space-x-4 pt-4">
                  <button
                    type="button"
                    onClick={() => reset()}
                    className="glass-button-secondary"
                    disabled={isLoading}
                  >
                    Reset
                  </button>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="glass-button-primary flex items-center"
                  >
                    {isLoading ? (
                      <>
                        <ArrowPathIcon className="animate-spin h-5 w-5 mr-3" />
                        Sending...
                      </>
                    ) : (
                      <>
                        <BellIcon className="h-5 w-5 mr-3" />
                        {userId && userId.trim() ? 'Send to User' : 'Broadcast to All'}
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </>
      )}
    </div>
  );
}