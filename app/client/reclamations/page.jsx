'use client';
import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

const TYPES = [
  { id: 'retard',    label: 'Retard de livraison' },
  { id: 'endommage', label: 'Colis endommage' },
  { id: 'perdu',     label: 'Colis perdu' },
  { id: 'autre',     label: 'Autre probleme' },
];

const STATUS_CFG = {
  ouverte:  { label: 'Ouverte',   bg: 'var(--bad-50)',  color: 'var(--bad-700)',  dot: 'var(--bad-500)' },
  en_cours: { label: 'En cours',  bg: 'var(--info-50)', color: 'var(--info-700)', dot: 'var(--info-500)' },
  resolue:  { label: 'Resolue',   bg: 'var(--ok-50)',   color: 'var(--ok-700)',   dot: 'var(--ok-500)' },
  rejetee:  { label: 'Rejetee',   bg: 'var(--bg-soft)', color: 'var(--ink-500)',  dot: 'var(--ink-300)' },
};

function StatusBadge({ status }) {
  const cfg = STATUS_CFG[status] ?? STATUS_CFG.ouverte;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      padding: '3px 10px', borderRadius: 20,
      fontSize: 11, fontWeight: 700,
      background: cfg.bg, color: cfg.color,
    }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: cfg.dot, flexShrink: 0 }} />
      {cfg.label}
    </span>
  );
}

function fmtDate(d) {
  if (!d) return '';
  return new Date(d).toLocaleDateString('fr-CA', { day: '2-digit', month: 'short', year: 'numeric' });
}

function ReclamationsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState('new');
  const [trackingCode, setTrackingCode] = useState(searchParams.get('code') ?? '');
  const [type, setType]       = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent]       = useState(false);
  const [error, setError]     = useState('');
  const [reclamations, setReclamations] = useState([]);
  const [loadingList, setLoadingList]   = useState(false);

  useEffect(() => {
    if (tab === 'list') {
      setLoadingList(true);
      fetch('/api/me/reclamations')
        .then(r => r.json())
        .then(d => setReclamations(d.reclamations ?? []))
        .catch(() => {})
        .finally(() => setLoadingList(false));
    }
  }, [tab]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!type || !message.trim()) return;
    setSending(true);
    setError('');
    try {
      const res = await fetch('/api/me/reclamation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackingCode: trackingCode.trim().toUpperCase() || null, type, message }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setError(j.error ?? 'Erreur inattendue. Reessayez.');
      } else {
        setSent(true);
      }
    } catch {
      setError('Erreur reseau. Verifiez votre connexion.');
    }
    setSending(false);
  };

  return (
    <div style={{ maxWidth: 600, width: '100%' }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--ink-900)', margin: '0 0 6px', letterSpacing: '-.02em' }}>
          Reclamations
        </h1>
        <p style={{ fontSize: 13.5, color: 'var(--ink-400)', margin: 0 }}>
          Signalez un probleme ou suivez vos dossiers en cours.
        </p>
      </div>

      {/* Tab switcher */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 24, background: 'var(--bg-soft)', borderRadius: 10, padding: 4 }}>
        {[
          { id: 'new',  label: 'Nouvelle reclamation' },
          { id: 'list', label: 'Mes dossiers' },
        ].map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            style={{
              flex: 1, padding: '8px', borderRadius: 7, fontSize: 13, fontWeight: 600,
              border: 'none', cursor: 'pointer',
              background: tab === t.id ? 'var(--white)' : 'transparent',
              color: tab === t.id ? 'var(--ink-900)' : 'var(--ink-500)',
              boxShadow: tab === t.id ? '0 1px 4px rgba(0,0,0,.08)' : 'none',
              transition: 'all .12s',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'new' && (
        sent ? (
          <div style={{ background: 'var(--ok-50)', border: '1px solid var(--ok-200)', borderRadius: 14, padding: '36px 28px', textAlign: 'center' }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>✅</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--ok-700)', marginBottom: 8 }}>Reclamation envoyee</div>
            <p style={{ fontSize: 13, color: 'var(--ok-600)', margin: '0 0 20px' }}>
              Nous avons bien recu votre message. Notre equipe vous contactera dans les 24-48 heures.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <button
                onClick={() => { setSent(false); setType(''); setMessage(''); setTrackingCode(''); }}
                className="btn btn--ghost"
                style={{ fontSize: 13 }}
              >
                Nouvelle reclamation
              </button>
              <button
                onClick={() => { setSent(false); setTab('list'); }}
                className="btn btn--brand"
                style={{ fontSize: 13, padding: '10px 20px' }}
              >
                Voir mes dossiers
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--ink-400)', marginBottom: 6 }}>
                Code colis (facultatif)
              </label>
              <input
                value={trackingCode}
                onChange={e => setTrackingCode(e.target.value.toUpperCase())}
                placeholder="JMS-12345"
                className="input"
                style={{ width: '100%', fontFamily: 'var(--ff-mono)', fontSize: 14, fontWeight: 600, letterSpacing: '.04em', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--ink-400)', marginBottom: 8 }}>
                Type de probleme <span style={{ color: 'var(--bad-500)' }}>*</span>
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {TYPES.map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setType(opt.id)}
                    style={{
                      padding: '10px 14px',
                      border: `2px solid ${type === opt.id ? 'var(--brand-500)' : 'var(--border)'}`,
                      borderRadius: 10,
                      background: type === opt.id ? 'var(--brand-50)' : 'white',
                      color: type === opt.id ? 'var(--brand-700)' : 'var(--ink-700)',
                      fontSize: 13, fontWeight: type === opt.id ? 700 : 500,
                      cursor: 'pointer', textAlign: 'left',
                      transition: 'all .15s',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--ink-400)', marginBottom: 6 }}>
                Votre message <span style={{ color: 'var(--bad-500)' }}>*</span>
              </label>
              <textarea
                value={message}
                onChange={e => setMessage(e.target.value)}
                placeholder="Decrivez le probleme en detail : date estimee, etat du colis, circonstances..."
                rows={5}
                maxLength={2000}
                className="input"
                style={{ width: '100%', resize: 'vertical', fontFamily: 'inherit', fontSize: 13.5, lineHeight: 1.6, boxSizing: 'border-box' }}
              />
              <div style={{ fontSize: 11, color: 'var(--ink-300)', textAlign: 'right', marginTop: 4 }}>
                {message.length} / 2000
              </div>
            </div>
            {error && (
              <div style={{ padding: '12px 16px', background: 'var(--bad-50)', border: '1px solid var(--bad-100)', borderRadius: 8, color: 'var(--bad-700)', fontSize: 13, fontWeight: 500 }}>
                {error}
              </div>
            )}
            <button
              type="submit"
              className="btn btn--brand"
              disabled={sending || !type || !message.trim()}
              style={{ width: '100%', padding: '13px', fontSize: 14, fontWeight: 700 }}
            >
              {sending ? 'Envoi en cours...' : 'Envoyer la reclamation'}
            </button>
          </form>
        )
      )}

      {tab === 'list' && (
        <div>
          {loadingList ? (
            <div style={{ textAlign: 'center', padding: 48, color: 'var(--ink-400)', fontSize: 13 }}>Chargement...</div>
          ) : reclamations.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 48, color: 'var(--ink-400)', fontSize: 13 }}>
              <div style={{ fontSize: 32, marginBottom: 12 }}>📭</div>
              Aucune reclamation pour l'instant.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {reclamations.map(rec => (
                <div key={rec.id} style={{
                  background: 'var(--white)', border: '1px solid var(--border)',
                  borderRadius: 12, padding: '14px 16px',
                }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--ink-900)' }}>
                          {TYPES.find(t => t.id === rec.type)?.label ?? rec.type}
                        </span>
                        {rec.trackingCode && (
                          <span style={{ fontSize: 11, fontFamily: 'var(--ff-mono)', color: 'var(--ink-400)', background: 'var(--bg-soft)', padding: '2px 7px', borderRadius: 5 }}>
                            {rec.trackingCode}
                          </span>
                        )}
                      </div>
                      <p style={{ fontSize: 13, color: 'var(--ink-500)', margin: '0 0 8px', lineHeight: 1.5 }}>
                        {rec.message.slice(0, 120)}{rec.message.length > 120 ? '...' : ''}
                      </p>
                      {rec.adminNote && (
                        <div style={{ background: 'var(--info-50)', border: '1px solid var(--info-100)', borderRadius: 8, padding: '10px 12px', fontSize: 12.5, color: 'var(--info-700)', marginBottom: 8 }}>
                          <strong>Reponse de notre equipe :</strong> {rec.adminNote}
                        </div>
                      )}
                      <div style={{ fontSize: 11, color: 'var(--ink-300)' }}>
                        Soumis le {fmtDate(rec.createdAt)}
                        {rec.resolvedAt ? ` · Traite le ${fmtDate(rec.resolvedAt)}` : ''}
                      </div>
                    </div>
                    <StatusBadge status={rec.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function ReclamationsPage() {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '32px 16px 80px' }}>
      <Suspense><ReclamationsContent /></Suspense>
    </div>
  );
}
