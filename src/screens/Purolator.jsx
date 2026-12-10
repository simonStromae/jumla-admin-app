'use client';
import { useState, useEffect, useCallback } from 'react';
import I from '../components/Icons.jsx';

/* ─── Design tokens for the new rounded/lime style ───────────────────────── */
const css = `
  .puro-page {
    --lime-400: #A3E635;
    --lime-500: #84CC16;
    --lime-600: #65A30D;
    --lime-50:  #F7FEE7;
    --lime-100: #ECFCCB;
    --r-card: 20px;
    --r-badge: 999px;
    padding: 0;
  }
  /* ── KPI strip ── */
  .puro-kpis {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 16px;
    margin-bottom: 28px;
  }
  .puro-kpi {
    background: var(--white);
    border-radius: var(--r-card);
    padding: 20px 24px;
    box-shadow: var(--sh-sm);
    display: flex;
    flex-direction: column;
    gap: 6px;
    transition: box-shadow 0.18s, transform 0.18s;
    cursor: default;
  }
  .puro-kpi:hover { box-shadow: var(--sh-md); transform: translateY(-2px); }
  .puro-kpi--accent {
    background: linear-gradient(135deg, #A3E635 0%, #4ADE80 100%);
    color: #1a3800;
  }
  .puro-kpi--accent .puro-kpi__label { color: #3a6600; }
  .puro-kpi__icon {
    width: 36px; height: 36px;
    border-radius: 10px;
    background: var(--lime-50);
    display: flex; align-items: center; justify-content: center;
    margin-bottom: 4px;
  }
  .puro-kpi--accent .puro-kpi__icon { background: rgba(255,255,255,0.35); }
  .puro-kpi__icon svg { width: 18px; height: 18px; color: var(--lime-600); }
  .puro-kpi--accent .puro-kpi__icon svg { color: #1a3800; }
  .puro-kpi__label { font-size: 12px; font-weight: 500; color: var(--ink-400); letter-spacing: .02em; text-transform: uppercase; }
  .puro-kpi__value { font-size: 28px; font-weight: 700; line-height: 1.1; color: var(--ink-800); }
  .puro-kpi--accent .puro-kpi__value { color: #1a3800; }
  .puro-kpi__delta { font-size: 12px; color: var(--ok-600); }

  /* ── Toolbar ── */
  .puro-toolbar {
    display: flex; align-items: center; gap: 12px;
    margin-bottom: 20px; flex-wrap: wrap;
  }
  .puro-search {
    flex: 1; min-width: 200px; max-width: 320px;
    display: flex; align-items: center; gap: 8px;
    background: var(--white); border: 1px solid var(--border);
    border-radius: 12px; padding: 8px 14px;
    box-shadow: var(--sh-xs);
  }
  .puro-search svg { width: 16px; height: 16px; color: var(--ink-300); flex-shrink: 0; }
  .puro-search input { border: none; outline: none; font-size: 14px; color: var(--ink-700); background: transparent; width: 100%; }
  .puro-filter-tabs { display: flex; gap: 4px; }
  .puro-filter-tab {
    padding: 7px 14px; border-radius: 10px; font-size: 13px; font-weight: 500;
    border: none; cursor: pointer; background: transparent; color: var(--ink-400);
    transition: all 0.15s;
  }
  .puro-filter-tab:hover { background: var(--bg-hover); color: var(--ink-700); }
  .puro-filter-tab.is-active { background: var(--ink-800); color: white; }

  /* ── Shipment table ── */
  .puro-table-wrap {
    background: var(--white); border-radius: var(--r-card);
    box-shadow: var(--sh-sm); overflow: hidden;
  }
  .puro-table { width: 100%; border-collapse: collapse; }
  .puro-table th {
    text-align: left; padding: 12px 20px; font-size: 11px; font-weight: 600;
    color: var(--ink-400); letter-spacing: .06em; text-transform: uppercase;
    border-bottom: 1px solid var(--border-soft); background: var(--bg-soft);
  }
  .puro-table td {
    padding: 14px 20px; font-size: 14px; color: var(--ink-700);
    border-bottom: 1px solid var(--border-soft);
    vertical-align: middle;
  }
  .puro-table tr:last-child td { border-bottom: none; }
  .puro-table tr { transition: background 0.12s; }
  .puro-table tr:hover td { background: var(--bg-soft); }
  .puro-table tr { cursor: pointer; }

  .puro-pin { font-family: var(--ff-mono); font-size: 12px; color: var(--ink-500); }
  .puro-recipient { font-weight: 600; color: var(--ink-800); }
  .puro-city { font-size: 12px; color: var(--ink-400); margin-top: 2px; }
  .puro-price { font-weight: 600; color: var(--ink-800); }

  /* ── Status badges ── */
  .puro-badge {
    display: inline-flex; align-items: center; gap: 5px;
    padding: 4px 10px; border-radius: var(--r-badge);
    font-size: 12px; font-weight: 600; white-space: nowrap;
  }
  .puro-badge__dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; }
  .puro-badge--delivered { background: var(--ok-50); color: var(--ok-700); }
  .puro-badge--delivered .puro-badge__dot { background: var(--ok-500); }
  .puro-badge--in_transit { background: var(--lime-50); color: var(--lime-600); }
  .puro-badge--in_transit .puro-badge__dot { background: var(--lime-500); }
  .puro-badge--pending { background: var(--info-50); color: var(--info-600); }
  .puro-badge--pending .puro-badge__dot { background: var(--info-500); }
  .puro-badge--exception { background: var(--bad-50); color: var(--bad-700); }
  .puro-badge--exception .puro-badge__dot { background: var(--bad-500); }

  /* ── Skeleton ── */
  @keyframes shimmer {
    0%   { background-position: -600px 0; }
    100% { background-position: 600px 0; }
  }
  .puro-skel {
    height: 16px; border-radius: 6px;
    background: linear-gradient(90deg, var(--ink-100) 25%, var(--ink-50) 50%, var(--ink-100) 75%);
    background-size: 600px 100%;
    animation: shimmer 1.4s infinite linear;
  }
  .puro-skel--sm { width: 80px; height: 12px; }
  .puro-skel--md { width: 160px; }
  .puro-skel--lg { width: 240px; }

  /* ── Detail drawer ── */
  .puro-drawer-overlay {
    position: fixed; inset: 0; background: rgba(15,23,42,.35);
    z-index: 200; backdrop-filter: blur(2px);
    animation: fadeIn 0.18s ease;
  }
  .puro-drawer {
    position: fixed; top: 0; right: 0; bottom: 0; width: 440px;
    background: var(--white); z-index: 201;
    box-shadow: -8px 0 32px rgba(15,23,42,.12);
    display: flex; flex-direction: column;
    animation: slideInRight 0.22s ease;
    overflow: hidden;
  }
  @media (max-width: 600px) { .puro-drawer { width: 100%; } }
  @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
  @keyframes slideInRight { from { transform: translateX(60px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
  @keyframes slideUp { from { transform: translateY(16px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
  .puro-drawer__head {
    padding: 20px 24px 16px;
    border-bottom: 1px solid var(--border-soft);
    display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
    flex-shrink: 0;
  }
  .puro-drawer__title { font-size: 16px; font-weight: 700; color: var(--ink-800); }
  .puro-drawer__pin { font-family: var(--ff-mono); font-size: 12px; color: var(--ink-400); margin-top: 2px; }
  .puro-drawer__close {
    width: 32px; height: 32px; border-radius: 10px;
    border: none; background: var(--bg-soft); cursor: pointer;
    display: flex; align-items: center; justify-content: center;
    color: var(--ink-500); flex-shrink: 0; transition: background 0.12s;
  }
  .puro-drawer__close:hover { background: var(--bg-hover); }
  .puro-drawer__body { flex: 1; overflow-y: auto; padding: 20px 24px; display: flex; flex-direction: column; gap: 20px; }

  .puro-drawer__section { display: flex; flex-direction: column; gap: 8px; }
  .puro-drawer__section-title { font-size: 11px; font-weight: 600; color: var(--ink-400); letter-spacing: .06em; text-transform: uppercase; }
  .puro-drawer__row { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
  .puro-drawer__key { font-size: 13px; color: var(--ink-500); }
  .puro-drawer__val { font-size: 13px; font-weight: 500; color: var(--ink-800); text-align: right; }
  .puro-drawer__addr { font-size: 13px; color: var(--ink-700); line-height: 1.6; }
  .puro-price-box {
    background: var(--lime-50); border-radius: 14px; padding: 16px 18px;
    display: flex; flex-direction: column; gap: 6px;
  }
  .puro-price-box__total {
    font-size: 22px; font-weight: 700; color: #3a6600;
    display: flex; align-items: baseline; gap: 6px;
  }
  .puro-price-box__total span { font-size: 13px; font-weight: 500; color: var(--lime-600); }

  /* ── Timeline ── */
  .puro-timeline { display: flex; flex-direction: column; gap: 0; }
  .puro-event {
    display: flex; gap: 12px; align-items: flex-start;
    padding-bottom: 16px; position: relative;
  }
  .puro-event:last-child { padding-bottom: 0; }
  .puro-event__line {
    position: absolute; left: 9px; top: 20px; bottom: -4px;
    width: 2px; background: var(--border);
  }
  .puro-event:last-child .puro-event__line { display: none; }
  .puro-event__dot {
    width: 20px; height: 20px; border-radius: 50%; flex-shrink: 0;
    background: var(--ink-100); border: 2px solid var(--border);
    margin-top: 2px; z-index: 1;
  }
  .puro-event--latest .puro-event__dot { background: var(--lime-400); border-color: var(--lime-500); }
  .puro-event__info { flex: 1; }
  .puro-event__desc { font-size: 13px; font-weight: 500; color: var(--ink-700); }
  .puro-event__meta { font-size: 11px; color: var(--ink-400); margin-top: 2px; }

  /* ── New shipment modal ── */
  .puro-modal-overlay {
    position: fixed; inset: 0; background: rgba(15,23,42,.4);
    z-index: 300; display: flex; align-items: center; justify-content: center;
    backdrop-filter: blur(3px); animation: fadeIn 0.18s;
    padding: 20px;
  }
  .puro-modal {
    background: var(--white); border-radius: 24px;
    width: 100%; max-width: 580px; max-height: 90vh;
    display: flex; flex-direction: column;
    box-shadow: var(--sh-xl);
    animation: slideUp 0.22s ease;
    overflow: hidden;
  }
  .puro-modal__head {
    padding: 24px 28px 20px;
    border-bottom: 1px solid var(--border-soft);
    display: flex; align-items: center; justify-content: space-between;
    flex-shrink: 0;
  }
  .puro-modal__title { font-size: 18px; font-weight: 700; color: var(--ink-800); }
  .puro-modal__steps {
    display: flex; gap: 6px; margin-top: 6px;
  }
  .puro-modal__step-dot {
    width: 6px; height: 6px; border-radius: 50%;
    background: var(--ink-150); transition: background 0.2s;
  }
  .puro-modal__step-dot.is-active { background: var(--lime-500); width: 18px; border-radius: 3px; }
  .puro-modal__step-dot.is-done { background: var(--ok-500); }
  .puro-modal__body { flex: 1; overflow-y: auto; padding: 24px 28px; }
  .puro-modal__foot {
    padding: 16px 28px; border-top: 1px solid var(--border-soft);
    display: flex; justify-content: flex-end; gap: 10px; flex-shrink: 0;
  }

  /* ── Form ── */
  .puro-form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .puro-form-grid--3 { grid-template-columns: 1fr 1fr 1fr; }
  .puro-form-grid--full { grid-column: 1 / -1; }
  .puro-form-group { display: flex; flex-direction: column; gap: 5px; }
  .puro-label { font-size: 12px; font-weight: 600; color: var(--ink-500); }
  .puro-input {
    padding: 9px 12px; border-radius: 10px;
    border: 1.5px solid var(--border); background: var(--white);
    font-size: 14px; color: var(--ink-800); outline: none;
    transition: border-color 0.15s, box-shadow 0.15s;
    width: 100%; box-sizing: border-box;
  }
  .puro-input:focus { border-color: var(--lime-500); box-shadow: 0 0 0 3px var(--lime-100); }
  .puro-section-label {
    font-size: 11px; font-weight: 700; letter-spacing: .07em; text-transform: uppercase;
    color: var(--ink-400); margin-bottom: 12px; margin-top: 4px;
  }

  /* ── Quote cards ── */
  .puro-quotes { display: flex; flex-direction: column; gap: 10px; }
  .puro-quote-card {
    border: 2px solid var(--border); border-radius: 14px; padding: 16px 18px;
    cursor: pointer; transition: all 0.15s; display: flex; align-items: center; gap: 14px;
  }
  .puro-quote-card:hover { border-color: var(--lime-500); background: var(--lime-50); }
  .puro-quote-card.is-selected { border-color: var(--lime-500); background: var(--lime-50); }
  .puro-quote-card__check {
    width: 20px; height: 20px; border-radius: 50%; border: 2px solid var(--border);
    display: flex; align-items: center; justify-content: center; flex-shrink: 0;
    transition: all 0.15s;
  }
  .puro-quote-card.is-selected .puro-quote-card__check { background: var(--lime-500); border-color: var(--lime-500); }
  .puro-quote-card.is-selected .puro-quote-card__check::after { content: ''; width: 8px; height: 8px; border-radius: 50%; background: white; }
  .puro-quote-card__info { flex: 1; }
  .puro-quote-card__service { font-size: 14px; font-weight: 600; color: var(--ink-800); }
  .puro-quote-card__eta { font-size: 12px; color: var(--ink-400); margin-top: 2px; }
  .puro-quote-card__price { font-size: 18px; font-weight: 700; color: var(--ink-800); text-align: right; }
  .puro-quote-card__price-sub { font-size: 11px; color: var(--ink-400); text-align: right; }

  .puro-loading-quote { display: flex; gap: 10px; flex-direction: column; }

  /* ── Empty state ── */
  .puro-empty {
    text-align: center; padding: 60px 20px; color: var(--ink-400);
  }
  .puro-empty__icon {
    width: 56px; height: 56px; border-radius: 18px; background: var(--bg-soft);
    display: flex; align-items: center; justify-content: center; margin: 0 auto 16px;
  }
  .puro-empty__icon svg { width: 28px; height: 28px; color: var(--ink-300); }
  .puro-empty__title { font-size: 15px; font-weight: 600; color: var(--ink-600); }
  .puro-empty__sub { font-size: 13px; margin-top: 4px; }

  .btn--lime {
    background: linear-gradient(135deg, var(--lime-400), var(--lime-500));
    color: #1a3800; border: none; font-weight: 600;
    box-shadow: 0 2px 8px rgba(132,204,22,.3);
  }
  .btn--lime:hover { background: linear-gradient(135deg, var(--lime-500), var(--lime-600)); color: white; }
`;

/* ─── Helpers ─────────────────────────────────────────────────────────────── */
const STATUS_LABELS = {
  delivered:  'Livré',
  in_transit: 'En transit',
  pending:    'En attente',
  exception:  'Exception',
};

function StatusBadge({ status }) {
  return (
    <span className={`puro-badge puro-badge--${status}`}>
      <span className="puro-badge__dot" />
      {STATUS_LABELS[status] || status}
    </span>
  );
}

function fmt(n) { return new Intl.NumberFormat('fr-CA', { minimumFractionDigits: 2 }).format(n); }
function fmtDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short', year: 'numeric' });
}
function fmtTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('fr-CA', { hour: '2-digit', minute: '2-digit' });
}

/* ─── Skeleton row ─────────────────────────────────────────────────────────── */
function SkeletonRow() {
  return (
    <tr>
      <td><div className="puro-skel puro-skel--sm" /></td>
      <td><div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}><div className="puro-skel puro-skel--md" /><div className="puro-skel puro-skel--sm" /></div></td>
      <td><div className="puro-skel" style={{ width: 80 }} /></td>
      <td><div className="puro-skel puro-skel--md" /></td>
      <td><div className="puro-skel" style={{ width: 70 }} /></td>
      <td><div className="puro-skel puro-skel--sm" /></td>
    </tr>
  );
}

/* ─── Detail drawer ────────────────────────────────────────────────────────── */
function ShipmentDrawer({ shipment, onClose }) {
  if (!shipment) return null;
  const events = [...shipment.trackingEvents].reverse();
  return (
    <>
      <div className="puro-drawer-overlay" onClick={onClose} />
      <div className="puro-drawer" role="dialog" aria-modal="true">
        <div className="puro-drawer__head">
          <div>
            <div className="puro-drawer__title">{shipment.recipient.name}</div>
            <div className="puro-drawer__pin">PIN {shipment.pin}</div>
          </div>
          <button className="puro-drawer__close" onClick={onClose}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M1 1l12 12M13 1L1 13" />
            </svg>
          </button>
        </div>
        <div className="puro-drawer__body">
          {/* Status + service */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <StatusBadge status={shipment.status} />
            <span style={{ fontSize: 13, color: 'var(--ink-500)' }}>{shipment.serviceLabel}</span>
          </div>

          {/* Price */}
          <div className="puro-price-box">
            <div className="puro-drawer__section-title">Tarif</div>
            <div className="puro-price-box__total">{fmt(shipment.pricing.total)} <span>CAD</span></div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4 }}>
              <div className="puro-drawer__row"><span className="puro-drawer__key">Tarif de base</span><span className="puro-drawer__val">{fmt(shipment.pricing.baseRate)} $</span></div>
              <div className="puro-drawer__row"><span className="puro-drawer__key">Surcharge carburant</span><span className="puro-drawer__val">{fmt(shipment.pricing.fuelSurcharge)} $</span></div>
              <div className="puro-drawer__row"><span className="puro-drawer__key">Taxes</span><span className="puro-drawer__val">{fmt(shipment.pricing.taxes)} $</span></div>
            </div>
          </div>

          {/* Addresses */}
          <div className="puro-drawer__section">
            <div className="puro-drawer__section-title">Expéditeur</div>
            <div className="puro-drawer__addr">
              {shipment.sender.name}<br />
              {shipment.sender.address}<br />
              {shipment.sender.city}, {shipment.sender.province} {shipment.sender.postalCode}
            </div>
          </div>
          <div className="puro-drawer__section">
            <div className="puro-drawer__section-title">Destinataire</div>
            <div className="puro-drawer__addr">
              {shipment.recipient.name}<br />
              {shipment.recipient.address}<br />
              {shipment.recipient.city}, {shipment.recipient.province} {shipment.recipient.postalCode}
              {shipment.recipient.phone && <><br />{shipment.recipient.phone}</>}
            </div>
          </div>

          {/* Package */}
          <div className="puro-drawer__section">
            <div className="puro-drawer__section-title">Colis</div>
            <div className="puro-drawer__row"><span className="puro-drawer__key">Poids</span><span className="puro-drawer__val">{shipment.package.weightKg} kg</span></div>
            <div className="puro-drawer__row"><span className="puro-drawer__key">Dimensions</span><span className="puro-drawer__val">{shipment.package.lengthCm} × {shipment.package.widthCm} × {shipment.package.heightCm} cm</span></div>
            <div className="puro-drawer__row"><span className="puro-drawer__key">Contenu</span><span className="puro-drawer__val">{shipment.package.description}</span></div>
          </div>

          {/* Timeline */}
          <div className="puro-drawer__section">
            <div className="puro-drawer__section-title">Suivi</div>
            <div className="puro-timeline">
              {events.map((ev, i) => (
                <div key={i} className={`puro-event${i === 0 ? ' puro-event--latest' : ''}`}>
                  <div className="puro-event__dot" />
                  {i < events.length - 1 && <div className="puro-event__line" />}
                  <div className="puro-event__info">
                    <div className="puro-event__desc">{ev.description}</div>
                    <div className="puro-event__meta">{ev.location} · {fmtDate(ev.ts)} {fmtTime(ev.ts)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

/* ─── New shipment modal ───────────────────────────────────────────────────── */
const EMPTY_FORM = {
  recipientName: '', recipientAddress: '', recipientCity: 'Montréal', recipientProvince: 'QC',
  recipientPostal: '', recipientPhone: '',
  weightKg: '', lengthCm: '', widthCm: '', heightCm: '', description: '',
};

function NewShipmentModal({ onClose, onCreated }) {
  const [step, setStep] = useState(0); // 0=recipient, 1=package, 2=quote, 3=confirm
  const [form, setForm] = useState(EMPTY_FORM);
  const [quotes, setQuotes] = useState([]);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [selectedQuote, setSelectedQuote] = useState(null);
  const [creating, setCreating] = useState(false);

  const setF = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const fetchQuotes = async () => {
    setLoadingQuote(true);
    setQuotes([]);
    try {
      const r = await fetch('/api/purolator/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          weightKg: parseFloat(form.weightKg) || 1,
          lengthCm: parseFloat(form.lengthCm) || 20,
          widthCm: parseFloat(form.widthCm) || 15,
          heightCm: parseFloat(form.heightCm) || 10,
        }),
      });
      const data = await r.json();
      setQuotes(data.quotes || []);
      if (data.quotes?.length) setSelectedQuote(data.quotes[0]);
    } finally {
      setLoadingQuote(false);
    }
  };

  const handleNext = async () => {
    if (step === 1) {
      setStep(2);
      await fetchQuotes();
    } else if (step < 3) {
      setStep(s => s + 1);
    }
  };

  const handleCreate = async () => {
    if (!selectedQuote) return;
    setCreating(true);
    try {
      const body = {
        service: selectedQuote.service,
        serviceLabel: selectedQuote.serviceLabel,
        sender: { name: 'Jumla Montreal Hub', address: '3450 Rue Jean-Talon O', city: 'Montréal', province: 'QC', postalCode: 'H3R 2G7' },
        recipient: {
          name: form.recipientName, address: form.recipientAddress,
          city: form.recipientCity, province: form.recipientProvince,
          postalCode: form.recipientPostal, phone: form.recipientPhone,
        },
        package: {
          weightKg: parseFloat(form.weightKg), lengthCm: parseFloat(form.lengthCm),
          widthCm: parseFloat(form.widthCm), heightCm: parseFloat(form.heightCm),
          description: form.description,
        },
        pricing: selectedQuote,
      };
      const r = await fetch('/api/purolator/shipments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const created = await r.json();
      onCreated(created);
      onClose();
    } finally {
      setCreating(false);
    }
  };

  const canNext = [
    form.recipientName && form.recipientAddress && form.recipientPostal,
    form.weightKg && form.lengthCm && form.widthCm && form.heightCm,
    selectedQuote,
    true,
  ][step];

  return (
    <div className="puro-modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="puro-modal">
        <div className="puro-modal__head">
          <div>
            <div className="puro-modal__title">
              {['Destinataire', 'Dimensions du colis', 'Choisir un service', 'Confirmation'][step]}
            </div>
            <div className="puro-modal__steps">
              {[0,1,2,3].map(s => (
                <div key={s} className={`puro-modal__step-dot${s === step ? ' is-active' : s < step ? ' is-done' : ''}`} />
              ))}
            </div>
          </div>
          <button className="puro-drawer__close" onClick={onClose}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M1 1l12 12M13 1L1 13" />
            </svg>
          </button>
        </div>

        <div className="puro-modal__body">
          {step === 0 && (
            <div className="puro-form-grid">
              <div className="puro-form-group puro-form-grid--full">
                <label className="puro-label">Nom complet du destinataire</label>
                <input className="puro-input" value={form.recipientName} onChange={setF('recipientName')} placeholder="Ex: Fatou Diallo" />
              </div>
              <div className="puro-form-group puro-form-grid--full">
                <label className="puro-label">Adresse</label>
                <input className="puro-input" value={form.recipientAddress} onChange={setF('recipientAddress')} placeholder="185 Blvd. des Sources" />
              </div>
              <div className="puro-form-group">
                <label className="puro-label">Ville</label>
                <input className="puro-input" value={form.recipientCity} onChange={setF('recipientCity')} placeholder="Montréal" />
              </div>
              <div className="puro-form-group">
                <label className="puro-label">Province</label>
                <select className="puro-input" value={form.recipientProvince} onChange={setF('recipientProvince')}>
                  {['QC','ON','BC','AB','MB','SK','NS','NB','NL','PE','NT','NU','YT'].map(p => <option key={p}>{p}</option>)}
                </select>
              </div>
              <div className="puro-form-group">
                <label className="puro-label">Code postal</label>
                <input className="puro-input" value={form.recipientPostal} onChange={setF('recipientPostal')} placeholder="H9B 1Z2" />
              </div>
              <div className="puro-form-group">
                <label className="puro-label">Téléphone (optionnel)</label>
                <input className="puro-input" value={form.recipientPhone} onChange={setF('recipientPhone')} placeholder="+1 514 ..." />
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="puro-form-grid">
              <div className="puro-form-group puro-form-grid--full">
                <label className="puro-label">Description du contenu</label>
                <input className="puro-input" value={form.description} onChange={setF('description')} placeholder="Ex: Vêtements et accessoires" />
              </div>
              <div className="puro-form-group">
                <label className="puro-label">Poids (kg)</label>
                <input className="puro-input" type="number" min="0.1" step="0.1" value={form.weightKg} onChange={setF('weightKg')} placeholder="2.5" />
              </div>
              <div className="puro-form-group" style={{ gridColumn: '1 / -1' }}>
                <label className="puro-label">Dimensions (cm) — Longueur × Largeur × Hauteur</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                  <input className="puro-input" type="number" min="1" step="1" value={form.lengthCm} onChange={setF('lengthCm')} placeholder="L" />
                  <input className="puro-input" type="number" min="1" step="1" value={form.widthCm} onChange={setF('widthCm')} placeholder="l" />
                  <input className="puro-input" type="number" min="1" step="1" value={form.heightCm} onChange={setF('heightCm')} placeholder="H" />
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="puro-quotes">
              {loadingQuote ? (
                <div className="puro-loading-quote">
                  {[1,2,3].map(i => <div key={i} className="puro-skel" style={{ height: 72, borderRadius: 14 }} />)}
                </div>
              ) : quotes.map(q => (
                <div
                  key={q.service}
                  className={`puro-quote-card${selectedQuote?.service === q.service ? ' is-selected' : ''}`}
                  onClick={() => setSelectedQuote(q)}
                >
                  <div className="puro-quote-card__check" />
                  <div className="puro-quote-card__info">
                    <div className="puro-quote-card__service">{q.serviceLabel}</div>
                    <div className="puro-quote-card__eta">{q.estimatedDays}</div>
                  </div>
                  <div>
                    <div className="puro-quote-card__price">{fmt(q.total)} $</div>
                    <div className="puro-quote-card__price-sub">CAD toutes taxes</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {step === 3 && selectedQuote && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="puro-price-box">
                <div className="puro-drawer__section-title">Service sélectionné</div>
                <div className="puro-price-box__total">{fmt(selectedQuote.total)} <span>CAD</span></div>
                <div style={{ fontSize: 13, color: 'var(--lime-600)', marginTop: 2 }}>{selectedQuote.serviceLabel} · {selectedQuote.estimatedDays}</div>
              </div>
              <div className="puro-drawer__section">
                <div className="puro-drawer__section-title">Destinataire</div>
                <div className="puro-drawer__addr">
                  {form.recipientName}<br />
                  {form.recipientAddress}<br />
                  {form.recipientCity}, {form.recipientProvince} {form.recipientPostal}
                </div>
              </div>
              <div style={{ background: 'var(--bg-soft)', borderRadius: 12, padding: '12px 16px', fontSize: 13, color: 'var(--ink-500)' }}>
                En mode demo, aucun envoi réel ne sera créé chez Purolator. L'expédition sera ajoutée avec un PIN fictif.
              </div>
            </div>
          )}
        </div>

        <div className="puro-modal__foot">
          {step > 0 && <button className="btn btn--ghost" onClick={() => setStep(s => s - 1)}>Retour</button>}
          <button className="btn btn--ghost" onClick={onClose} style={{ marginRight: 'auto' }}>Annuler</button>
          {step < 3 ? (
            <button className="btn btn--lime" onClick={handleNext} disabled={!canNext}>
              Continuer
            </button>
          ) : (
            <button className="btn btn--lime" onClick={handleCreate} disabled={creating}>
              {creating ? 'Création...' : 'Créer l\'envoi'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ─── Main screen ──────────────────────────────────────────────────────────── */
export default function PurolatorScreen() {
  const [shipments, setShipments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState(null);
  const [showNew, setShowNew] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    fetch('/api/purolator/shipments')
      .then(r => r.json())
      .then(d => { setShipments(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = shipments.filter(s => {
    if (filter !== 'all' && s.status !== filter) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        s.pin.includes(q) ||
        s.recipient.name.toLowerCase().includes(q) ||
        s.recipient.city.toLowerCase().includes(q)
      );
    }
    return true;
  });

  // KPI stats
  const total = shipments.length;
  const delivered = shipments.filter(s => s.status === 'delivered').length;
  const inTransit = shipments.filter(s => s.status === 'in_transit').length;
  const totalRevenue = shipments.reduce((acc, s) => acc + (s.pricing?.total || 0), 0);

  return (
    <>
      <style>{css}</style>
      <div className="page puro-page">
        <div className="page__head">
          <div>
            <div className="page__title">Expéditions Purolator</div>
            <div className="page__sub">Livraison domestique canadienne via Purolator</div>
          </div>
          <div className="page__actions">
            <button className="btn btn--lime" onClick={() => setShowNew(true)}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" style={{ marginRight: 6 }}>
                <path d="M8 2v12M2 8h12" />
              </svg>
              Nouvel envoi
            </button>
          </div>
        </div>

        {/* KPI strip */}
        <div className="puro-kpis">
          <div className="puro-kpi puro-kpi--accent">
            <div className="puro-kpi__icon">
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="6" width="16" height="12" rx="2" /><path d="M5 6V4a3 3 0 016 0v2" />
              </svg>
            </div>
            <div className="puro-kpi__label">Total envois</div>
            <div className="puro-kpi__value">{total}</div>
            <div className="puro-kpi__delta">Ce mois-ci</div>
          </div>
          <div className="puro-kpi">
            <div className="puro-kpi__icon">
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="10" cy="10" r="8" /><path d="M6 10l3 3 5-5" />
              </svg>
            </div>
            <div className="puro-kpi__label">Livrés</div>
            <div className="puro-kpi__value">{delivered}</div>
          </div>
          <div className="puro-kpi">
            <div className="puro-kpi__icon">
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 10h14M3 10l4-4M3 10l4 4" />
              </svg>
            </div>
            <div className="puro-kpi__label">En transit</div>
            <div className="puro-kpi__value">{inTransit}</div>
          </div>
          <div className="puro-kpi">
            <div className="puro-kpi__icon">
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10 2v4M10 14v4M4.22 4.22l2.83 2.83M12.95 12.95l2.83 2.83M2 10h4M14 10h4M4.22 15.78l2.83-2.83M12.95 7.05l2.83-2.83" />
              </svg>
            </div>
            <div className="puro-kpi__label">Revenus</div>
            <div className="puro-kpi__value">{fmt(totalRevenue)} $</div>
            <div className="puro-kpi__delta">CAD</div>
          </div>
        </div>

        {/* Toolbar */}
        <div className="puro-toolbar">
          <div className="puro-search">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <circle cx="6.5" cy="6.5" r="4.5" /><path d="M10 10l3.5 3.5" />
            </svg>
            <input
              placeholder="Rechercher par PIN, nom, ville..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <div className="puro-filter-tabs">
            {[
              { id: 'all', label: 'Tous' },
              { id: 'in_transit', label: 'En transit' },
              { id: 'pending', label: 'En attente' },
              { id: 'delivered', label: 'Livrés' },
              { id: 'exception', label: 'Exception' },
            ].map(tab => (
              <button
                key={tab.id}
                className={`puro-filter-tab${filter === tab.id ? ' is-active' : ''}`}
                onClick={() => setFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="puro-table-wrap">
          <table className="puro-table">
            <thead>
              <tr>
                <th>PIN</th>
                <th>Destinataire</th>
                <th>Service</th>
                <th>Date</th>
                <th>Montant</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => <SkeletonRow key={i} />)
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <div className="puro-empty">
                      <div className="puro-empty__icon">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M20 7H4a2 2 0 00-2 2v9a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2z" /><path d="M16 3H8l-2 4h12l-2-4z" />
                        </svg>
                      </div>
                      <div className="puro-empty__title">Aucun envoi trouvé</div>
                      <div className="puro-empty__sub">Crée ton premier envoi Purolator en cliquant sur « Nouvel envoi »</div>
                    </div>
                  </td>
                </tr>
              ) : filtered.map(s => (
                <tr key={s.id} onClick={() => setSelected(s)}>
                  <td><div className="puro-pin">{s.pin}</div></td>
                  <td>
                    <div className="puro-recipient">{s.recipient.name}</div>
                    <div className="puro-city">{s.recipient.city}, {s.recipient.province}</div>
                  </td>
                  <td><span style={{ fontSize: 13, color: 'var(--ink-500)' }}>{s.serviceLabel}</span></td>
                  <td><span style={{ fontSize: 13 }}>{fmtDate(s.createdAt)}</span></td>
                  <td><span className="puro-price">{fmt(s.pricing.total)} $</span></td>
                  <td><StatusBadge status={s.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Detail drawer */}
        {selected && <ShipmentDrawer shipment={selected} onClose={() => setSelected(null)} />}

        {/* New shipment modal */}
        {showNew && (
          <NewShipmentModal
            onClose={() => setShowNew(false)}
            onCreated={(s) => { setShipments(prev => [s, ...prev]); }}
          />
        )}
      </div>
    </>
  );
}
