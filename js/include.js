export async function includePartials() {
  const slots = [...document.querySelectorAll("[data-include]")];
  await Promise.all(slots.map(async (slot) => {
    const res = await fetch(slot.dataset.include);
    const html = await res.text();
    // createContextualFragment runs <script> tags; outerHTML does not
    const range = document.createRange();
    range.selectNode(slot);
    slot.replaceWith(range.createContextualFragment(html));
  }));
  document.dispatchEvent(new Event("partials:ready"));
}
