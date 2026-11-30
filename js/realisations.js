// js/realisations.js : grille de réalisations avec filtres (+ modale)

const PAR_PAGE = 6;   // nombre de projets affichés avant « Voir plus »

const TEXTES_REAL = {
  fr: {
    tous: "Tous", termine: "Terminés", en_cours: "En cours",
    voir: "Voir le projet", plus: "Voir plus de projets",
    vide: "Nos projets arrivent bientôt.", filtres: "Filtrer les projets"
  },
  en: {
    tous: "All", termine: "Completed", en_cours: "In progress",
    voir: "View project", plus: "Show more projects",
    vide: "Projects coming soon.", filtres: "Filter projects"
  }
};

// État de la section (gardé en mémoire pour survivre au changement de langue)
const etatReal = { liste: [], langue: "fr", filtre: "tous", affiches: PAR_PAGE };

// Règle "tout ou rien" : l'anglais n'est utilisé que si titre ET description sont remplis.
function texteRealisation(r, langue) {
  if (langue === "en" && r.titre_en && r.description_en) {
    return { titre: r.titre_en, description: r.description_en };
  }
  return { titre: r.titre_fr, description: r.description_fr || "" };
}

function libelleStatut(statut, langue) {
  const textes = {
    fr: { en_cours: "En cours", termine: "Terminé" },
    en: { en_cours: "In progress", termine: "Completed" }
  };
  return textes[langue][statut] || "";
}

function creerCarteProjet(r, langue, rang, t) {
  const tx = texteRealisation(r, langue);
  const couverture = (r.images && r.images[0]) || r.image_url;

  const carte = document.createElement("article");
  carte.className = "projet-card";
  carte.setAttribute("tabindex", "0");
  carte.style.setProperty("--i", rang);

  const image = document.createElement("img");
  image.className = "projet-img";
  image.src = couverture;
  image.alt = tx.titre;
  image.loading = "lazy";

  const voile = document.createElement("div");
  voile.className = "projet-voile";
  const voir = document.createElement("span");
  voir.textContent = t.voir;
  voile.appendChild(voir);

  const statut = document.createElement("span");
  statut.className = "realisation-statut";
  statut.setAttribute("data-statut", r.statut);
  statut.textContent = libelleStatut(r.statut, langue);

  const infos = document.createElement("div");
  infos.className = "projet-infos";
  const titre = document.createElement("h3");
  titre.className = "projet-titre";
  titre.textContent = tx.titre;
  infos.appendChild(titre);

  const fleche = document.createElement("span");
  fleche.className = "projet-fleche";
  fleche.setAttribute("aria-hidden", "true");
  fleche.innerHTML = "&#10095;";

  carte.append(image, voile, statut, infos, fleche);

  // Clic ou clavier (Entrée / Espace) : ouvre la modale (modale.js)
  const ouvrir = () => {
    if (typeof ouvrirRealisation === "function") ouvrirRealisation(r, langue);
  };
  carte.addEventListener("click", ouvrir);
  carte.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      ouvrir();
    }
  });
  return carte;
}

function dessinerRealisations(focusFiltre) {
  const { liste, langue } = etatReal;
  const t = TEXTES_REAL[langue] || TEXTES_REAL.fr;
  const zone = document.getElementById("realisations-grid");
  const barre = document.getElementById("realisations-filtres");
  const plus = document.getElementById("realisations-plus");
  if (!zone) return;

  zone.innerHTML = "";
  if (barre) { barre.innerHTML = ""; barre.hidden = true; }
  if (plus) plus.hidden = true;

  if (!liste.length) {
    const vide = document.createElement("p");
    vide.textContent = t.vide;
    zone.appendChild(vide);
    return;
  }

  const nombre = {
    tous: liste.length,
    termine: liste.filter((r) => r.statut === "termine").length,
    en_cours: liste.filter((r) => r.statut === "en_cours").length
  };
  // Si le filtre choisi ne contient plus rien, on revient à « Tous »
  if (etatReal.filtre !== "tous" && !nombre[etatReal.filtre]) etatReal.filtre = "tous";

  // Barre de filtres : seulement s'il y a les deux statuts
  if (barre && nombre.termine && nombre.en_cours) {
    barre.hidden = false;
    barre.setAttribute("aria-label", t.filtres);
    ["tous", "termine", "en_cours"].forEach((cle) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "filtre-btn" + (etatReal.filtre === cle ? " actif" : "");
      b.setAttribute("data-filtre", cle);
      b.setAttribute("aria-pressed", etatReal.filtre === cle ? "true" : "false");
      b.textContent = t[cle];
      const n = document.createElement("span");
      n.className = "filtre-nombre";
      n.textContent = nombre[cle];
      b.appendChild(n);
      b.addEventListener("click", () => {
        etatReal.filtre = cle;
        etatReal.affiches = PAR_PAGE;
        dessinerRealisations(cle);
      });
      barre.appendChild(b);
    });
    if (focusFiltre) {
      const b = barre.querySelector('[data-filtre="' + focusFiltre + '"]');
      if (b) b.focus();   // le clavier ne perd pas sa place
    }
  }

  // Cartes
  const filtrees = etatReal.filtre === "tous"
    ? liste
    : liste.filter((r) => r.statut === etatReal.filtre);

  filtrees.slice(0, etatReal.affiches).forEach((r, i) => {
    zone.appendChild(creerCarteProjet(r, langue, i % PAR_PAGE, t));
  });

  // Bouton « Voir plus »
  if (plus && filtrees.length > etatReal.affiches) {
    plus.textContent = t.plus;
    plus.hidden = false;
    plus.onclick = () => {
      etatReal.affiches += PAR_PAGE;
      dessinerRealisations();
    };
  }
}

// Appelée aussi par langue.js quand on change de langue
function afficherRealisations(realisations, langue) {
  etatReal.liste = realisations || [];
  etatReal.langue = langue || "fr";
  dessinerRealisations();
}

document.addEventListener("DOMContentLoaded", async () => {
  afficherRealisations(await chargerRealisations(), langue);
});