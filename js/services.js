// js/services.js : cartes de services
// Clic sur une carte = fenêtre avec vidéo + description (modale-service.js)
// Survol (ordinateur) = petite vignette qui montre le début de la vidéo

const TEXTES_SERV = {
  fr: { plus: "En savoir plus" },
  en: { plus: "Learn more" }
};

const DUREE_APERCU = 4;   // secondes montrées dans la vignette, en boucle

// Texte de la fenêtre : détails si présents, sinon la description courte (aussi utilisé par modale-service.js)
function detailService(s, langue) {
  return s["details_" + langue] || s["description_" + langue] || s.details_fr || s.description_fr || "";
}

// La vignette n'existe que sur les appareils avec un vrai survol, sans économie de données
function apercuPossible() {
  return window.matchMedia("(hover: hover)").matches &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
    !(navigator.connection && navigator.connection.saveData);
}

// La vidéo n'est chargée qu'au PREMIER survol : la page reste légère
function ajouterApercuVideo(carte, url) {
  if (!apercuPossible()) return;

  const zone = document.createElement("div");
  zone.className = "service-apercu";
  zone.setAttribute("aria-hidden", "true");
  carte.appendChild(zone);

  let video = null;

  const lancer = () => {
    if (!video) {
      video = document.createElement("video");
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = "metadata";
      video.src = url;
      // Extrait : on revient au début après quelques secondes
      video.addEventListener("timeupdate", () => {
        if (video.currentTime > DUREE_APERCU) video.currentTime = 0;
      });
      zone.appendChild(video);
    }
    video.play().catch(() => {});
  };
  const arreter = () => { if (video) video.pause(); };

  carte.addEventListener("mouseenter", lancer);
  carte.addEventListener("mouseleave", arreter);
  carte.addEventListener("focus", lancer);
  carte.addEventListener("blur", arreter);
}

// Liste « Service souhaité » du formulaire de devis : construite depuis les services du site
function remplirListeDevis(services, langue) {
  const liste = document.querySelector('#devis-form select[name="service"]');
  if (!liste) return;

  const choix = liste.value;                       // on garde le choix déjà fait
  while (liste.options.length > 1) liste.remove(1);   // on garde « Choisir un service »

  services.forEach((s) => {
    const option = document.createElement("option");
    option.value = s.titre_fr;                     // le message WhatsApp reste en français
    option.textContent = s["titre_" + langue] || s.titre_fr;
    liste.appendChild(option);
  });

  if (choix) liste.value = choix;
}

function afficherServices(services, langue) {
  const zone = document.getElementById("services-grid");
  if (!zone) return;
  if (!services.length) return;          // pas de données : on garde les cartes écrites à la main

  const t = TEXTES_SERV[langue] || TEXTES_SERV.fr;
  zone.innerHTML = "";
  remplirListeDevis(services, langue);

  // Compteur « domaines d'expertise » de la page À propos
  const compteur = document.getElementById("compteur-services");
  if (compteur) compteur.textContent = services.length;

  services.forEach((s) => {
    const carte = document.createElement("article");
    carte.className = "service-card cliquable";
    carte.tabIndex = 0;
    carte.setAttribute("role", "button");

    const pastille = document.createElement("div");
    pastille.className = "service-icon-wrap";

    const icone = document.createElement("div");
    icone.className = "service-icon";
    icone.setAttribute("data-icone", s.icone || "");
    pastille.appendChild(icone);

    const titre = document.createElement("h3");
    titre.className = "service-title";
    titre.textContent = s["titre_" + langue] || s.titre_fr;

    const texte = document.createElement("p");
    texte.className = "service-text";
    texte.textContent = s["description_" + langue] || s.description_fr || "";

    const plus = document.createElement("span");
    plus.className = "service-plus";
    plus.textContent = t.plus + " ›";

    carte.append(pastille, titre, texte, plus);

    if (s.video_url) {
      carte.classList.add("avec-video");
      ajouterApercuVideo(carte, s.video_url);
    }

    // Clic ou clavier (Entrée / Espace) : ouvre la fenêtre du service
    const ouvrir = () => {
      if (typeof ouvrirService === "function") ouvrirService(s, langue);
    };
    carte.addEventListener("click", ouvrir);
    carte.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        ouvrir();
      }
    });

    zone.appendChild(carte);
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  afficherServices(await chargerServices(), langue);
});