import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { genererMotDePasse, LIEN_CONNEXION_QRPOINT, messageErreur, messageTransmission, refusMotDePasse } from '../src/saas/modules/editeur/outilsComptesQrPoint.js';

// Comptes QR Point créés par le super admin (centre d'administration Agence Elite).
describe('Comptes QR Point : mot de passe provisoire', () => {
  test('généré : 12 caractères, lettres et chiffres, sans caractères qui se confondent, accepté par les règles', () => {
    for (let i = 0; i < 200; i += 1) {
      const m = genererMotDePasse();
      expect(m).toHaveLength(12);
      expect(m).toMatch(/[a-z]/i);
      expect(m).toMatch(/[0-9]/);
      expect(m).not.toMatch(/[0O1lI]/);
      expect(refusMotDePasse(m)).toBe('');
    }
    expect(new Set(Array.from({ length: 50 }, () => genererMotDePasse())).size).toBe(50);
  });

  test('un tirage sans chiffre est refait (jamais un mot de passe sans chiffre)', () => {
    let appel = 0;
    const faux = (n) => { appel += 1; return Array.from({ length: n }, (_, i) => (appel === 1 ? 0 : i * 7)); };
    const m = genererMotDePasse(12, faux);
    expect(appel).toBe(2);
    expect(m).toMatch(/[0-9]/);
  });

  test('mêmes règles que la base : longueur, lettres et chiffres, pas un seul caractère répété', () => {
    expect(refusMotDePasse('abc123')).toMatch(/court/);
    expect(refusMotDePasse('abcdefghijkl')).toMatch(/lettres et des chiffres/);
    expect(refusMotDePasse('1234567890')).toMatch(/lettres et des chiffres/);
    expect(refusMotDePasse(`a1${'é'.repeat(40)}`)).toMatch(/long/);
    expect(refusMotDePasse('Bonjour2026')).toBe('');
  });
});

describe('Comptes QR Point : message de transmission et erreurs', () => {
  test('message fait sur place avec e-mail, mot de passe et lien, rien d’envoyé', () => {
    const m = messageTransmission({ nom: 'Awa Test', email: 'awa@exemple.test', motDePasse: 'Xy7kP2mQ9rTz' });
    expect(m).toContain('Bonjour Awa Test, votre compte QR Point a été créé.');
    expect(m).toContain('Adresse e-mail : awa@exemple.test');
    expect(m).toContain('Mot de passe provisoire : Xy7kP2mQ9rTz');
    expect(m).toContain(`Lien de connexion : ${LIEN_CONNEXION_QRPOINT}`);
    expect(m).toContain('le système vous demandera de modifier votre mot de passe');
    expect(messageTransmission({ email: 'a@b.test', motDePasse: 'x', nouveau: true })).toMatch(/^Bonjour, voici un nouveau mot de passe provisoire/);
  });

  test('erreurs en français simple', () => {
    expect(messageErreur(new Error('Could not find the function public.qrpoint_admin_comptes in the schema cache'))).toMatch(/pas encore à jour/);
    expect(messageErreur(new Error('Permission refusée'))).toMatch(/super administrateur/);
    expect(messageErreur(new Error('Failed to fetch'))).toMatch(/connexion/);
    expect(messageErreur(new Error('Un compte existe déjà avec cette adresse'))).toBe('Un compte existe déjà avec cette adresse');
  });

  test('la page ne garde jamais le mot de passe ailleurs qu’en mémoire et ne parle qu’à la base', () => {
    const src = ['QrPointComptes.jsx', 'outilsComptesQrPoint.js'].map((f) => readFileSync(`src/saas/modules/editeur/${f}`, 'utf8')).join('\n');
    expect(src).not.toMatch(/localStorage|sessionStorage|console\.|service_role|fetch\(|mailto:|wa\.me|signUp/);
    expect(src).toMatch(/qrpoint_admin_creer_compte/);
    const page = readFileSync('src/saas/modules/editeur/ComptesEditeur.jsx', 'utf8');
    expect(page).toMatch(/<QrPointComptes \/>/);
    expect(page).toMatch(/'qrpoint', 'QR Point'/);
  });
});
