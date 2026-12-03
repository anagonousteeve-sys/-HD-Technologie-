// js/modale-service.js : fenêtre d'un service (vidéo à gauche, description à droite)
// Fournit la fonction globale ouvrirService(s, langue), appelée par services.js

(function () {
  const TEXTES = {
    fr: { fermer: "Fermer", devis: "Demander un devis" },
    en: { fermer: "Close", devis: "Request a quote" }
  };

  const modale = document.createElement("div");
  modale.className = "modale modale-service";
  modale.setAttribute("role", "dialog");
  modale.setAttribute("aria-modal", "true");
  modale.setAttribute("aria-labelledby", "ms-titre");
  modale.hidden = true;
  modale.innerHTML =
    '<div class="modale-fond"></div>' +
    '<div class="ms-contenu">' +
      '<button type="button" class="ms-fermer">&times;</button>' +
      '<div class="ms-video"></div>' +
      '<div class="ms-texte">' +
        '<div class="service-icon-wrap"><div class="service-icon"></div></div>' +
        '<h3 id="ms-titre"></h3>' +
        '<p class="ms-description"></p>' +
        '<a href="#contact" class="btn ms-devis"></a>' +
      '</div>' +
    '</div>';
  document.body.appendChild(modale);

  const fond = modale.querySelector(".modale-fond");
  const contenu = modale.querySelector(".ms-contenu");
  const btnFermer = modale.querySelector(".ms-fermer");
  const zoneVideo = modale.querySelector(".ms-video");
  const icone = modale.querySelector(".service-icon");
  const titre = modale.querySelector("#ms-titre");
  const description = modale.querySelector(".ms-description");
  const lienDevis = modale.querySelector(".ms-devis");

  let declencheur = null;   // la carte qui a ouvert la fenêtre (pour lui rendre le focus)
  let titreFr = "";

  // Arrête et vide la vidéo (sinon elle continue à se télécharger en fond)
  function viderVideo() {
    const v = zoneVideo.querySelector("video");
    if (v) {
      v.pause();
      v.removeAttribute("src");
      v.load();
    }
    zoneVideo.innerHTML = "";
  }

  window.ouvrirService = function (s, langue) {
    const t = TEXTES[langue] || TEXTES.fr;
    declencheur = document.activeElement;
    titreFr = s.titre_fr || "";

    titre.textContent = s["titre_" + langue] || s.titre_fr;
    description.textContent = detailService(s, langue);   // défini dans services.js
    icone.setAttribute("data-icone", s.icone || "");
    btnFermer.setAttribute("aria-label", t.fermer);
    lienDevis.textContent = t.devis;

    // Vidéo (facultative) : en boucle, sans son, avec les commandes pour mettre le son
    viderVideo();
    if (s.video_url) {
      contenu.classList.remove("sans-video");
      const v = document.createElement("video");
      v.muted = true;
      v.loop = true;
      v.controls = true;
      v.playsInline = true;
      v.preload = "metadata";
      v.setAttribute("muted", "");
      v.setAttribute("playsinline", "");
      v.setAttribute("webkit-playsinline", "");

      // Le type est déclaré : le téléphone sait tout de suite s'il peut lire le fichier
      const source = document.createElement("source");
      source.src = s.video_url;
      source.type = /\.webm(\?|$)/i.test(s.video_url) ? "video/webm" : "video/mp4";
      v.appendChild(source);

      // Si la vidéo ne peut pas être lue, on le dit au lieu d'afficher un vide
      source.addEventListener("error", () => {
        zoneVideo.innerHTML = "";
        const a = document.createElement("a");
        a.href = s.video_url;
        a.target = "_blank";
        a.rel = "noopener";
        a.className = "btn";
        a.textContent = langue === "en" ? "Open the video" : "Ouvrir la vidéo";
        zoneVideo.appendChild(a);
      });

      zoneVideo.appendChild(v);

      const calme = window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        (navigator.connection && navigator.connection.saveData);
      if (!calme) v.play().catch(() => {});
    } else {
      contenu.classList.add("sans-video");   // pas de vidéo : le texte prend toute la largeur
    }

    modale.hidden = false;
    document.body.style.overflow = "hidden";   // bloque le défilement de la page derrière
    contenu.scrollTop = 0;
    btnFermer.focus();
  };

  function fermer(rendreFocus) {
    if (modale.hidden) return;
    viderVideo();
    modale.hidden = true;
    document.body.style.overflow = "";
    if (rendreFocus !== false && declencheur && typeof declencheur.focus === "function") {
      declencheur.focus();
    }
  }

  btnFermer.addEventListener("click", () => fermer());
  fond.addEventListener("click", () => fermer());

  // « Demander un devis » : on présélectionne le service dans le formulaire (si le nom correspond)
  lienDevis.addEventListener("click", () => {
    const liste = document.querySelector('#devis-form select[name="service"]');
    if (liste) {
      const option = Array.from(liste.options).find((o) => o.value === titreFr);
      if (option) liste.value = option.value;
    }
    fermer(false);   // le lien #contact fait ensuite défiler la page
  });

  // Clavier : Échap ferme, Tab reste dans la fenêtre
  document.addEventListener("keydown", (e) => {
    if (modale.hidden) return;
    if (e.key === "Escape") {
      fermer();
    } else if (e.key === "Tab") {
      const focusables = modale.querySelectorAll("button, video, a.ms-devis");
      if (!focusables.length) return;
      const premier = focusables[0];
      const dernier = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === premier) {
        e.preventDefault();
        dernier.focus();
      } else if (!e.shiftKey && document.activeElement === dernier) {
        e.preventDefault();
        premier.focus();
      }
    }
  });
})();