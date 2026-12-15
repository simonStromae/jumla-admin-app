'use client';
import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';

const STATUS_META = {
  enr: { label: 'Enregistré',   color: '#1B4FD8', bg: '#EFF6FF' },
  rec: { label: 'Entrepôt',     color: '#0087A8', bg: '#E0F9FF' },
  pre: { label: 'Préparé',      color: '#059669', bg: '#ECFDF5' },
  exp: { label: 'Expédié',      color: '#7C3AED', bg: '#EDE9FE' },
  tra: { label: 'Transit',      color: '#B45309', bg: '#FFFBEB' },
  apd: { label: 'Arrivée',      color: '#0D9488', bg: '#F0FDFA' },
  dou: { label: 'Douane',       color: '#DC2626', bg: '#FEF2F2' },
  lib: { label: 'Libéré',       color: '#059669', bg: '#ECFDF5' },
  ard: { label: 'Entrepôt arr.',color: '#1B4FD8', bg: '#EFF6FF' },
  pdl: { label: 'Prêt',         color: '#10B981', bg: '#ECFDF5' },
  ok:  { label: 'Livré',        color: '#6B7280', bg: '#F4F5F7' },
};

const STATUS_LABELS_CAMPAIGN = {
  enr: 'Enregistré', rec: 'En entrepôt', pre: 'Préparé', exp: 'Expédié',
  tra: 'En transit', apd: 'Arrivée pays', dou: 'En douane', lib: 'Libéré',
  ard: 'Entrepôt arr.', pdl: 'Prêt retrait', ok: 'Clôturée', ann: 'Annulée',
};

function StatusPill({ status }) {
  const m = STATUS_META[status] ?? { label: status, color: '#6B7280', bg: '#F4F5F7' };
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', padding: '2px 8px', borderRadius: 999, fontSize: 11, fontWeight: 700, color: m.color, background: m.bg }}>
      {m.label}
    </span>
  );
}

export default function AgentCampaignDetailPage() {
  const router = useRouter();
  const { id } = useParams();
  const [campaign,  setCampaign]  = useState(null);
  const [parcels,   setParcels]   = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [bulkStatus, setBulkStatus] = useState('');
  const [bulking,    setBulking]    = useState(false);
  const [bulkDone,   setBulkDone]   = useState(false);
  const [error,      setError]      = useState('');
  const [filter,     setFilter]     = useState('');

  const load = () => {
    setLoading(true);
    Promise.all([
      fetch(`/api/campaigns/${id}`).then(r => r.json()),
      fetch(`/api/agent/parcels?campaign=${id}`).then(r => r.json()),
    ]).then(([camp, pars]) => {
      setCampaign(camp);
      setParcels(Array.isArray(pars) ? pars : []);
      setLoading(false);
    }).catch(() => setLoading(false));
  };

  useEffect(() => { load(); }, [id]);

  const fmtDate = (d) => d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '—';

  const filtered = filter
    ? parcels.filter(p => p.status === filter)
    : parcels;

  // Count parcels by status for the summary row
  const statusCounts = parcels.reduce((acc, p) => {
    acc[p.status] = (acc[p.status] ?? 0) + 1;
    return acc;
  }, {});

  const handleBulkStatus = async () => {
    if (!bulkStatus) return;
    // Apply to all parcels that are NOT already at or past this status
    const eligible = filtered.filter(p => p.status !== bulkStatus && p.status !== 'ok' && p.status !== 'ann');
    if (eligible.length === 0) {
      setError('Aucun colis éligible pour ce statut');
      return;
    }
    setBulking(true);
    setError('');
    try {
      const res = await fetch('/api/admin/bulk-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          parcelIds: eligible.map(p => p.id),
          status: bulkStatus,
          eventNote: `Mise à jour groupée depuis espace agent`,
        }),
      });
      if (!res.ok) {
        const d = await res.json();
        setError(d.error || 'Erreur');
        setBulking(false);
        return;
      }
      setBulkDone(true);
      setBulkStatus('');
      // Refresh parcels
      await fetch(`/api/agent/parcels?campaign=${id}`)
        .then(r => r.json())
        .then(d => Array.isArray(d) && setParcels(d));
    } catch {
      setError('Erreur réseau');
    } finally {
      setBulking(false);
    }
  };

  if (loading) return (
    <div style={{ padding: '40px 20px', textAlign: 'center', color: '#9CA3AF' }}>
      Chargement…
    </div>
  );

  if (!campaign || campaign.error) return (
    <div style={{ padding: '40px 20px', textAlign: 'center', color: '#9CA3AF' }}>
      <div style={{ marginBottom: 12 }}>Cargaison introuvable</div>
      <button onClick={() => router.back()} style={{ background: '#F4F5F7', border: 'none', borderRadius: 8, padding: '8px 16px', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13 }}>← Retour</button>
    </div>
  );

  const campStatus = STATUS_LABELS_CAMPAIGN[campaign.status] ?? campaign.status;

  return (
    <div>
      {/* Header */}
      <div style={{ background: 'white', borderBottom: '1px solid #E5E7EB', padding: '12px 14px', position: 'sticky', top: 0, zIndex: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button onClick={() => router.back()} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: '#374151' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="15 18 9 12 15 6"/></svg>
          </button>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 800, color: '#111827' }}>{campaign.code}</div>
            <div style={{ fontSize: 11, color: '#6B7280' }}>
              {campaign.route?.origin} → {campaign.route?.destination}
            </div>
          </div>
          <StatusPill status={campaign.status} />
        </div>
      </div>

      <div style={{ padding: '12px 14px' }}>

        {/* Campaign info row */}
        <div style={{ background: 'white', borderRadius: 12, padding: '12px 14px', marginBottom: 12, boxShadow: '0 1px 3px rgba(0,0,0,.07)' }}>
          <div style={{ display: 'flex', gap: 16, fontSize: 12 }}>
            <div>
              <div style={{ color: '#9CA3AF', fontWeight: 600, fontSize: 10, textTransform: 'uppercase' }}>Départ</div>
              <div style={{ color: '#111827', fontWeight: 700 }}>{fmtDate(campaign.departureDate)}</div>
            </div>
            <div>
              <div style={{ color: '#9CA3AF', fontWeight: 600, fontSize: 10, textTransform: 'uppercase' }}>Arrivée</div>
              <div style={{ color: '#111827', fontWeight: 700 }}>{fmtDate(campaign.arrivalDate)}</div>
            </div>
            <div>
              <div style={{ color: '#9CA3AF', fontWeight: 600, fontSize: 10, textTransform: 'uppercase' }}>Colis</div>
              <div style={{ color: '#111827', fontWeight: 700 }}>{parcels.length}</div>
            </div>
          </div>
        </div>

        {/* Success banner */}
        {bulkDone && (
          <div style={{ background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: 10, padding: '10px 14px', marginBottom: 12, color: '#047857', fontSize: 13, fontWeight: 700 }}>
            ✓ Statuts mis à jour
          </div>
        )}
        {error && (
          <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 10, padding: '10px 14px', marginBottom: 12, color: '#DC2626', fontSize: 13, fontWeight: 600 }}>
            {error}
          </div>
        )}

        {/* Bulk action */}
        <div style={{ background: 'white', borderRadius: 12, padding: '14px', marginBottom: 12, boxShadow: '0 1px 3px rgba(0,0,0,.07)' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#9CA3AF', textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 10 }}>
            Action groupée
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
            {[
              { id: 'rec', label: '📥 Reçus entrepôt', color: '#0087A8' },
              { id: 'ard', label: '🏭 Entrepôt arr.',  color: '#1B4FD8' },
              { id: 'pdl', label: '✅ Prêts retrait',  color: '#10B981' },
              { id: 'lib', label: '🔓 Libérés douane', color: '#059669' },
            ].map(s => (
              <button key={s.id}
                onClick={() => setBulkStatus(prev => prev === s.id ? '' : s.id)}
                style={{
                  padding: '10px 8px', borderRadius: 9,
                  border: `2px solid ${bulkStatus === s.id ? s.color : '#E5E7EB'}`,
                  background: bulkStatus === s.id ? s.color + '15' : 'white',
                  color: bulkStatus === s.id ? s.color : '#374151',
                  fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                }}>
                {s.label}
              </button>
            ))}
          </div>
          {bulkStatus && (
            <button onClick={handleBulkStatus} disabled={bulking} style={{
              width: '100%', padding: '12px', borderRadius: 9, border: 'none',
              background: '#1B4FD8', color: 'white', fontSize: 14, fontWeight: 700,
              cursor: 'pointer', fontFamily: 'inherit',
            }}>
              {bulking
                ? 'Application…'
                : `Marquer ${filter ? filtered.length : 'tous les'} colis → ${STATUS_META[bulkStatus]?.label}`}
            </button>
          )}
        </div>

        {/* Status filter chips */}
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2, marginBottom: 10 }}>
          <button onClick={() => setFilter('')} style={{
            flexShrink: 0, padding: '5px 12px', borderRadius: 999, border: 'none',
            background: filter === '' ? '#1B4FD8' : '#F4F5F7',
            color:      filter === '' ? 'white'   : '#374151',
            fontSize: 11, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
          }}>Tous ({parcels.length})</button>
          {Object.entries(statusCounts).map(([s, n]) => {
            const m = STATUS_META[s] ?? { label: s, color: '#6B7280' };
            return (
              <button key={s} onClick={() => setFilter(prev => prev === s ? '' : s)} style={{
                flexShrink: 0, padding: '5px 12px', borderRadius: 999, border: 'none',
                background: filter === s ? m.color : '#F4F5F7',
                color:      filter === s ? 'white'  : '#374151',
                fontSize: 11, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
              }}>{m.label} ({n})</button>
            );
          })}
        </div>

        {/* Parcel list */}
        {filtered.map(p => (
          <div key={p.id}
            onClick={() => router.push(`/agent/parcels/${p.id}`)}
            style={{
              background: 'white', borderRadius: 10, padding: '11px 13px', marginBottom: 7,
              boxShadow: '0 1px 2px rgba(0,0,0,.06)', cursor: 'pointer',
              borderLeft: `3px solid ${STATUS_META[p.status]?.color ?? '#E5E7EB'}`,
            }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 3 }}>
              <span style={{ fontFamily: 'monospace', fontSize: 12.5, fontWeight: 700, color: '#111827' }}>{p.trackingCode}</span>
              <StatusPill status={p.status} />
            </div>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: '#1F2937' }}>
              {p.recipName || p.client?.name}
            </div>
            {p.payment && p.payment.status !== 'completed' && (
              <div style={{ fontSize: 11, color: '#DC2626', fontWeight: 700, marginTop: 2 }}>
                ⚠ {(p.payment.amount ?? 0).toLocaleString('fr')} CAD à encaisser
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
