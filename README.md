# GU Team · Video Studio (UI prototype)

Next.js (App Router) + Tailwind CSS v4 + MUI v9 UI for the platform described in
[`../docs/video-posting-platform-architecture.md`](../docs/video-posting-platform-architecture.md).
Sign-in is real (Firebase Auth + Google). Videos and posts are still **mock data**.

```bash
npm install
cp .env.example .env.local                  # fill in Firebase web + Admin credentials
npm run admin-emails -- add you@example.com # allow your email to sign in
npm run dev                                 # http://localhost:3000
```

## Sign-in and access

- Every page except `/login` and `/pending` needs a session. Signed-out visits redirect to `/login?next=…`.
- Only emails in Firestore **`config/access` → `admin-emails`** (string array) can sign in. Manage it with
  `npm run admin-emails -- list | add <email…> | remove <email…>`. Removing an email blocks that person on their next request.
- Each sign-in creates or updates **`users/{uid}`** (email, displayName, photoURL, provider, createdAt, lastLoginAt, loginCount).
- Flow: Google popup (Firebase client SDK) → ID token → `POST /api/auth/session` verifies it, checks the allowlist,
  writes `users/{uid}` and sets an httpOnly Firebase **session cookie** (5 days). Sign out: `DELETE /api/auth/session`.
- `proxy.ts` only checks that the cookie exists (fast redirect). `lib/auth/session.ts` does the real check in the
  `(app)` layout: cookie signature, revocation and the allowlist.
- `firestore.rules` denies all client access; the app reads Firestore only through the Admin SDK on the server.
  Deploy it with the Firebase CLI or paste it into the Firebase console.

## Pages (architecture §4.1)

| Route | What it shows |
|---|---|
| `/login`, `/pending` | Google sign-in, and the "Access pending" screen for people not on the allowlist |
| `/library` | Video grid, search, tag and status filters, upload dialog (drag & drop, MP4 check), mock Google Drive picker |
| `/library/[videoId]` | Preview, edit title and tags, file details, posts that used the video, delete (admin) |
| `/compose?videoId=` | Video, platforms, default and per-platform captions, YouTube and TikTok options, post now or schedule, phone preview |
| `/posts` | Post history with status tabs and filters (platform, member, date range, search) |
| `/posts/[postId]` | Per-platform status, live links, errors, retry failed platforms, Upload-Post IDs |

Use the user menu (top right) to preview the app as **admin**, **editor** or **viewer**.

## Where things live

- `lib/types.ts`: types matching the Firestore model (§5)
- `lib/mock-data.ts`: seed members, videos, posts, settings and Drive files
- `components/store/MockStore.tsx`: in-memory store. Each action stands in for one `/api/*` route (§7) and simulates upload progress, Drive import and Upload-Post status changes. Replace these with real API calls when the backend is built.
- `components/providers/AppProviders.tsx`: MUI theme + Emotion cache. MUI styles go into the `mui` CSS layer, so Tailwind utilities override them (see `app/globals.css`).
