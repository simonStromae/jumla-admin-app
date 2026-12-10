'use client';
import { useState, useEffect } from 'react';
import { useNav } from '@/src/lib/nav';
import { useCurrency } from '@/src/lib/useCurrency.js';

function formatDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('fr-CA', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function ageDays(dateStr) {
  if (!dateStr) return 0;
  const diff = Date.now() - new Date(dateStr).getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

function KpiCard({ label, value, warn, neutral }) {
  const modifier = warn ? 'kpi--bad' : neutral ? '' : 'kpi--ok';
  return (
    <div className={`kpi ${modifier}`}>
      <div className="kpi__label">{label}</div>
      <div className={`kpi__value ${warn ? 'color-bad' : neutral ? '' : 'color-ok'}`}>{value}</div>
    </div>
  );
}

function StatusBadge({ status }) {
  const isPartial = status === 'partial';
  return (
    <span className={`badge ${isPartial ? 'badge--warn' : 'badge--bad'}`}>
      {isPartial ? 'Partiel' : 'En attente'}
    </span>
  );
}

export default function DashboardPage() {
  const onNav = useNav();
  const { fmt: formatCAD } = useCurrency();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/admin/urgences')
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const today = new Date().toLocaleDateString('fr-CA', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const unconfirmed = data?.unconfirmedBordereaux ?? [];
  const unpaid = data?.unpaidInvoices ?? [];
  const missingWeight = data?.missingWeightCount ?? 0;
  const totalUnpaid = unpaid.reduce((sum, inv) => sum + (Number(inv.remainingCAD ?? inv.remaining ?? inv.invoiced ?? inv.amount) || 0), 0);
  const hasUrgences = unconfirmed.length > 0 || unpaid.length > 0;

  return (
    <div className="page">
      <div className="page__head">
        <div className="page__head-left">
          <h1 className="page__title">Tableau de bord</h1>
          <p className="page__sub" style={{ textTransform: 'capitalize' }}>{today}</p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="kpi-grid" style={{ marginBottom: 32 }}>
        <KpiCard
          label="Bordereaux à confirmer"
          value={loading ? '…' : unconfirmed.length}
          warn={!loading && unconfirmed.length > 0}
          neutral={loading || unconfirmed.length === 0}
        />
        <KpiCard
          label="Factures en attente"
          value={loading ? '…' : unpaid.length}
          warn={!loading && unpaid.length > 0}
          neutral={loading || unpaid.length === 0}
        />
        <KpiCard
          label="Colis sans poids"
          value={loading ? '…' : missingWeight}
          neutral
        />
        <KpiCard
          label="Restant à encaisser"
          value={loading ? '…' : formatCAD(totalUnpaid)}
          warn={!loading && totalUnpaid > 0}
          neutral={loading || totalUnpaid === 0}
        />
      </div>

      {/* Urgences Section */}
      <div className="card" style={{ overflow: 'hidden', padding: 0 }}>
        <div className="card__header">
          <span className="card__title">⚡ Actions requises aujourd'hui</span>
        </div>

        {loading && (
          <div className="empty-state" style={{ padding: 40 }}>Chargement…</div>
        )}

        {!loading && !hasUrgences && (
          <div className="empty-state color-ok" style={{ padding: 40 }}>
            Rien à traiter — tout est en ordre ✓
          </div>
        )}

        {!loading && unconfirmed.length > 0 && (
          <div>
            <div className="tbl-section-label tbl-section-label--bad">
              Bordereaux non confirmés par le client ({unconfirmed.length})
            </div>
            {unconfirmed.map((bl, i) => (
              <div
                key={bl.id}
                className="tbl-row"
                style={{ borderBottom: i < unconfirmed.length - 1 ? '1px solid var(--border-soft)' : undefined }}
              >
                <div style={{ flex: '0 0 120px' }}>
                  <span className="mono fw-700 ink-900">{bl.code}</span>
                </div>
                <div style={{ flex: 1 }}>
                  <div className="fw-600 ink-800">{bl.clientName}</div>
                  <div className="txt-sm ink-400 mt-1">{bl.trackingCode}</div>
                </div>
                <div className="txt-sm ink-400">{formatDate(bl.createdAt)}</div>
                <button className="btn btn--ghost btn--sm" onClick={() => onNav('/parcels/' + bl.parcelId)}>
                  Voir colis
                </button>
              </div>
            ))}
          </div>
        )}

        {!loading && unpaid.length > 0 && (
          <div style={{ borderTop: unconfirmed.length > 0 ? '1px solid var(--border)' : undefined }}>
            <div className="tbl-section-label tbl-section-label--warn">
              Factures impayées ({unpaid.length})
            </div>
            {unpaid.map((inv, i) => (
              <div
                key={inv.id}
                className="tbl-row"
                style={{ borderBottom: i < unpaid.length - 1 ? '1px solid var(--border-soft)' : undefined }}
              >
                <div style={{ flex: '0 0 140px' }}>
                  <span className="mono fw-700 ink-900">{inv.trackingCode}</span>
                </div>
                <div style={{ flex: 1 }}>
                  <div className="fw-600 ink-800">{inv.clientName}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="fw-700 color-bad">
                    {formatCAD(inv.remaining ?? inv.invoiced ?? inv.amount)}
                    <span className="txt-xs ink-400" style={{ marginLeft: 4 }}>restant</span>
                  </div>
                  <div className="txt-xs ink-400 mt-1">
                    {(inv.allocated ?? 0) > 0
                      ? <><span className="color-ok fw-600">{formatCAD(inv.allocated)} reçu</span> · {formatCAD(inv.invoiced ?? inv.amount)} facturé</>
                      : <>{formatCAD(inv.invoiced ?? inv.amount)} facturé · rien reçu</>
                    }
                  </div>
                </div>
                <StatusBadge status={inv.status} />
                <div className="txt-sm ink-400">{ageDays(inv.createdAt)}j</div>
                <button className="btn btn--ghost btn--sm" onClick={() => onNav('/parcels/' + inv.parcelId)}>
                  Voir colis
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
