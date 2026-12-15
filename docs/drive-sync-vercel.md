# Google Drive sync on Vercel

The portal imports files and subfolders found inside the connected account's **App Files** Drive folder. Files must be inside a folder represented in the portal; files placed directly at the App Files root are skipped. A daily Vercel Cron sync is scheduled for 01:00 UTC (03:00 Cairo time). On Vercel Hobby it may run within the following hour; Pro supports more frequent schedules. An administrator can run a sync immediately from **Connect Google Drive**.

## Required Vercel environment variable

Add `CRON_SECRET` to the Vercel project's **Production** environment. Generate a long random value, for example with `openssl rand -hex 32`. Vercel sends this value to the cron endpoint as a bearer token.

The cron is registered when a new production deployment is created. It runs only on production deployments.

## Google authorization

After deploying this change, an administrator must reconnect the company Google account from **Connect Google Drive** and accept the added read permission. Existing OAuth refresh tokens do not gain new permissions automatically.

The app requests `drive.file` for portal uploads and `drive.readonly` to discover files uploaded directly in Drive. Google grants the latter access to all files in the connected account; the sync code only traverses the **App Files** folder. Google classifies this as a restricted scope, and an externally used OAuth app may need Google verification and a security assessment before broad user rollout.

## Access and deletion behavior

Imported files and folders inherit portal permissions from their matching parent folder. Files deleted in Drive are not automatically deleted from the portal or its database. Google Workspace-native Docs, Sheets, Slides, and shortcuts are skipped; upload PDF, Office, image, or other binary files inside a portal folder for import.
