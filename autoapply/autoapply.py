"""
Job Hunt HQ - auto-apply
------------------------
Applies to the jobs you marked "Ready to auto-apply" in Job Hunt HQ.

1. In Job Hunt HQ: write a kit for a job, then press "Add to auto-apply queue".
2. Settings -> Export backup  (saves job-hunt-hq-backup.json)
3. Double-click run.bat and pick that backup file.
4. When it finishes, import the new "...-updated-....json" file in Settings -> Import backup
   so the tracker shows what was applied.

Works best on Greenhouse, Lever, Ashby and SmartRecruiters application forms.
Other sites are filled as far as possible and always left for you to review.
It never solves CAPTCHAs, never creates accounts and never types passwords.
"""
import datetime
import difflib
import json
import pathlib
import random
import re
import sys
import time

from playwright.sync_api import sync_playwright
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import simpleSplit
from reportlab.pdfgen import canvas

HERE = pathlib.Path(__file__).resolve().parent
QUEUE = "Ready to auto-apply"
DEFAULTS = {
    "mode": "review",              # "review": you check every form; "auto": submits complete forms by itself
    "max_per_run": 20,
    "delay_seconds": [25, 60],     # pause between applications
    "tick_consent_boxes": False,   # tick "I agree to the privacy policy" style boxes
    "captcha_wait_minutes": 5,
    "browser_profile": "browser-profile",
}
PLATFORMS = {"greenhouse": "greenhouse.io", "lever": "lever.co", "ashby": "ashbyhq.com", "smartrecruiters": "smartrecruiters.com"}


# ---------------------------------------------------------------- setup
def load_config():
    path = HERE / "config.json"
    cfg = dict(DEFAULTS)
    if path.exists():
        cfg.update(json.loads(path.read_text(encoding="utf-8")))
    else:
        path.write_text(json.dumps(DEFAULTS, indent=2), encoding="utf-8")
    return cfg


def pick_backup():
    if len(sys.argv) > 1:
        return pathlib.Path(sys.argv[1])
    try:
        import tkinter
        from tkinter import filedialog
        root = tkinter.Tk()
        root.withdraw()
        f = filedialog.askopenfilename(title="Choose your Job Hunt HQ backup",
                                       initialdir=str(pathlib.Path.home() / "Downloads"),
                                       filetypes=[("Job Hunt HQ backup", "*.json")])
        root.destroy()
        if f:
            return pathlib.Path(f)
    except Exception:
        pass
    p = input("Path to your job-hunt-hq-backup.json: ").strip().strip('"')
    return pathlib.Path(p)


def platform_of(url):
    for name, host in PLATFORMS.items():
        if host in url:
            return name
    if "gh_jid=" in url:
        return "greenhouse"
    return "other"


def form_url(url, plat):
    if plat == "lever" and "/apply" not in url:
        return url.split("?")[0].rstrip("/") + "/apply"
    if plat == "ashby" and not url.split("?")[0].rstrip("/").endswith("/application"):
        return url.split("?")[0].rstrip("/") + "/application"
    return url


# ---------------------------------------------------------------- documents
def clean(t):
    t = str(t or "").replace("₹", "INR ").replace("–", "-").replace("—", "-")
    return t.encode("cp1252", "ignore").decode("cp1252")


def resume_paras(r):
    P = [{"text": r.get("name", ""), "bold": True, "size": 18, "after": 2},
         {"text": " | ".join(r.get("contact") or []), "size": 9.5, "after": 10}]

    def head(h):
        P.append({"text": (h or "").upper(), "bold": True, "size": 11, "heading": True, "after": 4})
    if r.get("summary"):
        head("Summary")
        P.append({"text": r["summary"], "after": 8})
    for s in r.get("sections") or []:
        head(s.get("heading"))
        for e in s.get("entries") or []:
            P.append({"text": " | ".join(x for x in [e.get("title"), e.get("subtitle"), e.get("dates")] if x), "bold": True, "after": 1})
            for b in e.get("bullets") or []:
                P.append({"text": b, "bullet": True, "after": 1})
            P[-1]["after"] = 5
        for line in s.get("lines") or []:
            P.append({"text": line, "after": 1})
        P[-1]["after"] = 8
    return P


def letter_paras(text, p):
    P = [{"text": p.get("name", ""), "bold": True, "size": 14, "after": 2},
         {"text": " | ".join(x for x in [p.get("email"), p.get("phone"), p.get("location")] if x), "size": 9.5, "after": 18}]
    P += [{"text": t.strip(), "size": 11, "after": 9} for t in (text or "").split("\n") if t.strip()]
    return P


def write_pdf(paras, path):
    c = canvas.Canvas(str(path), pagesize=A4)
    W, H = A4
    M = 50
    y = H - M
    for p in paras:
        size = p.get("size", 10.5)
        font = "Helvetica-Bold" if p.get("bold") else "Helvetica"
        ind = 12 if p.get("bullet") else 0
        for i, line in enumerate(simpleSplit(clean(p["text"]), font, size, W - 2 * M - ind) or [""]):
            if y < M:
                c.showPage()
                y = H - M
            c.setFont(font, size)
            if p.get("bullet") and i == 0:
                c.drawString(M, y, "•")
            c.drawString(M + ind, y, line)
            y -= size * 1.28
        if p.get("heading"):
            c.setLineWidth(0.6)
            c.line(M, y + size * 0.55, W - M, y + size * 0.55)
            y -= 3
        y -= p.get("after", 2)
    c.save()


# ---------------------------------------------------------------- reading the form
COLLECT_JS = r"""
() => {
  const txt = e => (e ? (e.innerText || e.textContent || '') : '').replace(/\s+/g, ' ').trim();
  const vis = e => { if (e.type === 'file') return true; const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const labelOf = e => {
    let t = '';
    if (e.id) { const l = document.querySelector('label[for="' + CSS.escape(e.id) + '"]'); if (l) t = txt(l); }
    if (!t && e.closest('label')) t = txt(e.closest('label'));
    if (!t) t = e.getAttribute('aria-label') || '';
    if (!t && e.getAttribute('aria-labelledby')) t = e.getAttribute('aria-labelledby').split(' ').map(i => txt(document.getElementById(i))).join(' ');
    if (!t) { let p = e.parentElement; for (let i = 0; i < 4 && p && !t; i++) { const l = p.querySelector('label,legend,.application-label,.text'); if (l && !l.contains(e)) t = txt(l); p = p.parentElement; } }
    return (t || e.placeholder || e.name || '').slice(0, 400);
  };
  const out = []; let n = 0;
  document.querySelectorAll('input,textarea,select').forEach(e => {
    if (['hidden', 'submit', 'button', 'image', 'reset', 'password'].includes(e.type) || e.disabled || !vis(e)) return;
    const id = 'f' + (n++); e.setAttribute('data-jhq', id);
    const choice = e.type === 'radio' || e.type === 'checkbox';
    let group = '';
    if (choice) {
      const fs = e.closest('fieldset'); group = fs ? txt(fs.querySelector('legend')) : '';
      if (!group) { let p = e.parentElement; for (let i = 0; i < 5 && p; i++) { const l = p.querySelector('label,legend,.application-label,.text');
        if (l && !l.contains(e) && txt(l) !== labelOf(e)) { group = txt(l); break; } p = p.parentElement; } }
    }
    const lab = labelOf(e);
    out.push({ id, tag: e.tagName.toLowerCase(), type: e.type || '', name: e.name || '', elid: e.id || '',
      label: choice ? (group || lab) : lab, opt: choice ? lab : '', value: e.tagName === 'SELECT' ? (e.selectedIndex > 0 ? e.value : '') : (e.value || ''), checked: !!e.checked,
      required: e.required || e.getAttribute('aria-required') === 'true' || /\*\s*$/.test(lab),
      options: e.tagName === 'SELECT' ? [...e.options].map(o => o.text.trim()) : [], accept: e.accept || '' });
  });
  return out;
}
"""

RULES = [
    (r"first\s*name|given name", "first"), (r"last\s*name|surname|family name", "last"),
    (r"full\s*name|^name\b|your name|legal name|^name\s*\*?$", "full"), (r"e-?mail", "email"),
    (r"phone|mobile|contact number", "phone"), (r"linkedin", "linkedin"),
    (r"github|portfolio|website|personal site", "github"),
    (r"notice period|earliest start|start date|when can you (start|join)", "notice"),
    (r"current (ctc|salary|compensation)", "cctc"),
    (r"expected (ctc|salary|compensation)|desired (salary|compensation)|salary expectation", "ectc"),
    (r"years of (relevant |professional )?experience|total experience", "years"),
    (r"\bcity\b|\blocation\b|where are you (based|located)|current address", "city"),
]
EEO = re.compile(r"gender|race|ethnic|veteran|disabilit|hispanic|sexual orientation|pronoun", re.I)
CONSENT = re.compile(r"agree|consent|privacy|terms|acknowledge|certify|confirm that", re.I)
DECLINE = re.compile(r"decline|prefer not|don.t wish|do not wish|not to (say|answer|disclose)", re.I)


def norm(s):
    return re.sub(r"[^a-z0-9 ]", " ", (s or "").lower()).strip()


def profile_values(p):
    parts = (p.get("name") or "").split()
    return {"first": parts[0] if parts else "", "last": " ".join(parts[1:]), "full": p.get("name", ""),
            "email": p.get("email", ""), "phone": p.get("phone", ""), "linkedin": p.get("linkedin", ""),
            "github": p.get("github", ""), "notice": p.get("notice", ""), "cctc": p.get("currentCtc", ""),
            "ectc": p.get("expectedCtc", ""), "years": p.get("yearsExp", ""), "city": p.get("location", "")}


def answer_for(label, answers, p):
    """The kit answer (or profile fact) that best fits a question label."""
    L = norm(label)
    if not L:
        return None
    best, score = None, 0.0
    for a in answers:
        q = norm(a.get("question"))
        s = difflib.SequenceMatcher(None, L, q).ratio()
        if q and (q in L or L in q):
            s = max(s, 0.9)
        if s > score:
            best, score = a.get("answer"), s
    if score >= 0.55:
        return best
    wa = (p.get("workAuth") or "").lower()
    if "sponsor" in L and wa:
        return "No" if ("no sponsorship" in wa or "citizen" in wa or "not require" in wa) else None
    if re.search(r"authori[sz]ed|legally (able|eligible)|right to work", L) and wa:
        return "Yes" if re.search(r"citizen|authori[sz]ed|eligible|resident", wa) else None
    if "relocat" in L and p.get("relocate"):
        return p["relocate"]
    if re.search(r"remote|hybrid|on.?site|work mode", L) and p.get("workMode"):
        return p["workMode"]
    return None


def pick_option(answer, options):
    if not answer:
        return None
    a = norm(answer)
    opts = [o for o in options if norm(o) and not re.match(r"^(select|choose|please select|--)", norm(o))]
    for o in opts:
        if norm(o) in ("yes", "no") and a.split()[:1] == [norm(o)]:
            return o
    best, score = None, 0.0
    for o in opts:
        s = difflib.SequenceMatcher(None, a, norm(o)).ratio()
        if norm(o) and norm(o) in a:
            s = max(s, 0.8)
        if s > score:
            best, score = o, s
    return best if score >= 0.5 else None


# ---------------------------------------------------------------- filling
def fill_form(page, profile, kit, files, cfg):
    fields = page.evaluate(COLLECT_JS)
    vals = profile_values(profile)
    answers = kit.get("answers") or []
    filled, missing, groups_done = [], [], set()
    file_inputs = [f for f in fields if f["type"] == "file"]

    for f in fields:
        loc = page.locator(f'[data-jhq="{f["id"]}"]')
        label = f["label"]
        try:
            if f["type"] == "file":
                key = (label + " " + f["name"] + " " + f["elid"]).lower()
                if "cover" in key:
                    loc.set_input_files(str(files["cover"]))
                    filled.append("Cover letter (PDF)")
                elif re.search(r"resume|cv|curriculum", key) or len(file_inputs) == 1:
                    loc.set_input_files(str(files["resume"]))
                    filled.append("Resume (PDF)")
                elif f["required"]:
                    missing.append(label or "file upload")
                continue

            if f["type"] in ("radio", "checkbox"):
                gkey = f["name"] or label
                if f["type"] == "checkbox" and CONSENT.search(f["opt"] + " " + label):
                    if cfg["tick_consent_boxes"]:
                        loc.check()
                        filled.append("Ticked: " + f["opt"][:60])
                    elif f["required"]:
                        missing.append("Consent box: " + (f["opt"] or label)[:80])
                    continue
                if gkey in groups_done:
                    continue
                group = [g for g in fields if (g["name"] or g["label"]) == gkey and g["type"] == f["type"]]
                opts = [g["opt"] for g in group]
                want = None
                if EEO.search(label):
                    want = next((o for o in opts if DECLINE.search(o)), None)
                else:
                    want = pick_option(answer_for(label, answers, profile), opts)
                if want:
                    g = next(g for g in group if g["opt"] == want)
                    page.locator(f'[data-jhq="{g["id"]}"]').check()
                    filled.append(f"{label[:60]}: {want}")
                    groups_done.add(gkey)
                elif any(g["required"] for g in group) and f["type"] == "radio":
                    missing.append(label[:80])
                    groups_done.add(gkey)
                continue

            if f["value"].strip():
                continue  # already filled (e.g. remembered by the site)

            if f["tag"] == "select":
                if EEO.search(label):
                    want = next((o for o in f["options"] if DECLINE.search(o)), None)
                else:
                    want = pick_option(answer_for(label, answers, profile), f["options"])
                    if not want:
                        for rx, k in RULES:
                            if re.search(rx, label, re.I) and vals.get(k):
                                want = pick_option(vals[k], f["options"])
                                break
                if want:
                    loc.select_option(label=want)
                    filled.append(f"{label[:60]}: {want}")
                elif f["required"]:
                    missing.append(label[:80])
                continue

            value = None
            for rx, k in RULES:
                if re.search(rx, label, re.I) or (k == "email" and f["type"] == "email") or (k == "phone" and f["type"] == "tel"):
                    value = vals.get(k) or None
                    break
            if value is None and re.search(r"cover letter", label, re.I):
                value = kit.get("coverLetter")
            if value is None:
                value = answer_for(label, answers, profile)
            if value:
                loc.fill(str(value))
                filled.append(f"{label[:60]}: {str(value)[:50]}")
            elif f["required"]:
                missing.append(label[:80])
        except Exception as e:  # one awkward field should not stop the run
            if f["required"]:
                missing.append(f"{label[:60]} (could not fill: {type(e).__name__})")
    return filled, missing


VERIFY_JS = r"""
() => {
  const out = [], seen = new Set();
  document.querySelectorAll('[data-jhq]').forEach(e => {
    const req = e.required || e.getAttribute('aria-required') === 'true';
    if (!req) return;
    let empty = false;
    if (e.type === 'radio') { if (seen.has(e.name)) return; seen.add(e.name);
      empty = !document.querySelector('input[type=radio][name="' + CSS.escape(e.name) + '"]:checked'); }
    else if (e.type === 'checkbox') empty = !e.checked;
    else if (e.type === 'file') empty = !(e.files && e.files.length);
    else if (e.tagName === 'SELECT') empty = e.selectedIndex <= 0 && /select|choose|^\s*$|--/i.test(e.options[e.selectedIndex] ? e.options[e.selectedIndex].text : '');
    else empty = !String(e.value || '').trim();
    if (empty) { const l = e.labels && e.labels[0] ? e.labels[0].innerText : (e.getAttribute('aria-label') || e.name || 'field');
      out.push(l.replace(/\s+/g, ' ').trim().slice(0, 80)); }
  });
  return out;
}
"""


def still_empty(page):
    try:
        return page.evaluate(VERIFY_JS)
    except Exception:
        return []


def captcha_visible(page):
    for fr in page.frames:
        u = fr.url or ""
        if "hcaptcha.com" in u or "recaptcha/api2/bframe" in u or "challenges.cloudflare.com" in u:
            try:
                el = fr.frame_element()
                box = el.bounding_box()
                if box and box["width"] > 50 and box["height"] > 50:
                    return True
            except Exception:
                return True
    return False


DONE_RX = re.compile(r"thank you|thanks for applying|application (has been |was )?(received|submitted)|successfully submitted|we.ve received your application", re.I)


def confirmed(page):
    try:
        return bool(DONE_RX.search(page.inner_text("body", timeout=3000))) or re.search(r"confirm|thank|success", page.url, re.I)
    except Exception:
        return False


def click_submit(page):
    for sel in ['button[type=submit]', 'input[type=submit]', 'button:has-text("Submit application")',
                'button:has-text("Submit Application")', 'button:has-text("Submit")', 'button:has-text("Apply")']:
        loc = page.locator(sel)
        for i in range(loc.count()):
            b = loc.nth(i)
            if b.is_visible() and b.is_enabled():
                b.click()
                return True
    return False


def wait_for_confirmation(page, seconds):
    end = time.time() + seconds
    while time.time() < end:
        if confirmed(page):
            return True
        page.wait_for_timeout(1000)
    return False


# ---------------------------------------------------------------- main loop
def ask(prompt, choices):
    while True:
        a = input(prompt).strip().lower()[:1]
        if a in choices:
            return a


def run():
    cfg = load_config()
    print("\nJob Hunt HQ auto-apply  |  mode:", cfg["mode"].upper())
    backup_path = pick_backup()
    data = json.loads(backup_path.read_text(encoding="utf-8"))
    profile, apps = data.get("profile") or {}, data.get("apps") or []
    queue = [a for a in apps if a.get("status") == QUEUE and a.get("kit") and str(a.get("url", "")).startswith("http")]
    if not queue:
        print(f'\nNo jobs are marked "{QUEUE}" with a kit and an application link.')
        print("In Job Hunt HQ open a kit, press 'Add to auto-apply queue', export a new backup and try again.")
        return
    queue = queue[: int(cfg["max_per_run"])]
    print(f"{len(queue)} job(s) to apply for.\n")

    stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M")
    out_dir = HERE / "applications" / stamp
    out_dir.mkdir(parents=True, exist_ok=True)
    log = []

    with sync_playwright() as pw:
        ctx = pw.chromium.launch_persistent_context(str(HERE / cfg["browser_profile"]), headless=bool(__import__("os").environ.get("JHQ_HEADLESS")),
                                                    no_viewport=True, args=["--start-maximized"])
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        for n, app in enumerate(queue, 1):
            name = f"{app.get('company', '?')} - {app.get('title', '?')}"
            print(f"[{n}/{len(queue)}] {name}")
            safe = re.sub(r"[^\w\- ]", "", f"{profile.get('name', 'Candidate')} {app.get('company', '')}").strip().replace(" ", "_")
            files = {"resume": out_dir / f"{safe}_Resume.pdf", "cover": out_dir / f"{safe}_Cover_Letter.pdf"}
            write_pdf(resume_paras(app["kit"]["resume"]), files["resume"])
            write_pdf(letter_paras(app["kit"].get("coverLetter", ""), profile), files["cover"])

            plat = platform_of(app["url"])
            result, note = "Needs attention", ""
            try:
                page.goto(form_url(app["url"], plat), wait_until="domcontentloaded", timeout=45000)
                page.wait_for_timeout(2500)
                if plat in ("lever", "smartrecruiters", "other") and not page.locator("input[type=file], input[type=email]").count():
                    apply_btn = page.locator('a:has-text("Apply"), button:has-text("Apply")').first
                    if apply_btn.count():
                        apply_btn.click()
                        page.wait_for_timeout(2500)
                filled, missing = fill_form(page, profile, app["kit"], files, cfg)
                for m in still_empty(page):
                    if not any(m[:30].lower() in x.lower() for x in missing):
                        missing.append(m)
                needs_input = any("NEEDS INPUT" in str(a.get("answer", "")) for a in app["kit"].get("answers") or [])
                print(f"   filled {len(filled)} field(s)" + (f", {len(missing)} still empty" if missing else ""))
                for m in missing:
                    print("   - needs you:", m)

                can_auto = cfg["mode"] == "auto" and plat != "other" and not missing and not needs_input
                if can_auto:
                    if captcha_visible(page):
                        print("   CAPTCHA showing. Solve it in the browser window; waiting...")
                    if click_submit(page) and wait_for_confirmation(page, 20 + 60 * cfg["captcha_wait_minutes"] * captcha_visible(page)):
                        result, note = "Applied", f"Submitted automatically ({plat})"
                    else:
                        note = "Pressed submit but saw no confirmation; check the form."
                        print("   " + note)
                        a = ask("   [M] I finished it myself  [K] skip  > ", "mk")
                        result = "Applied" if a == "m" else "Needs attention"
                else:
                    why = ("review mode" if cfg["mode"] != "auto" else
                           "site not supported for auto-submit" if plat == "other" else
                           "some answers need your input")
                    print(f"   Check the form in the browser ({why}).")
                    a = ask("   [S] submit now  [M] I submitted it myself  [K] skip  [Q] quit  > ", "smkq")
                    if a == "q":
                        break
                    if a == "s":
                        if click_submit(page) and wait_for_confirmation(page, 30):
                            result, note = "Applied", "Submitted after review"
                        else:
                            a = ask("   No confirmation seen. [M] it went through  [K] mark for attention  > ", "mk")
                            result = "Applied" if a == "m" else "Needs attention"
                    elif a == "m":
                        result, note = "Applied", "Submitted by you"
                    else:
                        note = "Skipped"
                if missing:
                    note = (note + " | " if note else "") + "Empty: " + "; ".join(missing)[:300]
            except Exception as e:
                note = f"Error: {type(e).__name__}: {str(e)[:200]}"
                print("   " + note)
            try:
                page.screenshot(path=str(out_dir / f"{safe}.png"), full_page=True)
            except Exception:
                pass
            app["status"] = result
            app["updated"] = int(time.time() * 1000)
            app["autoApply"] = {"at": datetime.datetime.now().isoformat(timespec="minutes"), "result": result, "note": note}
            log.append((name, result, note))
            print("   ->", result)
            if n < len(queue):
                time.sleep(random.uniform(*cfg["delay_seconds"]))
        ctx.close()

    out = backup_path.with_name(backup_path.stem.split("-updated")[0] + f"-updated-{stamp}.json")
    out.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
    print("\nDone.")
    for name, result, note in log:
        print(f"  {result:16} {name}")
    print(f"\nResumes, cover letters and screenshots: {out_dir}")
    print(f"Import this file in Job Hunt HQ (Settings -> Import backup) to update your tracker:\n  {out}")


if __name__ == "__main__":
    try:
        run()
    except KeyboardInterrupt:
        print("\nStopped.")
