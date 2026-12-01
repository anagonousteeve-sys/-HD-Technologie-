// js/admin-services.js : administration des services (ajout, modification, ordre, vidéo)
// À charger APRÈS admin.js (on réutilise $, db et creerBouton)

const TAILLE_MAX_VIDEO = 30 * 1024 * 1024;   // 30 Mo : même limite que le bucket « videos »

let idService = null;   // id du service modifié (null = nouveau service)

// Vidéo en cours d'édition : url = vidéo déjà enregistrée, fichier = nouvelle vidéo choisie,
// retiree = on veut supprimer la vidéo enregistrée
let videoService = { url: null, fichier: null, retiree: false };
let apercuVideoBlob = null;   // adresse temporaire de l'aperçu d'une nouvelle vidéo

function enMo(octets) {
  return (octets / 1048576).toFixed(1).replace(".", ",") + " Mo";
}

// Chemin d'un fichier dans le bucket « videos », à partir de son adresse publique
function cheminVideo(url) {
  return (url || "").split("/videos/")[1] || null;
}

function viderApercuVideo() {
  if (apercuVideoBlob) { URL.revokeObjectURL(apercuVideoBlob); apercuVideoBlob = null; }
}

function montrerApercuVideo(src) {
  const v = $("sv-apercu-video");
  $("sv-apercu").hidden = !src;
  if (src) {
    v.src = src;
  } else {
    v.pause();
    v.removeAttribute("src");
    v.load();
  }
}

// Envoie la vidéo dans le bucket « videos » et renvoie { chemin, url }
async function envoyerVideo(fichier) {
  const ext = /\.webm$/i.test(fichier.name) ? "webm" : "mp4";
  const chemin = Date.now() + "-" + Math.random().toString(36).slice(2, 8) + "." + ext;
  const envoi = await db.storage.from("videos").upload(chemin, fichier, {
    contentType: ext === "webm" ? "video/webm" : "video/mp4",
    cacheControl: "31536000"
  });
  if (envoi.error) throw envoi.error;
  return { chemin, url: db.storage.from("videos").getPublicUrl(chemin).data.publicUrl };
}

// ---------- Choix et retrait de la vidéo ----------
$("sv-video").addEventListener("change", (e) => {
  const f = e.target.files[0];
  if (!f) return;

  const formatOk = ["video/mp4", "video/webm"].includes(f.type) || /\.(mp4|webm)$/i.test(f.name);
  if (!formatOk) {
    alert("Format non accepté : choisis une vidéo MP4 ou WebM.");
    e.target.value = "";
    return;
  }
  if (f.size > TAILLE_MAX_VIDEO) {
    alert("Cette vidéo pèse " + enMo(f.size) + " : le maximum est 30 Mo. Compresse-la d'abord (HandBrake).");
    e.target.value = "";
    return;
  }

  viderApercuVideo();
  videoService.fichier = f;
  videoService.retiree = false;
  apercuVideoBlob = URL.createObjectURL(f);
  montrerApercuVideo(apercuVideoBlob);
  $("sv-info").textContent = "Vidéo choisie : " + f.name + " (" + enMo(f.size) + ")." +
    (f.size > 10 * 1048576 ? " Elle est lourde : compresse-la si possible (moins de 8 Mo conseillé)." : "");
});

$("sv-retirer-video").addEventListener("click", () => {
  $("sv-video").value = "";
  viderApercuVideo();
  $("sv-info").textContent = "";
  if (videoService.fichier) {
    // On annule la nouvelle vidéo : retour à l'ancienne (s'il y en a une)
    videoService.fichier = null;
    montrerApercuVideo(videoService.url);
  } else {
    // On supprimera la vidéo enregistrée à l'enregistrement
    videoService.retiree = !!videoService.url;
    montrerApercuVideo(null);
  }
});

// ---------- Mode modification ----------
function terminerEditionService() {
  viderApercuVideo();
  idService = null;
  videoService = { url: null, fichier: null, retiree: false };
  $("form-service").reset();
  montrerApercuVideo(null);
  $("sv-info").textContent = "";
  $("titre-service").textContent = "Publier un service";
  $("btn-service").textContent = "Publier";
  $("btn-annuler-service").hidden = true;
}

function commencerEditionService(s) {
  viderApercuVideo();
  idService = s.id;
  videoService = { url: s.video_url || null, fichier: null, retiree: false };
  $("sv-video").value = "";
  montrerApercuVideo(s.video_url);
  $("sv-info").textContent = "";

  $("sv-icone").value = s.icone || "";
  $("sv-titre-fr").value = s.titre_fr || "";
  $("sv-titre-en").value = (s.titre_en && s.titre_en !== s.titre_fr) ? s.titre_en : "";
  $("sv-desc-fr").value = s.description_fr || "";
  $("sv-desc-en").value = s.description_en || "";
  $("sv-details-fr").value = s.details_fr || "";
  $("sv-details-en").value = s.details_en || "";

  $("titre-service").textContent = "Modifier : " + s.titre_fr;
  $("btn-service").textContent = "Enregistrer les modifications";
  $("btn-annuler-service").hidden = false;
  $("msg-service").textContent = "";
  $("section-service").scrollIntoView({ behavior: "smooth", block: "start" });
}

$("btn-annuler-service").addEventListener("click", () => {
  terminerEditionService();
  $("msg-service").textContent = "";
});

// ---------- Publier ou enregistrer ----------
$("form-service").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("msg-service");
  const bouton = $("btn-service");

  const titreFr = $("sv-titre-fr").value.trim();
  const champs = {
    icone: $("sv-icone").value || null,
    titre_fr: titreFr,
    titre_en: $("sv-titre-en").value.trim() || titreFr,   // la base exige un titre anglais : à défaut, le français
    description_fr: $("sv-desc-fr").value.trim() || null,
    description_en: $("sv-desc-en").value.trim() || null,
    details_fr: $("sv-details-fr").value.trim() || null,
    details_en: $("sv-details-en").value.trim() || null
  };

  bouton.disabled = true;
  let nouvelleVideo = null;   // { chemin, url } si une vidéo est envoyée

  try {
    // 1) Vidéo : nouvelle, retirée, ou inchangée (on ne touche alors pas à video_url)
    if (videoService.fichier) {
      msg.textContent = "Envoi de la vidéo (cela peut prendre quelques minutes)...";
      nouvelleVideo = await envoyerVideo(videoService.fichier);
      champs.video_url = nouvelleVideo.url;
    } else if (videoService.retiree) {
      champs.video_url = null;
    }

    // 2) Enregistrer
    msg.textContent = "Enregistrement...";
    if (idService === null) {
      // Nouveau service : placé à la fin de la liste
      const dernier = await db.from("services").select("ordre").order("ordre", { ascending: false }).limit(1);
      if (dernier.error) throw dernier.error;
      champs.ordre = dernier.data.length ? dernier.data[0].ordre + 1 : 0;
      champs.visible = true;
      const r = await db.from("services").insert(champs);
      if (r.error) throw r.error;
    } else {
      const r = await db.from("services").update(champs).eq("id", idService).select("id");
      if (r.error) throw r.error;
      if (!r.data || !r.data.length) throw new Error("Modification refusée par la base de données.");
    }

    // 3) L'ancienne vidéo est remplacée ou retirée : on supprime son fichier
    if ((nouvelleVideo || videoService.retiree) && videoService.url) {
      const ancien = cheminVideo(videoService.url);
      if (ancien) await db.storage.from("videos").remove([ancien]);
    }
  } catch (err) {
    if (nouvelleVideo) await db.storage.from("videos").remove([nouvelleVideo.chemin]);   // rien d'orphelin
    msg.textContent = "Erreur : " + err.message;
    bouton.disabled = false;
    return;
  }

  const etaitModif = idService !== null;
  terminerEditionService();
  bouton.disabled = false;
  msg.textContent = etaitModif ? "Modifications enregistrées." : "Service publié.";
  chargerListeServices();
});

// ---------- Liste : ordre, modifier, masquer, supprimer ----------
async function majService(id, champs) {
  const { error } = await db.from("services").update(champs).eq("id", id);
  if (error) alert("Erreur : " + error.message);
  chargerListeServices();
}

// Échange deux services de place, en renumérotant tout (0, 1, 2...) pour éviter les égalités
async function deplacerService(liste, i, sens) {
  const j = i + sens;
  if (j < 0 || j >= liste.length) return;
  const nouvelOrdre = liste.slice();
  [nouvelOrdre[i], nouvelOrdre[j]] = [nouvelOrdre[j], nouvelOrdre[i]];
  for (let k = 0; k < nouvelOrdre.length; k++) {
    if (nouvelOrdre[k].ordre === k) continue;
    const { error } = await db.from("services").update({ ordre: k }).eq("id", nouvelOrdre[k].id);
    if (error) { alert("Erreur : " + error.message); break; }
  }
  chargerListeServices();
}

async function supprimerService(s) {
  if (!confirm("Supprimer définitivement « " + s.titre_fr + " » ?")) return;
  const { error } = await db.from("services").delete().eq("id", s.id);
  if (error) { alert("Erreur : " + error.message); return; }

  const chemin = cheminVideo(s.video_url);
  if (chemin) await db.storage.from("videos").remove([chemin]);

  if (idService === s.id) { terminerEditionService(); $("msg-service").textContent = ""; }
  chargerListeServices();
}

async function chargerListeServices() {
  const zone = $("liste-services");
  zone.innerHTML = "";
  const { data, error } = await db
    .from("services")
    .select("*")
    .order("ordre", { ascending: true })
    .order("id", { ascending: true });
  if (error) { zone.textContent = "Erreur : " + error.message; return; }
  if (!data.length) { zone.textContent = "Aucun service pour l'instant."; return; }

  data.forEach((s, i) => {
    const ligne = document.createElement("div");
    ligne.className = "admin-ligne";
    if (!s.visible) ligne.classList.add("masque");

    const titre = document.createElement("span");
    titre.textContent = s.titre_fr + (s.video_url ? " 🎬" : "") + (s.visible ? "" : " (masqué)");

    const haut = creerBouton("↑", () => deplacerService(data, i, -1));
    haut.disabled = i === 0;
    haut.setAttribute("aria-label", "Monter");
    const bas = creerBouton("↓", () => deplacerService(data, i, 1));
    bas.disabled = i === data.length - 1;
    bas.setAttribute("aria-label", "Descendre");

    ligne.append(
      titre,
      haut,
      bas,
      creerBouton("Modifier", () => commencerEditionService(s)),
      creerBouton(s.visible ? "Masquer" : "Afficher", () => majService(s.id, { visible: !s.visible })),
      creerBouton("Supprimer", () => supprimerService(s))
    );
    zone.appendChild(ligne);
  });
}