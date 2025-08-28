'use client';

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { 
  BellIcon, 
  UserIcon,
  UserGroupIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  ArrowPathIcon,
  PlusIcon,
  XMarkIcon
} from '@heroicons/react/24/outline';
import { notificationApi, NotificationType, SCREEN_OPTIONS, PRIORITY_OPTIONS } from '@/lib/api';

const sendSchema = z.object({
  sendType: z.enum(['single', 'multiple']),
  userId: z.string().min(1, 'User ID is required').optional(),
  userIds: z.string().optional(),
  title: z.string().min(1, 'Title is required').max(100, 'Title too long'),
  body: z.string().min(1, 'Message is required').max(500, 'Message too long'),
  notificationType: z.string().optional(),
  screen: z.string().optional(),
  customData: z.string().optional(),
  priority: z.enum(['default', 'normal', 'high']),
  sound: z.enum(['default', 'none']),
  badge: z.number().min(0).optional(),
  ttl: z.number().min(60).max(86400).optional(),
}).refine((data) => {
  if (data.sendType === 'single') {
    return data.userId && data.userId.length > 0;
  } else {
    return data.userIds && data.userIds.length > 0;
  }
}, {
  message: "User ID(s) are required",
  path: ["userId"],
});

type SendFormData = z.infer<typeof sendSchema>;

export default function SendPage() {
  const [notificationTypes, setNotificationTypes] = useState<NotificationType[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string; data?: any } | null>(null);
  const [userIdList, setUserIdList] = useState<string[]>(['']);

  const {
    register,
    handleSubmit,
    formState: { errors },
    watch,
    reset,
    setValue,
  } = useForm<SendFormData>({
    resolver: zodResolver(sendSchema),
    defaultValues: {
      sendType: 'single',
      priority: 'normal',
      sound: 'default',
    },
  });

  const sendType = watch('sendType');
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

  const addUserIdField = () => {
    setUserIdList([...userIdList, '']);
  };

  const removeUserIdField = (index: number) => {
    const newList = userIdList.filter((_, i) => i !== index);
    setUserIdList(newList);
    setValue('userIds', newList.filter(id => id.trim()).join(','));
  };

  const updateUserId = (index: number, value: string) => {
    const newList = [...userIdList];
    newList[index] = value;
    setUserIdList(newList);
    setValue('userIds', newList.filter(id => id.trim()).join(','));
  };

  const onSubmit = async (data: SendFormData) => {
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
        sound: data.sound === 'default' ? 'default' as const : null,
        badge: data.badge,
        ttl: data.ttl,
      };

      let response;

      if (data.sendType === 'single') {
        response = await notificationApi.sendToUser(data.userId!, payload);
      } else {
        const userIds = data.userIds!.split(',').map(id => id.trim()).filter(id => id);
        response = await notificationApi.sendToUsers({
          userIds,
          ...payload,
        });
      }

      if (response.data.success) {
        setResult({
          success: true,
          message: `Notification sent successfully! ${response.data.data?.totalSent || 1} notifications delivered.`,
          data: response.data.data,
        });
        reset();
        setUserIdList(['']);
      } else {
        setResult({
          success: false,
          message: response.data.message || 'Failed to send notification',
          data: response.data.data,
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

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="card p-6">
        <div className="flex items-center space-x-3">
          <div className="flex-shrink-0 rounded-lg p-3 bg-blue-400/10">
            <BellIcon className="h-6 w-6 text-blue-400" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-white">Send Notification</h1>
            <p className="text-sm text-gray-400">Send targeted notifications to specific users</p>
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
                {result.success ? 'Notification Sent' : 'Send Failed'}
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
        {/* Send Type Selection */}
        <div className="card p-6">
          <h2 className="text-lg font-medium text-white mb-4">Target Users</h2>
          
          <div className="space-y-4">
            {/* Send Type Toggle */}
            <div className="grid grid-cols-2 gap-4">
              <label className={`relative flex cursor-pointer rounded-lg p-4 border transition-colors ${
                sendType === 'single' 
                  ? 'border-indigo-600 bg-indigo-600/10' 
                  : 'border-gray-700 hover:border-gray-600'
              }`}>
                <input
                  type="radio"
                  value="single"
                  {...register('sendType')}
                  className="sr-only"
                />
                <div className="flex items-center">
                  <UserIcon className="h-6 w-6 text-gray-400 mr-3" />
                  <div>
                    <div className="text-sm font-medium text-white">Single User</div>
                    <div className="text-xs text-gray-400">Send to one specific user</div>
                  </div>
                </div>
              </label>

              <label className={`relative flex cursor-pointer rounded-lg p-4 border transition-colors ${
                sendType === 'multiple' 
                  ? 'border-indigo-600 bg-indigo-600/10' 
                  : 'border-gray-700 hover:border-gray-600'
              }`}>
                <input
                  type="radio"
                  value="multiple"
                  {...register('sendType')}
                  className="sr-only"
                />
                <div className="flex items-center">
                  <UserGroupIcon className="h-6 w-6 text-gray-400 mr-3" />
                  <div>
                    <div className="text-sm font-medium text-white">Multiple Users</div>
                    <div className="text-xs text-gray-400">Send to multiple specific users</div>
                  </div>
                </div>
              </label>
            </div>

            {/* User ID Input(s) */}
            {sendType === 'single' ? (
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  User ID *
                </label>
                <input
                  type="text"
                  {...register('userId')}
                  className="input"
                  placeholder="e.g., 4xBwLEi8dvWLjTJEcW5GGK6A5QmNk1frrxfx5qB93efr"
                />
                {errors.userId && (
                  <p className="mt-1 text-sm text-red-400">{errors.userId.message}</p>
                )}
                <p className="mt-1 text-xs text-gray-400">
                  Enter the wallet address or user ID you want to send the notification to
                </p>
              </div>
            ) : (
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  User IDs *
                </label>
                <div className="space-y-2">
                  {userIdList.map((userId, index) => (
                    <div key={index} className="flex items-center space-x-2">
                      <input
                        type="text"
                        value={userId}
                        onChange={(e) => updateUserId(index, e.target.value)}
                        className="input flex-1"
                        placeholder={`User ID ${index + 1}`}
                      />
                      {userIdList.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeUserIdField(index)}
                          className="p-2 text-gray-400 hover:text-red-400 transition-colors"
                        >
                          <XMarkIcon className="h-5 w-5" />
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={addUserIdField}
                    className="flex items-center text-sm text-indigo-600 hover:text-indigo-500 transition-colors"
                  >
                    <PlusIcon className="h-4 w-4 mr-1" />
                    Add another user ID
                  </button>
                </div>
                <p className="mt-1 text-xs text-gray-400">
                  Enter wallet addresses or user IDs separated by fields
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Notification Content */}
        <div className="card p-6">
          <h2 className="text-lg font-medium text-white mb-4">Notification Content</h2>
          
          <div className="space-y-6">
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
                placeholder="e.g., Transaction Confirmed"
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
                placeholder="e.g., Your SOL to USDC swap has been completed successfully!"
              />
              {errors.body && (
                <p className="mt-1 text-sm text-red-400">{errors.body.message}</p>
              )}
            </div>
          </div>
        </div>

        {/* Options */}
        <div className="card p-6">
          <h2 className="text-lg font-medium text-white mb-4">Options</h2>
          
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
            <div className="md:col-span-2">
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
              placeholder='{"transactionId": "abc123", "amount": "1.5"}'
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
            onClick={() => {
              reset();
              setUserIdList(['']);
            }}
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
                Sending...
              </>
            ) : (
              <>
                <BellIcon className="h-4 w-4 mr-2" />
                Send Notification
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}