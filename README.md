# ericoij.com

This repository contains the source for [ericoij.com](https://ericoij.com), Eric's creative portfolio and family-history site, along with tools and experiments used to support it. The site includes [photography](https://ericoij.com/photography), paintings, infographics, a weather model, and family stories.

## Repository guide

| Path | What's here |
| --- | --- |
| `public/` | Static website: HTML, CSS, JavaScript, and public media |
| [`photo-curator/`](photo-curator/README.md) | Local photo and video curation tools and their setup guide |
| `server.js`, `test/` | Original Express slider-tracker service and tests |
| [`minecraft-server/`](minecraft-server/README.md) | Minecraft server deployment guide, configuration, and maintenance scripts |
| `trading/` | Trading simulation experiments |
| `DailyReflections/` | Separate, Git-ignored application when present locally; see below |

## Work on the website

The website is plain HTML, CSS, and JavaScript; it has no build step. To preview it locally, run this from the repository root:

```powershell
npx serve public
```

Open the local URL printed by the command. Edit files in `public/` and refresh the browser to see changes. For example, the family landing page is `public/family.html`, and Johan Carlberg's story is `public/johan-carlberg.html`.

The root `vercel.json` configures Vercel to serve `public/`, with clean URLs. Deployment settings and credentials are managed separately in Vercel. Content placed in `public/` is intended for public access: do not put private family records, reflections, credentials, or unapproved media there.

## Daily Reflections

[Daily Reflections / Vibe Check](https://vibe.ericoij.com) is a separate authenticated application for check-ins, history, charts, and private uploads. The local `DailyReflections/` directory is ignored by this repository, so a fresh clone will not include it; obtain and manage that project separately.

When the project is available locally, it uses Node.js 22 and PostgreSQL:

```powershell
cd DailyReflections
npm install
npm run dev
```

Configure the application for your environment before running it. Its production configuration includes `DATABASE_URL`, `ACCESS_PIN`, and `JWT_SECRET`; additional settings may be needed for features such as uploads. The separate project's `VERCEL_DEPLOYMENT.md`, `SECURITY.md`, and `TESTING.md` contain setup, deployment, and testing details. These files are only available when you have that project locally; they are not included in a fresh clone of this repository. Its family archive design is documented there in `FAMILY_ARCHIVE_DESIGN.md`; a design document alone does not mean a feature is deployed.

## Photo curator

The photo curator runs locally and helps review photos and videos using technical analysis and Ollama vision models. It requires Node.js 22 or later; vision-assisted review also requires Ollama and a compatible local model.

```powershell
cd photo-curator
npm install
npm start -- --source "C:\path\to\photos"
```

Open `http://127.0.0.1:4317`. For configuration, selection workflows, and upload commands, see [photo-curator/README.md](photo-curator/README.md). Review media and destinations before publishing or uploading.

## Checks

Run checks for the part of the project you change:

```powershell
# Root Express service (Node.js 20+)
npm install
npm test

# Photo curator (Node.js 22+)
cd photo-curator
npm install
npm test
```

For Daily Reflections, run `npm run ci` from its own directory. Preview changes to the static website in a browser and check the pages and links affected by the change.

## Handling personal data

Keep secrets in environment variables and out of Git. Store private photos, exports, database files, and personal records outside the public site; review content before making it public. The public family pages are separate from any authenticated family archive.

## License

See [LICENSE](LICENSE).
