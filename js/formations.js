// js/formations.js : cartes de formations

const TEXTES_FORM = {
  fr: {
    vide: "Nos formations arrivent bientôt.",
    inscrire: "S'inscrire sur WhatsApp",
    devis: "Sur demande",
    niveaux: { debutant: "Débutant", intermediaire: "Intermédiaire", avance: "Avancé" },
    message: "Bonjour, je souhaite m'inscrire à la formation : "
  },
  en: {
    vide: "Training courses coming soon.",
    inscrire: "Sign up on WhatsApp",
    devis: "On request",
    niveaux: { debutant: "Beginner", intermediaire: "Intermediate", avance: "Advanced" },
    message: "Hello, I would like to sign up for the training course: "
  }
};

const etatForm = { liste: [], langue: "fr" };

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

// Zone d'image en haut de la carte : la photo, ou une image par défaut (dégradé + icône)
function creerVisuelFormation(f, titre) {
  const visuel = document.createElement("div");
  visuel.className = "formation-visuel";

  const parDefaut = () => {
    visuel.classList.add("sans-image");
    const icone = document.createElement("i");
    icone.className = "fa-solid fa-graduation-cap";
    icone.setAttribute("aria-hidden", "true");
    visuel.appendChild(icone);
  };

  if (f.image_url) {
    const img = document.createElement("img");
    img.src = f.image_url;
    img.alt = titre;
    img.loading = "lazy";
    img.addEventListener("error", () => { img.remove(); parDefaut(); });   // lien cassé : image par défaut
    visuel.appendChild(img);
  } else {
    parDefaut();
  }
  return visuel;
}

function creerCarteFormation(f, langue, t) {
  const tx = texteFormation(f, langue);

  const carte = document.createElement("article");
  carte.className = "service-card formation-card";

  const visuel = creerVisuelFormation(f, tx.titre);
  if (f.niveau && t.niveaux[f.niveau]) {
    const niveau = document.createElement("span");
    niveau.className = "formation-niveau";
    niveau.setAttribute("data-niveau", f.niveau);
    niveau.textContent = t.niveaux[f.niveau];
    visuel.appendChild(niveau);
  }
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

  numeroWhatsAppSite().then((num) => {
    if (!num) return;
    lien.href = "https://wa.me/" + num + "?text=" + encodeURIComponent(t.message + tx.titre);
    lien.hidden = false;
  });

  return carte;
}

function dessinerFormations() {
  const { liste, langue } = etatForm;
  const t = TEXTES_FORM[langue] || TEXTES_FORM.fr;
  const zone = document.getElementById("formations-grid");
  if (!zone) return;

  zone.innerHTML = "";
  if (!liste.length) {
    const vide = document.createElement("p");
    vide.textContent = t.vide;
    zone.appendChild(vide);
    return;
  }
  liste.forEach((f) => zone.appendChild(creerCarteFormation(f, langue, t)));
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