const PAGE_SIZE = 12;

function pushEvent(name, params = {}) {
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event: name, ...params });
}

function formatDate(iso) {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function excerpt(text, words = 25) {
  const parts = String(text || "").trim().split(/\s+/);
  if (parts.length <= words) return parts.join(" ");
  return `${parts.slice(0, words).join(" ")}…`;
}

async function loadPosts() {
  const res = await fetch("/blog/posts.json", { cache: "no-cache" });
  if (!res.ok) throw new Error("Could not load posts.json");
  const data = await res.json();
  return Array.isArray(data) ? data : data.posts || [];
}

function renderCard(post) {
  const href = `/blog/${post.slug}.html`;
  return `
    <article class="blog-card">
      <a class="blog-card__media" href="${href}" tabindex="-1" aria-hidden="true">
        <img loading="lazy" decoding="async" width="640" height="400"
          src="${post.image}" alt="${post.imageAlt || post.title}">
      </a>
      <div class="blog-card__body">
        <span class="blog-card__tag">${post.category}</span>
        <h2 class="blog-card__title"><a href="${href}">${post.title}</a></h2>
        <p class="blog-card__excerpt">${excerpt(post.description)}</p>
        <p class="blog-card__meta">
          <time datetime="${post.date}">${formatDate(post.date)}</time>
          <span>${post.readingTime || "6 min"} read</span>
        </p>
      </div>
    </article>
  `;
}

export async function initBlogListing() {
  const grid = document.querySelector("[data-blog-grid]");
  if (!grid) return;

  const filterBar = document.querySelector("[data-blog-filters]");
  const loadMoreBtn = document.querySelector("[data-blog-more]");
  let posts = [];
  let activeCategory = "All";
  let visible = PAGE_SIZE;

  try {
    posts = await loadPosts();
  } catch (err) {
    grid.innerHTML = `<p class="blog-empty">Blog posts could not be loaded. Please refresh.</p>`;
    console.error(err);
    return;
  }

  posts = posts.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));

  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get("category");
  if (fromQuery && filterBar) {
    const match = [...filterBar.querySelectorAll("[data-filter]")].find(
      (el) => el.dataset.filter === fromQuery
    );
    if (match) {
      activeCategory = fromQuery;
      filterBar.querySelectorAll("[data-filter]").forEach((el) => {
        el.setAttribute("aria-pressed", String(el === match));
      });
    }
  }

  function filtered() {
    if (activeCategory === "All") return posts;
    return posts.filter((p) => p.category === activeCategory);
  }

  function paint() {
    const list = filtered();
    const slice = list.slice(0, visible);
    grid.innerHTML = slice.length
      ? slice.map(renderCard).join("")
      : `<p class="blog-empty">No posts in this category yet.</p>`;
    if (loadMoreBtn) {
      const more = list.length > visible;
      loadMoreBtn.hidden = !more;
      loadMoreBtn.setAttribute("aria-hidden", String(!more));
    }
  }

  if (filterBar) {
    filterBar.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-filter]");
      if (!btn) return;
      activeCategory = btn.dataset.filter;
      visible = PAGE_SIZE;
      filterBar.querySelectorAll("[data-filter]").forEach((el) => {
        el.setAttribute("aria-pressed", String(el === btn));
      });
      paint();
    });
  }

  if (loadMoreBtn) {
    loadMoreBtn.addEventListener("click", () => {
      visible += PAGE_SIZE;
      paint();
    });
  }

  paint();
}

export function initBlogPost() {
  const article = document.querySelector("[data-blog-post]");
  if (!article) return;

  document.querySelectorAll("[data-blog-cta]").forEach((el) => {
    el.addEventListener("click", () => {
      pushEvent("blog_cta_click", {
        cta: el.dataset.blogCta || el.textContent.trim(),
        slug: document.body.dataset.slug || "",
      });
    });
  });

  const shareWhatsApp = document.querySelector("[data-share-whatsapp]");
  const shareLinkedIn = document.querySelector("[data-share-linkedin]");
  const shareCopy = document.querySelector("[data-share-copy]");
  const url = window.location.href;
  const title = document.title;

  if (shareWhatsApp) {
    shareWhatsApp.href = `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`;
  }
  if (shareLinkedIn) {
    shareLinkedIn.href = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`;
  }
  if (shareCopy) {
    shareCopy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(url);
        shareCopy.textContent = "Link copied";
        setTimeout(() => { shareCopy.textContent = "Copy link"; }, 1800);
      } catch {
        shareCopy.textContent = "Copy failed";
      }
    });
  }

  let fired = false;
  const onScroll = () => {
    if (fired) return;
    const doc = document.documentElement;
    const scrolled = (doc.scrollTop || document.body.scrollTop) + window.innerHeight;
    const height = doc.scrollHeight || document.body.scrollHeight;
    if (scrolled / height >= 0.75) {
      fired = true;
      pushEvent("blog_read", { slug: document.body.dataset.slug || "", progress: 75 });
      window.removeEventListener("scroll", onScroll);
    }
  };
  window.addEventListener("scroll", onScroll, { passive: true });
}
