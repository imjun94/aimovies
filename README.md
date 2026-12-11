# GU Team · Video Studio

Next.js (App Router) + Tailwind CSS v4 + MUI v9 app for the platform described in
[`../docs/video-posting-platform-architecture.md`](../docs/video-posting-platform-architecture.md).
Sign-in uses Firebase Auth + Google. Videos are stored in Cloudflare R2 and posted through [Upload-Post](https://upload-post.com)
to TikTok, Instagram, YouTube and Facebook. Data lives in Firestore.

```bash
npm install
cp .env.example .env.local                  # fill in Firebase, R2, Upload-Post and CRON_SECRET
npm run admin-emails -- add you@example.com # allow your email to sign in
npm run dev                                 # http://localhost:3000
```

## One-time setup

1. **Firebase**: enable Authentication → Google provider. Add your domains (localhost, Vercel) under Authorized domains.
2. **Cloudflare R2**: create a bucket and an API token with Object Read & Write. The browser uploads straight to R2

   with presigned URLs, so add a CORS rule to the bucket:

    Optional: connect a public/custom domain and set `R2_PUBLIC_BASE_URL`. Without it, posts can be scheduled at most
    6 days ahead (presigned links expire after 7 days).
3. **Google Drive import**: in the Google Cloud project behind Firebase, enable the **Google Picker API** and the

   **Google Drive API**. The browser API key must allow the Picker API (or set `NEXT_PUBLIC_GOOGLE_PICKER_API_KEY`).
    The app asks for the `drive.file` scope only, so users see just the files they pick.
    Each person links their Drive once in **Settings → Linked services** (OAuth with offline access); the server
    keeps the refresh token, encrypted with `TOKEN_ENCRYPTION_KEY`, in `users/{uid}/integrations/google-drive`.
    Set `GOOGLE_OAUTH_CLIENT_ID` / `GOOGLE_OAUTH_CLIENT_SECRET` from a Web OAuth client in the same project as
    Firebase, and add `<origin>/api/integrations/google-drive/callback` as an Authorized redirect URI for each domain.
4. **Drive archive**: also enable the **Google Sheets API** in the same project. In **Settings → Drive archive**, someone
   links the team Google account that should hold the videos (once, for everyone; stored in `config/drive-archive-link`).
   The app creates a `GU Team Videos` folder and a `GU Team Videos log` sheet in it (ids in `config/drive-archive`).
5. **Upload-Post**: Basic plan or higher (the Free plan has no TikTok). Create one profile, connect the 4 accounts

   (Instagram must be a Business/Creator account, Facebook a Page) and put the profile name in `UPLOAD_POST_USER`.
6. **Vercel**: add all env vars. `vercel.json` runs `/api/cron/sync-posts` once a day (Hobby plan limit); the cron

   authenticates with `CRON_SECRET`.

## Posting flow

1. **New post** (`/compose`): pick a video from the computer, Google Drive, or the library. All 4 platforms are selected by default.
2. The video is always uploaded to R2 first, because Upload-Post needs a URL to fetch and Vercel limits request bodies to 4.5 MB.

   Computer uploads go browser → R2 directly; Drive files are streamed server → R2 (MP4 only). The size limit (default 4 GB, at most 5 GB)
   is set in **Settings** and stored in Firestore `config/app`.
   Every video has a **Genre** (Thể loại), a **Name** (series) and an **Episode**; Genre and Name are dropdowns of earlier values with
   "Thêm mới". They decide where it's stored: `videos/<genre>/<name>/<episode>-<id>.mp4` (slugs without diacritics, e.g. `videos/du-lich/lang-thang/tap-1-mubNGNOY.mp4`;
   the id suffix stops two uploads of the same episode from overwriting each other). Changing genre, name or episode moves its file.
   The YouTube title and the default caption (all platforms) start as `Name | Episode`; both stay editable.
3. **"Save this video to the library"** decides what happens to the file:
   - **On**: the video stays in the library and can be reused.
   - **Off**: the file is temporary. It is deleted once every platform has published, or 7 days after the last
   activity if some failed (time to retry). Uploads that are never posted are removed after 24 hours.
4. `POST /api/posts` sends one Upload-Post request for all selected platforms (post now or scheduled). The post page

   polls `/api/posts/[id]/sync` every 10 s while it is in progress; the posts list syncs every 30 s; the daily cron
    catches the rest and cleans up temporary files. Failed platforms can be retried from the post page.

## Drive archive

`/archive` uploads videos to the team's Google Drive, separate from the R2 library (not used for posting).

1. Choose the video from the computer (any `video/*` file, no app size limit), optionally a **cover image** (JPG, PNG or
   WebP, up to 20 MB), and enter **Genre** (Thể loại), **Name**, **Episode** and **Description**, in any order. Genre and
   Name are dropdowns of earlier values with a "Thêm mới" option.
2. The server opens resumable Drive upload sessions in the episode folder `GU Team Videos/<Genre>/<Name>/<Episode>/`:
   the video as `<Episode>.<ext>` (description as the Drive file description) and the cover as `Ảnh bìa.<ext>`. Both
   carry `appProperties.videoId` = the Firestore id; the cover also has `kind=cover`. The browser sends the cover, then
   the video, to Drive in 32 MiB chunks and resumes after network errors.
3. `POST /api/archive/videos/[id]/complete` finds the files by `appProperties.videoId` and appends a row to the sheet:
   `ID video | Thể loại | Tên phim | Tập | Mô tả | Tên file | Dung lượng | Link Drive | Người tải lên | Thời gian tải lên | Link ảnh bìa`
   (older sheets get the missing header added). If the row fails, the video shows **Add to sheet** to retry. Firestore
   `archiveVideos/{id}` keeps the same data, so the sheet's **ID video** column matches each row back to the app.
4. **Đồng bộ từ sheet** (`POST /api/archive/sync`) pulls edits made in the sheet back: rows are matched by **ID video**,
   and **Thể loại**, **Tên phim**, **Tập**, **Mô tả** (found by header, any column order) update the app. The Drive files
   follow: the video is renamed to the episode and its description updated, and video and cover move to
   `<Genre>/<Name>/<Episode>/`. Uploads from before episode folders are moved in on the first sync. Rows deleted from
   the sheet leave the app as is; invalid rows are skipped and reported.

## Team chat

A chat bubble (bottom right, on every signed-in page) shows the number of new messages. It opens one panel with
the team members and their online status on the left and the team's single conversation on the right.

- Data lives in Firebase **Realtime Database** (`NEXT_PUBLIC_FIREBASE_DATABASE_URL`): `chat/messages` (the one
  thread), `presence/{uid}/{connection}` (one entry per open tab, removed on disconnect; online = at least one entry),
  `reads/{uid}` (last read time, for the unread count). Sign-out removes all of a user's presence entries and tells
  the user's other tabs.
- The browser signs in to the database with a custom token from `POST /api/chat/token` (allow-listed users only,
  claim `chat: true`). Publish `database.rules.json` in Firebase console → Realtime Database → Rules; the rules
  require that claim, so other Google accounts can't read or write.
- Members come from `GET /api/chat/users`: allow-listed people in Firestore `users` (signed in at least once).

## Activity toasts

After each team action the server overwrites `latest-action` in the Realtime Database
(`{ id, type, actorUid, actorName, text, href, at }`, `lib/server/activity.ts`): a finished Drive archive upload, a
video added to the Library (computer or Drive), a post created or scheduled, and changes to shared settings (upload
limit, linking/unlinking the archive Drive). Every open tab shows it as a toast, except the tab(s) of the person who did
it. Only the server writes it (Admin SDK); the rules let chat users read it.

## Sign-in and access

- Every page except `/login` and `/pending` needs a session. Signed-out visits redirect to `/login?next=…`.
- Only emails in Firestore `config/access` **→** `admin-emails` (string array) can sign in. Manage it with
`npm run admin-emails -- list | add <email…> | remove <email…>`. Removing an email blocks that person on their next request.
- **Super admins** (`config/access` → `super-admin-emails`) can also sign in, and only they see and can use **Xoá** on
  library videos and posts (the API checks it too). Manage with `npm run admin-emails -- add --super <email…>` /
  `remove --super <email…>`. Deleting a post removes it from the app only; posts still scheduled or publishing can't be deleted.
- Each sign-in creates or updates `users/{uid}` (email, displayName, photoURL, provider, createdAt, lastLoginAt, loginCount).
- `proxy.ts` only checks that the session cookie exists (fast redirect). `lib/auth/session.ts` does the real check in the
`(app)` layout, and `withUser` (`lib/server/api.ts`) does it for API routes.
- `firestore.rules` denies all client access; the app reads Firestore only through the Admin SDK on the server.

```
Pages
```

| Route | What it shows |
|---|---|
| `/login`, `/pending` | Google sign-in, and the "Access pending" screen for people not on the allowlist |
| `/library` | Saved videos, search and filters, upload from the computer or Google Drive |
| `/library/[videoId]` | Player, edit title and tags, posts that used the video, delete |
| `/compose?videoId=` | Video source, platforms, captions, YouTube and TikTok options, post now or schedule |
| `/posts` | Post history with status tabs and filters |
| `/posts/[postId]` | Per-platform status, links, errors, retry failed platforms, Upload-Post IDs |
| `/archive` | Upload videos with name, episode and description to the team Google Drive and log them in the sheet |
| `/settings` | Team upload size limit, the team's archive Drive, and your linked Google Drive |

## Where things live

- `lib/types.ts`, `lib/schemas.ts`: Firestore model and request validation (zod)
- `lib/server/`: R2, Google Drive, Upload-Post clients and the video/post services used by `app/api/*`
- `lib/client/`: `apiFetch` + SWR hooks, upload/Drive ingest, Google Picker
- `components/providers/AppProviders.tsx`: MUI theme + Emotion cache. MUI styles go into the `mui` CSS layer, so Tailwind utilities override them (see `app/globals.css`).
