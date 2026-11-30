import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useDonnees, useEspace } from '../../noyau/espace.jsx';
import { formatDate, formatDateHeure } from '../../noyau/format.js';
import { Badge, Bouton, Champ, DataTable, Erreur, MenuActions, Modale, StatCard } from '../../ui/composants.jsx';
import { confirmer } from '../../../ui.jsx';
import { genererMotDePasse, LIEN_CONNEXION_QRPOINT, messageErreur, messageTransmission, refusMotDePasse } from './outilsComptesQrPoint.js';

// Comptes QR Point (Juste, 2026-11-30) : seul le super admin les crée, ici. Le compte est créé par la base
// (fonction qrpoint_admin_creer_compte) : adresse déjà confirmée, AUCUN e-mail envoyé, mot de passe provisoire
// à changer à la première connexion (contrôlé par la base). Le mot de passe provisoire n'est gardé que dans
// cette page, le temps de le copier : jamais enregistré, jamais dans le journal, effacé à la fermeture.


const ETATS = {
  actif: ['Actif', 'vert'],
  mot_de_passe_requis: ['Mot de passe à changer', 'attention'],
  activation_expiree: ['Activation expirée', 'alerte'],
  suspendu: ['Suspendu', 'alerte'],
  supprime: ['Supprimé', 'neutre'],
};

async function copier(texte) {
  try {
    await navigator.clipboard.writeText(texte);
    return true;
  } catch {
    const zone = document.createElement('textarea');
    zone.value = texte;
    zone.setAttribute('readonly', '');
    zone.style.position = 'fixed';
    zone.style.opacity = '0';
    document.body.appendChild(zone);
    zone.select();
    const ok = document.execCommand?.('copy');
    zone.remove();
    return Boolean(ok);
  }
}

function ChampMotDePasse({ mode, setMode, mdp, setMdp }) {
  return (
    <fieldset className="droits-module qp-admin-mdp">
      <legend>Mot de passe provisoire</legend>
      <label className="case"><input type="radio" name="mode-mdp" checked={mode === 'auto'} onChange={() => { setMode('auto'); setMdp(genererMotDePasse()); }} /> Créé automatiquement (conseillé)</label>
      <label className="case"><input type="radio" name="mode-mdp" checked={mode === 'manuel'} onChange={() => { setMode('manuel'); setMdp(''); }} /> Je le choisis</label>
      {mode === 'auto' ? (
        <div className="qp-admin-genere">
          <code>{mdp}</code>
          <Bouton type="button" icone="repeter" onClick={() => setMdp(genererMotDePasse())}>Un autre</Bouton>
        </div>
      ) : (
        <Champ libelle="Mot de passe provisoire" aide="10 caractères au moins, avec des lettres et des chiffres.">
          <input value={mdp} onChange={(e) => setMdp(e.target.value)} required minLength={10} maxLength={72} autoComplete="new-password" spellCheck={false} />
        </Champ>
      )}
    </fieldset>
  );
}

function ModaleCreer({ onFermer, onCree }) {
  const { api } = useEspace();
  const [v, setV] = useState({ nom: '', email: '', telephone: '', entreprise: '', note: '' });
  const [mode, setMode] = useState('auto');
  const [mdp, setMdp] = useState(() => genererMotDePasse());
  const [erreur, setErreur] = useState('');
  const [chargement, setChargement] = useState(false);
  const envoi = useRef(false);
  const changer = (c) => (e) => setV((x) => ({ ...x, [c]: e.target.value }));
  const creer = async (e) => {
    e.preventDefault();
    if (envoi.current) return; // pas de double envoi
    const nom = v.nom.trim();
    const email = v.email.trim().toLowerCase();
    if (nom.length < 2) return setErreur('Indiquez le nom complet');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setErreur('Adresse e-mail invalide');
    const refus = refusMotDePasse(mdp);
    if (refus) return setErreur(refus);
    envoi.current = true;
    setChargement(true);
    setErreur('');
    try {
      const r = await api.rpc('qrpoint_admin_creer_compte', {
        p: { nom, email, telephone: v.telephone.trim() || null, entreprise: v.entreprise.trim() || null, note: v.note.trim() || null, mot_de_passe: mdp },
      });
      onCree({ nom: r.nom, email: r.email, motDePasse: mdp, expireLe: r.expire_le, etablissement: Boolean(r.etablissement_id) });
    } catch (err) {
      setErreur(messageErreur(err));
      envoi.current = false;
      setChargement(false);
    }
  };
  return (
    <Modale titre="Créer un compte QR Point" onFermer={chargement ? () => {} : onFermer}>
      <form className="formulaire" onSubmit={creer} noValidate>
        <p className="texte-doux">Aucun e-mail n’est envoyé. Vous copiez les identifiants à la fin et vous les donnez vous-même au client (WhatsApp ou autre).</p>
        <div className="grille-champs">
          <Champ libelle="Nom complet"><input value={v.nom} onChange={changer('nom')} required maxLength={120} autoFocus autoComplete="off" /></Champ>
          <Champ libelle="Adresse e-mail" aide="Le client s’en sert pour se connecter."><input type="email" value={v.email} onChange={changer('email')} required maxLength={254} autoComplete="off" /></Champ>
          <Champ libelle="Téléphone (facultatif)"><input inputMode="tel" value={v.telephone} onChange={changer('telephone')} maxLength={40} placeholder="+242 06 …" autoComplete="off" /></Champ>
          <Champ libelle="Entreprise ou établissement (facultatif)" aide="S’il est rempli, l’établissement QR Point est créé tout de suite."><input value={v.entreprise} onChange={changer('entreprise')} maxLength={120} autoComplete="off" /></Champ>
        </div>
        <Champ libelle="Note interne (facultatif)" aide="Visible seulement par Agence Elite.">
          <textarea rows={2} value={v.note} onChange={changer('note')} maxLength={1000} />
        </Champ>
        <ChampMotDePasse mode={mode} setMode={setMode} mdp={mdp} setMdp={setMdp} />
        <Erreur message={erreur} />
        <div className="actions">
          <Bouton type="button" onClick={onFermer} disabled={chargement}>Annuler</Bouton>
          <Bouton type="submit" variante="principal" chargement={chargement}>Créer le compte</Bouton>
        </div>
      </form>
    </Modale>
  );
}

// Identifiants à transmettre : montrés une seule fois. Fermés (et effacés de la page) au bout de 10 minutes.
function ModaleIdentifiants({ infos, onFermer }) {
  const [copie, setCopie] = useState('');
  useEffect(() => {
    const minuterie = setTimeout(onFermer, 10 * 60 * 1000);
    return () => clearTimeout(minuterie);
  }, [onFermer]);
  const message = messageTransmission({ ...infos });
  const bouton = (cle, libelle, texte) => (
    <Bouton type="button" icone={copie === cle ? 'coche' : 'copier'} onClick={async () => setCopie((await copier(texte)) ? cle : 'erreur')}>
      {copie === cle ? 'Copié' : libelle}
    </Bouton>
  );
  return (
    <Modale titre={infos.nouveau ? 'Nouveau mot de passe provisoire' : 'Compte QR Point créé'} onFermer={onFermer}>
      <div className="formulaire">
        <p className="qp-admin-alerte" role="status">Copiez ces informations maintenant : le mot de passe ne sera plus jamais affiché après la fermeture de cette fenêtre.</p>
        <dl className="qp-admin-identifiants">
          <dt>Client</dt><dd>{infos.nom}</dd>
          <dt>Adresse e-mail (identifiant)</dt><dd><code>{infos.email}</code></dd>
          <dt>Mot de passe provisoire</dt><dd><code>{infos.motDePasse}</code></dd>
          <dt>Lien de connexion</dt><dd><code>{LIEN_CONNEXION_QRPOINT}</code></dd>
          {infos.expireLe && <><dt>Valable jusqu’au</dt><dd>{formatDate(infos.expireLe)}</dd></>}
        </dl>
        <div className="actions qp-admin-copies">
          {bouton('email', 'Copier l’e-mail', infos.email)}
          {bouton('mdp', 'Copier le mot de passe', infos.motDePasse)}
          {bouton('identifiants', 'Copier les identifiants', `Adresse e-mail : ${infos.email}\nMot de passe provisoire : ${infos.motDePasse}`)}
          {bouton('message', 'Copier le message', message)}
        </div>
        {copie === 'erreur' && <Erreur message="Copie impossible : sélectionnez le texte à la main." />}
        <Champ libelle="Message prêt à envoyer"><textarea readOnly rows={8} value={message} onFocus={(e) => e.target.select()} /></Champ>
        <div className="actions"><Bouton type="button" variante="principal" onClick={onFermer}>J’ai copié, fermer</Bouton></div>
      </div>
    </Modale>
  );
}

function ModaleModifier({ compte, onFermer, onFait }) {
  const { api } = useEspace();
  const [v, setV] = useState({ nom: compte.nom ?? '', telephone: compte.telephone ?? '', entreprise: compte.entreprise ?? '', note: compte.note_admin ?? '' });
  const [erreur, setErreur] = useState('');
  const [chargement, setChargement] = useState(false);
  const changer = (c) => (e) => setV((x) => ({ ...x, [c]: e.target.value }));
  return (
    <Modale titre={`Fiche de ${compte.nom}`} onFermer={onFermer}>
      <form
        className="formulaire"
        onSubmit={async (e) => {
          e.preventDefault();
          if (chargement) return;
          setChargement(true);
          setErreur('');
          try {
            await api.rpc('qrpoint_admin_modifier', { p_user_id: compte.id, p: v });
            onFait('Fiche enregistrée');
          } catch (err) {
            setErreur(messageErreur(err));
            setChargement(false);
          }
        }}
      >
        <dl className="qp-admin-identifiants">
          <dt>Adresse e-mail</dt><dd>{compte.email}</dd>
          <dt>Créé le</dt><dd>{formatDateHeure(compte.cree_le)}{compte.cree_par ? ` par ${compte.cree_par}` : ''}</dd>
          <dt>Activé le</dt><dd>{compte.active_le ? formatDateHeure(compte.active_le) : 'pas encore'}</dd>
          <dt>Dernière connexion</dt><dd>{compte.derniere_connexion ? formatDateHeure(compte.derniere_connexion) : 'jamais'}</dd>
          {compte.motif && <><dt>Motif de suspension</dt><dd>{compte.motif}</dd></>}
        </dl>
        <div className="grille-champs">
          <Champ libelle="Nom complet"><input value={v.nom} onChange={changer('nom')} required maxLength={120} /></Champ>
          <Champ libelle="Téléphone"><input inputMode="tel" value={v.telephone} onChange={changer('telephone')} maxLength={40} /></Champ>
          <Champ libelle="Entreprise"><input value={v.entreprise} onChange={changer('entreprise')} maxLength={120} /></Champ>
        </div>
        <Champ libelle="Note interne"><textarea rows={3} value={v.note} onChange={changer('note')} maxLength={1000} /></Champ>
        <Erreur message={erreur} />
        <div className="actions"><Bouton type="button" onClick={onFermer}>Fermer</Bouton><Bouton type="submit" variante="principal" chargement={chargement}>Enregistrer</Bouton></div>
      </form>
    </Modale>
  );
}

const ACTIONS_JOURNAL = {
  creation: 'Compte créé', modification: 'Fiche modifiée', suspension: 'Compte suspendu', reactivation: 'Compte réactivé',
  reinitialisation: 'Nouveau mot de passe provisoire', forcer_changement: 'Changement de mot de passe demandé',
  revocation_sessions: 'Sessions coupées', suppression: 'Compte supprimé', activation: 'Mot de passe changé par le client',
};

function ModaleHistorique({ compte, onFermer }) {
  const { api } = useEspace();
  const { donnees: journal, chargement, erreur } = useDonnees(() => api.rpc('qrpoint_admin_journal', { p_user_id: compte?.id ?? null, p_limite: 200 }), [compte?.id]);
  return (
    <Modale titre={compte ? `Historique · ${compte.nom}` : 'Historique des comptes QR Point'} onFermer={onFermer}>
      {chargement && <p className="texte-doux">Chargement…</p>}
      <Erreur message={erreur ? messageErreur(erreur) : ''} />
      {!chargement && !erreur && (journal?.length ? (
        <ol className="qp-admin-journal">
          {journal.map((j) => (
            <li key={j.id}>
              <strong>{ACTIONS_JOURNAL[j.action] ?? j.action}</strong>
              <small className="texte-doux bloc">
                {formatDateHeure(j.cree_le)} · {j.admin ?? 'le client'}{!compte && j.email ? ` · ${j.email}` : ''}
                {j.details?.motif ? ` · motif : ${j.details.motif}` : ''}
                {j.details?.champs ? ` · ${j.details.champs.join(', ')}` : ''}
              </small>
            </li>
          ))}
        </ol>
      ) : <p className="texte-doux">Rien pour l’instant.</p>)}
    </Modale>
  );
}

export default function QrPointComptes() {
  const { api, roleEditeur, notifier } = useEspace();
  const superAdmin = roleEditeur === 'super_admin';
  const { donnees: comptes, chargement, erreur, recharger } = useDonnees(
    () => (superAdmin ? api.rpc('qrpoint_admin_comptes') : Promise.resolve([])),
    [superAdmin]
  );
  const [modale, setModale] = useState(null);
  const [erreurAction, setErreurAction] = useState('');
  const liste = useMemo(() => comptes ?? [], [comptes]);
  const chiffres = useMemo(() => ({
    total: liste.filter((c) => c.statut !== 'supprime').length,
    actifs: liste.filter((c) => c.etat === 'actif').length,
    attente: liste.filter((c) => c.etat === 'mot_de_passe_requis' || c.etat === 'activation_expiree').length,
    suspendus: liste.filter((c) => c.etat === 'suspendu').length,
  }), [liste]);

  if (!superAdmin) {
    return <p className="texte-doux">Les comptes QR Point sont gérés par le super administrateur.</p>;
  }

  const fait = (message) => {
    setModale(null);
    if (message) notifier(message);
    recharger();
  };
  // Geste sensible : confirmation, puis appel à la base (qui revérifie tout).
  const geste = async (c, { titre, message, effet, ok, danger = true, motif, saisie, appel, succes }) => {
    setErreurAction('');
    const r = await confirmer(message, { titre, objet: `${c.nom} · ${c.email}`, effet, ok, danger, motif, saisie });
    if (!r) return;
    try {
      await appel(r);
      fait(succes);
    } catch (err) {
      setErreurAction(messageErreur(err));
    }
  };
  const nouveauMotDePasse = async (c) => {
    const motDePasse = genererMotDePasse();
    await geste(c, {
      titre: 'Nouveau mot de passe provisoire ?',
      message: 'L’ancien mot de passe ne marchera plus. Le client devra choisir le sien à sa prochaine connexion.',
      effet: 'Ses sessions ouvertes sont coupées.',
      ok: 'Créer le mot de passe',
      danger: false,
      appel: async () => {
        const r = await api.rpc('qrpoint_admin_reinitialiser', { p_user_id: c.id, p_mot_de_passe: motDePasse, p_expire_jours: 14 });
        setTimeout(() => setModale({ type: 'identifiants', infos: { nom: r.nom, email: r.email, motDePasse, expireLe: r.expire_le, nouveau: true } }), 0);
      },
      succes: '',
    });
  };

  return (
    <div className="qp-admin">
      <div className="titre-ligne">
        <p className="texte-doux">Comptes créés par Agence Elite. Aucun e-mail automatique : vous transmettez vous-même les identifiants.</p>
        <span className="actions">
          <Bouton icone="activite" onClick={() => setModale({ type: 'historique', compte: null })}>Historique</Bouton>
          <Bouton variante="principal" icone="plus" onClick={() => setModale({ type: 'creer' })}>Créer un compte QR Point</Bouton>
        </span>
      </div>
      <div className="grille-stats">
        <StatCard libelle="Comptes" valeur={chiffres.total} icone="comptes" />
        <StatCard libelle="Actifs" valeur={chiffres.actifs} ton="vert" icone="coche" />
        <StatCard libelle="Mot de passe à changer" valeur={chiffres.attente} ton="attention" icone="cle" />
        <StatCard libelle="Suspendus" valeur={chiffres.suspendus} ton="alerte" icone="alerte" />
      </div>
      <Erreur message={erreur ? messageErreur(erreur) : erreurAction} />
      <DataTable
        chargement={chargement}
        lignes={liste}
        rechercher={(c) => `${c.nom} ${c.email} ${c.telephone ?? ''} ${c.entreprise ?? ''}`}
        placeholder="Nom, e-mail, téléphone, entreprise"
        triInitial={{ id: 'cree', sens: 'desc' }}
        filtres={[{ id: 'etat', libelle: 'État', options: Object.entries(ETATS).map(([id, [l]]) => [id, l]), appliquer: (c, v) => c.etat === v }]}
        vide="Aucun compte QR Point pour l’instant. Créez le premier avec « Créer un compte QR Point »."
        colonnes={[
          {
            id: 'personne', libelle: 'Client', tri: (c) => c.nom.toLowerCase(),
            rendu: (c) => <span><strong>{c.nom}</strong><small className="texte-doux bloc">{c.email}{c.telephone ? ` · ${c.telephone}` : ''}</small></span>,
          },
          { id: 'entreprise', libelle: 'Entreprise', tri: (c) => c.entreprise ?? '', rendu: (c) => c.entreprise ?? <span className="texte-doux">—</span> },
          {
            id: 'etat', libelle: 'État', tri: (c) => c.etat,
            rendu: (c) => {
              const [libelle, ton] = ETATS[c.etat] ?? [c.etat, 'neutre'];
              return <><Badge ton={ton}>{libelle}</Badge>{c.etat === 'mot_de_passe_requis' && c.temporaire_expire_le && <small className="texte-doux bloc">provisoire jusqu’au {formatDate(c.temporaire_expire_le)}</small>}</>;
            },
          },
          { id: 'etablissements', libelle: 'Établissements', tri: (c) => c.etablissements, rendu: (c) => c.etablissements },
          { id: 'cree', libelle: 'Créé le', tri: (c) => c.cree_le, rendu: (c) => <span>{formatDate(c.cree_le)}<small className="texte-doux bloc">{c.cree_par ?? ''}</small></span> },
          { id: 'activation', libelle: 'Activé le', tri: (c) => c.active_le ?? '', rendu: (c) => (c.active_le ? formatDate(c.active_le) : <span className="texte-doux">pas encore</span>) },
          { id: 'connexion', libelle: 'Dernière connexion', tri: (c) => c.derniere_connexion ?? '', rendu: (c) => (c.derniere_connexion ? formatDateHeure(c.derniere_connexion) : <span className="texte-doux">jamais</span>) },
          {
            id: 'actions', libelle: '', classe: 'cellule-actions',
            rendu: (c) => (
              <MenuActions
                actions={[
                  { libelle: 'Voir et modifier la fiche', icone: 'document', onClick: () => setModale({ type: 'modifier', compte: c }) },
                  { libelle: 'Historique', icone: 'activite', onClick: () => setModale({ type: 'historique', compte: c }) },
                  c.statut !== 'supprime' && { libelle: 'Nouveau mot de passe provisoire', icone: 'cle', onClick: () => nouveauMotDePasse(c) },
                  c.statut === 'actif' && c.etat === 'actif' && {
                    libelle: 'Demander un nouveau mot de passe', icone: 'repeter',
                    onClick: () => geste(c, { titre: 'Demander un nouveau mot de passe ?', message: 'Le client garde son mot de passe pour se connecter, puis doit en choisir un nouveau avant d’accéder à son espace.', effet: 'Ses sessions ouvertes sont coupées.', ok: 'Demander', danger: false, appel: () => api.rpc('qrpoint_admin_forcer_changement', { p_user_id: c.id }), succes: 'Changement de mot de passe demandé' }),
                  },
                  c.statut !== 'supprime' && {
                    libelle: 'Couper les sessions', icone: 'sortie',
                    onClick: () => geste(c, { titre: 'Couper les sessions ?', message: 'Le client devra se reconnecter sur tous ses appareils.', ok: 'Couper', danger: false, appel: () => api.rpc('qrpoint_admin_revoquer_sessions', { p_user_id: c.id }), succes: 'Sessions coupées' }),
                  },
                  c.statut === 'actif' && {
                    libelle: 'Suspendre', icone: 'alerte', danger: true,
                    onClick: () => geste(c, { titre: 'Suspendre ce compte ?', message: 'Le client ne pourra plus se connecter ni utiliser QR Point. Ses QR codes imprimés continuent de marcher pour ses clients. Aucune donnée n’est effacée.', effet: 'Vous pourrez le réactiver à tout moment.', ok: 'Suspendre', motif: true, appel: (r) => api.rpc('qrpoint_admin_suspendre', { p_user_id: c.id, p_motif: r.motif }), succes: 'Compte suspendu' }),
                  },
                  c.statut === 'suspendu' && {
                    libelle: 'Réactiver', icone: 'coche',
                    onClick: () => geste(c, { titre: 'Réactiver ce compte ?', message: 'Le client retrouve son accès et toutes ses données.', ok: 'Réactiver', danger: false, appel: () => api.rpc('qrpoint_admin_reactiver', { p_user_id: c.id }), succes: 'Compte réactivé' }),
                  },
                  c.statut !== 'supprime' && {
                    libelle: 'Supprimer le compte', icone: 'fermer', danger: true,
                    onClick: () => geste(c, { titre: 'Supprimer ce compte ?', message: 'L’accès est fermé pour de bon. Les QR codes, avis et statistiques sont gardés (rien n’est effacé).', effet: 'Pour confirmer, tapez l’adresse e-mail du compte.', ok: 'Supprimer', saisie: c.email, appel: () => api.rpc('qrpoint_admin_supprimer', { p_user_id: c.id, p_confirmation: c.email }), succes: 'Compte supprimé' }),
                  },
                ]}
              />
            ),
          },
        ]}
      />
      {modale?.type === 'creer' && (
        <ModaleCreer onFermer={() => setModale(null)} onCree={(infos) => { recharger(); setModale({ type: 'identifiants', infos }); }} />
      )}
      {modale?.type === 'identifiants' && <ModaleIdentifiants infos={modale.infos} onFermer={() => setModale(null)} />}
      {modale?.type === 'modifier' && <ModaleModifier compte={modale.compte} onFermer={() => setModale(null)} onFait={fait} />}
      {modale?.type === 'historique' && <ModaleHistorique compte={modale.compte} onFermer={() => setModale(null)} />}
    </div>
  );
}
