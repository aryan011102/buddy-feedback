# Buddy Product Feedback → Notion

A small deployable feedback page. Users fill out a form; submissions land as rows
in a Notion database. The Notion secret lives only on the server (Vercel function),
never in the browser.

```
buddy-feedback/
├── public/index.html   ← the feedback form (static)
├── api/feedback.js     ← serverless function that posts to Notion
├── package.json
└── README.md
```

## 1. Create the Notion database

1. In Notion, create a new page → add a **Table** (full-page database). Name it e.g. "Product Feedback".
2. Give it these exact columns (property names are case-sensitive — they must match `api/feedback.js`):

   | Property       | Type          | Notes |
   |----------------|---------------|-------|
   | `Name`         | Title         | The default title column — rename it to `Name`. Auto-filled as `[P0] Chats — summary`. |
   | `Description`  | Text          | The full report. |
   | `Category`     | Select        | Options: Bug, Feature request, Improvement, Other |
   | `Feature`      | Select        | Options: Nudge, Onboarding, Profile, Events, Chats, Communities, Groups, Other |
   | `Priority`     | Select        | Options: P0, P1, P2 |
   | `Device`       | Select        | Options: iOS, Android |
   | `Version`      | Text          | App version, e.g. 1.0.1+3 |
   | `Reported by`  | Text          | Optional reporter name |
   | `Status`       | Select        | Add option: New (rows are created as "New") |
   | `Screenshot`   | Files & media | |

## 2. Create a Notion integration + get the token

1. Go to https://www.notion.so/my-integrations → **New integration**.
2. Name it "Buddy Feedback", pick your workspace, submit.
3. Copy the **Internal Integration Secret** (starts with `ntn_` or `secret_`). This is your `NOTION_TOKEN`.
4. Open your feedback database in Notion → top-right **•••** menu → **Connections** → add your "Buddy Feedback" integration. (Without this the API gets a 404/permission error.)

## 3. Get the database ID

Open the database as a full page. The URL looks like:

```
https://www.notion.so/<workspace>/<DATABASE_ID>?v=<view_id>
```

The `DATABASE_ID` is the 32-char hex chunk before `?v=`. That's your `NOTION_DATABASE_ID`.

## 4. Deploy to Vercel

```bash
npm i -g vercel      # if you don't have it
cd buddy-feedback
vercel               # first run links/creates the project
```

Then add the two environment variables in the Vercel dashboard
(Project → Settings → Environment Variables), or via CLI:

```bash
vercel env add NOTION_TOKEN
vercel env add NOTION_DATABASE_ID
```

Deploy to production:

```bash
vercel --prod
```

You'll get a public URL like `https://buddy-feedback.vercel.app`.

## Local testing

Create a `.env.local` file (already gitignored) with:

```
NOTION_TOKEN=ntn_xxx
NOTION_DATABASE_ID=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

Then:

```bash
vercel dev
```

Open http://localhost:3000 and submit a test entry — it should appear in your Notion table.

## Linking from the Buddy app

Once deployed, just point a "Send feedback" button in the Buddy app at the Vercel URL
(open in an in-app browser or external link). No app-store update needed to change the form later.
