# Auto-apply (Windows)

A small program that applies to the jobs you queue in Job Hunt HQ. It runs on your own computer and opens a real Chrome-style browser window, so you can watch every step.

## One-time setup

1. Install Python from [python.org/downloads](https://www.python.org/downloads/). On the first installer screen tick **Add python.exe to PATH**.
2. Download this repository: green **Code** button → **Download ZIP**, then unzip it.
3. Open the `autoapply` folder and double-click **setup.bat**. It installs everything it needs (about 2 minutes).

## Every time you apply

1. In Job Hunt HQ, write a kit for each job and press **Add to auto-apply queue**. The job needs its application link.
2. **Settings → Export backup.**
3. Double-click **run.bat** and choose the backup file.
4. A browser window opens and works through the queue. It uploads that job's tailored resume and cover letter, fills your details and answers, and submits.
5. When it finishes, import the new `…-updated-….json` file in **Settings → Import backup**. Your tracker then shows what was applied, and what needs you.

The first time a site asks you to sign in, do it in that browser window. It remembers you next time.

## Review mode and auto mode

`config.json` controls how it behaves. Open it in Notepad.

| Setting | What it does |
|---|---|
| `"mode": "review"` | **Default.** Fills every form, then waits. You check it, then type **S** to submit, **M** if you submitted it yourself, or **K** to skip. |
| `"mode": "auto"` | Submits complete forms on Greenhouse, Lever, Ashby and SmartRecruiters by itself. A form with an empty required field, a `NEEDS INPUT` answer, or an unsupported site still waits for you. |
| `"max_per_run"` | Most applications in one run (default 20). |
| `"delay_seconds"` | Random pause between applications, so it doesn't look like a flood. |
| `"tick_consent_boxes"` | `false` by default: privacy-policy or "I agree" boxes are left for you. Set `true` to tick them for you. |

Start in review mode for your first few runs and check what it writes. A submitted application can't be taken back.

## What it won't do

- **CAPTCHAs:** it pauses and lets you solve them.
- **Accounts and passwords:** it never creates accounts or types passwords. Workday, Taleo and similar sites need you to sign in first.
- **LinkedIn / Indeed Easy Apply:** not supported. Both ban automated applying.
- **Diversity questions** (gender, race, disability, veteran): answered "Prefer not to say" when that option exists; otherwise left for you.

Each run saves the resume and cover letter it uploaded, plus a screenshot of every form, in `autoapply/applications/<date>/`.
