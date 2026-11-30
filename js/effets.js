// js/effets.js : en-tête au défilement, lien de menu actif, apparition au scroll
(function () {
  const reduire = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // --- 1) En-tête : ombre plus marquée dès qu'on défile ---
  const header = document.querySelector(".header");
  function majHeader() {
    if (header) header.classList.toggle("scrolled", window.scrollY > 10);
  }
  window.addEventListener("scroll", majHeader, { passive: true });
  majHeader();

  // --- 2) Menu : le lien de la section visible est mis en valeur ---
  const liens = document.querySelectorAll(".nav-list a[href^='#']");
  if ("IntersectionObserver" in window && liens.length) {
    const parId = {};
    liens.forEach((a) => { parId[a.getAttribute("href").slice(1)] = a; });

    const obsMenu = new IntersectionObserver((entrees) => {
      entrees.forEach((e) => {
        if (!e.isIntersecting) return;
        liens.forEach((a) => a.classList.remove("active"));
        const lien = parId[e.target.id];
        if (lien) lien.classList.add("active");
      });
    }, { rootMargin: "-45% 0px -50% 0px" });   // la section au milieu de l'écran

    Object.keys(parId).forEach((id) => {
      const section = document.getElementById(id);
      if (section) obsMenu.observe(section);
    });
  }

  // --- 3) Apparition douce des éléments quand on arrive dessus ---
  if (reduire || !("IntersectionObserver" in window)) return;

  const obsReveal = new IntersectionObserver((entrees, obs) => {
    entrees.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target;
      obs.unobserve(el);
      el.classList.add("visible");
      // Après l'animation, on retire les classes : le survol des cartes redevient normal
      setTimeout(() => {
        el.classList.remove("reveal", "visible");
        el.style.removeProperty("--delay");
      }, 1600);
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });

  function marquer(el, rang) {
    if (el.dataset.reveal) return;
    el.dataset.reveal = "1";
    el.style.setProperty("--delay", (Math.min(rang, 5) * 0.08) + "s");   // petit décalage entre voisins
    el.classList.add("reveal");
    obsReveal.observe(el);
  }

  // Éléments présents dans le HTML
  [".section-title", ".section-intro", ".about-bloc", ".about-card",
   ".about-point", ".contact-card", ".devis-form", ".realisations-filtres"].forEach((sel) => {
    document.querySelectorAll(sel).forEach((el, i) => marquer(el, i % 4));
  });

  // Cartes de services : créées plus tard par services.js (et refaites au changement de langue)
  const grille = document.getElementById("services-grid");
  if (grille) {
    const obsGrille = new MutationObserver((mutations) => {
      let i = 0;
      mutations.forEach((m) => m.addedNodes.forEach((n) => {
        if (n.nodeType === 1 && n.classList.contains("service-card")) marquer(n, i++);
      }));
    });
    obsGrille.observe(grille, { childList: true });
    Array.from(grille.children).forEach((n, i) => marquer(n, i));
  }
})();