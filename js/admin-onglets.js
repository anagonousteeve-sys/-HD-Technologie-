// js/admin-onglets.js : barre d'onglets de l'espace admin
// Un seul onglet est visible à la fois. Chaque section est rangée selon le début de son titre.

(function () {
  const tableau = document.getElementById("tableau");
  if (!tableau) return;

  // Icônes simples (traits fins, même style que le site)
  function icone(chemin) {
    return '<svg class="onglet-icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      chemin + '</svg>';
  }

  const ONGLETS = [
    { cle: "stats", label: "Statistiques" },
    { cle: "realisations", label: "Réalisations"},
    { cle: "produits", label: "Produits"},
    { cle: "formations", label: "Formations" },
    { cle: "services", label: "Services"},
    { cle: "reglages", label: "Infos du site"},
    { cle: "apropos", label: "À propos"},
    { cle: "securite", label: "Sécurité"}
  ];

  // Quelle section va dans quel onglet (début du titre → onglet)
  const REPERES = [
    ["Statistiques", "stats"],
    ["Publier une réalisation", "realisations"],
    ["Réalisations publiées", "realisations"],
    ["Publier un produit", "produits"],
    ["Produits publiés", "produits"],
    ["Publier une formation", "formations"],
    ["Formations publiées", "formations"],
    ["Infos du site", "reglages"],
    ["Texte de la page", "apropos"],
    ["Changer mon mot de passe", "securite"],
    ["Publier un service", "services"],
    ["Services publiés", "services"],
  ];

  tableau.querySelectorAll("section").forEach((s) => {
    const h2 = s.querySelector("h2");
    if (!h2) return;
    const texte = h2.textContent.trim();
    const repere = REPERES.find((r) => texte.startsWith(r[0]));
    if (repere) s.setAttribute("data-onglet", repere[1]);
  });

  // On ne garde que les onglets qui ont au moins une section
  const presents = ONGLETS.filter((o) => tableau.querySelector('section[data-onglet="' + o.cle + '"]'));
  if (!presents.length) return;

  const nav = document.createElement("nav");
  nav.className = "admin-onglets";
  nav.setAttribute("aria-label", "Sections de l'administration");

  function montrer(cle) {
    tableau.querySelectorAll("section[data-onglet]").forEach((s) => {
      s.hidden = s.getAttribute("data-onglet") !== cle;
    });
    nav.querySelectorAll("button").forEach((b) => {
      const actif = b.getAttribute("data-cle") === cle;
      b.classList.toggle("actif", actif);
      b.setAttribute("aria-pressed", actif ? "true" : "false");
    });
    try { sessionStorage.setItem("admin-onglet", cle); } catch (e) { /* on ignore */ }
    window.scrollTo({ top: 0 });
  }

  presents.forEach((o) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = o.label;
    b.setAttribute("data-cle", o.cle);
    b.addEventListener("click", () => montrer(o.cle));
    nav.appendChild(b);
  });

  tableau.prepend(nav);

  // On revient sur le dernier onglet utilisé (utile après un rechargement)
  let depart = presents[0].cle;
  try {
    const garde = sessionStorage.getItem("admin-onglet");
    if (garde && presents.some((o) => o.cle === garde)) depart = garde;
  } catch (e) { /* on ignore */ }
  montrer(depart);
})();