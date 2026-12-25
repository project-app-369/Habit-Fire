# Habit Fire for Windows

The Minimalism static app (the GitHub Pages build, data in the local database) inside an Electron shell.
Extras over the website: **launch with Windows**, **start minimized to the tray**, **close to tray**, and a
**daily reminder** (native Windows notification at a time you pick). They live in the app under
Settings → Ứng dụng Windows / Windows app. Data stays on the PC (Electron's own storage), separate from the
browser version; use Settings → Data to export/import JSON, or cloud sync.

## Get the installer

**GitHub Actions (no setup):** Actions → *Build Windows desktop app* → Run workflow → download the
`HabitFire-Setup` artifact (`Habit Fire Setup x.y.z.exe`).

**On your PC** (Node 22 + pnpm 9), from `E:\PROJECTS\HabitFire`:

```powershell
pnpm install
pnpm turbo run build --filter=@habit-fire/web^...
$env:NEXT_PUBLIC_BASE_PATH = ""
pnpm --filter @habit-fire/web build:pages
cd apps\desktop
npm install
npm run dist          # installer in apps\desktop\dist
```

Try it without installing: `npm run copy-app; npm start` in `apps\desktop`.

The installer is unsigned, so Windows SmartScreen shows "More info → Run anyway" the first time.
