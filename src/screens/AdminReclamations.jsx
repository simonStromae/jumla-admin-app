'use client';
import { useState, useEffect, useCallback } from 'react';
import I from '../components/Icons.jsx';

const TYPE_LABELS = {
  retard:    'Retard de livraison',
  endommage: 'Colis endommage',
  perdu:     'Colis perdu',
  autre:     'Autre probleme',
};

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
  if (!d) return '-';
  return new Date(d).toLocaleDateString('fr-CA', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

const FILTERS = [
  { id: 'all',      label: 'Toutes' },
  { id: 'ouverte',  label: 'Ouvertes' },
  { id: 'en_cours', label: 'En cours' },
  { id: 'resolue',  label: 'Resolues' },
  { id: 'rejetee',  label: 'Rejetees' },
];

export default function AdminReclamations() {
  const [reclamations, setReclamations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({ status: filter });
    if (search.trim()) params.set('q', search.trim());
    fetch(`/api/admin/reclamations?${params}`)
      .then(r => r.json())
      .then(d => { setReclamations(d.reclamations ?? []); setLoading(false); })
      .catch(() => setLoading(false));
  }, [filter, search]);

  useEffect(() => { load(); }, [load]);

  return (
    <div style={{ display: 'flex', gap: 0, minHeight: 'calc(100vh - 56px)' }}>
      {/* List panel */}
      <div style={{ flex: 1, minWidth: 0, padding: '28px 24px', overflowY: 'auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ fontSize: 20, fontWeight: 800, color: 'var(--ink-900)', margin: 0, letterSpacing: '-.02em' }}>
              Reclamations
            </h1>
            <p style={{ fontSize: 13, color: 'var(--ink-400)', margin: '3px 0 0' }}>
              {reclamations.length} resultat{reclamations.length !== 1 ? 's' : ''}
            </p>
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative' }}>
              <I.Search style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', width: 15, height: 15, color: 'var(--ink-400)' }} />
              <input
                className="input"
                placeholder="Rechercher client, colis..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && load()}
                style={{ paddingLeft: 32, fontSize: 13, width: 220 }}
              />
            </div>
            <button className="btn btn--ghost" onClick={load} style={{ fontSize: 13 }}>
              <I.Refresh style={{ width: 14, height: 14 }} />
            </button>
          </div>
        </div>

        {/* Filter tabs */}
        <div style={{ display: 'flex', gap: 4, marginBottom: 16, flexWrap: 'wrap' }}>
          {FILTERS.map(f => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              style={{
                padding: '5px 14px', borderRadius: 20, fontSize: 12, fontWeight: 600,
                border: `1px solid ${filter === f.id ? 'var(--brand-500)' : 'var(--border)'}`,
                background: filter === f.id ? 'var(--brand-50)' : 'var(--white)',
                color: filter === f.id ? 'var(--brand-700)' : 'var(--ink-500)',
                cursor: 'pointer', transition: 'all .12s',
              }}
            >
              {f.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 48, color: 'var(--ink-400)', fontSize: 13 }}>Chargement...</div>
        ) : reclamations.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 48, color: 'var(--ink-400)', fontSize: 13 }}>Aucune reclamation</div>
        ) : (
          <div className="card" style={{ overflow: 'hidden', padding: 0 }}>
            {reclamations.map((rec, i) => (
              <div
                key={rec.id}
                onClick={() => setSelected(rec.id === selected?.id ? null : rec)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 14, padding: '12px 16px',
                  borderBottom: i < reclamations.length - 1 ? '1px solid var(--border-soft)' : 'none',
                  cursor: 'pointer',
                  background: selected?.id === rec.id ? 'var(--brand-50)' : 'var(--white)',
                  transition: 'background .1s',
                }}
              >
                <div style={{
                  width: 36, height: 36, borderRadius: 10, flexShrink: 0,
                  background: STATUS_CFG[rec.status]?.bg ?? 'var(--bg-soft)',
                  display: 'grid', placeItems: 'center',
                }}>
                  <I.Alert style={{ width: 16, height: 16, color: STATUS_CFG[rec.status]?.dot ?? 'var(--ink-400)' }} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                    <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--ink-900)' }}>{rec.clientName}</span>
                    {rec.trackingCode && (
                      <span style={{ fontSize: 11, fontFamily: 'var(--ff-mono)', color: 'var(--ink-400)', background: 'var(--bg-soft)', padding: '2px 7px', borderRadius: 5 }}>
                        {rec.trackingCode}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--ink-500)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {TYPE_LABELS[rec.type] ?? rec.type} &mdash; {rec.message.slice(0, 60)}{rec.message.length > 60 ? '...' : ''}
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
                  <StatusBadge status={rec.status} />
                  <span style={{ fontSize: 11, color: 'var(--ink-300)' }}>{fmtDate(rec.createdAt)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Detail panel */}
      {selected && (
        <DetailPanel
          key={selected.id}
          reclamation={selected}
          onClose={() => setSelected(null)}
          onUpdated={(updated) => {
            setReclamations(prev => prev.map(r => r.id === updated.id ? { ...r, ...updated } : r));
            setSelected(prev => ({ ...prev, ...updated }));
          }}
        />
      )}
    </div>
  );
}

function DetailPanel({ reclamation: initial, onClose, onUpdated }) {
  const [rec, setRec] = useState(initial);
  const [status, setStatus] = useState(initial.status);
  const [adminNote, setAdminNote] = useState(initial.adminNote ?? '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    try {
      const res = await fetch(`/api/admin/reclamations/${rec.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, adminNote: adminNote.trim() || null }),
      });
      if (res.ok) {
        const updated = { ...rec, status, adminNote: adminNote.trim() || null };
        setRec(updated);
        onUpdated(updated);
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{
      width: 400, flexShrink: 0, borderLeft: '1px solid var(--border)',
      background: 'var(--white)', display: 'flex', flexDirection: 'column',
      position: 'sticky', top: 0, maxHeight: '100vh', overflowY: 'auto',
    }}>
      {/* Header */}
      <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{
          width: 36, height: 36, borderRadius: 10, flexShrink: 0,
          background: STATUS_CFG[rec.status]?.bg ?? 'var(--bg-soft)',
          display: 'grid', placeItems: 'center',
        }}>
          <I.Alert style={{ width: 16, height: 16, color: STATUS_CFG[rec.status]?.dot ?? 'var(--ink-400)' }} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink-900)' }}>{rec.clientName}</div>
          <div style={{ fontSize: 12, color: 'var(--ink-400)' }}>{TYPE_LABELS[rec.type] ?? rec.type}</div>
        </div>
        <button className="icon-btn" onClick={onClose} title="Fermer">
          <I.Cross style={{ width: 16, height: 16 }} />
        </button>
      </div>

      {/* Body */}
      <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: 20, flex: 1 }}>
        {/* Client info */}
        <div style={{ background: 'var(--bg-soft)', borderRadius: 10, padding: '12px 14px', fontSize: 13 }}>
          <div style={{ marginBottom: 6 }}>
            <span style={{ color: 'var(--ink-400)', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em' }}>Client</span>
          </div>
          <div style={{ fontWeight: 600, color: 'var(--ink-900)' }}>{rec.clientName}</div>
          <div style={{ color: 'var(--ink-500)', marginTop: 2 }}>{rec.clientEmail}</div>
          {rec.clientPhone && <div style={{ color: 'var(--ink-500)', marginTop: 1 }}>{rec.clientPhone}</div>}
          {rec.trackingCode && (
            <div style={{ marginTop: 6, fontFamily: 'var(--ff-mono)', fontSize: 12, fontWeight: 700, color: 'var(--brand-600)', background: 'var(--brand-50)', padding: '4px 8px', borderRadius: 6, display: 'inline-block' }}>
              {rec.trackingCode}
            </div>
          )}
        </div>

        {/* Message */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', color: 'var(--ink-400)', marginBottom: 8 }}>Message</div>
          <div style={{ fontSize: 13, color: 'var(--ink-700)', lineHeight: 1.65, whiteSpace: 'pre-wrap', background: 'var(--bg-soft)', borderRadius: 8, padding: '12px 14px' }}>
            {rec.message}
          </div>
          <div style={{ fontSize: 11, color: 'var(--ink-300)', marginTop: 6 }}>
            Recu le {fmtDate(rec.createdAt)}
          </div>
        </div>

        <hr style={{ border: 'none', borderTop: '1px solid var(--border-soft)' }} />

        {/* Status change */}
        <div>
          <label style={{ display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', color: 'var(--ink-400)', marginBottom: 8 }}>
            Statut
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            {Object.entries(STATUS_CFG).map(([key, cfg]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatus(key)}
                style={{
                  padding: '8px 10px', borderRadius: 8,
                  border: `2px solid ${status === key ? cfg.dot : 'var(--border)'}`,
                  background: status === key ? cfg.bg : 'var(--white)',
                  color: status === key ? cfg.color : 'var(--ink-600)',
                  fontSize: 12, fontWeight: status === key ? 700 : 500,
                  cursor: 'pointer', textAlign: 'left', transition: 'all .1s',
                  display: 'flex', alignItems: 'center', gap: 6,
                }}
              >
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: cfg.dot, flexShrink: 0 }} />
                {cfg.label}
              </button>
            ))}
          </div>
        </div>

        {/* Admin note */}
        <div>
          <label style={{ display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', color: 'var(--ink-400)', marginBottom: 8 }}>
            Note interne (visible du client)
          </label>
          <textarea
            value={adminNote}
            onChange={e => setAdminNote(e.target.value)}
            placeholder="Reponse ou commentaire pour le client..."
            rows={4}
            maxLength={1000}
            className="input"
            style={{ width: '100%', resize: 'vertical', fontFamily: 'inherit', fontSize: 13, lineHeight: 1.6, boxSizing: 'border-box' }}
          />
          <div style={{ fontSize: 11, color: 'var(--ink-300)', textAlign: 'right', marginTop: 2 }}>{adminNote.length} / 1000</div>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="btn btn--brand"
          style={{ width: '100%', padding: '11px', fontSize: 14, fontWeight: 700 }}
        >
          {saving ? 'Enregistrement...' : saved ? 'Enregistre !' : 'Enregistrer et notifier'}
        </button>

        {saved && (
          <div style={{ padding: '10px 14px', background: 'var(--ok-50)', border: '1px solid var(--ok-100)', borderRadius: 8, color: 'var(--ok-700)', fontSize: 13, textAlign: 'center' }}>
            Client notifie par WhatsApp / email
          </div>
        )}
      </div>
    </div>
  );
}
