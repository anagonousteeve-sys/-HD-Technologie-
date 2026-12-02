// js/formations.js : cartes de formations et de stages (filtres + affiche en grand)

const TEXTES_FORM = {
  fr: {
    vide: "Nos formations arrivent bientôt.",
    inscrire: "S'inscrire sur WhatsApp",
    devis: "Sur demande",
    categories: { formation: "Formation", stage: "Stage" },
    filtres: { tout: "Tout", formation: "Formations", stage: "Stages" },
    message: "Bonjour, je souhaite m'inscrire à la formation : ",
    messageStage: "Bonjour, je souhaite m'inscrire au stage : ",
    agrandir: "Agrandir l'affiche",
    fermer: "Fermer"
  },
  en: {
    vide: "Training courses coming soon.",
    inscrire: "Sign up on WhatsApp",
    devis: "On request",
    categories: { formation: "Training", stage: "Internship" },
    filtres: { tout: "All", formation: "Training", stage: "Internships" },
    message: "Hello, I would like to sign up for the training course: ",
    messageStage: "Hello, I would like to sign up for the internship: ",
    agrandir: "Enlarge poster",
    fermer: "Close"
  }
};

const etatForm = { liste: [], langue: "fr", filtre: "tout" };

// Une ligne sans catégorie valide compte comme "formation"
function categorieFormation(f) {
  return f.categorie === "stage" ? "stage" : "formation";
}

// Règle "tout ou rien" : l'anglais n'est utilisé que si titre ET description sont remplis
function texteFormation(f, langue) {
  if (langue === "en" && f.titre_en && f.description_en) {
    return { titre: f.titre_en, description: f.description_en };
  }
  return { titre: f.titre_fr, description: f.description_fr || "" };
}

function dureeFormation(f, langue) {
  if (langue === "en" && f.duree_en) return f.duree_en;
  return f.duree_fr || "";
}

// Une ligne « icône + texte » de la liste d'infos
function ligneInfoFormation(icone, texte) {
  const li = document.createElement("li");
  const i = document.createElement("i");
  i.className = icone;
  i.setAttribute("aria-hidden", "true");
  const s = document.createElement("span");
  s.textContent = texte;
  li.append(i, s);
  return li;
}

/* ---------- Visionneuse plein écran de l'affiche ---------- */

let lbForm = null;

function visionneuseFormation() {
  if (lbForm) return lbForm;

  const lb = document.createElement("div");
  lb.className = "lightbox";
  lb.setAttribute("role", "dialog");
  lb.setAttribute("aria-modal", "true");
  lb.hidden = true;
  lb.innerHTML =
    '<button type="button" class="lightbox-fermer">&times;</button>' +
    '<img class="lightbox-image" alt="">';
  document.body.appendChild(lb);

  const fermer = () => {
    lb.hidden = true;
    lb.querySelector(".lightbox-image").src = "";
    document.body.style.overflow = "";
    if (lb._declencheur && lb._declencheur.focus) lb._declencheur.focus();
  };
  lb._fermer = fermer;

  lb.querySelector(".lightbox-fermer").addEventListener("click", fermer);
  lb.addEventListener("click", (e) => { if (e.target === lb) fermer(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !lb.hidden) fermer();
  });

  lbForm = lb;
  return lb;
}

function ouvrirAfficheFormation(url, titre, t, declencheur) {
  const lb = visionneuseFormation();
  const img = lb.querySelector(".lightbox-image");
  const btn = lb.querySelector(".lightbox-fermer");
  lb._declencheur = declencheur;
  img.src = url;
  img.alt = titre;
  btn.setAttribute("aria-label", t.fermer);
  lb.hidden = false;
  document.body.style.overflow = "hidden";
  btn.focus();
}

/* ---------- Carte ---------- */

// Zone d'image en haut de la carte : la photo (cliquable), ou une image par défaut
function creerVisuelFormation(f, titre, t) {
  const visuel = document.createElement("div");
  visuel.className = "formation-visuel";

  const parDefaut = () => {
    visuel.classList.remove("cliquable");
    visuel.classList.add("sans-image");
    const icone = document.createElement("i");
    icone.className = "fa-solid fa-graduation-cap";
    icone.setAttribute("aria-hidden", "true");
    visuel.appendChild(icone);
  };

  if (f.image_url) {
    visuel.classList.add("cliquable");

    const img = document.createElement("img");
    img.src = f.image_url;
    img.alt = titre;
    img.loading = "lazy";
    img.tabIndex = 0;
    img.setAttribute("role", "button");
    img.setAttribute("aria-label", t.agrandir + " : " + titre);
    img.title = t.agrandir;
    img.addEventListener("error", () => { img.remove(); parDefaut(); });   // lien cassé : image par défaut
    img.addEventListener("click", () => ouvrirAfficheFormation(f.image_url, titre, t, img));
    img.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        ouvrirAfficheFormation(f.image_url, titre, t, img);
      }
    });
    visuel.appendChild(img);
  } else {
    parDefaut();
  }
  return visuel;
}

function creerCarteFormation(f, langue, t) {
  const tx = texteFormation(f, langue);
  const cat = categorieFormation(f);

  const carte = document.createElement("article");
  carte.className = "service-card formation-card";

  const visuel = creerVisuelFormation(f, tx.titre, t);
  const badge = document.createElement("span");
  badge.className = "formation-niveau";
  badge.setAttribute("data-categorie", cat);
  badge.textContent = t.categories[cat];
  visuel.appendChild(badge);
  carte.appendChild(visuel);

  const titre = document.createElement("h3");
  titre.className = "service-title";
  titre.textContent = tx.titre;
  carte.appendChild(titre);

  if (tx.description) {
    const desc = document.createElement("p");
    desc.className = "service-text";
    desc.textContent = tx.description;
    carte.appendChild(desc);
  }

  const infos = document.createElement("ul");
  infos.className = "formation-infos";
  const duree = dureeFormation(f, langue);
  if (duree) infos.appendChild(ligneInfoFormation("fa-regular fa-clock", duree));
  if (f.lieu) infos.appendChild(ligneInfoFormation("fa-solid fa-location-dot", f.lieu));
  infos.appendChild(ligneInfoFormation("fa-solid fa-tag", (f.prix && f.prix.trim()) || t.devis));
  carte.appendChild(infos);

  const lien = document.createElement("a");
  lien.className = "btn btn-whatsapp";
  lien.target = "_blank";
  lien.rel = "noopener";
  lien.textContent = t.inscrire;
  lien.hidden = true;
  carte.appendChild(lien);

  const intro = cat === "stage" ? t.messageStage : t.message;
  numeroWhatsAppSite().then((num) => {
    if (!num) return;
    lien.href = "https://wa.me/" + num + "?text=" + encodeURIComponent(intro + tx.titre);
    lien.hidden = false;
  });

  return carte;
}

/* ---------- Filtres : Tout / Formations / Stages ---------- */

function dessinerFiltresFormations(t) {
  const grille = document.getElementById("formations-grid");
  let zone = document.getElementById("formations-filtres");
  if (!zone) {   // créé ici : pas besoin de toucher à index.html
    zone = document.createElement("div");
    zone.id = "formations-filtres";
    zone.className = "realisations-filtres";
    zone.setAttribute("role", "group");
    grille.before(zone);
  }

  const { liste, filtre } = etatForm;
  zone.innerHTML = "";
  zone.hidden = !liste.length;

  ["tout", "formation", "stage"].forEach((cle) => {
    const nombre = cle === "tout"
      ? liste.length
      : liste.filter((f) => categorieFormation(f) === cle).length;

    const b = document.createElement("button");
    b.type = "button";
    b.className = "filtre-btn" + (cle === filtre ? " actif" : "");
    b.setAttribute("aria-pressed", cle === filtre ? "true" : "false");

    const label = document.createElement("span");
    label.textContent = t.filtres[cle];
    const n = document.createElement("span");
    n.className = "filtre-nombre";
    n.textContent = nombre;
    b.append(label, n);

    b.addEventListener("click", () => {
      etatForm.filtre = cle;
      dessinerFormations();
    });
    zone.appendChild(b);
  });
}

function dessinerFormations() {
  const { liste, langue, filtre } = etatForm;
  const t = TEXTES_FORM[langue] || TEXTES_FORM.fr;
  const zone = document.getElementById("formations-grid");
  if (!zone) return;

  dessinerFiltresFormations(t);

  const affichees = filtre === "tout"
    ? liste
    : liste.filter((f) => categorieFormation(f) === filtre);

  zone.innerHTML = "";
  if (!affichees.length) {
    const vide = document.createElement("p");
    vide.textContent = t.vide;
    zone.appendChild(vide);
    return;
  }
  affichees.forEach((f) => zone.appendChild(creerCarteFormation(f, langue, t)));
}

// Appelée aussi par langue.js quand on change de langue
function afficherFormations(formations, langue) {
  etatForm.liste = formations || [];
  etatForm.langue = langue || "fr";
  dessinerFormations();
}

document.addEventListener("DOMContentLoaded", async () => {
  afficherFormations(await chargerFormations(), langue);
});