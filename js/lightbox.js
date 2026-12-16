const LIGHTBOX_HTML = `
  <div class="lightbox" data-lightbox aria-hidden="true" role="dialog" aria-modal="true" aria-label="Enlarged image">
    <button type="button" class="lightbox__close" data-lightbox-close aria-label="Close">Close</button>
    <button type="button" class="lightbox__nav lightbox__nav--prev" data-lightbox-prev aria-label="Previous image">‹</button>
    <figure class="lightbox__stage">
      <img data-lightbox-img alt="">
      <figcaption>
        <strong data-lightbox-title></strong>
        <span data-lightbox-caption></span>
      </figcaption>
    </figure>
    <button type="button" class="lightbox__nav lightbox__nav--next" data-lightbox-next aria-label="Next image">›</button>
  </div>
`;

function ensureLightbox() {
  let root = document.querySelector("[data-lightbox]");
  if (root) return root;
  document.body.insertAdjacentHTML("beforeend", LIGHTBOX_HTML.trim());
  return document.querySelector("[data-lightbox]");
}

export function initLightbox() {
  const items = [...document.querySelectorAll("[data-lightbox-item]")];
  if (!items.length) return;

  const root = ensureLightbox();
  const img = root.querySelector("[data-lightbox-img]");
  const title = root.querySelector("[data-lightbox-title]");
  const caption = root.querySelector("[data-lightbox-caption]");
  const closeBtn = root.querySelector("[data-lightbox-close]");
  const prevBtn = root.querySelector("[data-lightbox-prev]");
  const nextBtn = root.querySelector("[data-lightbox-next]");

  let index = 0;
  let lastFocus = null;

  const show = (i) => {
    index = (i + items.length) % items.length;
    const item = items[index];
    img.src = item.dataset.src || item.querySelector("img")?.src || "";
    img.alt = item.querySelector("img")?.alt || item.dataset.title || "";
    title.textContent = item.dataset.title || "";
    caption.textContent = item.dataset.caption || "";
  };

  const open = (i) => {
    lastFocus = document.activeElement;
    show(i);
    root.classList.add("is-open");
    root.setAttribute("aria-hidden", "false");
    document.body.classList.add("lightbox-open");
    closeBtn.focus();
  };

  const close = () => {
    root.classList.remove("is-open");
    root.setAttribute("aria-hidden", "true");
    document.body.classList.remove("lightbox-open");
    img.removeAttribute("src");
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
  };

  items.forEach((item, i) => {
    item.addEventListener("click", () => open(i));
  });

  closeBtn.addEventListener("click", close);
  prevBtn.addEventListener("click", () => show(index - 1));
  nextBtn.addEventListener("click", () => show(index + 1));

  root.addEventListener("click", (event) => {
    if (event.target === root) close();
  });

  document.addEventListener("keydown", (event) => {
    if (!root.classList.contains("is-open")) return;
    if (event.key === "Escape") close();
    if (event.key === "ArrowLeft") show(index - 1);
    if (event.key === "ArrowRight") show(index + 1);
  });
}
