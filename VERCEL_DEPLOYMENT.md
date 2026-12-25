# Deploying to Vercel

Import the repository into Vercel. `vercel.json` already sets the build command, the output folder and the routes. The desktop is served as static files, and `/api` runs as Vercel Functions from `api/`.

## Environment variables

All of them are optional. Set them in **Project Settings → Environment Variables**, and never commit them.

| Variable                                                                         | Enables                                                                                                |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `RESEND_TO_EMAIL`                         | The contact form. The sender must be on a domain verified in Resend, so a Gmail address will not work. |
| `TINYFISH_API_KEY`                                                               | Cited web results in the assistant                                                                     |
| `BUILT_IN_FORGE_API_URL`, `BUILT_IN_FORGE_API_KEY`                               | Generated assistant answers, from an endpoint that serves `/v1/chat/completions`                       |
| `VITE_ANALYTICS_ENDPOINT`, `VITE_ANALYTICS_WEBSITE_ID`                           | Umami analytics                                                                                        |
| `DATABASE_URL`, `JWT_SECRET`, `OAUTH_SERVER_URL`, `VITE_APP_ID`, `OWNER_OPEN_ID` | Owner sign-in through Manus OAuth. No desktop feature uses it.                                         |

Without a model key, the assistant answers from the portfolio record and public GitHub data. Without Resend, the contact form reports that delivery is not configured and shows the email address.

## Check a deployment

Replace the host with your own:

```bash
# HTML here means static files are not being served and the page will be blank.
curl -sI "https://YOUR-SITE/favicon.svg" | grep -i content-type   # image/svg+xml
curl -s  "https://YOUR-SITE/api/trpc/auth.me"                      # JSON, not an error page
```

In `vercel.json`, `{ "handle": "filesystem" }` must stay above the catch-all route. Without it, Vercel answers requests for scripts and styles with `index.html`, and the desktop never starts.
