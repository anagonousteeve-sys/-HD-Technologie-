// js/admin-catalogue.js : administration des produits et des formations
// À charger APRÈS admin.js (on réutilise $, MAX_PHOTOS, envoyerPhoto, cheminStockage, creerBouton, db)

/* =====================================================
   PRODUITS
   ===================================================== */

const TEXTE_LABEL_PROD = $("label-prod-photo").textContent;

let idProd = null;       // id du produit modifié (null = nouveau produit)
let photosProd = [];     // [{ url, apercu, fichier }] (fichier = null si la photo existe déjà)
let retireesProd = [];   // photos existantes retirées : fichiers à supprimer à l'enregistrement
let lignesProd = [];     // ids des lignes produit_images avant la modification

function boutonPhoto(texte, classe, action) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "photo-btn" + (classe ? " " + classe : "");
  b.textContent = texte;
  b.addEventListener("click", action);
  return b;
}

function dessinerGalerieProd() {
  const zone = $("prod-galerie");
  zone.innerHTML = "";

  const info = document.createElement("p");
  info.className = "galerie-info";
  info.textContent = photosProd.length + " / " + MAX_PHOTOS + " photos. La première est la couverture.";
  zone.appendChild(info);

  photosProd.forEach((p, i) => {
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
      actions.appendChild(boutonPhoto("Mettre en couverture", "", () => {
        const [photo] = photosProd.splice(i, 1);
        photosProd.unshift(photo);
        dessinerGalerieProd();
      }));
    }

    actions.appendChild(boutonPhoto("Retirer", "danger", () => {
      if (photosProd.length <= 1) {
        alert("Il faut garder au moins une photo. Ajoute-en une autre avant de retirer celle-ci.");
        return;
      }
      const [photo] = photosProd.splice(i, 1);
      if (photo.fichier) URL.revokeObjectURL(photo.apercu);   // nouvelle photo : rien à supprimer côté serveur
      else retireesProd.push(photo);                           // photo existante : supprimée à l'enregistrement
      dessinerGalerieProd();
    }));

    carte.append(img, actions);
    zone.appendChild(carte);
  });
}

// En mode modification, choisir des fichiers les ajoute à la galerie
$("prod-photo").addEventListener("change", (e) => {
  if (idProd === null) return;
  const fichiers = Array.from(e.target.files);
  e.target.value = "";
  for (const f of fichiers) {
    if (!f.type.startsWith("image/")) { alert("« " + f.name + " » n'est pas une image."); continue; }
    if (photosProd.length >= MAX_PHOTOS) { alert("Maximum " + MAX_PHOTOS + " photos."); break; }
    photosProd.push({ url: null, apercu: URL.createObjectURL(f), fichier: f });
  }
  dessinerGalerieProd();
});

async function commencerEditionProd(p) {
  const res = await db
    .from("produit_images")
    .select("id, image_url, ordre")
    .eq("produit_id", p.id)
    .order("ordre", { ascending: true });
  if (res.error) { alert("Erreur : " + res.error.message); return; }

  if (idProd !== null) terminerEditionProd();   // on ferme proprement une édition déjà en cours

  idProd = p.id;
  retireesProd = [];
  lignesProd = res.data.map((l) => l.id);
  if (res.data.length) {
    photosProd = res.data.map((l) => ({ url: l.image_url, apercu: l.image_url, fichier: null }));
  } else if (p.image_url) {
    photosProd = [{ url: p.image_url, apercu: p.image_url, fichier: null }];
  } else {
    photosProd = [];
  }

  $("prod-titre-fr").value = p.titre_fr || "";
  $("prod-desc-fr").value = p.description_fr || "";
  $("prod-titre-en").value = p.titre_en || "";
  $("prod-desc-en").value = p.description_en || "";
  $("prod-categorie-fr").value = p.categorie_fr || "";
  $("prod-categorie-en").value = p.categorie_en || "";
  $("prod-prix").value = p.prix || "";

  $("titre-produit").textContent = "Modifier : " + p.titre_fr;
  $("label-prod-photo").textContent = "Ajouter des photos (" + MAX_PHOTOS + " au total maximum)";
  $("prod-photo").required = false;
  $("prod-galerie").hidden = false;
  $("btn-produit").textContent = "Enregistrer les modifications";
  $("btn-annuler-produit").hidden = false;
  $("msg-produit").textContent = "";

  dessinerGalerieProd();
  $("section-produit").scrollIntoView({ behavior: "smooth", block: "start" });
}

function terminerEditionProd() {
  photosProd.forEach((p) => { if (p.fichier) URL.revokeObjectURL(p.apercu); });
  idProd = null;
  photosProd = [];
  retireesProd = [];
  lignesProd = [];
  $("form-produit").reset();
  $("titre-produit").textContent = "Publier un produit";
  $("label-prod-photo").textContent = TEXTE_LABEL_PROD;
  $("prod-photo").required = true;
  $("prod-galerie").hidden = true;
  $("prod-galerie").innerHTML = "";
  $("btn-produit").textContent = "Publier";
  $("btn-annuler-produit").hidden = true;
}

$("btn-annuler-produit").addEventListener("click", () => {
  terminerEditionProd();
  $("msg-produit").textContent = "";
});

// ---------- Enregistrer une modification ----------
async function enregistrerModifProd(msg, champs, anglaisPartiel) {
  const envoyes = [];          // fichiers envoyés pendant cette opération (pour nettoyer en cas d'échec)
  let baseModifiee = false;
  try {
    if (!photosProd.length) throw new Error("Garde au moins une photo.");

    // 1) Envoyer les nouvelles photos
    const nouvelles = photosProd.filter((p) => p.fichier);
    for (let k = 0; k < nouvelles.length; k++) {
      msg.textContent = "Envoi de la photo " + (k + 1) + " sur " + nouvelles.length + "...";
      const { chemin, url } = await envoyerPhoto(nouvelles[k].fichier, k);
      envoyes.push(chemin);
      nouvelles[k].url = url;
    }

    msg.textContent = "Enregistrement...";

    // 2) Insérer le nouveau jeu complet de lignes d'images, dans le nouvel ordre
    const lignes = photosProd.map((p, i) => ({ produit_id: idProd, image_url: p.url, ordre: i }));
    const ins = await db.from("produit_images").insert(lignes).select("id");
    if (ins.error) throw ins.error;
    const nouveauxIds = ins.data.map((l) => l.id);

    // 3) Mettre à jour le produit (la première photo devient la couverture)
    const maj = await db
      .from("produits")
      .update({ ...champs, image_url: photosProd[0].url })
      .eq("id", idProd)
      .select("id");
    if (maj.error || !maj.data || !maj.data.length) {
      await db.from("produit_images").delete().in("id", nouveauxIds);   // on annule l'étape 2
      throw maj.error || new Error("Modification refusée par la base de données.");
    }
    baseModifiee = true;

    // 4) Supprimer les anciennes lignes d'images
    if (lignesProd.length) {
      const sup = await db.from("produit_images").delete().in("id", lignesProd);
      if (sup.error) throw sup.error;
    }

    // 5) Supprimer du stockage les fichiers des photos retirées
    const chemins = retireesProd.map((p) => cheminStockage(p.url)).filter(Boolean);
    if (chemins.length) await db.storage.from("photos").remove(chemins);

    terminerEditionProd();
    msg.textContent = anglaisPartiel
      ? "Modifications enregistrées. Anglais ignoré : remplis le nom ET la description pour l'activer."
      : "Modifications enregistrées.";
    chargerListeProduits();
  } catch (err) {
    if (!baseModifiee && envoyes.length) {
      await db.storage.from("photos").remove(envoyes);   // rien n'a changé en base : on nettoie
      photosProd.forEach((p) => { if (p.fichier) p.url = null; });
    }
    msg.textContent = "Erreur : " + err.message;
  }
}

// ---------- Publier un nouveau produit ou enregistrer une modification ----------
$("form-produit").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("msg-produit");
  const bouton = $("btn-produit");

  // Règle "tout ou rien" pour l'anglais
  const titreEn = $("prod-titre-en").value.trim();
  const descEn = $("prod-desc-en").value.trim();
  const anglaisComplet = titreEn && descEn;
  const anglaisPartiel = (titreEn || descEn) && !anglaisComplet;

  const champs = {
    titre_fr: $("prod-titre-fr").value.trim(),
    description_fr: $("prod-desc-fr").value.trim() || null,
    titre_en: anglaisComplet ? titreEn : null,
    description_en: anglaisComplet ? descEn : null,
    categorie_fr: $("prod-categorie-fr").value.trim() || null,
    categorie_en: $("prod-categorie-en").value.trim() || null,
    prix: $("prod-prix").value.trim() || null
  };

  bouton.disabled = true;

  // --- Mode modification ---
  if (idProd !== null) {
    await enregistrerModifProd(msg, champs, anglaisPartiel);
    bouton.disabled = false;
    return;
  }

  // --- Mode nouveau produit ---
  const cheminsEnvoyes = [];
  msg.textContent = "Envoi en cours...";
  try {
    const fichiers = Array.from($("prod-photo").files);
    if (!fichiers.length) throw new Error("Choisis au moins une photo.");
    if (fichiers.length > MAX_PHOTOS) throw new Error("Maximum " + MAX_PHOTOS + " photos.");
    if (fichiers.some((f) => !f.type.startsWith("image/"))) {
      throw new Error("Tous les fichiers doivent être des images.");
    }

    // 1) Réduire et envoyer chaque photo, l'une après l'autre
    const urls = [];
    for (let i = 0; i < fichiers.length; i++) {
      msg.textContent = "Envoi de la photo " + (i + 1) + " sur " + fichiers.length + "...";
      const { chemin, url } = await envoyerPhoto(fichiers[i], i);
      cheminsEnvoyes.push(chemin);
      urls.push(url);
    }

    // 2) Créer le produit : image_url = première photo (couverture)
    const ajout = await db.from("produits").insert({
      ...champs,
      image_url: urls[0],
      ordre: 0,
      visible: true
    }).select("id").single();
    if (ajout.error) throw ajout.error;

    // 3) Enregistrer toutes les images
    const lignes = urls.map((u, i) => ({ produit_id: ajout.data.id, image_url: u, ordre: i }));
    const imgs = await db.from("produit_images").insert(lignes);
    if (imgs.error) {
      await db.from("produits").delete().eq("id", ajout.data.id);   // on annule le produit
      throw imgs.error;
    }

    e.target.reset();
    msg.textContent = anglaisPartiel
      ? "Publié. Anglais ignoré : remplis le nom ET la description pour l'activer."
      : "Publié (" + urls.length + " photo" + (urls.length > 1 ? "s" : "") + ").";
    chargerListeProduits();
  } catch (err) {
    if (cheminsEnvoyes.length) await db.storage.from("photos").remove(cheminsEnvoyes);
    msg.textContent = "Erreur : " + err.message;
  } finally {
    bouton.disabled = false;
  }
});

// ---------- Liste : modifier, masquer, supprimer ----------
async function majProduit(id, champs) {
  const { error } = await db.from("produits").update(champs).eq("id", id);
  if (error) alert("Erreur : " + error.message);
  chargerListeProduits();
}

async function supprimerProduit(p) {
  if (!confirm("Supprimer définitivement « " + p.titre_fr + " » ?")) return;

  // 1) Lister les images AVANT la suppression (la base les efface en cascade)
  const liste = await db.from("produit_images").select("image_url").eq("produit_id", p.id);
  const urls = (liste.data || []).map((i) => i.image_url);
  if (p.image_url) urls.push(p.image_url);
  const chemins = [...new Set(urls.map(cheminStockage).filter(Boolean))];

  // 2) Supprimer le produit
  const { error } = await db.from("produits").delete().eq("id", p.id);
  if (error) { alert("Erreur : " + error.message); return; }

  // 3) Supprimer les fichiers
  if (chemins.length) await db.storage.from("photos").remove(chemins);

  if (idProd === p.id) { terminerEditionProd(); $("msg-produit").textContent = ""; }
  chargerListeProduits();
}

async function chargerListeProduits() {
  const zone = $("liste-produits");
  zone.innerHTML = "";
  const { data, error } = await db
    .from("produits")
    .select("*")
    .order("date_ajout", { ascending: false });
  if (error) { zone.textContent = "Erreur : " + error.message; return; }

  // Suggestions de catégories dans le formulaire (évite « Caméras » et « caméras » en double)
  const suggestions = $("liste-categories");
  suggestions.innerHTML = "";
  [...new Set(data.map((p) => p.categorie_fr).filter(Boolean))].forEach((c) => {
    const o = document.createElement("option");
    o.value = c;
    suggestions.appendChild(o);
  });

  if (!data.length) { zone.textContent = "Aucun produit pour l'instant."; return; }

  data.forEach((p) => {
    const ligne = document.createElement("div");
    ligne.className = "admin-ligne";

    const titre = document.createElement("span");
    titre.textContent = p.titre_fr + " (" + (p.prix || "sur devis") + (p.visible ? "" : ", masqué") + ")";

    ligne.append(
      titre,
      creerBouton("Modifier", () => commencerEditionProd(p)),
      creerBouton(p.visible ? "Masquer" : "Afficher", () => majProduit(p.id, { visible: !p.visible })),
      creerBouton("Supprimer", () => supprimerProduit(p))
    );
    zone.appendChild(ligne);
  });
}

/* =====================================================
   FORMATIONS
   ===================================================== */
let idFormation = null;   // id de la formation modifiée (null = nouvelle formation)

// Image en cours d'édition : url = image déjà enregistrée, fichier = nouvelle image choisie,
// retiree = on veut supprimer l'image enregistrée
let imageFormation = { url: null, fichier: null, retiree: false };
let apercuBlob = null;    // adresse temporaire de l'aperçu d'une nouvelle image

function viderApercuBlob() {
  if (apercuBlob) { URL.revokeObjectURL(apercuBlob); apercuBlob = null; }
}

function montrerApercuFormation(src) {
  $("fo-apercu").hidden = !src;
  $("fo-apercu-img").src = src || "";
}

$("fo-image").addEventListener("change", (e) => {
  const f = e.target.files[0];
  if (!f) return;
  if (!f.type.startsWith("image/")) {
    alert("« " + f.name + " » n'est pas une image.");
    e.target.value = "";
    return;
  }
  viderApercuBlob();
  imageFormation.fichier = f;
  imageFormation.retiree = false;
  apercuBlob = URL.createObjectURL(f);
  montrerApercuFormation(apercuBlob);
});

$("fo-retirer-image").addEventListener("click", () => {
  $("fo-image").value = "";
  viderApercuBlob();
  if (imageFormation.fichier) {
    // On annule la nouvelle image : retour à l'ancienne (s'il y en a une)
    imageFormation.fichier = null;
    montrerApercuFormation(imageFormation.url);
  } else {
    // On supprimera l'image enregistrée à l'enregistrement
    imageFormation.retiree = !!imageFormation.url;
    montrerApercuFormation(null);
  }
});

function terminerEditionFormation() {
  viderApercuBlob();
  idFormation = null;
  imageFormation = { url: null, fichier: null, retiree: false };
  $("form-formation").reset();
  montrerApercuFormation(null);
  $("titre-formation").textContent = "Publier une formation";
  $("btn-formation").textContent = "Publier";
  $("btn-annuler-formation").hidden = true;
}

function commencerEditionFormation(f) {
  viderApercuBlob();
  idFormation = f.id;
  imageFormation = { url: f.image_url || null, fichier: null, retiree: false };
  $("fo-image").value = "";
  montrerApercuFormation(f.image_url);

  $("fo-titre-fr").value = f.titre_fr || "";
  $("fo-desc-fr").value = f.description_fr || "";
  $("fo-titre-en").value = f.titre_en || "";
  $("fo-desc-en").value = f.description_en || "";
  $("fo-categorie").value = f.categorie === "stage" ? "stage" : "formation";
  $("fo-duree-fr").value = f.duree_fr || "";
  $("fo-duree-en").value = f.duree_en || "";
  $("fo-lieu").value = f.lieu || "";
  $("fo-prix").value = f.prix || "";

  $("titre-formation").textContent = "Modifier : " + f.titre_fr;
  $("btn-formation").textContent = "Enregistrer les modifications";
  $("btn-annuler-formation").hidden = false;
  $("msg-formation").textContent = "";
  $("section-formation").scrollIntoView({ behavior: "smooth", block: "start" });
}

$("btn-annuler-formation").addEventListener("click", () => {
  terminerEditionFormation();
  $("msg-formation").textContent = "";
});

$("form-formation").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("msg-formation");
  const bouton = $("btn-formation");

  const titreEn = $("fo-titre-en").value.trim();
  const descEn = $("fo-desc-en").value.trim();
  const anglaisComplet = titreEn && descEn;
  const anglaisPartiel = (titreEn || descEn) && !anglaisComplet;

  const champs = {
    titre_fr: $("fo-titre-fr").value.trim(),
    description_fr: $("fo-desc-fr").value.trim() || null,
    titre_en: anglaisComplet ? titreEn : null,
    description_en: anglaisComplet ? descEn : null,
    categorie: $("fo-categorie").value,
    duree_fr: $("fo-duree-fr").value.trim() || null,
    duree_en: $("fo-duree-en").value.trim() || null,
    lieu: $("fo-lieu").value.trim() || null,
    prix: $("fo-prix").value.trim() || null
  };

  bouton.disabled = true;
  let nouvelleImage = null;   // { chemin, url } si une image est envoyée

  try {
    // 1) Image : nouvelle, retirée, ou inchangée (on ne touche alors pas à image_url)
    if (imageFormation.fichier) {
      msg.textContent = "Envoi de l'image...";
      nouvelleImage = await envoyerPhoto(imageFormation.fichier, 0);
      champs.image_url = nouvelleImage.url;
    } else if (imageFormation.retiree) {
      champs.image_url = null;
    }

    // 2) Enregistrer
    msg.textContent = "Enregistrement...";
    if (idFormation === null) {
      const r = await db.from("formations").insert({ ...champs, ordre: 0, visible: true });
      if (r.error) throw r.error;
    } else {
      const r = await db.from("formations").update(champs).eq("id", idFormation).select("id");
      if (r.error) throw r.error;
      if (!r.data || !r.data.length) throw new Error("Modification refusée par la base de données.");
    }

    // 3) L'ancienne image est remplacée ou retirée : on supprime son fichier
    if ((nouvelleImage || imageFormation.retiree) && imageFormation.url) {
      const ancien = cheminStockage(imageFormation.url);
      if (ancien) await db.storage.from("photos").remove([ancien]);
    }
  } catch (err) {
    if (nouvelleImage) await db.storage.from("photos").remove([nouvelleImage.chemin]);   // rien d'orphelin
    msg.textContent = "Erreur : " + err.message;
    bouton.disabled = false;
    return;
  }

  const etaitModif = idFormation !== null;
  terminerEditionFormation();
  bouton.disabled = false;
  msg.textContent = (etaitModif ? "Modifications enregistrées." : "Publiée.") +
    (anglaisPartiel ? " Anglais ignoré : remplis le titre ET la description pour l'activer." : "");
  chargerListeFormations();
});

async function majFormation(id, champs) {
  const { error } = await db.from("formations").update(champs).eq("id", id);
  if (error) alert("Erreur : " + error.message);
  chargerListeFormations();
}

async function supprimerFormation(f) {
  if (!confirm("Supprimer définitivement « " + f.titre_fr + " » ?")) return;
  const { error } = await db.from("formations").delete().eq("id", f.id);
  if (error) { alert("Erreur : " + error.message); return; }

  const chemin = cheminStockage(f.image_url);
  if (chemin) await db.storage.from("photos").remove([chemin]);

  if (idFormation === f.id) { terminerEditionFormation(); $("msg-formation").textContent = ""; }
  chargerListeFormations();
}

async function chargerListeFormations() {
  const zone = $("liste-formations");
  zone.innerHTML = "";
  const { data, error } = await db
    .from("formations")
    .select("*")
    .order("date_ajout", { ascending: false });
  if (error) { zone.textContent = "Erreur : " + error.message; return; }
  if (!data.length) { zone.textContent = "Aucune formation pour l'instant."; return; }

  data.forEach((f) => {
    const ligne = document.createElement("div");
    ligne.className = "admin-ligne";
    if (!f.visible) ligne.classList.add("masque");

    const titre = document.createElement("span");
    titre.textContent = f.titre_fr +
      " [" + (f.categorie === "stage" ? "Stage" : "Formation") + "]" +
      (f.visible ? "" : " (masquée)");

    ligne.append(
      titre,
      creerBouton("Modifier", () => commencerEditionFormation(f)),
      creerBouton(f.visible ? "Masquer" : "Afficher", () => majFormation(f.id, { visible: !f.visible })),
      creerBouton("Supprimer", () => supprimerFormation(f))
    );
    zone.appendChild(ligne);
  });
}