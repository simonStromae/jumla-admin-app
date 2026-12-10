'use client';
import { useState, useEffect, useMemo } from 'react';
import I from '@/src/components/Icons';
import { Avatar, PageLoading } from '../components/Shell.jsx';
import { useCurrency } from '../lib/useCurrency.js';

const TYPE_CFG = {
  commercial: { label: 'Commercial', cls: 'badge--brand' },
  partenaire: { label: 'Partenaire', cls: 'badge--info' },
};

function fmtDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}

function PartnerCard({ p, onClick }) {
  const { fmt } = useCurrency();
  const cfg = TYPE_CFG[p.clientType] ?? { label: p.clientType, cls: 'badge--neutral' };
  const hasIssue = p.stats.pendingInvoices > 0 || p.stats.pendingAmount > 0;
  const initials = (p.companyName ?? p.name).slice(0, 2).toUpperCase();

  return (
    <div className="partner-card hover-lift" onClick={onClick}>
      <div className="partner-card__head">
        <Avatar initials={initials} color={p.color ?? ((p.id?.charCodeAt(0) ?? 1) % 8) + 1} size="lg" />
        <div className="partner-card__info">
          <div className="partner-card__name">{p.companyName ?? p.name}</div>
          {p.companyName && <div className="partner-card__contact">{p.name}</div>}
          <div className="partner-card__contact">{p.phone ?? p.email}</div>
        </div>
        <span className={`badge ${cfg.cls}`}>{cfg.label}</span>
      </div>

      <div className="partner-card__stats">
        <div className="partner-card__stat">
          <div className="partner-card__stat-value mono">{p.stats.totalParcels}</div>
          <div className="partner-card__stat-label">Colis</div>
        </div>
        <div className="partner-card__stat">
          <div className="partner-card__stat-value mono" style={{ color: p.stats.activeParcels > 0 ? 'var(--brand-600)' : 'var(--ink-300)' }}>{p.stats.activeParcels}</div>
          <div className="partner-card__stat-label">Actifs</div>
        </div>
        <div className="partner-card__stat">
          <div className="partner-card__stat-value mono">{fmt(p.stats.totalAmount)}</div>
          <div className="partner-card__stat-label">Volume</div>
        </div>
      </div>

      <div className="partner-card__foot">
        <div>
          {hasIssue ? (
            <span className="badge badge--bad" style={{ fontSize: 10 }}>
              {p.stats.pendingInvoices > 0 ? `${p.stats.pendingInvoices} en attente` : 'Solde impayé'}
            </span>
          ) : (
            <span className="badge badge--ok" style={{ fontSize: 10 }}>À jour</span>
          )}
          <div style={{ fontSize: 11, color: 'var(--ink-400)', marginTop: 3 }}>{fmtDate(p.lastActivity)}</div>
        </div>
        <I.ChevronRight style={{ width: 14, height: 14, color: 'var(--ink-300)' }} />
      </div>
    </div>
  );
}

export default function PartenairesScreen({ onNav }) {
  const { fmt } = useCurrency();
  const [partners, setPartners] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [search, setSearch]     = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  useEffect(() => {
    fetch('/api/admin/partners')
      .then(r => r.json())
      .then(data => { setPartners(Array.isArray(data) ? data : []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    let list = partners;
    if (typeFilter !== 'all') list = list.filter(p => p.clientType === typeFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(p =>
        p.name.toLowerCase().includes(q) ||
        (p.companyName ?? '').toLowerCase().includes(q) ||
        (p.phone ?? '').includes(q) ||
        p.email.toLowerCase().includes(q)
      );
    }
    return list;
  }, [partners, search, typeFilter]);

  const totalParcels  = partners.reduce((s, p) => s + p.stats.totalParcels, 0);
  const totalAmount   = partners.reduce((s, p) => s + p.stats.totalAmount, 0);
  const pendingAmount = partners.reduce((s, p) => s + p.stats.pendingAmount, 0);
  const activeParcels = partners.reduce((s, p) => s + p.stats.activeParcels, 0);

  return (
    <div className="page">
      <div className="page__head">
        <div>
          <div className="page__title">Partenaires</div>
          <div className="page__sub">Clients commerciaux &amp; groupeurs — suivi opérationnel et facturation</div>
        </div>
      </div>

      <div className="stagger" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 24 }}>
        <div className="kpi hover-lift">
          <div className="kpi__label">Partenaires</div>
          <div className="kpi__value">{partners.length}</div>
        </div>
        <div className="kpi hover-lift">
          <div className="kpi__label">Colis actifs</div>
          <div className="kpi__value" style={{ color: 'var(--brand-600)' }}>{activeParcels}</div>
        </div>
        <div className="kpi hover-lift">
          <div className="kpi__label">Volume total</div>
          <div className="kpi__value">{fmt(totalAmount)}</div>
        </div>
        <div className="kpi hover-lift">
          <div className="kpi__label">Solde impayé</div>
          <div className="kpi__value" style={{ color: pendingAmount > 0 ? 'var(--bad-600)' : 'var(--ok-600)' }}>{fmt(pendingAmount)}</div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, marginBottom: 20, alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1, maxWidth: 320 }}>
          <I.Search style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', width: 15, height: 15, color: 'var(--ink-400)' }} />
          <input
            className="input"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Rechercher un partenaire…"
            style={{ paddingLeft: 32 }}
          />
        </div>
        <div className="tabs">
          {['all', 'commercial', 'partenaire'].map(t => (
            <button
              key={t}
              className={'tab ' + (typeFilter === t ? 'is-active' : '')}
              onClick={() => setTypeFilter(t)}
            >
              {t === 'all' ? 'Tous' : TYPE_CFG[t]?.label ?? t}
              <span className="count">{t === 'all' ? partners.length : partners.filter(p => p.clientType === t).length}</span>
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <PageLoading />
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state__icon"><I.Users /></div>
          <p className="empty-state__title">
            {partners.length === 0 ? 'Aucun partenaire enregistré' : 'Aucun résultat'}
          </p>
          <p className="empty-state__sub">
            {partners.length === 0
              ? 'Les partenaires commerciaux apparaîtront ici.'
              : 'Essayez de modifier votre recherche ou vos filtres.'}
          </p>
        </div>
      ) : (
        <div className="stagger" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 14 }}>
          {filtered.map(p => (
            <PartnerCard
              key={p.id}
              p={p}
              onClick={() => onNav('/admin/partenaires/' + p.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
