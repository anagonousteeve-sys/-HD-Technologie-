// js/admin.js : espace administrateur
const $ = (id) => document.getElementById(id);
const MAX_PHOTOS = 10;
const TEXTE_LABEL_PUBLIER = $("label-photo").textContent;
const MSG_REGLE_BASE = "Opération refusée par la base de données : ajoute les règles (policies) sur la table realisation_images.";

// ---------- État connecté / non connecté ----------
async function afficherEtat() {
  const { data } = await db.auth.getSession();
  const connecte = !!data.session;
  $("connexion").hidden = connecte;
  $("tableau").hidden = !connecte;
  $("btn-deconnexion").hidden = !connecte;
  if (connecte) {
    chargerStats();
    chargerListe();
    remplirReglages();
    if (typeof chargerListeProduits === "function") chargerListeProduits();
    if (typeof chargerListeFormations === "function") chargerListeFormations();
    if (typeof chargerListeServices === "function") chargerListeServices();
  }
}

// ---------- Connexion / déconnexion ----------
$("form-connexion").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("msg-connexion").textContent = "";
  const { error } = await db.auth.signInWithPassword({
    email: $("email").value.trim(),
    password: $("mdp").value
  });
  if (error) {
    $("msg-connexion").textContent = "Email ou mot de passe incorrect.";
    return;
  }
  $("mdp").value = "";
  $("mdp").type = "password";
  $("voir-mdp").checked = false;
  afficherEtat();
});

// B4 : afficher / cacher le mot de passe à la connexion
$("voir-mdp").addEventListener("change", (e) => {
  $("mdp").type = e.target.checked ? "text" : "password";
});

$("btn-deconnexion").addEventListener("click", async () => {
  await db.auth.signOut();
  afficherEtat();
});

// ---------- Statistiques ----------
async function chargerStats() {
  const t = await db.rpc("stats_visites");
  if (!t.error && t.data && t.data[0]) {
    $("stat-total").textContent = t.data[0].total;
    $("stat-uniques").textContent = t.data[0].uniques;
    $("stat-aujourdhui").textContent = t.data[0].aujourdhui;
  }
  const p = await db.rpc("stats_pages");
  const liste = $("stat-pages");
  liste.innerHTML = "";
  (p.data || []).forEach((l) => {
    const li = document.createElement("li");
    li.textContent = l.page + " : " + l.visites + " visites (" + l.uniques + " visiteurs)";
    liste.appendChild(li);
  });
}

// ---------- Réduire la photo avant l'envoi (connexions lentes) ----------
function reduireImage(fichier, max = 1280) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const ratio = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * ratio);
      c.height = Math.round(img.height * ratio);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error("Conversion impossible"))), "image/jpeg", 0.8);
    };
    img.onerror = () => reject(new Error("Image illisible"));
    img.src = URL.createObjectURL(fichier);
  });
}

// Chemin d'un fichier dans le bucket "photos", à partir de son adresse publique
function cheminStockage(url) {
  return (url || "").split("/photos/")[1] || null;
}

// Envoie une photo réduite dans le bucket et renvoie { chemin, url }
async function envoyerPhoto(fichier, indice) {
  const blob = await reduireImage(fichier);
  const chemin = Date.now() + "-" + indice + "-" + Math.random().toString(36).slice(2, 8) + ".jpg";
  const envoi = await db.storage.from("photos").upload(chemin, blob, { contentType: "image/jpeg" });
  if (envoi.error) throw envoi.error;
  return { chemin, url: db.storage.from("photos").getPublicUrl(chemin).data.publicUrl };
}

// ---------- Mode modification : état ----------
let idEdition = null;      // id de la réalisation modifiée (null = nouvelle publication)
let photosEdition = [];    // [{ url, apercu, fichier, enBase, ordreInitial }]
let photosRetirees = [];   // photos existantes à supprimer à l'enregistrement

function dessinerGalerie() {
  const zone = $("galerie-edition");
  zone.innerHTML = "";

  const info = document.createElement("p");
  info.className = "galerie-info";
  info.textContent = photosEdition.length + " / " + MAX_PHOTOS + " photos. La première est la couverture.";
  zone.appendChild(info);

  photosEdition.forEach((p, i) => {
    const carte = document.createElement("div");
    carte.className = "photo-edit" + (i === 0 ? " couverture" : "");

    const img = document.createElement("img");
    img.src = p.apercu;
    img.alt = "Photo " + (i + 1);

    const actions = document.createElement("div");
    actions.className = "photo-actions";

    if (i === 0) {
      const badge = document.createElement("span");
      badge.className = "photo-badge";
      badge.textContent = "Couverture";
      actions.appendChild(badge);
    } else {
      const bCouv = document.createElement("button");
      bCouv.type = "button";
      bCouv.className = "photo-btn";
      bCouv.textContent = "Mettre en couverture";
      bCouv.addEventListener("click", () => {
        const [photo] = photosEdition.splice(i, 1);
        photosEdition.unshift(photo);
        dessinerGalerie();
      });
      actions.appendChild(bCouv);
    }

    const bRetirer = document.createElement("button");
    bRetirer.type = "button";
    bRetirer.className = "photo-btn danger";
    bRetirer.textContent = "Retirer";
    bRetirer.addEventListener("click", () => {
      if (photosEdition.length <= 1) {
        alert("Il faut garder au moins une photo. Ajoute-en une autre avant de retirer celle-ci.");
        return;
      }
      const [photo] = photosEdition.splice(i, 1);
      if (photo.fichier) URL.revokeObjectURL(photo.apercu);   // nouvelle photo : rien à supprimer côté serveur
      else photosRetirees.push(photo);                         // photo existante : supprimée à l'enregistrement
      dessinerGalerie();
    });
    actions.appendChild(bRetirer);

    carte.append(img, actions);
    zone.appendChild(carte);
  });
}

// En mode modification, choisir des fichiers les ajoute à la galerie
$("photo").addEventListener("change", (e) => {
  if (idEdition === null) return;
  const fichiers = Array.from(e.target.files);
  e.target.value = "";
  for (const f of fichiers) {
    if (!f.type.startsWith("image/")) { alert("« " + f.name + " » n'est pas une image."); continue; }
    if (photosEdition.length >= MAX_PHOTOS) { alert("Maximum " + MAX_PHOTOS + " photos."); break; }
    photosEdition.push({ url: null, apercu: URL.createObjectURL(f), fichier: f, enBase: false, ordreInitial: null });
  }
  dessinerGalerie();
});

async function commencerEdition(r) {
  const res = await db
    .from("realisation_images")
    .select("image_url, ordre")
    .eq("realisation_id", r.id)
    .order("ordre", { ascending: true });
  if (res.error) { alert("Erreur : " + res.error.message); return; }

  // Si une édition était déjà en cours, on la ferme proprement
  if (idEdition !== null) terminerEdition();

  idEdition = r.id;
  photosRetirees = [];
  if (res.data.length) {
    photosEdition = res.data.map((i) => ({
      url: i.image_url, apercu: i.image_url, fichier: null, enBase: true, ordreInitial: i.ordre
    }));
  } else if (r.image_url) {
    // Ancienne réalisation : une seule photo, pas encore dans realisation_images
    photosEdition = [{ url: r.image_url, apercu: r.image_url, fichier: null, enBase: false, ordreInitial: null }];
  } else {
    photosEdition = [];
  }

  $("titre-fr").value = r.titre_fr || "";
  $("desc-fr").value = r.description_fr || "";
  $("titre-en").value = r.titre_en || "";
  $("desc-en").value = r.description_en || "";
  $("statut").value = r.statut || "termine";

  $("titre-publier").textContent = "Modifier : " + r.titre_fr;
  $("label-photo").textContent = "Ajouter des photos (" + MAX_PHOTOS + " au total maximum)";
  $("photo").required = false;
  $("galerie-edition").hidden = false;
  $("btn-publier").textContent = "Enregistrer les modifications";
  $("btn-annuler-edition").hidden = false;
  $("msg-publier").textContent = "";

  dessinerGalerie();
  $("section-publier").scrollIntoView({ behavior: "smooth", block: "start" });
}

function terminerEdition() {
  photosEdition.forEach((p) => { if (p.fichier) URL.revokeObjectURL(p.apercu); });
  idEdition = null;
  photosEdition = [];
  photosRetirees = [];
  $("form-publier").reset();
  $("titre-publier").textContent = "Publier une réalisation ou un projet en cours";
  $("label-photo").textContent = TEXTE_LABEL_PUBLIER;
  $("photo").required = true;
  $("galerie-edition").hidden = true;
  $("galerie-edition").innerHTML = "";
  $("btn-publier").textContent = "Publier";
  $("btn-annuler-edition").hidden = true;
}

$("btn-annuler-edition").addEventListener("click", () => {
  terminerEdition();
  $("msg-publier").textContent = "";
});

// ---------- Enregistrer une modification ----------
async function enregistrerModification(msg, champs, anglaisPartiel) {
  const cheminsEnvoyes = [];
  let baseModifiee = false;
  try {
    if (!photosEdition.length) throw new Error("Garde au moins une photo.");

    // 1) Envoyer les nouvelles photos
    const aEnvoyer = photosEdition.filter((p) => p.fichier);
    for (let k = 0; k < aEnvoyer.length; k++) {
      msg.textContent = "Envoi de la photo " + (k + 1) + " sur " + aEnvoyer.length + "...";
      const { chemin, url } = await envoyerPhoto(aEnvoyer[k].fichier, k);
      cheminsEnvoyes.push(chemin);
      aEnvoyer[k].url = url;
    }

    // 2) Mettre à jour la réalisation (la première photo devient la couverture)
    msg.textContent = "Enregistrement...";
    const maj = await db
      .from("realisations")
      .update({ ...champs, image_url: photosEdition[0].url })
      .eq("id", idEdition)
      .select("id");
    if (maj.error) throw maj.error;
    if (!maj.data || !maj.data.length) throw new Error("Modification refusée par la base de données.");
    baseModifiee = true;

    // 3) Supprimer les lignes des photos retirées
    const urlsRetirees = photosRetirees.filter((p) => p.enBase).map((p) => p.url);
    if (urlsRetirees.length) {
      const sup = await db
        .from("realisation_images")
        .delete()
        .eq("realisation_id", idEdition)
        .in("image_url", urlsRetirees)
        .select("image_url");
      if (sup.error) throw sup.error;
      if (!sup.data || sup.data.length !== urlsRetirees.length) throw new Error(MSG_REGLE_BASE);
    }

    // 4) Mettre à jour l'ordre des photos conservées, ajouter les nouvelles
    const aInserer = [];
    for (let i = 0; i < photosEdition.length; i++) {
      const p = photosEdition[i];
      if (!p.enBase) {
        aInserer.push({ realisation_id: idEdition, image_url: p.url, ordre: i });
      } else if (p.ordreInitial !== i) {
        const u = await db
          .from("realisation_images")
          .update({ ordre: i })
          .eq("realisation_id", idEdition)
          .eq("image_url", p.url)
          .select("image_url");
        if (u.error) throw u.error;
        if (!u.data || !u.data.length) throw new Error(MSG_REGLE_BASE);
      }
    }
    if (aInserer.length) {
      const ins = await db.from("realisation_images").insert(aInserer);
      if (ins.error) throw ins.error;
    }

    // 5) Supprimer du stockage les fichiers des photos retirées
    const chemins = photosRetirees.map((p) => cheminStockage(p.url)).filter(Boolean);
    if (chemins.length) await db.storage.from("photos").remove(chemins);

    terminerEdition();
    msg.textContent = anglaisPartiel
      ? "Modifications enregistrées. Anglais ignoré : remplis le titre ET la description pour l'activer."
      : "Modifications enregistrées.";
    chargerListe();
  } catch (err) {
    if (!baseModifiee) {
      // Rien n'a changé en base : on nettoie les fichiers déjà envoyés
      if (cheminsEnvoyes.length) await db.storage.from("photos").remove(cheminsEnvoyes);
      photosEdition.forEach((p) => { if (p.fichier) p.url = null; });
    }
    msg.textContent = "Erreur : " + err.message;
  }
}

// ---------- Publier une nouvelle réalisation ou enregistrer une modification ----------
$("form-publier").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("msg-publier");
  const formulaire = e.target;
  const bouton = $("btn-publier");

  // Règle "tout ou rien" pour l'anglais
  const titreEn = $("titre-en").value.trim();
  const descEn = $("desc-en").value.trim();
  const anglaisComplet = titreEn && descEn;
  const anglaisPartiel = (titreEn || descEn) && !anglaisComplet;

  const champs = {
    titre_fr: $("titre-fr").value.trim(),
    description_fr: $("desc-fr").value.trim() || null,
    titre_en: anglaisComplet ? titreEn : null,
    description_en: anglaisComplet ? descEn : null,
    statut: $("statut").value
  };

  bouton.disabled = true;

  // --- Mode modification ---
  if (idEdition !== null) {
    await enregistrerModification(msg, champs, anglaisPartiel);
    bouton.disabled = false;
    return;
  }

  // --- Mode nouvelle publication ---
  const cheminsEnvoyes = [];   // pour nettoyer en cas d'échec
  msg.textContent = "Envoi en cours...";
  try {
    const fichiers = Array.from($("photo").files);
    if (!fichiers.length) throw new Error("Choisis au moins une photo.");
    if (fichiers.length > MAX_PHOTOS) throw new Error("Maximum " + MAX_PHOTOS + " photos.");
    if (fichiers.some((f) => !f.type.startsWith("image/"))) {
      throw new Error("Tous les fichiers doivent être des images.");
    }

    // 1) Réduire et envoyer chaque photo, l'une après l'autre (ménage la connexion)
    const urls = [];
    for (let i = 0; i < fichiers.length; i++) {
      msg.textContent = "Envoi de la photo " + (i + 1) + " sur " + fichiers.length + "...";
      const { chemin, url } = await envoyerPhoto(fichiers[i], i);
      cheminsEnvoyes.push(chemin);
      urls.push(url);
    }

    // 2) Créer la réalisation : image_url = première photo (couverture)
    const ajout = await db.from("realisations").insert({
      ...champs,
      image_url: urls[0],
      ordre: 0,
      visible: true
    }).select("id").single();
    if (ajout.error) throw ajout.error;

    // 3) Enregistrer toutes les images (la première a ordre = 0)
    const lignes = urls.map((u, i) => ({ realisation_id: ajout.data.id, image_url: u, ordre: i }));
    const imgs = await db.from("realisation_images").insert(lignes);
    if (imgs.error) {
      await db.from("realisations").delete().eq("id", ajout.data.id);   // on annule la réalisation
      throw imgs.error;
    }

    formulaire.reset();
    msg.textContent = anglaisPartiel
      ? "Publié. Anglais ignoré : remplis le titre ET la description pour l'activer."
      : "Publié (" + urls.length + " photo" + (urls.length > 1 ? "s" : "") + ").";
    chargerListe();
  } catch (err) {
    // Échec : on supprime les fichiers déjà envoyés pour ne rien laisser d'orphelin
    if (cheminsEnvoyes.length) {
      await db.storage.from("photos").remove(cheminsEnvoyes);
    }
    msg.textContent = "Erreur : " + err.message;
  } finally {
    bouton.disabled = false;
  }
});

// ---------- Liste : modifier, changer le statut, masquer, supprimer ----------
function creerBouton(texte, action) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "btn btn-outline";
  b.textContent = texte;
  b.addEventListener("click", action);
  return b;
}

async function majRealisation(id, champs) {
  const { error } = await db.from("realisations").update(champs).eq("id", id);
  if (error) alert("Erreur : " + error.message);
  chargerListe();
}

// B3 : à la suppression, on supprime aussi TOUS les fichiers de la réalisation
async function supprimerRealisation(r) {
  if (!confirm("Supprimer définitivement « " + r.titre_fr + " » ?")) return;

  // 1) Lister les images AVANT la suppression (la base les efface en cascade)
  const liste = await db.from("realisation_images").select("image_url").eq("realisation_id", r.id);
  const urls = (liste.data || []).map((i) => i.image_url);
  if (r.image_url) urls.push(r.image_url);
  const chemins = [...new Set(urls.map(cheminStockage).filter(Boolean))];

  // 2) Supprimer la réalisation (les lignes realisation_images partent avec)
  const { error } = await db.from("realisations").delete().eq("id", r.id);
  if (error) { alert("Erreur : " + error.message); return; }

  // 3) Supprimer les fichiers (on ignore une éventuelle erreur)
  if (chemins.length) await db.storage.from("photos").remove(chemins);

  // Si on était en train de la modifier, on ferme le mode modification
  if (idEdition === r.id) { terminerEdition(); $("msg-publier").textContent = ""; }
  chargerListe();
}

async function chargerListe() {
  const zone = $("liste-realisations");
  zone.innerHTML = "";
  const { data, error } = await db
    .from("realisations")
    .select("*")
    .order("date_ajout", { ascending: false });
  if (error) { zone.textContent = "Erreur : " + error.message; return; }
  if (!data.length) { zone.textContent = "Aucune réalisation pour l'instant."; return; }

  data.forEach((r) => {
    const ligne = document.createElement("div");
    ligne.className = "admin-ligne";

    const titre = document.createElement("span");
    titre.textContent = r.titre_fr + " (" +
      (r.statut === "en_cours" ? "en cours" : "terminé") +
      (r.visible ? "" : ", masqué") + ")";

    ligne.append(
      titre,
      creerBouton("Modifier", () => commencerEdition(r)),
      creerBouton(r.statut === "en_cours" ? "Marquer terminé" : "Marquer en cours",
        () => majRealisation(r.id, { statut: r.statut === "en_cours" ? "termine" : "en_cours" })),
      creerBouton(r.visible ? "Masquer" : "Afficher",
        () => majRealisation(r.id, { visible: !r.visible })),
      creerBouton("Supprimer", () => supprimerRealisation(r))
    );
    zone.appendChild(ligne);
  });
}

// ---------- Infos du site (table reglages) ----------

// Vérifie qu'un lien est bien une page Facebook en https (même règle que le site public)
function lienFacebookValide(texte) {
  try {
    const u = new URL(texte);
    return u.protocol === "https:" && /(^|\.)(facebook\.com|fb\.com|fb\.me)$/.test(u.hostname);
  } catch (e) {
    return false;   // ce n'est pas une adresse valide
  }
}

async function remplirReglages() {
  const reglages = await chargerReglages();
  const val = (cle, lang) => (reglages[cle] && reglages[cle]["valeur_" + lang]) || "";
  $("reg-whatsapp").value = val("whatsapp", "fr");
  $("reg-telephone").value = val("telephone", "fr");
  $("reg-email").value = val("email", "fr");
  $("reg-facebook").value = val("facebook", "fr");
  $("reg-slogan-fr").value = val("slogan", "fr");
  $("reg-slogan-en").value = val("slogan", "en");
  for (let n = 1; n <= 3; n++) {
    $("ap" + n + "-fr").value = val("apropos_p" + n, "fr");
    $("ap" + n + "-en").value = val("apropos_p" + n, "en");
  }
}

$("form-reglages").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("msg-reglages");
  const wa = $("reg-whatsapp").value.trim();
  if (wa && !/^[0-9]{8,15}$/.test(wa)) {
    msg.textContent = "WhatsApp : chiffres seulement, avec l'indicatif (ex : 2290166227171).";
    return;
  }
  const tel = $("reg-telephone").value.trim();
  if (tel && !/^\+?[0-9][0-9 .()-]{6,20}$/.test(tel)) {
    msg.textContent = "Téléphone : chiffres seulement, avec ou sans + (ex : +229 01 66 22 71 71).";
    return;
  }
  const mail = $("reg-email").value.trim();
  const fb = $("reg-facebook").value.trim();
  if (fb && !lienFacebookValide(fb)) {
    msg.textContent = "Facebook : colle le lien complet de la page, qui commence par https:// (facebook.com, fb.com ou fb.me).";
    return;
  }
  const { error } = await db.from("reglages").upsert([
    { cle: "whatsapp", valeur_fr: wa, valeur_en: wa },
    { cle: "telephone", valeur_fr: tel, valeur_en: tel },
    { cle: "email", valeur_fr: mail, valeur_en: mail },
    { cle: "facebook", valeur_fr: fb, valeur_en: fb },
    { cle: "slogan", valeur_fr: $("reg-slogan-fr").value.trim(), valeur_en: $("reg-slogan-en").value.trim() }
  ]);
  msg.textContent = error ? "Erreur : " + error.message : "Enregistré.";
});

// ---------- Texte de la page À propos (clés apropos_p1 à p3) ----------
$("form-apropos").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("msg-apropos");
  const lignes = [];
  for (let n = 1; n <= 3; n++) {
    const fr = $("ap" + n + "-fr").value.trim();
    const en = $("ap" + n + "-en").value.trim();
    if (en && !fr) {
      msg.textContent = "Paragraphe " + n + " : écris d'abord la version française.";
      return;
    }
    lignes.push({ cle: "apropos_p" + n, valeur_fr: fr, valeur_en: en });
  }
  const { error } = await db.from("reglages").upsert(lignes);
  msg.textContent = error ? "Erreur : " + error.message : "Texte enregistré.";
});

// ---------- Changer le mot de passe (Supabase Auth, pas une table) ----------
$("form-mdp").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("msg-mdp");
  const a = $("mdp-nouveau").value;
  const b = $("mdp-confirm").value;
  if (a.length < 12) { msg.textContent = "12 caractères minimum."; return; }
  if (a !== b) { msg.textContent = "Les deux mots de passe sont différents."; return; }
  const { error } = await db.auth.updateUser({ password: a });
  if (error) { msg.textContent = "Erreur : " + error.message; return; }
  e.target.reset();
  msg.textContent = "Mot de passe changé.";
});

// ---------- Démarrage ----------
document.addEventListener("DOMContentLoaded", afficherEtat);