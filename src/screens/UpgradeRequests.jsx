'use client';
import { useState, useEffect, useCallback } from 'react';
import I from '../components/Icons.jsx';

const TYPE_LABELS = {
  commercial: 'Commercial',
  partenaire: 'Partenaire / Groupeur',
};

const STATUS_STYLES = {
  pending:  { bg: 'var(--warn-50,#fffbeb)',  color: 'var(--warn-700,#92400e)',  label: 'En attente' },
  approved: { bg: 'var(--ok-50,#f0fdf4)',    color: 'var(--ok-700,#15803d)',    label: 'Approuvee' },
  rejected: { bg: 'var(--bad-50,#fef2f2)',   color: 'var(--bad-700,#b91c1c)',   label: 'Refusee' },
};

const PARCEL_STATUS_LABELS = {
  enr: 'Enregistre', pret: 'Pret', envol: 'En vol', arrive: 'Arrive',
  livraison: 'En livraison', livre: 'Livre', annule: 'Annule',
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

function fmt(n) {
  if (!n) return '—';
  return new Intl.NumberFormat('fr-CA').format(n);
}

function fmtDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('fr-CA', { day: '2-digit', month: 'short', year: 'numeric' });
}

function KpiCard({ label, value, color }) {
  return (
    <div style={{
      flex: '1 1 140px', background: 'var(--bg-soft,#f8f9fb)', borderRadius: 12,
      padding: '12px 16px', border: '1px solid var(--border-soft,#e8ecf0)',
    }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-500)', textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: 4 }}>
        {label}
      </div>
      <div style={{ fontSize: 18, fontWeight: 800, color: color ?? 'var(--ink-900)', fontFamily: 'var(--font-mono,monospace)' }}>
        {value}
      </div>
    </div>
  );
}

function ClientDetailPanel({ request, onClose, onDecide, processing }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('paiements');
  const [noteModal, setNoteModal] = useState(null);
  const [adminNote, setAdminNote] = useState('');

  useEffect(() => {
    if (!request?.userId) return;
    setLoading(true);
    fetch(`/api/admin/clients/${request.userId}/summary`)
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, [request?.userId]);

  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Escape') onClose();
  }, [onClose]);

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const { user, stats, payments, parcels } = data ?? {};

  const panelStyle = {
    position: 'fixed', inset: 0, zIndex: 1100,
    display: 'flex', alignItems: 'flex-start', justifyContent: 'flex-end',
    background: 'rgba(10,20,50,.4)',
  };

  const sheetStyle = {
    width: '100%', maxWidth: 680, height: '100dvh',
    background: 'white', overflowY: 'auto',
    display: 'flex', flexDirection: 'column',
    boxShadow: '-8px 0 32px rgba(0,0,0,.12)',
  };

  const statusColor = user?.status === 'active' ? 'var(--ok-700)' : 'var(--bad-700)';
  const statusBg   = user?.status === 'active' ? 'var(--ok-50)' : 'var(--bad-50)';

  const isPending = request?.status === 'pending';

  return (
    <div style={panelStyle} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={sheetStyle}>
        {/* Header */}
        <div style={{
          padding: '20px 24px 16px', borderBottom: '1px solid var(--border,#e8ecf0)',
          position: 'sticky', top: 0, background: 'white', zIndex: 10,
          display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12,
        }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--ink-900)' }}>
                {request?.userName ?? '—'}
              </span>
              <Badge status={request?.status} />
              {user && (
                <span style={{
                  display: 'inline-block', padding: '2px 8px', borderRadius: 20,
                  fontSize: 11, fontWeight: 700, background: statusBg, color: statusColor,
                }}>
                  {user.status === 'active' ? 'Actif' : user.status}
                </span>
              )}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--ink-500)', marginTop: 4 }}>
              {request?.userEmail}
              {request?.userPhone ? ` · ${request.userPhone}` : ''}
              {user?.createdAt ? ` · Inscrit le ${fmtDate(user.createdAt)}` : ''}
            </div>
            {(request?.companyName || request?.billingAddress) && (
              <div style={{ marginTop: 6, fontSize: 12, color: 'var(--ink-600)' }}>
                {request.companyName && <span style={{ fontWeight: 700 }}>{request.companyName}</span>}
                {request.companyName && request.billingAddress ? ' — ' : ''}
                {request.billingAddress}
              </div>
            )}
            <div style={{ marginTop: 6, fontSize: 12, color: 'var(--ink-500)' }}>
              <strong>Demande :</strong> {TYPE_LABELS[request?.requestedType] ?? request?.requestedType}
              {' · '}
              <strong>Type actuel :</strong> {TYPE_LABELS[request?.currentType] ?? request?.currentType ?? 'standard'}
              {' · '}
              {fmtDate(request?.createdAt)}
            </div>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 6, color: 'var(--ink-400)', flexShrink: 0 }}
            aria-label="Fermer"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M18 6 6 18M6 6l12 12"/>
            </svg>
          </button>
        </div>

        <div style={{ flex: 1, padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 20 }}>
          {loading ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--ink-400)', fontSize: 13 }}>
              Chargement de la fiche client…
            </div>
          ) : !data || data.error ? (
            <div style={{ padding: 20, background: 'var(--bad-50)', borderRadius: 10, color: 'var(--bad-700)', fontSize: 13 }}>
              {data?.error ?? 'Impossible de charger la fiche.'}
            </div>
          ) : (
            <>
              {/* KPI row */}
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-500)', textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 10 }}>
                  Resume
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  <KpiCard label="Expeditions" value={fmt(stats.shipmentCount)} />
                  <KpiCard label="Volume total" value={stats.totalKg ? `${fmt(stats.totalKg)} kg` : '—'} />
                  <KpiCard label="Total facture" value={stats.totalXaf ? `${fmt(stats.totalXaf)} XAF` : '—'} />
                  <KpiCard
                    label="Solde impaye"
                    value={stats.unpaidXaf ? `${fmt(stats.unpaidXaf)} XAF` : '0'}
                    color={stats.unpaidXaf > 0 ? 'var(--bad-600)' : undefined}
                  />
                  <KpiCard
                    label="Delai moy. paiement"
                    value={stats.avgPaymentDays != null ? `${stats.avgPaymentDays} j` : '—'}
                    color={stats.avgPaymentDays != null && stats.avgPaymentDays > 7 ? 'var(--warn-700,#92400e)' : undefined}
                  />
                  <KpiCard
                    label="Paiements en retard"
                    value={fmt(stats.latePaymentCount)}
                    color={stats.latePaymentCount > 0 ? 'var(--bad-600)' : undefined}
                  />
                </div>
              </div>

              {/* Tabs */}
              <div>
                <div style={{ display: 'flex', gap: 4, marginBottom: 14, borderBottom: '1px solid var(--border,#e8ecf0)' }}>
                  {[['paiements', 'Paiements'], ['expeditions', 'Expeditions']].map(([k, l]) => (
                    <button key={k} onClick={() => setTab(k)} style={{
                      padding: '8px 16px', border: 'none', borderBottom: tab === k ? '2px solid var(--brand-500)' : '2px solid transparent',
                      background: 'none', color: tab === k ? 'var(--brand-600)' : 'var(--ink-500)',
                      fontSize: 13, fontWeight: tab === k ? 700 : 500, cursor: 'pointer',
                      marginBottom: -1,
                    }}>{l}</button>
                  ))}
                </div>

                {tab === 'paiements' && (
                  <div>
                    {payments.length === 0 ? (
                      <div style={{ fontSize: 13, color: 'var(--ink-400)', padding: '12px 0' }}>Aucun paiement.</div>
                    ) : (
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid var(--border,#e8ecf0)' }}>
                            {['Colis', 'Campagne', 'Montant (XAF)', 'Statut', 'Date', 'Paye le'].map(h => (
                              <th key={h} style={{ padding: '6px 8px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: 'var(--ink-400)', textTransform: 'uppercase', letterSpacing: '.04em', whiteSpace: 'nowrap' }}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {payments.map(p => (
                            <tr key={p.id} style={{ borderBottom: '1px solid var(--border-soft,#f0f2f5)' }}>
                              <td style={{ padding: '8px 8px', fontFamily: 'var(--font-mono,monospace)', fontSize: 11.5 }}>{p.trackingCode}</td>
                              <td style={{ padding: '8px 8px', color: 'var(--ink-500)' }}>{p.campaignCode ?? '—'}</td>
                              <td style={{ padding: '8px 8px', fontWeight: 700 }}>{fmt(p.amount)}</td>
                              <td style={{ padding: '8px 8px' }}>
                                <span style={{
                                  padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 700,
                                  background: p.status === 'completed' ? 'var(--ok-50)' : p.status === 'pending' ? 'var(--warn-50,#fffbeb)' : 'var(--bad-50)',
                                  color:      p.status === 'completed' ? 'var(--ok-700)' : p.status === 'pending' ? 'var(--warn-700,#92400e)' : 'var(--bad-700)',
                                }}>
                                  {p.status === 'completed' ? 'Paye' : p.status === 'pending' ? 'En attente' : p.status}
                                </span>
                              </td>
                              <td style={{ padding: '8px 8px', color: 'var(--ink-500)' }}>{fmtDate(p.createdAt)}</td>
                              <td style={{ padding: '8px 8px', color: 'var(--ink-500)' }}>{p.paidAt ? fmtDate(p.paidAt) : '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}

                {tab === 'expeditions' && (
                  <div>
                    {parcels.length === 0 ? (
                      <div style={{ fontSize: 13, color: 'var(--ink-400)', padding: '12px 0' }}>Aucune expedition.</div>
                    ) : (
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid var(--border,#e8ecf0)' }}>
                            {['Tracking', 'Campagne', 'Route', 'Poids', 'Montant', 'Statut', 'Date'].map(h => (
                              <th key={h} style={{ padding: '6px 8px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: 'var(--ink-400)', textTransform: 'uppercase', letterSpacing: '.04em', whiteSpace: 'nowrap' }}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {parcels.map(p => (
                            <tr key={p.id} style={{ borderBottom: '1px solid var(--border-soft,#f0f2f5)' }}>
                              <td style={{ padding: '8px 8px', fontFamily: 'var(--font-mono,monospace)', fontSize: 11.5 }}>{p.trackingCode}</td>
                              <td style={{ padding: '8px 8px', color: 'var(--ink-500)' }}>{p.campaignCode ?? '—'}</td>
                              <td style={{ padding: '8px 8px', color: 'var(--ink-500)', fontSize: 11.5 }}>
                                {p.origin && p.destination ? `${p.origin} → ${p.destination}` : '—'}
                              </td>
                              <td style={{ padding: '8px 8px' }}>{p.weightKg != null ? `${p.weightKg} kg` : '—'}</td>
                              <td style={{ padding: '8px 8px', fontWeight: 700 }}>{p.priceXaf ? fmt(p.priceXaf) : '—'}</td>
                              <td style={{ padding: '8px 8px' }}>
                                <span style={{ fontSize: 11.5, color: 'var(--ink-600)' }}>
                                  {PARCEL_STATUS_LABELS[p.status] ?? p.status}
                                </span>
                              </td>
                              <td style={{ padding: '8px 8px', color: 'var(--ink-500)' }}>{fmtDate(p.createdAt)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer — decision buttons */}
        {isPending && (
          <div style={{
            position: 'sticky', bottom: 0, padding: '16px 24px',
            borderTop: '1px solid var(--border,#e8ecf0)', background: 'white',
            display: 'flex', gap: 10, justifyContent: 'flex-end',
          }}>
            <button
              onClick={() => onDecide(request.id, 'approved', '')}
              disabled={processing === request.id}
              style={{
                padding: '10px 22px', borderRadius: 10, border: 'none',
                background: 'var(--ok-600)', color: 'white',
                fontSize: 13, fontWeight: 700, cursor: 'pointer',
              }}
            >
              {processing === request.id ? '…' : 'Approuver'}
            </button>
            <button
              onClick={() => setNoteModal({ id: request.id, decision: 'rejected' })}
              disabled={processing === request.id}
              style={{
                padding: '10px 22px', borderRadius: 10, border: '1px solid var(--bad-300)',
                background: 'white', color: 'var(--bad-600)',
                fontSize: 13, fontWeight: 700, cursor: 'pointer',
              }}
            >
              Refuser
            </button>
          </div>
        )}

        {/* Refusal note sub-modal */}
        {noteModal && (
          <div style={{
            position: 'fixed', inset: 0, zIndex: 1200,
            background: 'rgba(10,20,50,.55)', display: 'flex',
            alignItems: 'center', justifyContent: 'center', padding: 16,
          }}>
            <div style={{ background: 'white', borderRadius: 20, padding: 28, width: '100%', maxWidth: 420, boxShadow: '0 24px 60px rgba(0,0,0,.2)' }}>
              <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--ink-900)', marginBottom: 8 }}>Refuser la demande</div>
              <div style={{ fontSize: 13, color: 'var(--ink-500)', marginBottom: 16 }}>
                Vous pouvez ajouter une note optionnelle qui sera envoyee au client.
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
                  onClick={() => { onDecide(noteModal.id, noteModal.decision, adminNote); setNoteModal(null); setAdminNote(''); }}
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
    </div>
  );
}

export default function UpgradeRequestsScreen() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [filter, setFilter]     = useState('pending');
  const [processing, setProcessing] = useState(null);
  const [noteModal, setNoteModal]   = useState(null);
  const [adminNote, setAdminNote]   = useState('');
  const [msg, setMsg]               = useState('');
  const [detailRequest, setDetailRequest] = useState(null);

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
        setMsg('success:' + (decision === 'approved' ? 'Demande approuvee' : 'Demande refusee'));
        load(filter);
        if (detailRequest?.id === id) setDetailRequest(null);
      }
    } catch {
      setMsg('error:Erreur reseau');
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
        {[['pending','En attente'],['approved','Approuvees'],['rejected','Refusees'],['all','Toutes']].map(([k, l]) => (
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
              cursor: 'pointer', transition: 'box-shadow .15s',
            }}
              onClick={() => setDetailRequest(r)}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                    <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>{r.userName}</span>
                    <Badge status={r.status} />
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-500)', marginBottom: 4 }}>{r.userEmail}{r.userPhone ? ` · ${r.userPhone}` : ''}</div>
                  <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 8 }}>
                    <span style={{ fontSize: 12, color: 'var(--ink-600)' }}>
                      <strong>Type demande :</strong> {TYPE_LABELS[r.requestedType] ?? r.requestedType}
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--ink-600)' }}>
                      <strong>Type actuel :</strong> {TYPE_LABELS[r.currentType] ?? r.currentType ?? 'standard'}
                    </span>
                    {r.companyName && (
                      <span style={{ fontSize: 12, color: 'var(--ink-600)' }}>
                        <strong>Societe :</strong> {r.companyName}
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
                <div style={{ display: 'flex', gap: 8, flexShrink: 0, alignItems: 'center' }}>
                  <button
                    onClick={e => { e.stopPropagation(); setDetailRequest(r); }}
                    style={{
                      padding: '7px 14px', borderRadius: 10, border: '1px solid var(--border)',
                      background: 'white', color: 'var(--ink-600)',
                      fontSize: 12, fontWeight: 600, cursor: 'pointer',
                    }}
                  >
                    Voir la fiche
                  </button>
                  {r.status === 'pending' && (
                    <>
                      <button
                        onClick={e => { e.stopPropagation(); handleDecide(r.id, 'approved', ''); }}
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
                        onClick={e => { e.stopPropagation(); openNote(r.id, 'rejected'); }}
                        disabled={processing === r.id}
                        style={{
                          padding: '8px 16px', borderRadius: 10, border: '1px solid var(--bad-300)',
                          background: 'white', color: 'var(--bad-600)',
                          fontSize: 13, fontWeight: 700, cursor: 'pointer',
                        }}
                      >
                        Refuser
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Refusal modal (from list) */}
      {noteModal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 1200,
          background: 'rgba(10,20,50,.55)', display: 'flex',
          alignItems: 'center', justifyContent: 'center', padding: 16,
        }}>
          <div style={{ background: 'white', borderRadius: 20, padding: 28, width: '100%', maxWidth: 420, boxShadow: '0 24px 60px rgba(0,0,0,.2)' }}>
            <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--ink-900)', marginBottom: 8 }}>Refuser la demande</div>
            <div style={{ fontSize: 13, color: 'var(--ink-500)', marginBottom: 16 }}>
              Vous pouvez ajouter une note optionnelle qui sera envoyee au client.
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

      {/* Detail panel */}
      {detailRequest && (
        <ClientDetailPanel
          request={detailRequest}
          onClose={() => setDetailRequest(null)}
          onDecide={handleDecide}
          processing={processing}
        />
      )}
    </div>
  );
}
