// Outils des comptes QR Point (page « Comptes et accès », onglet QR Point). Aucun mot de passe n'est gardé ici.

// Adresse où le client se connecte. Le domaine qr-point.agence-elite.fr n'est pas encore branché : on donne
// l'adresse qui marche déjà dès la mise en ligne. À remplacer par https://qr-point.agence-elite.fr ensuite.
export const LIEN_CONNEXION_QRPOINT = 'https://saas.agence-elite.fr/qrpoint';

const ALPHABET_LETTRES = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
const ALPHABET_CHIFFRES = '23456789';

// Mot de passe provisoire robuste, tiré au hasard par le navigateur (crypto), sans caractères qui se confondent
// (0/O, 1/l/I). 12 caractères, toujours des lettres et des chiffres.
export function genererMotDePasse(longueur = 12, aleatoire = (n) => crypto.getRandomValues(new Uint32Array(n))) {
  const tous = ALPHABET_LETTRES + ALPHABET_CHIFFRES;
  for (;;) {
    const nombres = aleatoire(longueur);
    const mdp = Array.from(nombres, (n) => tous[n % tous.length]).join('');
    if (/[a-z]/i.test(mdp) && /[0-9]/.test(mdp)) return mdp;
  }
}

// Mêmes règles que la base (qrpoint_mot_de_passe_refus) : on prévient avant l'envoi.
export function refusMotDePasse(mdp) {
  const m = String(mdp ?? '');
  if (m.length < 10) return 'Mot de passe trop court : 10 caractères au moins';
  if (new TextEncoder().encode(m).length > 72) return 'Mot de passe trop long : 72 caractères au plus';
  if (!/[A-Za-z]/.test(m) || !/[0-9]/.test(m)) return 'Le mot de passe doit contenir des lettres et des chiffres';
  if (/^(.)\1+$/.test(m)) return 'Mot de passe trop simple';
  return '';
}

export function messageTransmission({ nom, email, motDePasse, lien = LIEN_CONNEXION_QRPOINT, nouveau = false }) {
  return [
    `Bonjour${nom ? ` ${nom}` : ''}, ${nouveau ? 'voici un nouveau mot de passe provisoire pour votre compte QR Point.' : 'votre compte QR Point a été créé.'}`,
    '',
    'Voici vos identifiants de connexion :',
    `Adresse e-mail : ${email}`,
    `Mot de passe provisoire : ${motDePasse}`,
    `Lien de connexion : ${lien}`,
    '',
    'Lors de votre première connexion, le système vous demandera de modifier votre mot de passe.',
  ].join('\n');
}

// Messages lisibles (pas de texte technique) ; la base renvoie déjà des phrases simples en français.
export function messageErreur(err) {
  const m = String(err?.message ?? err ?? '');
  if (/could not find the function|schema cache|does not exist/i.test(m)) return 'La base n’est pas encore à jour pour les comptes QR Point (mise à jour à appliquer).';
  if (/permission refusée|permission denied|super/i.test(m)) return 'Action réservée au super administrateur.';
  if (/failed to fetch|network/i.test(m)) return 'Pas de connexion : vérifiez internet puis réessayez.';
  return m || 'Une erreur est survenue';
}
