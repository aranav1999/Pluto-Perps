'use client';

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { 
  MegaphoneIcon, 
  DevicePhoneMobileIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  ArrowPathIcon
} from '@heroicons/react/24/outline';
import { notificationApi, NotificationType, SCREEN_OPTIONS, PRIORITY_OPTIONS, PLATFORM_OPTIONS } from '@/lib/api';

const broadcastSchema = z.object({
  title: z.string().min(1, 'Title is required').max(100, 'Title too long'),
  body: z.string().min(1, 'Message is required').max(500, 'Message too long'),
  notificationType: z.string().optional(),
  screen: z.string().optional(),
  customData: z.string().optional(),
  priority: z.enum(['default', 'normal', 'high']),
  platform: z.enum(['all', 'ios', 'android']),
  sound: z.enum(['default', 'none']),
  badge: z.number().min(0).optional(),
  ttl: z.number().min(60).max(86400).optional(),
  batchSize: z.number().min(1).max(1000).default(100),
  delayBetweenBatches: z.number().min(100).max(10000).default(1000),
});

type BroadcastFormData = z.infer<typeof broadcastSchema>;

export default function BroadcastPage() {
  const [notificationTypes, setNotificationTypes] = useState<NotificationType[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string; data?: any } | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
    watch,
    reset,
  } = useForm<BroadcastFormData>({
    resolver: zodResolver(broadcastSchema),
    defaultValues: {
      priority: 'normal',
      platform: 'all',
      sound: 'default',
      batchSize: 100,
      delayBetweenBatches: 1000,
    },
  });

  const selectedScreen = watch('screen');

  useEffect(() => {
    async function fetchNotificationTypes() {
      try {
        const response = await notificationApi.getNotificationTypes();
        if (response.data.success && response.data.data) {
          setNotificationTypes(response.data.data.filter((type: NotificationType) => type.is_active));
        }
      } catch (error) {
        console.error('Error fetching notification types:', error);
      }
    }

    fetchNotificationTypes();
  }, []);

  const onSubmit = async (data: BroadcastFormData) => {
    setIsLoading(true);
    setResult(null);

    try {
      // Parse custom data if provided
      let parsedData: any = {};
      if (data.customData) {
        try {
          parsedData = JSON.parse(data.customData);
        } catch (e) {
          parsedData = { custom: data.customData };
        }
      }

      // Add screen navigation if selected
      if (data.screen) {
        parsedData.screen = data.screen;
      }

      const payload = {
        title: data.title,
        body: data.body,
        data: Object.keys(parsedData).length > 0 ? parsedData : undefined,
        priority: data.priority,
        sound: data.sound === 'default' ? 'default' : null,
        badge: data.badge,
        ttl: data.ttl,
        platform: data.platform === 'all' ? undefined : data.platform,
        batchSize: data.batchSize,
        delayBetweenBatches: data.delayBetweenBatches,
      };

      const response = await notificationApi.broadcast(payload);

      if (response.data.success) {
        setResult({
          success: true,
          message: `Broadcast sent successfully! ${response.data.result?.totalSent || 0} notifications delivered.`,
          data: response.data.result,
        });
        reset();
      } else {
        setResult({
          success: false,
          message: response.data.message || 'Failed to send broadcast',
          data: response.data.result,
        });
      }
    } catch (error: any) {
      console.error('Error sending broadcast:', error);
      setResult({
        success: false,
        message: error.response?.data?.message || 'Network error. Check if server is running.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="card p-6">
        <div className="flex items-center space-x-3">
          <div className="flex-shrink-0 rounded-lg p-3 bg-purple-400/10">
            <MegaphoneIcon className="h-6 w-6 text-purple-400" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-white">Broadcast Notification</h1>
            <p className="text-sm text-gray-400">Send notifications to all active users or filter by platform</p>
          </div>
        </div>
      </div>

      {/* Result Banner */}
      {result && (
        <div className={`rounded-lg p-4 border ${
          result.success 
            ? 'bg-green-900/20 border-green-800' 
            : 'bg-red-900/20 border-red-800'
        }`}>
          <div className="flex items-start">
            {result.success ? (
              <CheckCircleIcon className="h-5 w-5 text-green-400 mt-0.5" />
            ) : (
              <ExclamationCircleIcon className="h-5 w-5 text-red-400 mt-0.5" />
            )}
            <div className="ml-3">
              <h3 className={`text-sm font-medium ${
                result.success ? 'text-green-400' : 'text-red-400'
              }`}>
                {result.success ? 'Broadcast Successful' : 'Broadcast Failed'}
              </h3>
              <p className="mt-1 text-sm text-gray-300">{result.message}</p>
              {result.data && result.data.errors && result.data.errors.length > 0 && (
                <div className="mt-2">
                  <p className="text-xs text-gray-400">Errors:</p>
                  <ul className="text-xs text-gray-400 list-disc list-inside">
                    {result.data.errors.slice(0, 3).map((error: string, index: number) => (
                      <li key={index}>{error}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Main Content */}
        <div className="card p-6">
          <h2 className="text-lg font-medium text-white mb-4">Notification Content</h2>
          
          <div className="grid grid-cols-1 gap-6">
            {/* Notification Type */}
            {notificationTypes.length > 0 && (
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Notification Type (Optional)
                </label>
                <select {...register('notificationType')} className="input">
                  <option value="">Select a type (optional)</option>
                  {notificationTypes.map((type) => (
                    <option key={type.id} value={type.name}>
                      {type.display_name} - {type.description}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Title */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Title *
              </label>
              <input
                type="text"
                {...register('title')}
                className="input"
                placeholder="e.g., New Feature Available!"
              />
              {errors.title && (
                <p className="mt-1 text-sm text-red-400">{errors.title.message}</p>
              )}
            </div>

            {/* Message */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Message *
              </label>
              <textarea
                {...register('body')}
                rows={3}
                className="textarea"
                placeholder="e.g., Check out our new perpetual trading feature with up to 10x leverage!"
              />
              {errors.body && (
                <p className="mt-1 text-sm text-red-400">{errors.body.message}</p>
              )}
            </div>
          </div>
        </div>

        {/* Targeting & Delivery */}
        <div className="card p-6">
          <h2 className="text-lg font-medium text-white mb-4">Targeting & Delivery</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Platform */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Platform
              </label>
              <select {...register('platform')} className="input">
                {PLATFORM_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Priority */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Priority
              </label>
              <select {...register('priority')} className="input">
                {PRIORITY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Batch Size */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Batch Size
              </label>
              <input
                type="number"
                {...register('batchSize', { valueAsNumber: true })}
                className="input"
                min="1"
                max="1000"
              />
              <p className="mt-1 text-xs text-gray-400">Number of notifications per batch (1-1000)</p>
            </div>

            {/* Delay Between Batches */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Delay Between Batches (ms)
              </label>
              <input
                type="number"
                {...register('delayBetweenBatches', { valueAsNumber: true })}
                className="input"
                min="100"
                max="10000"
              />
              <p className="mt-1 text-xs text-gray-400">Delay in milliseconds (100-10000)</p>
            </div>
          </div>
        </div>

        {/* Advanced Options */}
        <div className="card p-6">
          <h2 className="text-lg font-medium text-white mb-4">Advanced Options</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Screen Navigation */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Open Screen (Optional)
              </label>
              <select {...register('screen')} className="input">
                <option value="">No specific screen</option>
                {SCREEN_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {selectedScreen && (
                <p className="mt-1 text-xs text-green-400">
                  Will open: {SCREEN_OPTIONS.find(s => s.value === selectedScreen)?.label}
                </p>
              )}
            </div>

            {/* Sound */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Sound
              </label>
              <select {...register('sound')} className="input">
                <option value="default">Default Sound</option>
                <option value="none">Silent</option>
              </select>
            </div>

            {/* Badge (iOS) */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Badge Count (iOS)
              </label>
              <input
                type="number"
                {...register('badge', { valueAsNumber: true })}
                className="input"
                min="0"
                placeholder="Leave empty for no badge"
              />
            </div>

            {/* TTL */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Time to Live (seconds)
              </label>
              <input
                type="number"
                {...register('ttl', { valueAsNumber: true })}
                className="input"
                min="60"
                max="86400"
                placeholder="3600 (1 hour)"
              />
              <p className="mt-1 text-xs text-gray-400">How long notification stays valid (60-86400)</p>
            </div>
          </div>

          {/* Custom Data */}
          <div className="mt-6">
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Custom Data (JSON)
            </label>
            <textarea
              {...register('customData')}
              rows={3}
              className="textarea"
              placeholder='{"action": "view_feature", "feature_id": "perps"}'
            />
            <p className="mt-1 text-xs text-gray-400">
              Optional JSON data to include with the notification
            </p>
          </div>
        </div>

        {/* Submit */}
        <div className="flex justify-end space-x-4">
          <button
            type="button"
            onClick={() => reset()}
            className="button-secondary"
            disabled={isLoading}
          >
            Reset Form
          </button>
          <button
            type="submit"
            disabled={isLoading}
            className="button-primary flex items-center"
          >
            {isLoading ? (
              <>
                <ArrowPathIcon className="animate-spin h-4 w-4 mr-2" />
                Sending Broadcast...
              </>
            ) : (
              <>
                <MegaphoneIcon className="h-4 w-4 mr-2" />
                Send Broadcast
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}