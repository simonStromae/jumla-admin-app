'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

const STATUS_META = {
  enr: { label: 'Enregistré',   color: '#1B4FD8', bg: '#EFF6FF' },
  rec: { label: 'En entrepôt',  color: '#0087A8', bg: '#E0F9FF' },
  pre: { label: 'Préparé',      color: '#059669', bg: '#ECFDF5' },
  exp: { label: 'Expédié',      color: '#7C3AED', bg: '#EDE9FE' },
  tra: { label: 'En transit',   color: '#B45309', bg: '#FFFBEB' },
  apd: { label: 'Arrivée pays', color: '#0D9488', bg: '#F0FDFA' },
  dou: { label: 'En douane',    color: '#DC2626', bg: '#FEF2F2' },
  lib: { label: 'Libéré',       color: '#059669', bg: '#ECFDF5' },
  ard: { label: 'Entrepôt arr.', color: '#1B4FD8', bg: '#EFF6FF' },
  pdl: { label: 'Prêt retrait', color: '#10B981', bg: '#ECFDF5' },
  ok:  { label: 'Clôturée',     color: '#6B7280', bg: '#F4F5F7' },
  ann: { label: 'Annulée',      color: '#6B7280', bg: '#F4F5F7' },
};

function StatusPill({ status }) {
  const m = STATUS_META[status] ?? { label: status, color: '#6B7280', bg: '#F4F5F7' };
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', padding: '2px 8px', borderRadius: 999, fontSize: 11, fontWeight: 700, color: m.color, background: m.bg }}>
      {m.label}
    </span>
  );
}

export default function AgentCampaignsPage() {
  const router   = useRouter();
  const [campaigns, setCampaigns] = useState([]);
  const [loading,   setLoading]   = useState(true);

  useEffect(() => {
    fetch('/api/agent/campaigns')
      .then(r => r.json())
      .then(d => { setCampaigns(Array.isArray(d) ? d : []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const fmtDate = (d) => d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '—';

  return (
    <div>
      <div style={{ background: 'white', borderBottom: '1px solid #E5E7EB', padding: '12px 14px', position: 'sticky', top: 0, zIndex: 10 }}>
        <div style={{ fontSize: 16, fontWeight: 800, color: '#111827' }}>Cargaisons</div>
      </div>

      <div style={{ padding: '10px 14px' }}>
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} style={{ height: 90, background: '#F4F5F7', borderRadius: 12, marginBottom: 8 }} />
          ))
        ) : campaigns.length === 0 ? (
          <div style={{ padding: '48px 20px', textAlign: 'center', color: '#9CA3AF' }}>
            <div style={{ fontSize: 32, marginBottom: 8 }}>📦</div>
            <div style={{ fontSize: 14 }}>Aucune cargaison active</div>
          </div>
        ) : (
          campaigns.map(c => (
            <div key={c.id}
              onClick={() => router.push(`/agent/campaigns/${c.id}`)}
              style={{
                background: 'white', borderRadius: 12, padding: '14px', marginBottom: 8,
                boxShadow: '0 1px 3px rgba(0,0,0,.07)', cursor: 'pointer',
                borderLeft: `3px solid ${STATUS_META[c.status]?.color ?? '#E5E7EB'}`,
              }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
                <div style={{ fontWeight: 800, fontSize: 15, color: '#111827' }}>{c.code}</div>
                <StatusPill status={c.status} />
              </div>
              <div style={{ fontSize: 12, color: '#6B7280', marginBottom: 6 }}>
                {c.from} → {c.to}
              </div>
              <div style={{ display: 'flex', gap: 12, fontSize: 11.5 }}>
                <span style={{ color: '#374151', fontWeight: 600 }}>{c.parcelCount} colis</span>
                {c.pendingPickup > 0 && (
                  <span style={{ color: '#1B4FD8', fontWeight: 700 }}>{c.pendingPickup} en attente retrait</span>
                )}
                {c.toProcess > 0 && (
                  <span style={{ color: '#B45309', fontWeight: 700 }}>{c.toProcess} à traiter</span>
                )}
              </div>
              {(c.departureDate || c.arrivalDate) && (
                <div style={{ marginTop: 6, fontSize: 11, color: '#9CA3AF' }}>
                  {c.departureDate && `Départ ${fmtDate(c.departureDate)}`}
                  {c.departureDate && c.arrivalDate && ' · '}
                  {c.arrivalDate && `Arrivée ${fmtDate(c.arrivalDate)}`}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
