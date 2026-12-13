# Job Hunt HQ

**An open-source, AI-assisted job application workspace that runs entirely in the browser.**
Search a dozen job boards at once, generate a tailored ATS-friendly resume, cover letter and screening-question answers for each role with Claude, autofill application forms, and track every application — with no backend and no account.

**Live demo:** https://madhav70.github.io/job-hunt-hq/

![Tailoring a resume to a job description](docs/tailor.webp)

## Features

| | |
|---|---|
| **Multi-board search** | One click opens pre-filtered searches on LinkedIn, Indeed, Wellfound, Instahyre and Google Jobs for every target role, with location, remote/WFH and posting-date filters. Includes EconJobMarket, AEA JOE, eFinancialCareers, We Work Remotely, and career-page searches for ~40 consulting, quant, fintech and economics-research employers. |
| **AI application kit** | Paste a job description and application questions. Claude returns a match score, matched/missing keywords, a one-page single-column resume, a cover letter and an answer to every question. |
| **Truthfulness guardrails** | The prompt forbids inventing employers, dates, metrics or skills. Facts missing from the profile are returned as `NEEDS INPUT: …` instead of being made up. |
| **ATS-safe exports** | Resume and cover letter download as text-based **PDF** (jsPDF) and **Word .docx** (hand-built Office Open XML via JSZip): single column, standard headings, no tables or graphics, so applicant tracking systems parse them cleanly. |
| **Offline keyword check** | A local keyword extractor scores how much of a job description your profile already covers, with no API call. |
| **CV import** | Upload a PDF CV (parsed in the browser with pdf.js) and let Claude fill the structured profile. |
| **Autofill bookmarklet** | A generated bookmarklet fills name, email, phone, LinkedIn, GitHub, location, notice period and CTC on most application forms, including React-based ones. You always review and submit yourself. |
| **Auto-apply (Windows)** | A companion [Python + Playwright program](autoapply/) applies to every queued job on Greenhouse, Lever, Ashby and SmartRecruiters forms. It uploads the tailored resume and cover letter, answers the questions and submits. It has a review mode, checks every required field before submitting, declines diversity questions, and never touches CAPTCHAs or passwords. |
| **Application tracker** | Status pipeline (kit ready → applied → interview → offer), search, CSV export, and JSON backup/restore. |

## Getting started

1. Open the [live demo](https://madhav70.github.io/job-hunt-hq/), or clone the repo and open `index.html` (any static server works: `python3 -m http.server`).
2. **Settings →** paste an Anthropic API key from [console.anthropic.com](https://console.anthropic.com) and press *Test connection*.
3. **Profile →** upload your CV, press *Fill profile from CV*, check the fields, *Save*.
4. **Find jobs →** pick roles and location, open the searches.
5. **Tailor →** paste a job, *Write my application kit*, download the PDF/Word files, copy the answers.
6. **Auto-apply:** press *Add to auto-apply queue* on each kit, export a backup and run the [auto-apply program](autoapply/).
7. Drag the **Autofill** bookmarklet from Settings to your bookmarks bar and use it on application forms.

## How it works

```
index.html   layout and tabs (hash routing: #find #tailor #tracker #profile #settings)
style.css    theme and responsive layout
app.js       all logic, in sections:
             ├─ storage       localStorage (profile, applications, roles, settings)
             ├─ askClaude()   Messages API call straight from the browser with the user's key
             ├─ find jobs     builds filtered search URLs for each board and employer
             ├─ keywords()    offline JD keyword extraction and coverage score
             ├─ kitPrompt()   structured-output prompt with anti-fabrication rules
             ├─ resumeParas() one neutral resume model rendered to HTML, text, PDF and DOCX
             ├─ docxBlob()    minimal WordprocessingML package written with JSZip
             └─ bookmarklet   label/name/placeholder matching + native value setters
```

No build step, no framework, no server. Libraries load from cdnjs: jsPDF, JSZip, and pdf.js (only when a PDF CV is uploaded).

## Privacy

Your profile, applications and API key are stored only in your browser's `localStorage`. The only network requests that carry your data go to `api.anthropic.com` when you ask Claude to write something. Export a JSON backup from Settings to move between machines. The bookmarklet contains your contact details, so don't share it.

## Why it doesn't auto-submit applications

Mass auto-applying breaks the terms of LinkedIn and most job portals, gets accounts restricted, and is blocked by CAPTCHAs. It also lowers response rates. Job Hunt HQ automates the slow parts (searching, tailoring, writing, form-filling) and leaves the final review and submit to you.

## Roadmap

- Browser extension version of autofill with per-site field mapping
- Follow-up reminders and interview prep notes per application
- Multiple resume base profiles (e.g. research vs. quant vs. consulting)

## License

MIT © 2026 Madhav Kumar. Screenshots use fictional sample data.
