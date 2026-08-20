# LCCAA PDF Accessibility Review — Phase 1

A password-protected, static review site listing every page on lccaa.net that links
to a PDF, and every PDF, cross-referenced both directions. Built for the client to
decide which forms are still useful before remediation work begins.

**33 pages · 90 linked PDFs · 95 links · 66 unlinked PDFs**

## What it does

- **By page** — pick a page, see every PDF it links, plus a link to the live page and
  to its WordPress edit screen.
- **By PDF** — pick a PDF, see every page that links it, each with live and admin
  links. Cross-links move between the two views.
- **Show unlinked PDFs** — a toggle in the By-PDF view that folds in the 66 PDFs
  sitting in the WordPress media library that no page links to. They are marked
  *unlinked* and show file size and media ID.
- Filter box over either list; deep links (`#page/2554`, `#pdf/<url>`) are shareable
  with anyone who has the password.

## Layout

```
pdf-review/          the deployable site — this is what GitHub Pages serves
  index.html
  assets/            styles.css, app.js, tokens.css (from ../style-guide)
  images/
  data.enc.json      encrypted inventory
build/
  build_data.py      CSV + WordPress exports -> data.json
  encrypt.js         data.json -> pdf-review/data.enc.json
  build.sh           runs both
style-guide/         LCCAA visual language the site is built on
```

## Rebuilding after the inventory changes

```bash
cd build
./build.sh                                    # auto-finds both CSVs in ~/Downloads
./build.sh inventory.csv media.csv            # or pass them explicitly
```

Two inputs: the **inventory CSV** (page ID, admin edit URL, linked PDF URLs) and the
**media-library export** (every file in WordPress uploads). The second is what makes
the unlinked list possible; without it the toggle is simply empty.

It will prompt for the password. Then commit `pdf-review/` and push.

Requires Python 3 and Node (any recent version — both use only the standard library).

`build/data.json` is the plaintext inventory and is gitignored. So are the WordPress
XML exports, which contain full site content and staff email addresses — they are
build-time inputs only and must not reach GitHub.

## Deploying

`.github/workflows/pages.yml` publishes `pdf-review/` to GitHub Pages on every push
to `main`. In the repo, set **Settings → Pages → Source: GitHub Actions**.

## How the password works

The inventory is encrypted with **AES-256-GCM**, using a key derived from the review
password with PBKDF2-SHA256 (250,000 iterations). The password is not stored anywhere
and is never compared against a saved value — it derives the decryption key, so a
wrong password simply fails to decrypt.

This matters: a JavaScript `if (password === "…")` gate is decoration, because anyone
can read the source or open the data file directly. Here, `data.enc.json` is
ciphertext. Without the password there is nothing to read.

What that does **not** cover:

- **The PDFs themselves are already public.** Every file lives at a public
  `lccaa.net/wp-content/uploads/…` URL and is reachable by anyone who knows the
  address, whether or not they can see this site. This site protects the *inventory*
  — the consolidated map of what exists and where — not the documents. Several pages
  in the list are staff-only sections; if the underlying files genuinely need to be
  private, that has to be fixed on the WordPress side.
- **Anyone with the password can share the data.** It is one shared secret for a
  review group, not per-person access.
- The password is held in `sessionStorage` while the tab is open so refreshes and
  deep links work. "Lock" clears it, as does closing the tab.

If the review needs to be tighter than that, host it behind real authentication
rather than hardening this gate.

## Notes on the data

- All 33 page IDs in the CSV matched a page or post in the WordPress export, so every
  row has a real title and public URL.
- Two PDFs are linked from more than one page — `Head-Start-Income-Sources.pdf`
  appears on five. Remediating those files fixes several pages at once.
- Three linked PDFs are hosted off-site (two on occrra.org, one on
  content.app-us1.com). LCCAA cannot remediate those directly; they can only be
  replaced, re-pointed, or removed. They are flagged in the interface.
- The media library holds **153 PDFs**; 87 of them are linked from a page, leaving
  **66 orphans**. Those are candidates for deletion rather than remediation — but they
  are still publicly reachable by URL, so confirm nothing off-site points at them
  before removing.
- The media export also contains 33 non-PDF files (.docx, .xls, .xlsx). They are
  counted and dropped — this review covers PDFs only. Worth noting separately, since
  Word and Excel documents on a public site carry their own accessibility obligations.
