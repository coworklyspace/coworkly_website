import { includePartials } from "./include.js";
import { initNav } from "./nav.js";
import { initHero } from "./hero.js";
import { initReels } from "./reels.js";
import { initMotion } from "./motion.js";
import { initLightbox } from "./lightbox.js";
import { initBlogListing, initBlogPost } from "./blog.js";

await includePartials();
initNav();
initHero();
initReels();
initMotion();
initLightbox();
initBlogListing();
initBlogPost();
