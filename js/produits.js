// js/produits.js : grille de produits avec filtres par catégorie (+ modale)

const PAR_PAGE_PROD = 6;   // produits affichés avant « Voir plus »

const TEXTES_PROD = {
  fr: {
    tous: "Tous", voir: "Voir le produit", plus: "Voir plus de produits",
    vide: "Nos produits arrivent bientôt.", filtres: "Filtrer les produits",
    devis: "Sur devis"
  },
  en: {
    tous: "All", voir: "View product", plus: "Show more products",
    vide: "Products coming soon.", filtres: "Filter products",
    devis: "On request"
  }
};

// État de la section (gardé en mémoire pour survivre au changement de langue)
const etatProd = { liste: [], langue: "fr", filtre: "tous", affiches: PAR_PAGE_PROD };

// Règle "tout ou rien" : l'anglais n'est utilisé que si titre ET description sont remplis
function texteProduit(p, langue) {
  if (langue === "en" && p.titre_en && p.description_en) {
    return { titre: p.titre_en, description: p.description_en };
  }
  return { titre: p.titre_fr, description: p.description_fr || "" };
}

function categorieProduit(p, langue) {
  if (langue === "en" && p.categorie_en) return p.categorie_en;
  return p.categorie_fr || "";
}

// Prix écrit par l'admin ; s'il est vide : « Sur devis »
function prixProduit(p, langue) {
  const t = TEXTES_PROD[langue] || TEXTES_PROD.fr;
  return p.prix && p.prix.trim() ? p.prix.trim() : t.devis;
}

function creerCarteProduit(p, langue, rang, t) {
  const tx = texteProduit(p, langue);
  const couverture = (p.images && p.images[0]) || p.image_url || "images/logo.png";
  const categorie = categorieProduit(p, langue);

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

  const infos = document.createElement("div");
  infos.className = "projet-infos";
  const titre = document.createElement("h3");
  titre.className = "projet-titre";
  titre.textContent = tx.titre;
  const prix = document.createElement("p");
  prix.className = "produit-prix";
  prix.textContent = prixProduit(p, langue);
  infos.append(titre, prix);

  const fleche = document.createElement("span");
  fleche.className = "projet-fleche";
  fleche.setAttribute("aria-hidden", "true");
  fleche.innerHTML = "&#10095;";

  carte.append(image, voile);

  // Pastille de catégorie en haut à gauche (même style que le statut des réalisations)
  if (categorie) {
    const badge = document.createElement("span");
    badge.className = "realisation-statut";
    badge.textContent = categorie;
    carte.appendChild(badge);
  }

  carte.append(infos, fleche);

  // Clic ou clavier (Entrée / Espace) : ouvre la modale (ouvrirProduit, dans modale.js)
  const ouvrir = () => {
    if (typeof ouvrirProduit === "function") ouvrirProduit(p, langue);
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

function dessinerProduits(focusFiltre) {
  const { liste, langue } = etatProd;
  const t = TEXTES_PROD[langue] || TEXTES_PROD.fr;
  const zone = document.getElementById("produits-grid");
  const barre = document.getElementById("produits-filtres");
  const plus = document.getElementById("produits-plus");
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

  // Liste des catégories (clé = nom français, libellé = selon la langue)
  const categories = [];
  liste.forEach((p) => {
    const cle = p.categorie_fr;
    if (cle && !categories.some((c) => c.cle === cle)) {
      categories.push({ cle: cle, label: categorieProduit(p, langue) });
    }
  });

  // Si le filtre choisi n'existe plus, on revient à « Tous »
  if (etatProd.filtre !== "tous" && !categories.some((c) => c.cle === etatProd.filtre)) {
    etatProd.filtre = "tous";
  }

  // Barre de filtres : seulement s'il y a au moins 2 catégories
  if (barre && categories.length >= 2) {
    barre.hidden = false;
    barre.setAttribute("aria-label", t.filtres);

    const boutons = [{ cle: "tous", label: t.tous, n: liste.length }].concat(
      categories.map((c) => ({
        cle: c.cle,
        label: c.label,
        n: liste.filter((p) => p.categorie_fr === c.cle).length
      }))
    );

    boutons.forEach((info) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "filtre-btn" + (etatProd.filtre === info.cle ? " actif" : "");
      b.setAttribute("data-filtre", info.cle);
      b.setAttribute("aria-pressed", etatProd.filtre === info.cle ? "true" : "false");
      b.textContent = info.label;
      const n = document.createElement("span");
      n.className = "filtre-nombre";
      n.textContent = info.n;
      b.appendChild(n);
      b.addEventListener("click", () => {
        etatProd.filtre = info.cle;
        etatProd.affiches = PAR_PAGE_PROD;
        dessinerProduits(info.cle);
      });
      barre.appendChild(b);
    });

    if (focusFiltre) {
      const b = Array.from(barre.querySelectorAll(".filtre-btn"))
        .find((x) => x.getAttribute("data-filtre") === focusFiltre);
      if (b) b.focus();   // le clavier ne perd pas sa place
    }
  }

  // Cartes
  const filtres = etatProd.filtre === "tous"
    ? liste
    : liste.filter((p) => p.categorie_fr === etatProd.filtre);

  filtres.slice(0, etatProd.affiches).forEach((p, i) => {
    zone.appendChild(creerCarteProduit(p, langue, i % PAR_PAGE_PROD, t));
  });

  // Bouton « Voir plus »
  if (plus && filtres.length > etatProd.affiches) {
    plus.textContent = t.plus;
    plus.hidden = false;
    plus.onclick = () => {
      etatProd.affiches += PAR_PAGE_PROD;
      dessinerProduits();
    };
  }
}

// Appelée aussi par langue.js quand on change de langue
function afficherProduits(produits, langue) {
  etatProd.liste = produits || [];
  etatProd.langue = langue || "fr";
  dessinerProduits();
}

document.addEventListener("DOMContentLoaded", async () => {
  afficherProduits(await chargerProduits(), langue);
});