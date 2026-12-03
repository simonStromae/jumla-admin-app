'use client';
import { useState, useEffect, useRef } from 'react';
import I from '@/src/components/Icons';
import { useCurrency } from '../lib/useCurrency.js';

function fmtDate(d, opts = {}) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', ...opts });
}

const STATUS_LABELS = {
  enr: { label: 'Enregistré', color: 'var(--ink-500)', bg: 'var(--bg-soft)' },
  ard: { label: 'Arrivé', color: 'var(--brand-700)', bg: 'var(--brand-50)' },
  lib: { label: 'Libéré', color: 'var(--ok-700)', bg: 'var(--ok-50)' },
  ver: { label: 'Vérifié', color: 'var(--ok-700)', bg: 'var(--ok-50)' },
  pdl: { label: 'Prêt livr.', color: 'var(--brand-600)', bg: 'var(--brand-50)' },
  liv: { label: 'En livr.', color: '#7c3aed', bg: '#f5f3ff' },
  ok:  { label: 'Livré', color: 'var(--ok-700)', bg: 'var(--ok-50)' },
  tdl: { label: 'Échec', color: 'var(--bad-700)', bg: 'var(--bad-50)' },
  ann: { label: 'Annulé', color: 'var(--bad-700)', bg: 'var(--bad-50)' },
};

const INVOICE_STATUS = {
  draft:   { label: 'Brouillon', color: 'var(--ink-500)', bg: 'var(--bg-soft)' },
  sent:    { label: 'Envoyée', color: '#0284c7', bg: '#e0f2fe' },
  paid:    { label: 'Payée', color: 'var(--ok-700)', bg: 'var(--ok-50)' },
  overdue: { label: 'En retard', color: 'var(--bad-700)', bg: 'var(--bad-50)' },
};

// ─── Parcel Status Badge (inline picker) ──────────────────────────────────────
function ParcelStatusBadge({ parcelId, status, onChange }) {
  const [open, setOpen]     = useState(false);
  const [saving, setSaving] = useState(false);
  const ref = useRef(null);
  const st  = STATUS_LABELS[status] ?? { label: status, color: 'var(--ink-500)', bg: 'var(--bg-soft)' };

  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const handleSelect = async (newStatus) => {
    setOpen(false);
    if (newStatus === status) return;
    setSaving(true);
    await fetch('/api/parcels/' + parcelId, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus }),
    });
    onChange(parcelId, newStatus);
    setSaving(false);
  };

  return (
    <div ref={ref} style={{ position: 'relative' }} onClick={e => e.stopPropagation()}>
      <span
        onClick={() => !saving && setOpen(o => !o)}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px', borderRadius: 999, background: st.bg, color: st.color, fontSize: 11, fontWeight: 700, cursor: saving ? 'default' : 'pointer', opacity: saving ? 0.6 : 1, userSelect: 'none' }}
      >
        {saving ? '…' : st.label}
        {!saving && <span style={{ fontSize: 9, opacity: 0.5 }}>▾</span>}
      </span>
      {open && (
        <div style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, zIndex: 200, background: 'white', border: '1px solid var(--border)', borderRadius: 10, boxShadow: '0 8px 24px rgba(0,0,0,.12)', padding: '4px 0', minWidth: 150 }}>
          {Object.entries(STATUS_LABELS).map(([key, cfg]) => (
            <div
              key={key}
              onClick={() => handleSelect(key)}
              style={{ padding: '7px 12px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, background: key === status ? 'var(--bg-soft)' : 'transparent' }}
              onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-soft)'}
              onMouseLeave={e => e.currentTarget.style.background = key === status ? 'var(--bg-soft)' : 'transparent'}
            >
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: cfg.color, flexShrink: 0, display: 'inline-block' }} />
              <span style={{ fontSize: 12.5, fontWeight: key === status ? 700 : 400, color: 'var(--ink-800)' }}>{cfg.label}</span>
              {key === status && <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--ink-400)' }}>✓</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Settlement Modal ──────────────────────────────────────────────────────────
function SettlementModal({ partnerId, group, invoices, onClose, onSettled }) {
  const { currency, fmt } = useCurrency();
  const { campaign, parcels } = group;
  const routeCurrency = campaign?.route?.currency ?? 'XAF';

  const totalAmount = parcels.reduce((s, p) => s + (p.confirmedPriceXaf ?? p.priceXaf ?? 0), 0);
  const campaignInvoices = invoices.filter(inv => inv.campaignId === campaign?.id && inv.status === 'paid');
  const alreadyPaid = campaignInvoices.reduce((s, inv) => s + (inv.amountXaf ?? 0), 0);
  const balance = Math.max(0, totalAmount - alreadyPaid);

  const [amount, setAmount] = useState(String(balance));
  const [notes, setNotes]   = useState('');
  const [markPaid, setMarkPaid] = useState(false);
  const [saving, setSaving]    = useState(false);

  const amountNum = parseInt(amount, 10) || 0;

  const handleSettle = async () => {
    if (!amountNum) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/partners/${partnerId}/settle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ campaignId: campaign?.id, amountXaf: amountNum, notes: notes || null, markParcelsAsPaid: markPaid }),
      });
      const data = await res.json();
      onSettled(data);
    } finally {
      setSaving(false);
      onClose();
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 600, background: 'rgba(0,0,0,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
      onClick={onClose}>
      <div style={{ background: 'white', borderRadius: 16, width: '100%', maxWidth: 460, padding: 24, boxShadow: '0 20px 60px rgba(0,0,0,.2)' }}
        onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 17 }}>Régler la cargaison</div>
            <div style={{ fontSize: 12, color: 'var(--ink-400)', marginTop: 2 }}>{campaign?.code} · {campaign?.route?.origin} → {campaign?.route?.destination}</div>
          </div>
          <button onClick={onClose} style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: 18, color: 'var(--ink-400)', marginLeft: 12 }}>✕</button>
        </div>

        {/* Balance summary */}
        <div style={{ background: 'var(--bg-soft)', borderRadius: 10, padding: '14px 16px', marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: 'var(--ink-500)', marginBottom: 6 }}>
            <span>Total cargaison</span>
            <span style={{ fontWeight: 700, color: 'var(--ink-800)', fontFamily: 'var(--font-mono)' }}>{fmt(totalAmount, routeCurrency)}</span>
          </div>
          {alreadyPaid > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: 'var(--ink-500)', marginBottom: 6 }}>
              <span>Déjà réglé</span>
              <span style={{ fontWeight: 700, color: 'var(--ok-600)', fontFamily: 'var(--font-mono)' }}>− {fmt(alreadyPaid, routeCurrency)}</span>
            </div>
          )}
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8, display: 'flex', justifyContent: 'space-between', fontSize: 13.5 }}>
            <span style={{ fontWeight: 700 }}>Solde restant</span>
            <span style={{ fontWeight: 800, color: balance > 0 ? 'var(--bad-600)' : 'var(--ok-600)', fontFamily: 'var(--font-mono)' }}>{fmt(balance, routeCurrency)}</span>
          </div>
        </div>

        {/* Prior payments */}
        {campaignInvoices.length > 0 && (
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-400)', textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: 6 }}>Historique des règlements</div>
            {campaignInvoices.map(inv => (
              <div key={inv.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--ink-600)', padding: '4px 0', borderBottom: '1px solid var(--border-soft)' }}>
                <span>{inv.number} · {fmtDate(inv.paidAt)}</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{fmt(inv.amountXaf, routeCurrency)}</span>
              </div>
            ))}
          </div>
        )}

        {balance === 0 ? (
          <div style={{ textAlign: 'center', padding: '20px 0', color: 'var(--ok-600)', fontWeight: 700, fontSize: 14 }}>
            ✓ Cargaison entièrement soldée
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-500)', display: 'block', marginBottom: 5 }}>
                Montant du règlement ({currency})
              </label>
              <input
                type="number" value={amount} onChange={e => setAmount(e.target.value)} min={1}
                style={{ width: '100%', padding: '9px 11px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 15, fontFamily: 'var(--font-mono)', fontWeight: 700, boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-500)', display: 'block', marginBottom: 5 }}>Notes (optionnel)</label>
              <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2}
                placeholder="Interac, virement, référence…"
                style={{ width: '100%', padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 13, resize: 'none', boxSizing: 'border-box' }} />
            </div>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12.5, color: 'var(--ink-700)', cursor: 'pointer' }}>
              <input type="checkbox" checked={markPaid} onChange={e => setMarkPaid(e.target.checked)} style={{ marginTop: 2 }} />
              <span>Marquer tous les colis de cette cargaison comme payés</span>
            </label>
            <button
              onClick={handleSettle} disabled={!amountNum || saving}
              style={{ padding: '12px', borderRadius: 10, border: 'none', background: amountNum ? 'var(--brand-600)' : 'var(--ink-100)', color: amountNum ? 'white' : 'var(--ink-400)', fontWeight: 700, fontSize: 14, cursor: amountNum ? 'pointer' : 'not-allowed' }}
            >
              {saving ? 'Enregistrement…' : 'Enregistrer le règlement'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Campaign block ────────────────────────────────────────────────────────────
function CampaignBlock({ group, invoices, onNavParcel, onSettle, onParcelStatusChange }) {
  const { fmt } = useCurrency();
  const [open, setOpen] = useState(false);
  const { campaign, parcels } = group;
  const routeCurrency = campaign?.route?.currency ?? 'XAF';

  const totalAmount = parcels.reduce((s, p) => s + (p.confirmedPriceXaf ?? p.priceXaf ?? 0), 0);
  const totalWeight = parcels.reduce((s, p) => s + (p.weightKg ?? 0), 0);

  const paidInvoices = (invoices ?? []).filter(inv => inv.campaignId === campaign?.id && inv.status === 'paid');
  const amountPaid   = paidInvoices.reduce((s, inv) => s + (inv.amountXaf ?? 0), 0);
  const isSettled    = totalAmount > 0 && amountPaid >= totalAmount;
  const isPartial    = !isSettled && amountPaid > 0;

  const allParcelsPaid  = parcels.every(p => p.payment?.status === 'completed');
  const someParcelsPaid = !allParcelsPaid && parcels.some(p => p.payment?.status === 'completed' || p.payment?.status === 'partial');

  const settled  = isSettled  || allParcelsPaid;
  const partial  = !settled   && (isPartial || someParcelsPaid);
  const isActive = campaign && !['ok', 'ann', 'fin'].includes(campaign.status);

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden', marginBottom: 10 }}>
      <div
        onClick={() => setOpen(o => !o)}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', cursor: 'pointer', background: isActive ? 'var(--brand-50)' : 'var(--bg-soft)', borderBottom: open ? '1px solid var(--border-soft)' : 'none' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 13, color: 'var(--ink-400)', transition: 'transform .2s', transform: open ? 'rotate(90deg)' : 'none', display: 'inline-block' }}>▶</span>
          <div>
            <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: 14, color: 'var(--ink-900)' }}>{campaign?.code ?? '—'}</div>
            <div style={{ fontSize: 11.5, color: 'var(--ink-500)', marginTop: 1 }}>
              {campaign?.route?.origin} → {campaign?.route?.destination}
              {campaign?.departureDate ? ` · départ ${fmtDate(campaign.departureDate)}` : ''}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div>
            <div style={{ fontSize: 12, color: 'var(--ink-500)', textAlign: 'right' }}>{parcels.length} colis · {Math.round(totalWeight * 10) / 10} kg</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 14, color: 'var(--ink-900)' }}>{fmt(totalAmount, routeCurrency)}</div>
            <div style={{ fontSize: 11, fontWeight: 600, color: settled ? 'var(--ok-600)' : partial ? '#d97706' : 'var(--bad-600)' }}>
              {settled ? '✓ Soldé' : partial ? 'Partiel' : 'Non soldé'}
            </div>
          </div>
          {onSettle && !settled && (
            <button
              onClick={e => { e.stopPropagation(); onSettle(group); }}
              style={{ padding: '5px 12px', borderRadius: 7, border: '1px solid var(--brand-300)', background: 'white', color: 'var(--brand-700)', fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0 }}
            >
              Régler
            </button>
          )}
        </div>
      </div>

      {open && (
        <div>
          {parcels.map((p, i) => {
            const paid = p.payment?.status === 'completed';
            return (
              <div
                key={p.id}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 16px 10px 42px', borderBottom: i < parcels.length - 1 ? '1px solid var(--border-soft)' : 'none' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <ParcelStatusBadge
                    parcelId={p.id}
                    status={p.status}
                    onChange={onParcelStatusChange}
                  />
                  <div
                    onClick={() => onNavParcel(p.id)}
                    style={{ cursor: 'pointer' }}
                  >
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 600, color: 'var(--ink-800)' }}>{p.trackingCode}</div>
                    {p.recipName && <div style={{ fontSize: 11.5, color: 'var(--ink-400)' }}>→ {p.recipName}{p.recipCity ? `, ${p.recipCity}` : ''}</div>}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 600, color: 'var(--ink-800)' }}>
                    {fmt(p.confirmedPriceXaf ?? p.priceXaf, routeCurrency)}
                  </div>
                  <div style={{ fontSize: 11, color: paid ? 'var(--ok-600)' : 'var(--bad-600)', fontWeight: 600 }}>
                    {paid ? '✓ Soldé' : 'Non soldé'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Invoice row ───────────────────────────────────────────────────────────────
function InvoiceRow({ inv, onStatusChange, onDelete }) {
  const { currency, fmt } = useCurrency();
  const [updating, setUpdating] = useState(false);
  const st = INVOICE_STATUS[inv.status] ?? INVOICE_STATUS.draft;
  const routeCurrency = inv.campaign?.route?.currency ?? 'XAF';

  const changeStatus = async (newStatus) => {
    setUpdating(true);
    await fetch('/api/admin/invoices/' + inv.id, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus }),
    });
    onStatusChange(inv.id, newStatus);
    setUpdating(false);
  };

  return (
    <tr style={{ borderBottom: '1px solid var(--border-soft)' }}>
      <td style={{ padding: '12px 16px' }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 13, color: 'var(--ink-900)' }}>{inv.number}</div>
        {inv.campaign && <div style={{ fontSize: 11.5, color: 'var(--ink-400)', marginTop: 1 }}>{inv.campaign.code}</div>}
      </td>
      <td style={{ padding: '12px 16px' }}>
        <span style={{ display: 'inline-block', padding: '3px 10px', borderRadius: 999, background: st.bg, color: st.color, fontSize: 12, fontWeight: 700 }}>{st.label}</span>
      </td>
      <td style={{ padding: '12px 16px', textAlign: 'right' }}>
        <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 13.5, color: 'var(--ink-900)' }}>
          {fmt(inv.amountXaf, routeCurrency)}
        </span>
      </td>
      <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--ink-500)' }}>
        {inv.issuedAt ? fmtDate(inv.issuedAt) : '—'}
        {inv.dueAt && <div style={{ color: new Date(inv.dueAt) < new Date() && inv.status !== 'paid' ? 'var(--bad-600)' : 'var(--ink-400)', fontWeight: 600 }}>
          Échéance : {fmtDate(inv.dueAt)}
        </div>}
        {inv.paidAt && <div style={{ color: 'var(--ok-600)', fontWeight: 600 }}>Payée le {fmtDate(inv.paidAt)}</div>}
      </td>
      <td style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {inv.status === 'draft' && (
            <button disabled={updating} onClick={() => changeStatus('sent')} style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid #0284c7', background: '#e0f2fe', color: '#0284c7', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
              Envoyer
            </button>
          )}
          {inv.status === 'sent' && (
            <button disabled={updating} onClick={() => changeStatus('paid')} style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid var(--ok-600)', background: 'var(--ok-50)', color: 'var(--ok-700)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
              Marquer payée
            </button>
          )}
          {inv.status !== 'paid' && (
            <button disabled={updating} onClick={() => { if (confirm('Supprimer cette facture ?')) onDelete(inv.id); }} style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'white', color: 'var(--bad-600)', fontSize: 12, cursor: 'pointer' }}>
              ✕
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}

// ─── New Invoice Modal ─────────────────────────────────────────────────────────
function NewInvoiceModal({ partner, campaigns, onClose, onCreated }) {
  const { currency } = useCurrency();
  const [campaignId, setCampaignId] = useState('');
  const [amount, setAmount]         = useState('');
  const [dueAt, setDueAt]           = useState('');
  const [notes, setNotes]           = useState('');
  const [saving, setSaving]         = useState(false);

  useEffect(() => {
    if (!campaignId) return;
    const group = campaigns.find(g => g.campaign?.id === campaignId);
    if (group) {
      const total = group.parcels.reduce((s, p) => s + (p.confirmedPriceXaf ?? p.priceXaf ?? 0), 0);
      setAmount(String(total));
    }
  }, [campaignId, campaigns]);

  const handleCreate = async () => {
    setSaving(true);
    const res = await fetch('/api/admin/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId: partner.id, campaignId: campaignId || null, amountXaf: parseInt(amount, 10), dueAt: dueAt || null, notes: notes || null }),
    });
    const inv = await res.json();
    onCreated(inv);
    setSaving(false);
    onClose();
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 500, background: 'rgba(0,0,0,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
      onClick={onClose}>
      <div style={{ background: 'white', borderRadius: 16, width: '100%', maxWidth: 420, padding: 24, boxShadow: '0 20px 60px rgba(0,0,0,.2)' }}
        onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div style={{ fontWeight: 800, fontSize: 17 }}>Nouvelle facture</div>
          <button onClick={onClose} style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: 18, color: 'var(--ink-400)' }}>✕</button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-500)', display: 'block', marginBottom: 5 }}>Campagne (optionnel)</label>
            <select value={campaignId} onChange={e => setCampaignId(e.target.value)}
              style={{ width: '100%', padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 13 }}>
              <option value="">— Multi-campagnes / autre —</option>
              {campaigns.map(g => (
                <option key={g.campaign?.id} value={g.campaign?.id ?? ''}>{g.campaign?.code ?? '?'} · {g.parcels.length} colis</option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-500)', display: 'block', marginBottom: 5 }}>Montant ({currency})</label>
            <input type="number" value={amount} onChange={e => setAmount(e.target.value)}
              placeholder="Ex: 85000"
              style={{ width: '100%', padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 13, boxSizing: 'border-box' }} />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-500)', display: 'block', marginBottom: 5 }}>Date d'échéance</label>
            <input type="date" value={dueAt} onChange={e => setDueAt(e.target.value)}
              style={{ width: '100%', padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 13, boxSizing: 'border-box' }} />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-500)', display: 'block', marginBottom: 5 }}>Notes</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2}
              style={{ width: '100%', padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 13, resize: 'none', boxSizing: 'border-box' }} />
          </div>
          <button onClick={handleCreate} disabled={!amount || saving}
            style={{ padding: '12px', borderRadius: 10, border: 'none', background: amount ? 'var(--brand-600)' : 'var(--ink-100)', color: amount ? 'white' : 'var(--ink-400)', fontWeight: 700, fontSize: 14, cursor: amount ? 'pointer' : 'not-allowed' }}>
            {saving ? 'Création…' : 'Créer la facture'}
          </button>
        </div>
      </div>
    </div>
  );
}

const PAYMENT_TERMS_LABELS = {
  on_shipment: "A l'expedition",
  net7:  'Net 7 jours',
  net15: 'Net 15 jours',
  net30: 'Net 30 jours',
};

// ─── Route Rate Row ────────────────────────────────────────────────────────────
function RouteRateRow({ route, existing, partnerId, onSaved, onDeleted }) {
  const init = existing ?? {};
  const [rateCad,      setRateCad]      = useState(init.rateCadPerKg    != null ? String(init.rateCadPerKg)    : '');
  const [envelopeRate, setEnvelopeRate] = useState(init.envelopeRateCad != null ? String(init.envelopeRateCad) : '');
  const [marginType,   setMarginType]   = useState(init.marginType  ?? 'fixed');
  const [marginValue,  setMarginValue]  = useState(init.marginValue  != null ? String(init.marginValue)  : '');
  const [open,    setOpen]    = useState(!!existing);
  const [saving,  setSaving]  = useState(false);
  const [saved,   setSaved]   = useState(false);
  const [deleting, setDeleting] = useState(false);

  const rateNum   = parseFloat(rateCad) || 0;
  const marginNum = parseFloat(marginValue) || 0;
  const resel     = rateNum + (marginType === 'fixed' ? marginNum : rateNum * marginNum / 100);
  const hasData   = !!existing;

  const handleSave = async () => {
    setSaving(true);
    await fetch('/api/admin/partners/' + partnerId, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        routeRates: [{
          routeId:         route.id,
          rateCadPerKg:    rateCad      !== '' ? parseFloat(rateCad)      || null : null,
          envelopeRateCad: envelopeRate !== '' ? parseFloat(envelopeRate) || null : null,
          marginType:      marginType   || null,
          marginValue:     marginValue  !== '' ? parseFloat(marginValue)  || null : null,
        }],
      }),
    });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    onSaved({ routeId: route.id, rateCadPerKg: parseFloat(rateCad)||null, envelopeRateCad: parseFloat(envelopeRate)||null, marginType, marginValue: parseFloat(marginValue)||null });
  };

  const handleDelete = async () => {
    setDeleting(true);
    await fetch('/api/admin/partners/' + partnerId, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deleteRouteRate: route.id }),
    });
    setDeleting(false);
    onDeleted(route.id);
  };

  const field = { width: '100%', padding: '7px 9px', border: '1px solid var(--border)', borderRadius: 7, fontSize: 13, fontFamily: 'var(--font-mono)', boxSizing: 'border-box' };
  const lbl   = { display: 'block', fontSize: 11, fontWeight: 700, color: 'var(--ink-500)', marginBottom: 4 };

  return (
    <div style={{ border: `1px solid ${hasData ? 'var(--brand-200)' : 'var(--border)'}`, borderRadius: 10, overflow: 'hidden', marginBottom: 8, background: hasData ? 'var(--brand-50)' : 'white' }}>
      <div
        onClick={() => setOpen(o => !o)}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', cursor: 'pointer' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 12, color: 'var(--ink-400)', transform: open ? 'rotate(90deg)' : 'none', display: 'inline-block', transition: 'transform .15s' }}>&#9654;</span>
          <div>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-900)' }}>{route.origin} &#x2192; {route.destination}</span>
            {route.label && route.label !== `${route.origin} -> ${route.destination}` && (
              <span style={{ fontSize: 11, color: 'var(--ink-400)', marginLeft: 6 }}>{route.label}</span>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {hasData && rateNum > 0 && (
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700, color: 'var(--brand-700)' }}>
              {rateNum.toFixed(2)} CAD/kg
            </span>
          )}
          {hasData
            ? <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--brand-700)', background: 'var(--brand-100)', padding: '2px 7px', borderRadius: 999 }}>Configuree</span>
            : <span style={{ fontSize: 11, color: 'var(--ink-400)' }}>Tarif par defaut</span>
          }
        </div>
      </div>

      {open && (
        <div style={{ padding: '14px 16px', borderTop: '1px solid var(--border-soft)', background: 'white', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={lbl}>Tarif CAD / kg</label>
              <input type="number" min={0} step={0.5} value={rateCad} onChange={e => setRateCad(e.target.value)} placeholder="ex: 11.50" style={field} />
            </div>
            <div>
              <label style={lbl}>Tarif enveloppe (CAD / unite)</label>
              <input type="number" min={0} step={0.5} value={envelopeRate} onChange={e => setEnvelopeRate(e.target.value)} placeholder="ex: 5.00" style={field} />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={lbl}>Type de marge</label>
              <select value={marginType} onChange={e => setMarginType(e.target.value)} style={{ ...field, fontFamily: 'inherit' }}>
                <option value="fixed">$ fixe / kg</option>
                <option value="percent">% du tarif</option>
              </select>
            </div>
            <div>
              <label style={lbl}>Marge ({marginType === 'fixed' ? 'CAD/kg' : '%'})</label>
              <input type="number" min={0} step={marginType === 'fixed' ? 0.5 : 1} value={marginValue} onChange={e => setMarginValue(e.target.value)} placeholder={marginType === 'fixed' ? 'ex: 3.50' : 'ex: 30'} style={field} />
            </div>
          </div>
          {rateNum > 0 && (
            <div style={{ fontSize: 12, color: 'var(--ink-500)', fontFamily: 'var(--font-mono)' }}>
              Prix revente : <strong>{resel.toFixed(2)} CAD/kg</strong>
            </div>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={handleSave} disabled={saving}
              style={{ flex: 1, padding: '8px', borderRadius: 7, border: 'none', background: saved ? 'var(--ok-600)' : 'var(--brand-600)', color: 'white', fontWeight: 700, fontSize: 13, cursor: 'pointer', opacity: saving ? 0.7 : 1 }}>
              {saving ? 'Enregistrement...' : saved ? 'Enregistre' : 'Enregistrer'}
            </button>
            {hasData && (
              <button onClick={handleDelete} disabled={deleting}
                style={{ padding: '8px 14px', borderRadius: 7, border: '1px solid var(--bad-200)', background: 'white', color: 'var(--bad-600)', fontWeight: 600, fontSize: 12, cursor: 'pointer' }}>
                {deleting ? '...' : 'Supprimer'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Pricing Section v2 ────────────────────────────────────────────────────────
function PricingSection({ partner, routes, routeRates: initRates, onSaved }) {
  const [rateCad,       setRateCad]       = useState(partner.partnerRateCadPerKg      != null ? String(partner.partnerRateCadPerKg)      : '');
  const [envelopeRate,  setEnvelopeRate]  = useState(partner.partnerEnvelopeRateCad   != null ? String(partner.partnerEnvelopeRateCad)   : '');
  const [marginType,    setMarginType]    = useState(partner.partnerMarginType     ?? 'fixed');
  const [marginValue,   setMarginValue]   = useState(partner.partnerMarginValue       != null ? String(partner.partnerMarginValue)       : '');
  const [paymentTerms,  setPaymentTerms]  = useState(partner.partnerPaymentTerms  ?? 'on_shipment');
  const [creditLimit,   setCreditLimit]   = useState(partner.partnerCreditLimitCad    != null ? String(partner.partnerCreditLimitCad)    : '');
  const [allowAuto,     setAllowAuto]     = useState(partner.partnerAllowAutonomous   ?? true);
  const [checkCredit,   setCheckCredit]   = useState(partner.partnerCheckCredit       ?? true);
  const [routeRates,    setRouteRates]    = useState(initRates ?? []);
  const [saving, setSaving] = useState(false);
  const [saved,  setSaved]  = useState(false);

  const rateNum    = parseFloat(rateCad)    || 0;
  const marginNum  = parseFloat(marginValue) || 0;
  const reselPrice = rateNum + (marginType === 'fixed' ? marginNum : rateNum * marginNum / 100);

  const handleSaveDefault = async () => {
    setSaving(true);
    const payload = {
      partnerRateCadPerKg:    rateCad      !== '' ? parseFloat(rateCad)    || null : null,
      partnerEnvelopeRateCad: envelopeRate !== '' ? parseFloat(envelopeRate) || null : null,
      partnerMarginType:      marginType   || null,
      partnerMarginValue:     marginValue  !== '' ? parseFloat(marginValue) || null : null,
      partnerPaymentTerms:    paymentTerms || null,
      partnerCreditLimitCad:  creditLimit  !== '' ? parseFloat(creditLimit) || null : null,
      partnerAllowAutonomous: allowAuto,
      partnerCheckCredit:     checkCredit,
    };
    await fetch('/api/admin/partners/' + partner.id, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
    onSaved(payload);
  };

  const handleRouteRateSaved = (rate) => {
    setRouteRates(prev => {
      const idx = prev.findIndex(r => r.routeId === rate.routeId);
      if (idx >= 0) return prev.map((r, i) => i === idx ? rate : r);
      return [...prev, rate];
    });
  };
  const handleRouteRateDeleted = (routeId) => {
    setRouteRates(prev => prev.filter(r => r.routeId !== routeId));
  };

  const field = { width: '100%', padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 14, fontFamily: 'var(--font-mono)', boxSizing: 'border-box' };
  const label = { display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--ink-500)', marginBottom: 5 };
  const section = { background: 'var(--bg-soft)', borderRadius: 12, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 };
  const sectionTitle = { fontSize: 11, fontWeight: 800, color: 'var(--ink-500)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 2 };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 640 }}>

      {/* Tarif par route */}
      <div style={section}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <div style={sectionTitle}>Tarification par route</div>
          <span style={{ fontSize: 11, color: 'var(--ink-400)' }}>Le tarif par defaut s'applique si aucune route n'est configuree</span>
        </div>
        {(routes ?? []).map(route => (
          <RouteRateRow
            key={route.id}
            route={route}
            existing={routeRates.find(r => r.routeId === route.id) ?? null}
            partnerId={partner.id}
            onSaved={handleRouteRateSaved}
            onDeleted={handleRouteRateDeleted}
          />
        ))}
        {(!routes || routes.length === 0) && (
          <div style={{ fontSize: 13, color: 'var(--ink-400)', padding: '8px 0' }}>Aucune route active configuree.</div>
        )}
      </div>

      {/* Tarif par defaut */}
      <div style={section}>
        <div style={sectionTitle}>Tarif par defaut (fallback)</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <div>
            <label style={label}>Tarif negocie CAD / kg</label>
            <input type="number" min={0} step={0.5} value={rateCad} onChange={e => setRateCad(e.target.value)} placeholder="ex: 11.50" style={field} />
          </div>
          <div>
            <label style={label}>Tarif enveloppe (CAD / unite)</label>
            <input type="number" min={0} step={0.5} value={envelopeRate} onChange={e => setEnvelopeRate(e.target.value)} placeholder="ex: 5.00" style={field} />
          </div>
        </div>

        <div>
          <label style={label}>Type de marge partenaire</label>
          <div style={{ display: 'flex', gap: 10 }}>
            {[{ v: 'fixed', l: '$ - Montant fixe / kg' }, { v: 'percent', l: '% - Majoration du tarif' }].map(opt => (
              <label key={opt.v} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer', flex: 1, padding: '7px 12px', border: `1px solid ${marginType === opt.v ? 'var(--brand-400)' : 'var(--border)'}`, borderRadius: 8, background: marginType === opt.v ? 'var(--brand-50)' : 'white', fontWeight: marginType === opt.v ? 700 : 400 }}>
                <input type="radio" value={opt.v} checked={marginType === opt.v} onChange={() => setMarginType(opt.v)} style={{ accentColor: 'var(--brand-600)' }} />
                {opt.l}
              </label>
            ))}
          </div>
        </div>

        <div>
          <label style={label}>Marge ({marginType === 'fixed' ? 'CAD / kg' : '% du tarif'})</label>
          <input type="number" min={0} step={marginType === 'fixed' ? 0.5 : 1} value={marginValue} onChange={e => setMarginValue(e.target.value)} placeholder={marginType === 'fixed' ? 'ex: 3.50' : 'ex: 30'} style={field} />
        </div>

        {rateNum > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'white', borderRadius: 9, padding: '10px 14px', border: '1px solid var(--border-soft)' }}>
            <span style={{ fontSize: 12.5, color: 'var(--ink-600)' }}>Prix de revente</span>
            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: 15, color: 'var(--ink-900)' }}>
              {reselPrice.toFixed(2)} CAD / kg
            </span>
          </div>
        )}
      </div>

      {/* Conditions commerciales */}
      <div style={section}>
        <div style={sectionTitle}>Conditions commerciales</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <div>
            <label style={label}>Conditions de paiement</label>
            <select value={paymentTerms} onChange={e => setPaymentTerms(e.target.value)}
              style={{ ...field, fontFamily: 'inherit' }}>
              {Object.entries(PAYMENT_TERMS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div>
            <label style={label}>Limite de credit (CAD)</label>
            <input type="number" min={0} step={500} value={creditLimit} onChange={e => setCreditLimit(e.target.value)} placeholder="ex: 5000" style={field} />
          </div>
        </div>
      </div>

      {/* Controles */}
      <div style={section}>
        <div style={sectionTitle}>Controles</div>
        {[
          { val: allowAuto,   set: setAllowAuto,   label: 'Autoriser la creation autonome de colis', sub: 'Le partenaire peut creer des colis sans validation prealable' },
          { val: checkCredit, set: setCheckCredit, label: 'Controler paiement et credit avant depart', sub: 'Bloque la creation si la limite de credit est atteinte et non reglee' },
        ].map((ctrl, i) => (
          <label key={i} style={{ display: 'flex', gap: 12, cursor: 'pointer', alignItems: 'flex-start' }}>
            <div style={{ position: 'relative', marginTop: 2, flexShrink: 0 }}>
              <input type="checkbox" checked={ctrl.val} onChange={e => ctrl.set(e.target.checked)}
                style={{ width: 16, height: 16, accentColor: 'var(--brand-600)', cursor: 'pointer' }} />
            </div>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--ink-900)' }}>{ctrl.label}</div>
              <div style={{ fontSize: 12, color: 'var(--ink-400)', marginTop: 1 }}>{ctrl.sub}</div>
            </div>
          </label>
        ))}
      </div>

      <button
        onClick={handleSaveDefault}
        disabled={saving}
        style={{ alignSelf: 'flex-start', padding: '10px 28px', borderRadius: 9, border: 'none', background: saved ? 'var(--ok-600)' : 'var(--brand-600)', color: 'white', fontWeight: 700, fontSize: 14, cursor: saving ? 'default' : 'pointer', opacity: saving ? 0.7 : 1 }}
      >
        {saving ? 'Enregistrement...' : saved ? 'Enregistre' : 'Enregistrer le tarif par defaut'}
      </button>
    </div>
  );
}

// ─── Contacts Section ──────────────────────────────────────────────────────────
function ContactsSection({ partnerId }) {
  const [contacts,     setContacts]     = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [showArchived, setShowArchived] = useState(false);
  const [archiving,    setArchiving]    = useState(null);

  const load = (archived) => {
    setLoading(true);
    fetch(`/api/client/contacts?partnerId=${partnerId}&showArchived=${archived ? '1' : '0'}`)
      .then(r => r.json())
      .then(d => { setContacts(Array.isArray(d) ? d : []); setLoading(false); })
      .catch(() => setLoading(false));
  };

  useEffect(() => { load(showArchived); }, [partnerId]);

  const toggleArchive = async (contact) => {
    setArchiving(contact.id);
    await fetch('/api/client/contacts/' + contact.id, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: contact.name, archived: !contact.archived }),
    });
    setArchiving(null);
    load(showArchived);
  };

  const handleShowArchived = (val) => {
    setShowArchived(val);
    load(val);
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--ink-700)' }}>
          {contacts.length} contact{contacts.length !== 1 ? 's' : ''}
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, color: 'var(--ink-600)', cursor: 'pointer' }}>
          <input type="checkbox" checked={showArchived} onChange={e => handleShowArchived(e.target.checked)}
            style={{ accentColor: 'var(--brand-600)' }} />
          Afficher les clients archivés
        </label>
      </div>

      {loading ? (
        <div style={{ padding: 40, textAlign: 'center', color: 'var(--ink-400)' }}>Chargement…</div>
      ) : contacts.length === 0 ? (
        <div style={{ padding: 40, textAlign: 'center', color: 'var(--ink-400)' }}>Aucun contact enregistré.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {contacts.map(c => (
            <div key={c.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: c.archived ? 'var(--bg-soft)' : 'white', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 16px', opacity: c.archived ? 0.65 : 1 }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--ink-900)' }}>{c.name}</div>
                <div style={{ fontSize: 12, color: 'var(--ink-500)', marginTop: 2, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {c.phone && <span>📱 {c.phone}</span>}
                  {c.address && <span>📍 {c.address}</span>}
                  {c.city && <span>{c.city}</span>}
                </div>
              </div>
              <button
                onClick={() => toggleArchive(c)}
                disabled={archiving === c.id}
                style={{ padding: '5px 12px', borderRadius: 7, border: '1px solid var(--border)', background: 'white', color: c.archived ? 'var(--ok-600)' : 'var(--ink-500)', fontSize: 12, fontWeight: 600, cursor: 'pointer', flexShrink: 0 }}
              >
                {archiving === c.id ? '…' : c.archived ? 'Restaurer' : 'Archiver'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Main screen ───────────────────────────────────────────────────────────────
export default function PartenaireDetailScreen({ id, onNav }) {
  const { currency, fmt, convert } = useCurrency();
  const [data, setData]             = useState(null);
  const [loading, setLoading]       = useState(true);
  const [tab, setTab]               = useState('active');
  const [showNewInv, setShowNewInv] = useState(false);
  const [invoices, setInvoices]     = useState([]);
  const [settleGroup, setSettleGroup] = useState(null);

  useEffect(() => {
    fetch('/api/admin/partners/' + id)
      .then(r => r.json())
      .then(d => {
        setData(d);
        setInvoices(d.invoices ?? []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [id]);

  const handleStatusChange = (invId, newStatus) => {
    setInvoices(prev => prev.map(i => i.id === invId ? {
      ...i, status: newStatus,
      paidAt: newStatus === 'paid' ? new Date().toISOString() : i.paidAt,
      issuedAt: newStatus === 'sent' ? new Date().toISOString() : i.issuedAt,
    } : i));
  };

  const handleDelete = async (invId) => {
    await fetch('/api/admin/invoices/' + invId, { method: 'DELETE' });
    setInvoices(prev => prev.filter(i => i.id !== invId));
  };

  const handleParcelStatusChange = (parcelId, newStatus) => {
    setData(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        campaigns: prev.campaigns.map(g => ({
          ...g,
          parcels: g.parcels.map(p => p.id === parcelId ? { ...p, status: newStatus } : p),
        })),
      };
    });
  };

  const handleSettled = ({ invoice, updatedParcelIds }) => {
    setInvoices(prev => [invoice, ...prev]);
    if (updatedParcelIds?.length > 0) {
      setData(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          campaigns: prev.campaigns.map(g => ({
            ...g,
            parcels: g.parcels.map(p =>
              updatedParcelIds.includes(p.id)
                ? { ...p, payment: { ...(p.payment ?? {}), status: 'completed' } }
                : p
            ),
          })),
        };
      });
    }
    setSettleGroup(null);
  };

  if (loading) return <div style={{ padding: 60, textAlign: 'center', color: 'var(--ink-400)' }}>Chargement…</div>;
  if (!data)   return <div style={{ padding: 60, textAlign: 'center', color: 'var(--bad-600)' }}>Partenaire introuvable.</div>;

  const handlePricingSaved = (fields) => {
    setData(prev => prev ? { ...prev, partner: { ...prev.partner, ...fields } } : prev);
  };

  const { partner, campaigns } = data;
  const activeCampaigns = campaigns.filter(g => g.campaign && !['fin', 'ann'].includes(g.campaign.status));
  const pastCampaigns   = campaigns.filter(g => !g.campaign || ['fin', 'ann'].includes(g.campaign.status));

  const totalAmountConverted = campaigns.reduce((s, g) => {
    const rc = g.campaign?.route?.currency ?? 'XAF';
    return s + g.parcels.reduce((ss, p) => ss + convert(p.confirmedPriceXaf ?? p.priceXaf ?? 0, rc), 0);
  }, 0);
  const totalParcels = campaigns.reduce((s, g) => s + g.parcels.length, 0);

  const typeCfg = partner.clientType === 'partenaire'
    ? { label: 'Partenaire / Groupeur', color: '#7c3aed', bg: '#f5f3ff' }
    : { label: 'Commercial', color: '#0284c7', bg: '#e0f2fe' };

  return (
    <div style={{ padding: '28px 32px', maxWidth: 960, margin: '0 auto' }}>
      {showNewInv && (
        <NewInvoiceModal
          partner={partner}
          campaigns={campaigns}
          onClose={() => setShowNewInv(false)}
          onCreated={inv => setInvoices(prev => [inv, ...prev])}
        />
      )}
      {settleGroup && (
        <SettlementModal
          partnerId={partner.id}
          group={settleGroup}
          invoices={invoices}
          onClose={() => setSettleGroup(null)}
          onSettled={handleSettled}
        />
      )}

      {/* Back */}
      <button onClick={() => onNav('/admin/partenaires')} style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--brand-600)', fontSize: 13, fontWeight: 600, marginBottom: 20, padding: 0 }}>
        <I.ArrowLeft style={{ width: 14, height: 14 }} /> Partenaires
      </button>

      {/* Header card */}
      <div style={{ background: 'white', border: '1px solid var(--border)', borderRadius: 14, padding: '24px 28px', marginBottom: 24, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 20 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
          <div style={{ width: 52, height: 52, borderRadius: '50%', background: typeCfg.bg, color: typeCfg.color, display: 'grid', placeItems: 'center', fontSize: 20, fontWeight: 800, flexShrink: 0 }}>
            {(partner.companyName ?? partner.name).slice(0, 2).toUpperCase()}
          </div>
          <div>
            <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--ink-900)' }}>{partner.companyName ?? partner.name}</div>
            {partner.companyName && <div style={{ fontSize: 14, color: 'var(--ink-500)', marginTop: 1 }}>Contact : {partner.name}</div>}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 8 }}>
              {partner.phone && <span style={{ fontSize: 13, color: 'var(--ink-600)' }}>📱 {partner.phone}</span>}
              <span style={{ fontSize: 13, color: 'var(--ink-600)' }}>✉️ {partner.email}</span>
              {partner.city && <span style={{ fontSize: 13, color: 'var(--ink-600)' }}>📍 {partner.city}</span>}
            </div>
            {partner.billingAddress && (
              <div style={{ fontSize: 12, color: 'var(--ink-400)', marginTop: 6 }}>🏢 {partner.billingAddress}</div>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
          <span style={{ display: 'inline-block', padding: '5px 12px', borderRadius: 999, background: typeCfg.bg, color: typeCfg.color, fontSize: 12, fontWeight: 700 }}>
            {typeCfg.label}
          </span>
        </div>
      </div>

      {/* Stats row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 24 }}>
        {[
          { label: 'Campagnes',    value: campaigns.length },
          { label: 'Colis total',  value: totalParcels },
          { label: 'Volume total', value: fmt(totalAmountConverted) },
          { label: 'Factures',     value: invoices.length },
        ].map(k => (
          <div key={k.label} style={{ background: 'white', border: '1px solid var(--border)', borderRadius: 10, padding: '14px 18px', textAlign: 'center' }}>
            <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--ink-900)' }}>{k.value}</div>
            <div style={{ fontSize: 11, color: 'var(--ink-400)', marginTop: 3 }}>{k.label}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--border)', marginBottom: 20 }}>
        {[
          { key: 'active',   label: `En cours (${activeCampaigns.length})` },
          { key: 'history',  label: `Historique (${pastCampaigns.length})` },
          { key: 'invoices', label: `Factures (${invoices.length})` },
          ...(partner.clientType !== 'commercial' ? [
            { key: 'pricing',  label: 'Tarification' },
            { key: 'contacts', label: 'Registre clients' },
          ] : []),
        ].map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            style={{ padding: '10px 18px', background: 'none', cursor: 'pointer', border: 'none', borderBottom: tab === t.key ? '2px solid var(--brand-600)' : '2px solid transparent', color: tab === t.key ? 'var(--brand-600)' : 'var(--ink-500)', fontWeight: tab === t.key ? 700 : 400, fontSize: 13.5, marginBottom: -1 }}
          >{t.label}</button>
        ))}
      </div>

      {/* Tab content */}
      {tab === 'active' && (
        <div>
          {activeCampaigns.length === 0
            ? <div style={{ padding: 40, textAlign: 'center', color: 'var(--ink-400)' }}>Aucune campagne en cours.</div>
            : activeCampaigns.map((g, i) => (
                <CampaignBlock key={i} group={g} invoices={invoices} onNavParcel={pid => onNav('/admin/parcels/' + pid)} onSettle={setSettleGroup} onParcelStatusChange={handleParcelStatusChange} />
              ))
          }
        </div>
      )}

      {tab === 'history' && (
        <div>
          {pastCampaigns.length === 0
            ? <div style={{ padding: 40, textAlign: 'center', color: 'var(--ink-400)' }}>Aucun historique.</div>
            : pastCampaigns.map((g, i) => (
                <CampaignBlock key={i} group={g} invoices={invoices} onNavParcel={pid => onNav('/admin/parcels/' + pid)} onSettle={setSettleGroup} onParcelStatusChange={handleParcelStatusChange} />
              ))
          }
        </div>
      )}

      {tab === 'pricing' && (
        <PricingSection partner={partner} routes={data.routes} routeRates={data.routeRates} onSaved={handlePricingSaved} />
      )}

      {tab === 'contacts' && (
        <ContactsSection partnerId={partner.id} />
      )}

      {tab === 'invoices' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 14 }}>
            <button onClick={() => setShowNewInv(true)}
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 18px', borderRadius: 9, border: 'none', background: 'var(--brand-600)', color: 'white', fontWeight: 700, fontSize: 13.5, cursor: 'pointer' }}
            >
              <I.Plus style={{ width: 15, height: 15 }} /> Nouvelle facture
            </button>
          </div>

          {invoices.length === 0
            ? <div style={{ padding: 40, textAlign: 'center', color: 'var(--ink-400)' }}>Aucune facture.</div>
            : (
              <div style={{ background: 'white', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-soft)', borderBottom: '1px solid var(--border)' }}>
                      {['Numéro', 'Statut', 'Montant', 'Dates', 'Actions'].map(h => (
                        <th key={h} style={{ padding: '10px 16px', textAlign: h === 'Montant' ? 'right' : 'left', fontSize: 11.5, fontWeight: 700, color: 'var(--ink-500)', textTransform: 'uppercase', letterSpacing: '.04em' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.map(inv => (
                      <InvoiceRow key={inv.id} inv={inv} onStatusChange={handleStatusChange} onDelete={handleDelete} />
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }
        </div>
      )}
    </div>
  );
}
