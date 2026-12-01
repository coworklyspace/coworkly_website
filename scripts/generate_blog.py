#!/usr/bin/env python3
"""Generate blog HTML pages, posts.json, feed.xml and sitemap entries from post modules."""

from __future__ import annotations

import html
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[1]
BLOG = ROOT / "blog"
SCRIPTS = Path(__file__).resolve().parent

sys.path.insert(0, str(SCRIPTS))

from posts_a_c import POSTS as POSTS_AC  # noqa: E402
from posts_d_f import POSTS as POSTS_DF  # noqa: E402
from posts_g_i import POSTS as POSTS_GI  # noqa: E402

SITE = "https://www.coworkly.space"
PHONE_WA = "919861325389"
AUTHOR = {
    "name": "Coworkly Team",
    "role": "Editors · Rourkela",
    "bio": "We write about coworking, remote work and small-business life in Rourkela so freelancers, students and founders can make clearer choices.",
    "image": "/assets/brand/logo-new.png",
}

STATIC_URLS = [
    f"{SITE}/",
    f"{SITE}/spaces.html",
    f"{SITE}/amenities.html",
    f"{SITE}/community.html",
    f"{SITE}/visit.html",
    f"{SITE}/careers.html",
    f"{SITE}/terms.html",
    f"{SITE}/blog/",
]


def strip_tags(text: str) -> str:
    return re.sub(r"<[^>]+>", " ", text or "")


def word_count(post: dict) -> int:
    parts = [post.get("intro", "")]
    for section in post.get("sections", []):
        parts.append(section.get("heading", ""))
        parts.append(section.get("html", ""))
    for faq in post.get("faqs", []):
        parts.append(faq.get("q", ""))
        parts.append(faq.get("a", ""))
    return len(re.findall(r"\b\w+\b", strip_tags(" ".join(parts))))


def normalize(post: dict) -> dict:
    p = dict(post)
    p.setdefault("updated", p.get("date"))
    rt = str(p.get("readingTime") or "")
    if not rt:
        mins = max(4, round(word_count(p) / 200))
        p["readingTime"] = f"{mins} min"
    else:
        m = re.search(r"(\d+)", rt)
        p["readingTime"] = f"{m.group(1)} min" if m else rt
    if not str(p.get("image", "")).startswith("/"):
        p["image"] = "/" + p["image"].lstrip("/")
    return p


def cta_block(position: str) -> str:
    wa = quote("Hi Coworkly! I read your blog and would like to know more about the space.")
    return f"""
<aside class="blog-cta" aria-label="Book a tour">
  <p>Want to see desks, cabins and meeting rooms in person? Walk the floor on Station Road before you decide.</p>
  <div class="blog-cta__actions">
    <a class="btn btn--flame" href="/visit.html" data-blog-cta="book_tour_{position}">Book a Tour
      <span class="btn__arrow" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
    </a>
    <a class="btn btn--ghost" href="https://wa.me/{PHONE_WA}?text={wa}" data-blog-cta="whatsapp_{position}" rel="noopener">WhatsApp</a>
  </div>
</aside>
"""


def render_toc(sections: list) -> str:
    if len(sections) < 3:
        return ""
    items = "\n".join(
        f'<li><a href="#{html.escape(s["id"])}">{html.escape(s["heading"])}</a></li>'
        for s in sections
    )
    return f"""
<nav class="blog-toc" aria-label="Table of contents">
  <h2>On this page</h2>
  <ol>{items}</ol>
</nav>
"""


def render_faqs(faqs: list) -> str:
    if not faqs:
        return ""
    blocks = []
    for faq in faqs:
        blocks.append(
            f"<details><summary>{html.escape(faq['q'])}</summary><p>{faq['a']}</p></details>"
        )
    return f'<section class="blog-faq" aria-label="Frequently asked questions"><h2>FAQ</h2>{"".join(blocks)}</section>'


def faq_schema(faqs: list) -> dict | None:
    if not faqs:
        return None
    return {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": [
            {
                "@type": "Question",
                "name": f["q"],
                "acceptedAnswer": {"@type": "Answer", "text": strip_tags(f["a"]).strip()},
            }
            for f in faqs
        ],
    }


def related_cards(post: dict, by_slug: dict) -> str:
    slugs = list(post.get("related_slugs") or [])
    same = [
        p
        for p in by_slug.values()
        if p["category"] == post["category"] and p["slug"] != post["slug"]
    ]
    for p in same:
        if p["slug"] not in slugs:
            slugs.append(p["slug"])
        if len(slugs) >= 3:
            break
    cards = []
    for slug in slugs[:3]:
        rel = by_slug.get(slug)
        if not rel:
            continue
        cards.append(
            f"""
            <article class="blog-card">
              <a class="blog-card__media" href="/blog/{html.escape(rel['slug'])}.html" tabindex="-1" aria-hidden="true">
                <img loading="lazy" decoding="async" width="640" height="400" src="{html.escape(rel['image'])}" alt="{html.escape(rel.get('imageAlt') or rel['title'])}">
              </a>
              <div class="blog-card__body">
                <span class="blog-card__tag">{html.escape(rel['category'])}</span>
                <h3 class="blog-card__title"><a href="/blog/{html.escape(rel['slug'])}.html">{html.escape(rel['title'])}</a></h3>
              </div>
            </article>
            """
        )
    if not cards:
        return ""
    return f'<section class="blog-related"><h2>Related posts</h2><div class="blog-related__grid">{"".join(cards)}</div></section>'


def pager(prev_p: dict | None, next_p: dict | None) -> str:
    left = (
        f'<a href="/blog/{html.escape(prev_p["slug"])}.html"><span>Previous</span>{html.escape(prev_p["title"])}</a>'
        if prev_p
        else "<span></span>"
    )
    right = (
        f'<a href="/blog/{html.escape(next_p["slug"])}.html" style="text-align:right"><span>Next</span>{html.escape(next_p["title"])}</a>'
        if next_p
        else "<span></span>"
    )
    return f'<nav class="blog-pager" aria-label="Post navigation">{left}{right}</nav>'


def render_post(post: dict, by_slug: dict, prev_p: dict | None, next_p: dict | None) -> str:
    sections_html = []
    for section in post.get("sections", []):
        sections_html.append(
            f'<section id="{html.escape(section["id"])}"><h2>{html.escape(section["heading"])}</h2>{section["html"]}</section>'
        )

    wc = word_count(post)
    show_toc = wc >= 800
    toc = render_toc(post.get("sections", [])) if show_toc else ""
    layout_open = '<div class="blog-layout">' if show_toc else ""
    layout_close = "</div>" if show_toc else ""
    content_wrap_open = '<div class="blog-content">' if show_toc else '<div class="blog-content" style="max-width:720px">'
    aside = f"<aside>{toc}</aside>" if show_toc else ""

    blog_posting = {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        "headline": post["title"],
        "description": post["description"],
        "image": [f"{SITE}{post['image']}"],
        "datePublished": post["date"],
        "dateModified": post.get("updated") or post["date"],
        "author": {"@type": "Organization", "name": AUTHOR["name"]},
        "publisher": {
            "@type": "Organization",
            "name": "Coworkly",
            "logo": {"@type": "ImageObject", "url": f"{SITE}/assets/brand/logo-wordmark.png"},
        },
        "mainEntityOfPage": f"{SITE}/blog/{post['slug']}.html",
        "keywords": post.get("keyword", ""),
    }
    breadcrumbs = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": f"{SITE}/"},
            {"@type": "ListItem", "position": 2, "name": "Blog", "item": f"{SITE}/blog/"},
            {
                "@type": "ListItem",
                "position": 3,
                "name": post["category"],
                "item": f"{SITE}/blog/?category={html.escape(post['category'])}",
            },
            {"@type": "ListItem", "position": 4, "name": post["title"], "item": f"{SITE}/blog/{post['slug']}.html"},
        ],
    }
    schemas = [blog_posting, breadcrumbs]
    faq = faq_schema(post.get("faqs") or [])
    if faq:
        schemas.append(faq)

    schema_tags = "\n".join(
        f'<script type="application/ld+json">\n{json.dumps(s, ensure_ascii=False, indent=2)}\n</script>'
        for s in schemas
    )

    conclusion = post.get("conclusion") or (
        f"<p>If this helped you plan your next step, take a quiet walk through "
        f"<a href=\"/spaces.html\">Coworkly’s named rooms</a> and "
        f"<a href=\"/visit.html\">book a tour</a> when you are ready.</p>"
    )

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{html.escape(post['seo_title'])}</title>
  <meta name="description" content="{html.escape(post['description'])}">
  <link rel="icon" type="image/png" href="/assets/brand/favicon.png">
  <link rel="canonical" href="{SITE}/blog/{html.escape(post['slug'])}.html">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="Coworkly">
  <meta property="og:title" content="{html.escape(post['seo_title'])}">
  <meta property="og:description" content="{html.escape(post['description'])}">
  <meta property="og:url" content="{SITE}/blog/{html.escape(post['slug'])}.html">
  <meta property="og:image" content="{SITE}{html.escape(post['image'])}">
  <meta property="og:locale" content="en_IN">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="{html.escape(post['seo_title'])}">
  <meta name="twitter:description" content="{html.escape(post['description'])}">
  <meta name="twitter:image" content="{SITE}{html.escape(post['image'])}">
  <link rel="alternate" type="application/rss+xml" title="Coworkly Blog" href="{SITE}/blog/feed.xml">
  {schema_tags}
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){{dataLayer.push(arguments);}}
    gtag('js', new Date());
  </script>
  <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-NFXW36PJ"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@1&family=Inter+Tight:wght@400;500;600;700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/css/tokens.css">
  <link rel="stylesheet" href="/css/base.css">
  <link rel="stylesheet" href="/css/layout.css">
  <link rel="stylesheet" href="/css/components.css">
  <link rel="stylesheet" href="/css/blog.css">
</head>
<body data-page="blog" data-slug="{html.escape(post['slug'])}">
<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-NFXW36PJ" height="0" width="0" style="display:none;visibility:hidden" title="Google Tag Manager"></iframe></noscript>
  <a class="skip-link" href="#main">Skip to content</a>
  <div data-include="/partials/nav.html"></div>
  <main id="main" class="section blog-post" data-blog-post>
    <div class="wrap">
      <nav class="blog-breadcrumbs" aria-label="Breadcrumb">
        <a href="/">Home</a><span aria-hidden="true">/</span>
        <a href="/blog/">Blog</a><span aria-hidden="true">/</span>
        <a href="/blog/?category={html.escape(post['category'])}">{html.escape(post['category'])}</a><span aria-hidden="true">/</span>
        <span aria-current="page">{html.escape(post['title'])}</span>
      </nav>
      <header class="blog-post__header">
        <p class="kicker">{html.escape(post['category'])}</p>
        <h1>{html.escape(post['title'])}</h1>
        <p class="blog-post__meta">
          <time datetime="{html.escape(post['date'])}">Published {html.escape(post['date'])}</time>
          <span>Updated {html.escape(post.get('updated') or post['date'])}</span>
          <span>{html.escape(post['readingTime'])} read</span>
        </p>
      </header>
      <figure class="blog-post__hero">
        <img width="1200" height="675" decoding="async" src="{html.escape(post['image'])}" alt="{html.escape(post.get('imageAlt') or post['title'])}">
      </figure>
      {layout_open}
      {content_wrap_open}
        {post.get('intro', '')}
        {cta_block('intro')}
        {''.join(sections_html)}
        {conclusion}
        {cta_block('end')}
        {render_faqs(post.get('faqs') or [])}
        <div class="blog-share" aria-label="Share this post">
          <a data-share-whatsapp target="_blank" rel="noopener">WhatsApp</a>
          <a data-share-linkedin target="_blank" rel="noopener">LinkedIn</a>
          <button type="button" data-share-copy>Copy link</button>
        </div>
        <aside class="blog-author" aria-label="Author">
          <img src="{AUTHOR['image']}" width="64" height="64" alt="">
          <div>
            <h2>{html.escape(AUTHOR['name'])}</h2>
            <p class="role">{html.escape(AUTHOR['role'])}</p>
            <p>{html.escape(AUTHOR['bio'])}</p>
          </div>
        </aside>
        {related_cards(post, by_slug)}
        {pager(prev_p, next_p)}
      </div>
      {aside}
      {layout_close}
    </div>
  </main>
  <div data-include="/partials/footer.html"></div>
  <script type="module" src="/js/main.min.js"></script>
</body>
</html>
"""


def render_index() -> str:
    blog_schema = {
        "@context": "https://schema.org",
        "@type": "Blog",
        "name": "Coworkly Blog",
        "description": "Guides on coworking, freelancing, startups and work life in Rourkela, Odisha.",
        "url": f"{SITE}/blog/",
        "publisher": {"@type": "Organization", "name": "Coworkly", "url": SITE},
    }
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Coworkly Blog | Coworking in Rourkela</title>
  <meta name="description" content="Practical guides on coworking, freelancing, startups and focus from Coworkly, a coworking space in Rourkela, Odisha.">
  <link rel="icon" type="image/png" href="/assets/brand/favicon.png">
  <link rel="canonical" href="{SITE}/blog/">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Coworkly">
  <meta property="og:title" content="Coworkly Blog | Coworking in Rourkela">
  <meta property="og:description" content="Practical guides on coworking, freelancing, startups and focus from Coworkly in Rourkela.">
  <meta property="og:url" content="{SITE}/blog/">
  <meta property="og:image" content="{SITE}/assets/brand/og-cover.jpg">
  <meta property="og:locale" content="en_IN">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="Coworkly Blog | Coworking in Rourkela">
  <meta name="twitter:description" content="Practical guides on coworking, freelancing, startups and focus from Coworkly in Rourkela.">
  <meta name="twitter:image" content="{SITE}/assets/brand/og-cover.jpg">
  <link rel="alternate" type="application/rss+xml" title="Coworkly Blog" href="{SITE}/blog/feed.xml">
  <script type="application/ld+json">
{json.dumps(blog_schema, ensure_ascii=False, indent=2)}
  </script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){{dataLayer.push(arguments);}}
    gtag('js', new Date());
  </script>
  <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-NFXW36PJ"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@1&family=Inter+Tight:wght@400;500;600;700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/css/tokens.css">
  <link rel="stylesheet" href="/css/base.css">
  <link rel="stylesheet" href="/css/layout.css">
  <link rel="stylesheet" href="/css/components.css">
  <link rel="stylesheet" href="/css/blog.css">
</head>
<body data-page="blog">
<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-NFXW36PJ" height="0" width="0" style="display:none;visibility:hidden" title="Google Tag Manager"></iframe></noscript>
  <a class="skip-link" href="#main">Skip to content</a>
  <div data-include="/partials/nav.html"></div>
  <header class="blog-hero">
    <div class="wrap">
      <p class="kicker">Coworkly Blog</p>
      <h1>Coworkly Blog: Coworking, Work and Startups in Rourkela</h1>
      <p class="lede">Practical writing for freelancers, students and founders who need a reliable desk, clearer routines and local answers — from a coworking space in Rourkela on Station Road.</p>
      <div class="blog-filters" data-blog-filters role="toolbar" aria-label="Filter by category">
        <button type="button" class="blog-filter" data-filter="All" aria-pressed="true">All</button>
        <button type="button" class="blog-filter" data-filter="Coworking Guides" aria-pressed="false">Coworking Guides</button>
        <button type="button" class="blog-filter" data-filter="Freelancers" aria-pressed="false">Freelancers</button>
        <button type="button" class="blog-filter" data-filter="Startups" aria-pressed="false">Startups</button>
        <button type="button" class="blog-filter" data-filter="Students" aria-pressed="false">Students</button>
        <button type="button" class="blog-filter" data-filter="Community" aria-pressed="false">Community</button>
        <button type="button" class="blog-filter" data-filter="Rourkela" aria-pressed="false">Rourkela</button>
        <button type="button" class="blog-filter" data-filter="Productivity" aria-pressed="false">Productivity</button>
      </div>
    </div>
  </header>
  <main id="main" class="section" style="padding-top:48px">
    <div class="wrap">
      <div class="blog-grid" data-blog-grid></div>
      <div class="blog-load-more">
        <button type="button" class="btn btn--ghost" data-blog-more>Load more</button>
      </div>
    </div>
  </main>
  <div data-include="/partials/footer.html"></div>
  <script type="module" src="/js/main.min.js"></script>
</body>
</html>
"""


def render_template_reference() -> str:
    return """<!-- Blog post template reference.
  1. Copy an existing post HTML or run: python3 scripts/generate_blog.py
  2. Add a post dict to scripts/posts_*.py (or posts.json after generate)
  3. Re-run the generator to refresh HTML, posts.json, feed.xml and sitemap.xml
-->
"""


def write_feed(posts: list[dict]) -> None:
    items = []
    for post in posts[:30]:
        items.append(
            f"""
    <item>
      <title>{html.escape(post['title'])}</title>
      <link>{SITE}/blog/{html.escape(post['slug'])}.html</link>
      <guid>{SITE}/blog/{html.escape(post['slug'])}.html</guid>
      <pubDate>{datetime.fromisoformat(post['date']).strftime('%a, %d %b %Y 09:00:00 +0530')}</pubDate>
      <description>{html.escape(post['description'])}</description>
      <category>{html.escape(post['category'])}</category>
    </item>"""
        )
    feed = f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Coworkly Blog</title>
    <link>{SITE}/blog/</link>
    <description>Coworking, freelancing, startups and work life in Rourkela.</description>
    <language>en-in</language>
    <lastBuildDate>{datetime.now(timezone.utc).strftime('%a, %d %b %Y %H:%M:%S +0000')}</lastBuildDate>
    {''.join(items)}
  </channel>
</rss>
"""
    (BLOG / "feed.xml").write_text(feed, encoding="utf-8")


def write_sitemap(posts: list[dict]) -> None:
    urls = STATIC_URLS + [f"{SITE}/blog/{p['slug']}.html" for p in posts]
    body = "\n".join(f"  <url><loc>{u}</loc></url>" for u in urls)
    (ROOT / "sitemap.xml").write_text(
        f'<?xml version="1.0" encoding="UTF-8"?>\n'
        f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{body}\n</urlset>\n',
        encoding="utf-8",
    )


def main() -> None:
    BLOG.mkdir(parents=True, exist_ok=True)
    posts = [normalize(p) for p in (POSTS_AC + POSTS_DF + POSTS_GI)]
    # Dedupe by slug, keep first
    seen = set()
    unique = []
    for p in posts:
        if p["slug"] in seen:
            continue
        seen.add(p["slug"])
        unique.append(p)
    posts = sorted(unique, key=lambda p: p["date"], reverse=True)
    by_slug = {p["slug"]: p for p in posts}

    meta = []
    for i, post in enumerate(posts):
        prev_p = posts[i + 1] if i + 1 < len(posts) else None
        next_p = posts[i - 1] if i > 0 else None
        html_out = render_post(post, by_slug, prev_p, next_p)
        (BLOG / f"{post['slug']}.html").write_text(html_out, encoding="utf-8")
        meta.append(
            {
                "slug": post["slug"],
                "title": post["title"],
                "description": post["description"],
                "category": post["category"],
                "date": post["date"],
                "updated": post.get("updated") or post["date"],
                "image": post["image"],
                "imageAlt": post.get("imageAlt") or post["title"],
                "readingTime": post["readingTime"],
            }
        )

    (BLOG / "posts.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (BLOG / "index.html").write_text(render_index(), encoding="utf-8")
    (BLOG / "_template.html").write_text(render_template_reference(), encoding="utf-8")
    write_feed(posts)
    write_sitemap(posts)

    counts = [word_count(p) for p in posts]
    print(f"Generated {len(posts)} posts")
    print(f"Word count min/avg/max: {min(counts)}/{round(sum(counts)/len(counts))}/{max(counts)}")
    thin = [p["slug"] for p, c in zip(posts, counts) if c < 700]
    if thin:
        print(f"Thin posts (<700 words): {len(thin)}")
        print(", ".join(thin[:20]))


if __name__ == "__main__":
    main()
