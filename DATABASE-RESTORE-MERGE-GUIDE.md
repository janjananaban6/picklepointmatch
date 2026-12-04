# Restore the private backup into the existing hosted database

This guide is for the case where the updated application is already deployed but
its PostgreSQL database is missing some of the old player/session/match/attendance
records. A code deployment alone does not transfer files ignored by Git. Run the
merge importer once from a trusted computer using the private backup ZIP and the
External Database URL of the SAME PostgreSQL database used by the existing web
service.

## What this importer restores

It merges the private `data/` snapshot into the existing `pickle_point_storage`
PostgreSQL table:

- Registered Player Cloud profiles from `registered-players.csv` (including PPM ID,
  nickname, category, DUPR ID, total matches, wins and losses).
- Completed session summaries and all backup match logs from
  `registered-player-cloud.json`.
- Attendance buckets and attendee snapshots from
  `dashboard-attendance-<organizer-id>.json`.
- Missing per-organizer app-state session entries from `app-state-<organizer-id>.json`.

The merge uses stable IDs, is safe to run more than once, keeps populated database
fields, fills blanks from the backup, and does not delete database rows. Player
match/win/loss counters use the greater saved value so an older backup cannot lower
a more recent total. Existing attendance removal markers are respected.

The December 4 backup included with this project has 400 player profiles, 15
archived session summaries, 968 match logs, and 16 attendance session buckets. The
separate December 4 ended session entry has one attendee but zero match logs in the
backup; individual scores for that specific session cannot be recreated unless a
separate browser/device backup contains them.

## Safety steps

1. Back up the existing production PostgreSQL database first. Do not delete or
   recreate the database.
2. In the hosting dashboard, copy the **External Database URL** for the database
   already connected to this web service. Do not change the service's existing
   `DATABASE_URL` or create another database.
3. Keep the private backup and its `data/` folder on your trusted computer. Do not
   commit the populated `data/` folder to a public GitHub repository. The project
   `.gitignore` intentionally excludes it because it contains private organizer,
   player and match data.

## Windows PowerShell

Extract this ZIP to a private local folder. Open PowerShell in the extracted
`Pickle-Point-Match` project folder (the folder containing `package.json`). Then:

```powershell
npm ci
$env:DATA_DIR = (Resolve-Path ".\data").Path
$secureUrl = Read-Host "Paste the EXISTING Render PostgreSQL External Database URL" -AsSecureString
$env:DATABASE_URL = [System.Net.NetworkCredential]::new("", $secureUrl).Password
npm run import:legacy-data -- --dry-run
```

Review the dry-run inventory. It should report 400 player profiles, 15 archived
sessions, 968 match logs and 16 attendance sessions for the supplied backup. The
dry run does not connect to PostgreSQL or change data.

When the counts are correct, run:

```powershell
npm run import:legacy-data
Remove-Item Env:DATABASE_URL
Remove-Item Env:DATA_DIR
```

Keep the database URL private. Do not paste it into ChatGPT, GitHub, screenshots,
or logs.

## macOS / Linux

From the extracted project folder:

```bash
npm ci
export DATA_DIR="$(pwd)/data"
read -s -p "Existing PostgreSQL External Database URL: " DATABASE_URL
export DATABASE_URL
printf '\n'
npm run import:legacy-data -- --dry-run
npm run import:legacy-data
unset DATABASE_URL DATA_DIR
```

## After the import

1. Check the import summary. It should show the expected backup inventory and
   non-zero additions or merges if the database was missing data.
2. Restart or redeploy the existing web service so the server reloads the merged
   rows from PostgreSQL. Keep the same database and all existing environment
   variables.
3. Open `/api/health` on the same domain as the dashboard. The deployed build must
   report `ppm-server-authoritative-session-archive-20261205-v4`,
   `storage: "postgresql"`, and `capabilities.legacyBackupMergeImport: true`.
4. Sign in to the organizer dashboard and refresh Registered Player Cloud,
   Open Play Sessions, attendance and match history.

If the dry-run shows zero/missing files, stop. You are not pointing `DATA_DIR` at
the private backup folder. If the import says it completed but `/api/health` does
not show PostgreSQL, you may have imported into a different database from the one
used by the live service. Do not repeat the operation against a different database
without checking its identity first.
