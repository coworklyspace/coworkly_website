"""Blog posts for clusters D (Students), E (Productivity), F (Community)."""
import re

from _pdf_d import D
from _pdf_e import E
from _pdf_f import F

POSTS = D + E + F


def _words(p):
    parts = [p["intro"]] + [s["html"] for s in p["sections"]] + [f["a"] for f in p["faqs"]]
    return len(re.sub(r"<[^>]+>", " ", " ".join(parts)).split())


for _p in POSTS:
    _p["readingTime"] = "%d min read" % max(3, round(_words(_p) / 220))

_DESC_FIX = {
    "how-to-build-a-portfolio-as-a-fresher": "No experience yet? Learn how freshers can build a simple portfolio with three solid projects, clear write-ups and a clean online page for employers.",
    "how-to-beat-procrastination-with-a-simple-system": "Stop waiting for motivation. Use a simple four-step system to start tasks faster, break big work into small pieces and build momentum daily.",
    "member-stories-how-coworkly-members-work": "What kinds of work happen in a small-city coworking space? Common patterns, from freelancers to students, and an invitation to meet people in person.",
    "the-pomodoro-technique-in-a-shared-space": "Use the Pomodoro Technique in a shared workspace: simple timers, break ideas and etiquette tips so your focus sprints do not disturb others.",
    "how-to-network-with-other-members-without-being-pushy": "Meet people at your coworking space the natural way: start small, be curious, offer help first and respect focus time. Easy steps for shy people.",
}

for _p in POSTS:
    _p["description"] = _DESC_FIX.get(_p["slug"], _p["description"])
    _t = _p["seo_title"]
    if len(_t) < 50:
        _t += " | Coworkly Rourkela" if len(_t) <= 41 else " | Coworkly"
    if len(_t) > 60:
        _t = _t.replace(" | Coworkly Rourkela", " | Coworkly")
    _p["seo_title"] = _t

from _pdf_x_d import X as _XD

from _pdf_a_d import A as _AD
from _pdf_a_ef import B as _BD
_AD = dict(_AD)
from _pdf_a_c import C as _CD
for _k, _v in _BD.items():
    _AD[_k] = _AD.get(_k, '') + _v
for _k, _v in _CD.items():
    _AD[_k] = _AD.get(_k, '') + _v

_EXTRAS = {}
_EXTRAS.update(_XD)
try:
    from _pdf_x_e import X as _XE
    _EXTRAS.update(_XE)
except ImportError:
    pass
try:
    from _pdf_x_f import X as _XF
    _EXTRAS.update(_XF)
except ImportError:
    pass

for _p in POSTS:
    _ex = _EXTRAS.get(_p["slug"])
    if _ex:
        _p["sections"].append(_ex[0])
        _p["sections"][-1]["html"] += "\n" + _AD.get(_p["slug"], "")
        if len(_p["faqs"]) < 4:
            _p["faqs"].append(_ex[1])
    _p["readingTime"] = "%d min read" % max(3, round(_words(_p) / 220))
