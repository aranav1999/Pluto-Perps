# Next.js Invite Route Setup for Pluto Wallet

This guide walks you through setting up a universal link handler for your Pluto Wallet referral system using Next.js and Vercel.

## Overview

When users click `https://plutomobile.app/invite/6C06C9`, this route will:

1. Try to open your app with the deep link
2. Show a professional loading page
3. Gracefully fallback to app stores or website
4. Work seamlessly on iOS, Android, and Desktop

## Step 1: Create the Dynamic Route

Choose the appropriate path based on your Next.js setup:

### For Pages Router

Create: `pages/invite/[code].tsx`

### For App Router

Create: `app/invite/[code]/page.tsx`

## Step 2: Main Route Component

### Pages Router Version (`pages/invite/[code].tsx`)

```tsx
import {useRouter} from 'next/router';
import {useEffect, useState} from 'react';
import Head from 'next/head';

export default function InvitePage() {
  const router = useRouter();
  const {code} = router.query;
  const [countdown, setCountdown] = useState(3);

  useEffect(() => {
    if (!code) return;

    const referralCode = code as string;
    const deepLink = `plutowallet://invite/${referralCode}`;

    // Try to open the app immediately
    window.location.href = deepLink;

    // Start countdown
    const timer = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          handleFallback();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [code]);

  const handleFallback = () => {
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const isAndroid = /Android/.test(navigator.userAgent);

    if (isIOS) {
      // Replace with your actual App Store URL
      window.location.href =
        'https://apps.apple.com/app/pluto-wallet/id123456789';
    } else if (isAndroid) {
      // Replace with your actual Play Store URL
      window.location.href =
        'https://play.google.com/store/apps/details?id=com.plutowallet.app';
    } else {
      // Desktop users go to main website
      window.location.href = 'https://plutomobile.app/';
    }
  };

  const handleDownloadClick = () => {
    handleFallback();
  };

  return (
    <>
      <Head>
        <title>Join Pluto Wallet</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta
          name="description"
          content="Join Pluto Wallet and start earning crypto rewards!"
        />
        <meta
          property="og:title"
          content="You've been invited to Pluto Wallet!"
        />
        <meta
          property="og:description"
          content="Join Pluto Wallet and start earning crypto rewards with your referral code!"
        />
        <meta
          property="og:image"
          content="https://plutomobile.app/og-image.png"
        />
      </Head>

      <div style={styles.container}>
        <div style={styles.content}>
          <div style={styles.logo}>
            <h1 style={styles.title}>🚀 Pluto Wallet</h1>
          </div>

          <div style={styles.message}>
            <h2 style={styles.heading}>You've been invited!</h2>
            <p style={styles.description}>
              Opening Pluto Wallet with your referral code:{' '}
              <strong>{code}</strong>
            </p>

            <div style={styles.countdown}>
              {countdown > 0 ? (
                <p>Redirecting in {countdown} seconds...</p>
              ) : (
                <p>Redirecting now...</p>
              )}
            </div>

            <div style={styles.loadingBar}>
              <div
                style={{
                  ...styles.loadingProgress,
                  width: `${((3 - countdown) / 3) * 100}%`,
                }}
              />
            </div>
          </div>

          <div style={styles.actions}>
            <button onClick={handleDownloadClick} style={styles.downloadButton}>
              Download Pluto Wallet
            </button>

            <p style={styles.fallback}>
              App not opening?{' '}
              <a href="https://plutomobile.app/" style={styles.link}>
                Visit our website
              </a>
            </p>
          </div>
        </div>
      </div>
    </>
  );
}

const styles = {
  container: {
    minHeight: '100vh',
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  },
  content: {
    background: 'white',
    borderRadius: '20px',
    padding: '40px',
    textAlign: 'center' as const,
    maxWidth: '400px',
    margin: '20px',
    boxShadow: '0 20px 40px rgba(0,0,0,0.1)',
  },
  logo: {
    marginBottom: '30px',
  },
  title: {
    margin: '0',
    fontSize: '28px',
    color: '#333',
    fontWeight: 'bold',
  },
  message: {
    marginBottom: '30px',
  },
  heading: {
    fontSize: '24px',
    color: '#333',
    marginBottom: '15px',
    fontWeight: '600',
  },
  description: {
    fontSize: '16px',
    color: '#666',
    lineHeight: '1.5',
    marginBottom: '20px',
  },
  countdown: {
    fontSize: '14px',
    color: '#888',
    marginBottom: '15px',
  },
  loadingBar: {
    width: '100%',
    height: '4px',
    background: '#f0f0f0',
    borderRadius: '2px',
    overflow: 'hidden',
  },
  loadingProgress: {
    height: '100%',
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    transition: 'width 1s ease-in-out',
  },
  actions: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '15px',
    alignItems: 'center',
  },
  downloadButton: {
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    color: 'white',
    border: 'none',
    borderRadius: '12px',
    padding: '15px 30px',
    fontSize: '16px',
    fontWeight: 'bold',
    cursor: 'pointer',
    transition: 'transform 0.2s, box-shadow 0.2s',
    boxShadow: '0 4px 15px rgba(102, 126, 234, 0.3)',
  },
  fallback: {
    fontSize: '14px',
    color: '#666',
    margin: '0',
  },
  link: {
    color: '#667eea',
    textDecoration: 'none',
    fontWeight: '500',
  },
};
```

### App Router Version (`app/invite/[code]/page.tsx`)

```tsx
'use client';

import {useParams} from 'next/navigation';
import {useEffect, useState} from 'react';

export default function InvitePage() {
  const params = useParams();
  const code = params.code as string;
  const [countdown, setCountdown] = useState(3);

  // Same useEffect and handler functions as above
  useEffect(() => {
    if (!code) return;

    const referralCode = code as string;
    const deepLink = `plutowallet://invite/${referralCode}`;

    window.location.href = deepLink;

    const timer = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          handleFallback();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [code]);

  const handleFallback = () => {
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const isAndroid = /Android/.test(navigator.userAgent);

    if (isIOS) {
      window.location.href =
        'https://apps.apple.com/app/pluto-wallet/id123456789';
    } else if (isAndroid) {
      window.location.href =
        'https://play.google.com/store/apps/details?id=com.plutowallet.app';
    } else {
      window.location.href = 'https://plutomobile.app/';
    }
  };

  const handleDownloadClick = () => {
    handleFallback();
  };

  // Same JSX as Pages Router version (without Head component)
  return <div style={styles.container}>{/* Same content as above */}</div>;
}

// Same styles object as above
```

## Step 3: App Router Metadata (If using App Router)

Create: `app/invite/[code]/layout.tsx`

```tsx
import {Metadata} from 'next';

export const metadata: Metadata = {
  title: 'Join Pluto Wallet',
  description: 'Join Pluto Wallet and start earning crypto rewards!',
  openGraph: {
    title: "You've been invited to Pluto Wallet!",
    description:
      'Join Pluto Wallet and start earning crypto rewards with your referral code!',
    images: ['https://plutomobile.app/og-image.png'],
  },
  twitter: {
    card: 'summary_large_image',
    title: "You've been invited to Pluto Wallet!",
    description: 'Join Pluto Wallet and start earning crypto rewards!',
  },
};

export default function InviteLayout({children}: {children: React.ReactNode}) {
  return children;
}
```

## Step 4: Enhanced Features (Optional)

### Add Analytics Tracking

Create: `lib/analytics.ts`

```tsx
export const trackReferralClick = async (code: string, userAgent: string) => {
  try {
    await fetch('/api/analytics/referral-click', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        code,
        userAgent,
        timestamp: new Date().toISOString(),
      }),
    });
  } catch (error) {
    console.error('Analytics tracking failed:', error);
  }
};
```

### Add QR Code for Desktop Users

```bash
npm install qrcode @types/qrcode
```

```tsx
import QRCode from 'qrcode';

// Add to your component
const [qrCode, setQrCode] = useState('');
const [isDesktop, setIsDesktop] = useState(false);

useEffect(() => {
  const checkDevice = () => {
    const isMobile = /Mobi|Android/i.test(navigator.userAgent);
    setIsDesktop(!isMobile);

    if (!isMobile && code) {
      // Generate QR code for desktop users
      QRCode.toDataURL(`plutowallet://invite/${code}`, {
        width: 200,
        margin: 2,
        color: {
          dark: '#333333',
          light: '#FFFFFF',
        },
      })
        .then(setQrCode)
        .catch(console.error);
    }
  };

  checkDevice();
}, [code]);

// Add to your JSX (in the message section)
{
  isDesktop && qrCode && (
    <div style={styles.qrSection}>
      <p style={styles.qrText}>Scan with your phone:</p>
      <img src={qrCode} alt="QR Code" style={styles.qrImage} />
    </div>
  );
}
```

### Add Custom Styling

```tsx
const styles = {
  // ... existing styles
  qrSection: {
    margin: '20px 0',
    padding: '20px',
    background: '#f8f9fa',
    borderRadius: '12px',
  },
  qrText: {
    fontSize: '14px',
    color: '#666',
    marginBottom: '10px',
  },
  qrImage: {
    borderRadius: '8px',
    border: '1px solid #ddd',
  },
};
```

## Step 5: API Route for Analytics (Optional)

Create: `pages/api/analytics/referral-click.ts` (or `app/api/analytics/referral-click/route.ts`)

```tsx
// Pages Router
import {NextApiRequest, NextApiResponse} from 'next';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  if (req.method !== 'POST') {
    return res.status(405).json({error: 'Method not allowed'});
  }

  const {code, userAgent, timestamp} = req.body;

  try {
    // Send to your analytics service or database
    console.log('Referral click:', {code, userAgent, timestamp});

    // Example: Send to your backend
    // await fetch('https://your-backend.com/api/referrals/track-click', {
    //   method: 'POST',
    //   body: JSON.stringify({ code, userAgent, timestamp }),
    // });

    res.status(200).json({success: true});
  } catch (error) {
    console.error('Analytics error:', error);
    res.status(500).json({error: 'Failed to track click'});
  }
}
```

## Step 6: Testing

### Local Testing

1. Run your Next.js dev server: `npm run dev`
2. Visit: `http://localhost:3000/invite/TEST123`
3. Verify the page loads and countdown works

### Production Testing

1. Deploy to Vercel: `vercel --prod`
2. Test live URL: `https://plutomobile.app/invite/6C06C9`
3. Test on different devices and browsers

## Step 7: Deployment Checklist

- [ ] Code is committed to your repository
- [ ] Vercel is connected to your GitHub repo
- [ ] Environment variables are set (if any)
- [ ] Custom domain is configured (`plutomobile.app`)
- [ ] Test on iOS Safari
- [ ] Test on Android Chrome
- [ ] Test on desktop browsers
- [ ] Analytics tracking is working
- [ ] App Store URLs are correct

## Expected User Experience

### Mobile Users with App Installed

1. Click link → App opens directly with referral code
2. User sees referral signup flow

### Mobile Users without App

1. Click link → See invite page for 3 seconds
2. Automatic redirect to App Store/Play Store
3. After app installation, referral code is processed

### Desktop Users

1. Click link → See invite page with QR code
2. Scan QR code with phone → App opens
3. Fallback button to main website

## Troubleshooting

### Common Issues

1. **Page not found**: Check file structure matches your Next.js version
2. **No redirect**: Verify deep link format matches your app
3. **Desktop not working**: Add QR code feature
4. **Analytics not tracking**: Check API route and network tab

### Debug Tips

- Use browser dev tools to check console errors
- Test `window.location.href` assignment manually
- Verify user agent detection with `navigator.userAgent`
- Check if deep link works in browser address bar

## Custom Branding

Replace the placeholder elements with your actual branding:

- Update color scheme in the gradient and styles
- Add your actual logo/icon
- Customize the messaging
- Update App Store/Play Store URLs
- Add your brand fonts

This creates a professional, seamless experience that matches modern app standards and provides excellent user experience across all devices.
