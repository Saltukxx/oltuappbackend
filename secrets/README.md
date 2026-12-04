# APNs secrets (not committed)

1. In [App Store Connect](https://developer.apple.com/account/resources/authkeys/list), create an **APNs Auth Key** (`.p8`).
2. Copy the key file here as `AuthKey.p8` (or `AuthKey_XXXXXX.p8` and set `APNS_KEY_PATH` accordingly).
3. Note your **Key ID** and **Team ID** (`TAVG6HP4LP`).

On the VPS, copy to `/opt/oltu-ios/secrets/AuthKey.p8` and set env vars in `.env`:

```
APNS_KEY_ID=YOUR_KEY_ID
APNS_TEAM_ID=TAVG6HP4LP
APNS_BUNDLE_ID=tr.gov.oltubelediyesi.mobile
APNS_KEY_PATH=/app/secrets/AuthKey.p8
APNS_PRODUCTION=true
```

For local development with a physical device (Debug build), use `APNS_PRODUCTION=false`.

Also enable **Push Notifications** on App ID `tr.gov.oltubelediyesi.mobile` and regenerate provisioning profiles.
