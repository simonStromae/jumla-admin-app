'use client';
import { useState, useEffect } from 'react';
import I from '../components/Icons.jsx';

const TYPE_LABELS = {
  commercial: 'Commercial',
  partenaire: 'Partenaire / Groupeur',
};

const STATUS_STYLES = {
  pending:  { bg: 'var(--warn-50,#fffbeb)',  color: 'var(--warn-700,#92400e)',  label: 'En attente' },
  approved: { bg: 'var(--ok-50,#f0fdf4)',    color: 'var(--ok-700,#15803d)',    label: 'Approuvée' },
  rejected: { bg: 'var(--bad-50,#fef2f2)',   color: 'var(--bad-700,#b91c1c)',   label: 'Refusée' },
};

function Badge({ status }) {
  const s = STATUS_STYLES[status] ?? STATUS_STYLES.pending;
  return (
    <span style={{
      display: 'inline-block', padding: '2px 10px', borderRadius: 20,
      fontSize: 11, fontWeight: 700, background: s.bg, color: s.color,
    }}>
      {s.label}
    </span>
  );
}

export default function UpgradeRequestsScreen() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [filter, setFilter]     = useState('pending');
  const [processing, setProcessing] = useState(null);
  const [noteModal, setNoteModal]   = useState(null); // { id, decision }
  const [adminNote, setAdminNote]   = useState('');
  const [msg, setMsg]               = useState('');

  const load = (status) => {
    setLoading(true);
    fetch(`/api/admin/upgrade-requests?status=${status}`)
      .then(r => r.json())
      .then(d => { setRequests(d.requests ?? []); setLoading(false); })
      .catch(() => setLoading(false));
  };

  useEffect(() => { load(filter); }, [filter]);

  const handleDecide = async (id, decision, note) => {
    setProcessing(id);
    setMsg('');
    try {
      const res = await fetch(`/api/admin/upgrade-requests/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, adminNote: note || null }),
      });
      if (!res.ok) {
        const d = await res.json();
        setMsg('error:' + (d.error ?? 'Erreur'));
      } else {
        setMsg('success:' + (decision === 'approved' ? 'Demande approuvée' : 'Demande refusée'));
        load(filter);
      }
    } catch {
      setMsg('error:Erreur réseau');
    }
    setProcessing(null);
    setNoteModal(null);
    setAdminNote('');
  };

  const openNote = (id, decision) => {
    setNoteModal({ id, decision });
    setAdminNote('');
  };

  const isError = msg.startsWith('error:');
  const msgText = msg.replace(/^(error|success):/, '');

  return (
    <div style={{ padding: '24px 32px', maxWidth: 900 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: 'var(--ink-900)' }}>
          Demandes de compte professionnel
        </h1>
      </div>

      {/* Filter tabs */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
        {[['pending','En attente'],['approved','Approuvées'],['rejected','Refusées'],['all','Toutes']].map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} style={{
            padding: '6px 16px', borderRadius: 20, border: '1px solid',
            borderColor: filter === k ? 'var(--brand-500)' : 'var(--border)',
            background: filter === k ? 'var(--brand-50)' : 'white',
            color: filter === k ? 'var(--brand-600)' : 'var(--ink-500)',
            fontSize: 13, fontWeight: filter === k ? 700 : 400, cursor: 'pointer',
          }}>{l}</button>
        ))}
      </div>

      {msg && (
        <div style={{
          marginBottom: 16, padding: '10px 16px', borderRadius: 10,
          background: isError ? 'var(--bad-50)' : 'var(--ok-50)',
          color: isError ? 'var(--bad-700)' : 'var(--ok-700)',
          fontSize: 13, fontWeight: 600,
        }}>{msgText}</div>
      )}

      {loading ? (
        <div style={{ color: 'var(--ink-400)', padding: 32, textAlign: 'center' }}>Chargement…</div>
      ) : requests.length === 0 ? (
        <div style={{ color: 'var(--ink-400)', padding: 32, textAlign: 'center', fontSize: 14 }}>
          Aucune demande {filter === 'pending' ? 'en attente' : ''}.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {requests.map(r => (
            <div key={r.id} style={{
              background: 'white', borderRadius: 16, border: '1px solid var(--border)',
              padding: '18px 20px', boxShadow: '0 1px 4px rgba(0,0,0,.04)',
            }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                    <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>{r.userName}</span>
                    <Badge status={r.status} />
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-500)', marginBottom: 4 }}>{r.userEmail}{r.userPhone ? ` · ${r.userPhone}` : ''}</div>
                  <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 8 }}>
                    <span style={{ fontSize: 12, color: 'var(--ink-600)' }}>
                      <strong>Type demandé :</strong> {TYPE_LABELS[r.requestedType] ?? r.requestedType}
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--ink-600)' }}>
                      <strong>Type actuel :</strong> {TYPE_LABELS[r.currentType] ?? r.currentType ?? 'standard'}
                    </span>
                    {r.companyName && (
                      <span style={{ fontSize: 12, color: 'var(--ink-600)' }}>
                        <strong>Société :</strong> {r.companyName}
                      </span>
                    )}
                    <span style={{ fontSize: 12, color: 'var(--ink-400)' }}>
                      {new Date(r.createdAt).toLocaleDateString('fr-CA', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </span>
                  </div>
                  {r.adminNote && (
                    <div style={{ marginTop: 8, fontSize: 12, color: 'var(--ink-500)', fontStyle: 'italic' }}>
                      Note admin : {r.adminNote}
                    </div>
                  )}
                </div>
                {r.status === 'pending' && (
                  <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                    <button
                      onClick={() => handleDecide(r.id, 'approved', '')}
                      disabled={processing === r.id}
                      style={{
                        padding: '8px 16px', borderRadius: 10, border: 'none',
                        background: 'var(--ok-600)', color: 'white',
                        fontSize: 13, fontWeight: 700, cursor: 'pointer',
                      }}
                    >
                      {processing === r.id ? '…' : 'Approuver'}
                    </button>
                    <button
                      onClick={() => openNote(r.id, 'rejected')}
                      disabled={processing === r.id}
                      style={{
                        padding: '8px 16px', borderRadius: 10, border: '1px solid var(--bad-300)',
                        background: 'white', color: 'var(--bad-600)',
                        fontSize: 13, fontWeight: 700, cursor: 'pointer',
                      }}
                    >
                      Refuser
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Refusal modal */}
      {noteModal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 1200,
          background: 'rgba(10,20,50,.55)', display: 'flex',
          alignItems: 'center', justifyContent: 'center', padding: 16,
        }}>
          <div style={{ background: 'white', borderRadius: 20, padding: 28, width: '100%', maxWidth: 420, boxShadow: '0 24px 60px rgba(0,0,0,.2)' }}>
            <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--ink-900)', marginBottom: 8 }}>Refuser la demande</div>
            <div style={{ fontSize: 13, color: 'var(--ink-500)', marginBottom: 16 }}>
              Vous pouvez ajouter une note optionnelle qui sera envoyée au client.
            </div>
            <textarea
              value={adminNote}
              onChange={e => setAdminNote(e.target.value)}
              placeholder="Motif du refus (optionnel)…"
              rows={3}
              style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 10, fontSize: 14, resize: 'none', boxSizing: 'border-box', outline: 'none' }}
            />
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button
                onClick={() => { setNoteModal(null); setAdminNote(''); }}
                style={{ flex: 1, padding: '11px', borderRadius: 10, border: '1px solid var(--border)', background: 'white', color: 'var(--ink-600)', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}
              >
                Annuler
              </button>
              <button
                onClick={() => handleDecide(noteModal.id, noteModal.decision, adminNote)}
                disabled={processing === noteModal.id}
                style={{ flex: 1, padding: '11px', borderRadius: 10, border: 'none', background: 'var(--bad-600)', color: 'white', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}
              >
                {processing === noteModal.id ? '…' : 'Confirmer le refus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
