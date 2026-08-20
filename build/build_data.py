#!/usr/bin/env python3
"""
Join the PDF inventory CSV with the WordPress WXR exports to produce data.json:
the page-centric and PDF-centric views the review site needs.

  input : inventory csv                 (page id, admin edit url, pdf urls)
          media csv                     (WordPress media library export — optional)
          ../WordPress-Pages-and-Posts/*.xml  (page id -> title, public url)
  output: data.json                     (plaintext; encrypted separately, never committed)

Usage: build_data.py [inventory.csv] [media.csv]
"""
import csv, json, os, re, sys, xml.etree.ElementTree as ET
from collections import OrderedDict

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
WXR  = os.path.join(ROOT, "WordPress-Pages-and-Posts")
NS   = {"wp": "http://wordpress.org/export/1.2/"}


def load_wordpress():
    """post_id -> {title, link, type, status, date}"""
    out = {}
    for name in sorted(os.listdir(WXR)):
        if not name.endswith(".xml"):
            continue
        channel = ET.parse(os.path.join(WXR, name)).getroot().find("channel")
        for item in channel.findall("item"):
            pid = item.findtext("wp:post_id", namespaces=NS)
            if not pid:
                continue
            out[pid.strip()] = {
                "title":  (item.findtext("title") or "").strip(),
                "link":   (item.findtext("link") or "").strip(),
                "type":   (item.findtext("wp:post_type", namespaces=NS) or "").strip(),
                "status": (item.findtext("wp:status", namespaces=NS) or "").strip(),
                "date":   (item.findtext("wp:post_date", namespaces=NS) or "").strip()[:10],
            }
    return out


def pdf_label(url):
    """Human-readable name from the file part of a PDF URL."""
    stem = re.sub(r"\.pdf$", "", url.rsplit("/", 1)[-1], flags=re.I)
    stem = re.sub(r"[-_]+", " ", stem)
    stem = re.sub(r"\s+", " ", stem).strip()
    return stem or url


def find_csv(arg_index, *needles):
    if len(sys.argv) > arg_index:
        return sys.argv[arg_index]
    for d in (ROOT, os.path.expanduser("~/Downloads")):
        if not os.path.isdir(d):
            continue
        for f in sorted(os.listdir(d)):
            low = f.lower()
            if low.endswith(".csv") and any(n in low for n in needles):
                return os.path.join(d, f)
    return None


def load_media(path, linked_urls):
    """WordPress media-library export -> the PDFs in it that nothing links to.

    The export also lists .docx/.xls/.xlsx; this review is about PDFs, so those
    are counted and dropped. Off-site linked PDFs are legitimately absent from
    the library — they are not orphans.
    """
    if not path:
        return [], {}
    rows = list(csv.DictReader(open(path, newline="", encoding="utf-8-sig")))
    pdfs = [r for r in rows if (r.get("URL") or "").lower().endswith(".pdf")]
    unlinked = [{
        "url":   r["URL"].strip(),
        "label": (r.get("Title") or "").strip() or pdf_label(r["URL"]),
        "file":  r["URL"].rsplit("/", 1)[-1],
        "size":  (r.get("File Size") or "").strip(),
        "mediaId": (r.get("ID") or "").strip(),
    } for r in pdfs if r["URL"].strip() not in linked_urls]
    unlinked.sort(key=lambda d: d["label"].lower())
    return unlinked, {
        "mediaRows": len(rows),
        "mediaPdfs": len(pdfs),
        "mediaOther": len(rows) - len(pdfs),
    }


def main():
    csv_path = find_csv(1, "claude output", "linked_pdf", "pdf")
    if not csv_path:
        sys.exit("No inventory CSV found — pass the path as the first argument.")
    media_path = find_csv(2, "export-media", "media")
    wp = load_wordpress()

    pages, missing = OrderedDict(), []
    with open(csv_path, newline="", encoding="utf-8-sig") as fh:
        for row in csv.DictReader(fh):
            pid = (row.get("ID") or "").strip()
            if not pid.isdigit():
                continue
            # Column 4 holds the full comma-separated list; the numbered columns
            # that follow are the same data split out, so read only column 4.
            raw = row.get("All PDF URLs referenced in linked_pdf (comma Seperated)") or ""
            urls, seen = [], set()
            for u in (p.strip() for p in raw.split(",")):
                if u.lower().startswith("http") and u not in seen:
                    seen.add(u)
                    urls.append(u)

            meta = wp.get(pid)
            if not meta:
                missing.append(pid)
            pages[pid] = {
                "id":     int(pid),
                "title":  (meta or {}).get("title") or f"(untitled — post {pid})",
                "url":    (meta or {}).get("link") or "",
                "type":   (meta or {}).get("type") or "unknown",
                "status": (meta or {}).get("status") or "unknown",
                "date":   (meta or {}).get("date") or "",
                "admin":  (row.get("Admin Edit Page") or "").strip(),
                "pdfs":   urls,
                "matched": bool(meta),
            }

    # invert: pdf url -> page ids
    pdfs = {}
    for p in pages.values():
        for u in p["pdfs"]:
            pdfs.setdefault(u, []).append(p["id"])

    pdf_list = [{
        "url":      u,
        "label":    pdf_label(u),
        "file":     u.rsplit("/", 1)[-1],
        "external": "lccaa.net" not in u.split("/")[2],
        "pages":    sorted(ids),
    } for u, ids in pdfs.items()]
    pdf_list.sort(key=lambda d: d["label"].lower())

    page_list = sorted(pages.values(), key=lambda d: d["title"].lower())
    unlinked, media_stats = load_media(media_path, set(pdfs))

    data = {
        "generated": None,          # stamped by the encrypt step
        "site":      "https://www.lccaa.net",
        "pages":     page_list,
        "pdfs":      pdf_list,
        "unlinked":  unlinked,
        "stats": {
            "pages":       len(page_list),
            "pdfs":        len(pdf_list),
            "links":       sum(len(p["pdfs"]) for p in page_list),
            "shared":      sum(1 for d in pdf_list if len(d["pages"]) > 1),
            "external":    sum(1 for d in pdf_list if d["external"]),
            "unmatched":   len(missing),
            "unlinked":    len(unlinked),
            **media_stats,
        },
    }

    with open(os.path.join(HERE, "data.json"), "w", encoding="utf-8") as fh:
        json.dump(data, fh, indent=2, ensure_ascii=False)

    s = data["stats"]
    print(f"csv          : {csv_path}")
    print(f"wordpress    : {len(wp)} posts/pages indexed")
    print(f"pages        : {s['pages']}")
    print(f"unique pdfs  : {s['pdfs']}  ({s['shared']} on more than one page, {s['external']} off-site)")
    print(f"page->pdf    : {s['links']} links")
    if media_path:
        print(f"media export : {media_path}")
        print(f"               {s['mediaPdfs']} PDFs in the library "
              f"({s['mediaOther']} non-PDF rows ignored)")
        print(f"unlinked     : {s['unlinked']} library PDFs no page links to")
    else:
        print("media export : none found — 'show unlinked' will be empty")
    if missing:
        print(f"NO WP MATCH  : {', '.join(missing)}")


if __name__ == "__main__":
    main()
