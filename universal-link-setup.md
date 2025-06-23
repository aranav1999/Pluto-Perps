# Universal Link Setup for Pluto Wallet

## 🎯 Goal: Create links like `https://pluto.app.link/ABC123` that work on both web and mobile

## 🛠️ Setup Options

### Option 1: Branch.io (Recommended)

1. **Sign up at [Branch.io](https://branch.io)**
2. **Create new app** with your bundle identifiers:
   - iOS: `com.sendai.plutowallet`
   - Android: `com.sendai.plutowallet`
3. **Get your Branch domain**: `yourapp.app.link`
4. **Set server environment**:
   ```bash
   FRONTEND_URL=https://yourapp.app.link
   ```

### Option 2: Custom Domain Setup

#### 1. Server Configuration

Set your server environment:

```bash
FRONTEND_URL=https://invite.plutowallet.com
```

#### 2. Create Landing Page Server

Create a simple server at `invite.plutowallet.com` with this logic:

```javascript
// invite.plutowallet.com server
app.get('/:referralCode', (req, res) => {
  const {referralCode} = req.params;
  const userAgent = req.headers['user-agent'] || '';

  // Check if mobile device
  const isMobile = /iPhone|iPad|iPod|Android/i.test(userAgent);
  const isIOS = /iPhone|iPad|iPod/i.test(userAgent);
  const isAndroid = /Android/i.test(userAgent);

  if (isMobile) {
    // Try to open the app first
    const deepLink = `plutowallet://invite/${referralCode}`;

    res.send(`
      <html>
        <head>
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Join Pluto Wallet</title>
        </head>
        <body>
          <script>
            // Try to open the app
            window.location.href = '${deepLink}';
            
            // If app doesn't open after 1 second, show download options
            setTimeout(() => {
              document.body.innerHTML = \`
                <div style="text-align: center; padding: 40px; font-family: -apple-system, BlinkMacSystemFont, sans-serif;">
                  <h1>Join Pluto Wallet</h1>
                  <p>Use referral code: <strong>${referralCode}</strong></p>
                  <div style="margin: 30px 0;">
                    ${
                      isIOS
                        ? '<a href="https://apps.apple.com/app/pluto-wallet" style="background: #007AFF; color: white; padding: 15px 30px; text-decoration: none; border-radius: 10px; display: inline-block; margin: 10px;">Download for iOS</a>'
                        : '<a href="https://play.google.com/store/apps/details?id=com.sendai.plutowallet" style="background: #34A853; color: white; padding: 15px 30px; text-decoration: none; border-radius: 10px; display: inline-block; margin: 10px;">Download for Android</a>'
                    }
                  </div>
                  <p style="color: #666; font-size: 14px;">
                    If you already have the app, make sure to use code <strong>${referralCode}</strong> when signing up.
                  </p>
                </div>
              \`;
            }, 1000);
          </script>
        </body>
      </html>
    `);
  } else {
    // Desktop - show download page
    res.send(`
      <html>
        <head>
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Pluto Wallet - Mobile Crypto Wallet</title>
        </head>
        <body style="font-family: -apple-system, BlinkMacSystemFont, sans-serif; text-align: center; padding: 40px;">
          <h1>Download Pluto Wallet</h1>
          <p>You've been invited to join Pluto Wallet!</p>
          <p>Referral code: <strong>${referralCode}</strong></p>
          
          <div style="margin: 40px 0;">
            <a href="https://apps.apple.com/app/pluto-wallet" style="background: #007AFF; color: white; padding: 15px 30px; text-decoration: none; border-radius: 10px; display: inline-block; margin: 10px;">
              Download for iOS
            </a>
            <a href="https://play.google.com/store/apps/details?id=com.sendai.plutowallet" style="background: #34A853; color: white; padding: 15px 30px; text-decoration: none; border-radius: 10px; display: inline-block; margin: 10px;">
              Download for Android
            </a>
          </div>
          
          <p style="color: #666;">
            Make sure to use referral code <strong>${referralCode}</strong> when signing up to get your bonus rewards!
          </p>
        </body>
      </html>
    `);
  }
});
```

#### 3. Domain Configuration

Add these DNS records for `invite.plutowallet.com`:

- **A Record**: Point to your server IP
- **Apple App Site Association**: `/.well-known/apple-app-site-association`
- **Android Asset Links**: `/.well-known/assetlinks.json`

#### 4. Apple App Site Association

Create `/.well-known/apple-app-site-association`:

```json
{
  "applinks": {
    "apps": [],
    "details": [
      {
        "appID": "4XC6BDZAN4.com.sendai.plutowallet",
        "paths": ["/*"]
      }
    ]
  }
}
```

#### 5. Android Asset Links

Create `/.well-known/assetlinks.json`:

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.sendai.plutowallet",
      "sha256_cert_fingerprints": ["YOUR_APP_SHA256_FINGERPRINT"]
    }
  }
]
```

## 🚀 Final Result

Your referral links will work like:

- **Mobile**: `https://invite.plutowallet.com/ABC123` → Opens app directly
- **Desktop**: Shows download page with referral code
- **No app installed**: Shows app store links with referral code

This provides the same seamless experience as Kast Finance!
