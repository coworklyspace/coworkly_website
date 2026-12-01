"""Small helpers for building post dicts."""


def paras(*items):
    out = []
    for item in items:
        if item.startswith("<"):
            out.append(item)
        else:
            out.append("<p>" + item + "</p>")
    return "\n".join(out)


def sec(id_, heading, *items):
    return {"id": id_, "heading": heading, "html": paras(*items)}


def faq(q, a):
    return {"q": q, "a": a}


def post(slug, title, seo_title, description, category, date, image, image_alt,
         keyword, intro, sections, faqs, related, reading_time=5):
    return {
        "slug": slug,
        "title": title,
        "seo_title": seo_title,
        "description": description,
        "category": category,
        "date": date,
        "updated": date,
        "readingTime": reading_time,
        "image": image,
        "imageAlt": image_alt,
        "keyword": keyword,
        "intro": paras(*intro),
        "sections": sections,
        "faqs": faqs,
        "related_slugs": related,
    }


SP = "/assets/spaces/"
HE = "/assets/hero/"
