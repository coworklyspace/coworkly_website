# Coworkly Blog

Static SEO blog for [coworkly.space](https://www.coworkly.space). Listing at `/blog/`, posts at `/blog/<slug>.html`.

## Add a new post (3 steps)

1. Add a post dict to the right module in `scripts/` (`posts_a_c.py`, `posts_d_f.py`, or `posts_g_i.py`) with `slug`, `title`, `seo_title`, `description`, `category`, `date`, `updated`, `image`, `imageAlt`, `readingTime`, `keyword`, `intro`, `sections`, `faqs`, `related_slugs`.
2. From the repo root run: `python3 scripts/generate_blog.py`
3. Spot-check the new `/blog/<slug>.html` page, then commit the generated HTML plus `posts.json`, `feed.xml`, and `sitemap.xml`.

Categories: `Coworking Guides`, `Freelancers`, `Startups`, `Students`, `Community`, `Rourkela`, `Productivity`.

## What the generator updates

- `blog/<slug>.html` for every post
- `blog/index.html`, `blog/posts.json`, `blog/feed.xml`
- Root `sitemap.xml` (includes all blog URLs)

## Checklist for the owner

- [ ] Author photo (optional; currently uses brand mark)
- [ ] Confirm cabin and meeting-room rates (only seat ₹6,000/mo and day pass ₹300 are published)
- [ ] Confirm whether GST is included in prices
- [ ] Dedicated WebP blog images under 150 KB (posts currently reuse space/hero photos)
- [ ] Written permission before any named member story or quote
- [ ] Human edit pass on AI-assisted drafts before promoting a post
- [ ] Cluster J (cafe / games / reading) only after those services and licences are live

## Analytics

GTM events from `js/blog.js`:

- `blog_cta_click` on Book a Tour and WhatsApp CTAs
- `blog_read` at 75% scroll depth
