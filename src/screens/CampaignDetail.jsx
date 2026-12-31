import React, { useState, useEffect, useCallback } from 'react';
import I from '../components/Icons.jsx';
import { RoutePill, Avatar, Modal, useCan, PageLoading } from '../components/Shell.jsx';
import RevertPaymentModal from '../components/RevertPaymentModal.jsx';
import { useAdminT } from '../lib/useAdminT.js';
import { useCurrency } from '../lib/useCurrency.js';

// Main linear flow (shown in timeline)
// TODO: i18n — step labels are not covered by translation keys
const STEPS = [
  { id: 'enr', label: 'Enregistré',              icon: '📝', color: '#6b7280' },
  { id: 'exp', label: 'Expédié',                  icon: '🚀', color: '#0e7490' },
  { id: 'tra', label: 'En transit',               icon: '✈️', color: '#0891b2' },
  { id: 'apd', label: 'Arrivé au pays de dest.',  icon: '🛬', color: '#16a34a' },
  { id: 'dou', label: 'Présenté aux douanes',     icon: '🛃', color: '#d97706' },
  { id: 'ins', label: 'En inspection douanière',  icon: '🔎', color: '#c2410c' },
  { id: 'ret', label: 'Retenu par les douanes',   icon: '⚠️', color: '#dc2626' },
  { id: 'lib', label: 'Libéré par les douanes',   icon: '✅', color: '#16a34a' },
  { id: 'ard', label: 'Arrivé entrepôt de dest.', icon: '🏭', color: '#15803d' },
  { id: 'pdl', label: 'Prêt pour livraison',      icon: '📦', color: '#0891b2' },
  { id: 'ok',  label: 'Clôturée',                 icon: '🔒', color: '#374151' },
];

const ALL_STEPS = STEPS;

const STEP_LABELS = Object.fromEntries(STEPS.map(s => [s.id, s.label]));
const STEP_ICONS  = Object.fromEntries(STEPS.map(s => [s.id, s.icon]));

// TODO: i18n — step effect descriptions are not covered by translation keys
const STEP_EFFECTS = {
  exp: 'Tous les colis en ENR/REC/PRE seront automatiquement passés à "Expédié" (EXP).',
  tra: 'Tous les colis en ENR/REC/PRE/EXP seront passés à "En transit" (TRA).',
  apd: 'Tous les colis en ENR→TRA seront passés à "Arrivé pays dest." (APD).',
  dou: 'Tous les colis en ENR→APD seront passés à "Aux douanes" (DOU).',
  ins: 'Tous les colis en ENR→DOU seront passés à "En inspection" (INS).',
  ret: 'Tous les colis en ENR→INS seront passés à "Retenu" (RET).',
  lib: 'Tous les colis en ENR→RET seront passés à "Libéré" (LIB).',
  ard: 'Tous les colis en ENR→LIB seront passés à "Arrivé entrepôt destination" (ARD).',
  pdl: 'Tous les colis en ENR→ARD/VER seront passés à "Prêt pour livraison" (PDL).',
  ok:  'La cargaison sera définitivement clôturée. Cette action est irréversible.',
};

// TODO: i18n — use t.paymentStatus.* in render instead of these labels
const PAYMENT_STATUS = {
  completed: { label: 'Payé',       cls: 'ok'      },
  paid:      { label: 'Encaissé',   cls: 'ok'      },
  pending:   { label: 'En attente', cls: 'warn'    },
  partial:   { label: 'Partiel',    cls: 'warn'    },
  cancelled: { label: 'Annulé',     cls: 'neutral' },
  failed:    { label: 'Échoué',     cls: 'bad'     },
};

const PAY_METHODS = [
  { id: 'interac',      label: 'Virement Interac', canadaOnly: true },
  { id: 'cash',         label: 'Espèces'          },
  { id: 'virement',     label: 'Virement bancaire'},
  { id: 'mobile_money', label: 'Mobile Money'     },
];

const isCanadianBureau = (b) => !b || /montr[eé]al|mtl|canada|qu[eé]bec|toronto|ottawa|vancouver|calgary|edmonton/i.test(b);
// TODO: i18n — parcel status labels are not covered by translation keys
const PARCEL_STATUS = {
  enr: 'Enregistré',  rec: 'Reçu entrepôt',    pre: 'Vérifié/Préparé',
  exp: 'Expédié',     tra: 'En transit',        apd: 'Arrivé pays dest.',
  dou: 'Aux douanes', ins: 'Inspection',        ret: 'Retenu',
  lib: 'Libéré',      ard: 'Entrepôt dest.',    ver: 'Vérification',
  pdl: 'Prêt livr.',  liv: 'En livraison',      ok: 'Livré',
  adr: 'Adr. incompl.', tdl: 'Tent. livr.',     rte: 'Retour entrepôt',
  dom: 'Endommagé',   cla: 'Réclamation',
};

const HOLD_REASONS = [
  'Défaut de paiement',
  'Documents manquants',
  'Vérification supplémentaire',
  'Inspection douanière',
  'Autre',
];

const BUREAUX_DEFAULT = ['Douala', 'Montréal', 'Chine', 'Nigeria'];
function useBureaux() {
  const [bureaux, setBureaux] = useState(BUREAUX_DEFAULT);
  useEffect(() => {
    fetch('/api/settings').then(r => r.json()).then(d => {
      try { const b = JSON.parse(d.bureaux || 'null'); if (Array.isArray(b) && b.length) setBureaux(b); }
      catch { /* keep default */ }
    }).catch(() => {});
  }, []);
  return bureaux;
}

function PanelSection({ title, accent, children }) {
  const borderColor = accent === 'bad' ? 'var(--bad-100)' : 'var(--border)';
  const bg = accent === 'bad' ? 'var(--bad-50)' : 'var(--bg-soft)';
  const labelColor = accent === 'bad' ? 'var(--bad-700)' : 'var(--ink-500)';
  return (
    <div style={{ border: `1px solid ${borderColor}`, borderRadius: 10, overflow: 'hidden' }}>
      <div style={{ padding: '7px 14px', background: bg, borderBottom: `1px solid ${borderColor}`, fontSize: 11, fontWeight: 700, color: labelColor, textTransform: 'uppercase', letterSpacing: '.05em' }}>
        {title}
      </div>
      <div style={{ padding: '12px 14px' }}>{children}</div>
    </div>
  );
}

function ParcelQuickPanel({ parcel: initial, routeCurrency = 'CAD', routeId, onClose, onRefresh, onNav }) {
  const { fmt } = useCurrency();
  const bureaux = useBureaux();
  const can = useCan();
  const [parcel,           setParcel]           = useState(initial);
  const [newStatus,        setNewStatus]        = useState(initial.status);
  const [statusNote,       setStatusNote]       = useState('');
  const [notes,            setNotes]            = useState(initial.notes || '');
  const [holdReason,       setHoldReason]       = useState(HOLD_REASONS[0]);
  const [customHoldReason, setCustomHoldReason] = useState('');
  const [showHold,         setShowHold]         = useState(false);
  const [busy,             setBusy]             = useState('');
  const [done,             setDone]             = useState({});
  const [err,              setErr]              = useState('');
  const [editWeight,       setEditWeight]       = useState(String(initial.weightKg ?? ''));
  const [editMarginPct,    setEditMarginPct]    = useState(String(initial.marginPct ?? 0));
  const [pricingResult,    setPricingResult]    = useState(null);
  const [payAmount,        setPayAmount]        = useState(String(initial.payment?.amount ?? ''));
  const [payMethod,        setPayMethod]        = useState('interac');
  const [payRef,           setPayRef]           = useState('');
  const [payBureau,        setPayBureau]        = useState('');
  const [trackingEvents,   setTrackingEvents]   = useState(null); // null = not loaded
  const [showHistory,      setShowHistory]      = useState(false);
  const [showReassign,     setShowReassign]     = useState(false);
  const [reassignCampaigns,setReassignCampaigns]= useState(null); // null = not loaded yet
  const [reassignTarget,   setReassignTarget]   = useState('');
  const [revertPayment,    setRevertPayment]    = useState(false);

  const loadHistory = async () => {
    if (trackingEvents !== null) return;
    try {
      const data = await fetch(`/api/parcels/${parcel.id}`).then(r => r.json());
      setTrackingEvents(Array.isArray(data.trackingEvents) ? data.trackingEvents : []);
    } catch { setTrackingEvents([]); }
  };

  const loadReassignCampaigns = async () => {
    if (reassignCampaigns !== null) return;
    try {
      const data = await fetch('/api/campaigns').then(r => r.json());
      const list = Array.isArray(data) ? data : (data.campaigns ?? []);
      setReassignCampaigns(list.filter(c => c.route?.id === routeId && c.id !== parcel.campaignId && c.status !== 'ok'));
    } catch { setReassignCampaigns([]); }
  };

  const submitReassign = async () => {
    if (!reassignTarget) return;
    setBusy('reassign'); setErr('');
    try {
      const r = await fetch(`/api/parcels/${parcel.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ campaignId: reassignTarget }),
      });
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error || 'Erreur'); }
      flash('reassign'); setShowReassign(false); onRefresh(); onClose();
    } catch (e) { setErr(e.message || 'Erreur lors de la réattribution.'); }
    setBusy('');
  };

  const handleBureauChange = (bureau) => {
    setPayBureau(bureau);
    if (!isCanadianBureau(bureau) && payMethod === 'interac') setPayMethod('cash');
  };

  const flash = key => {
    setDone(d => ({ ...d, [key]: true }));
    setTimeout(() => setDone(d => { const n = { ...d }; delete n[key]; return n; }), 2500);
  };

  const patchParcel = body =>
    fetch(`/api/parcels/${parcel.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then(r => { if (!r.ok) throw new Error(); });

  const saveStatus = async () => {
    if (newStatus === parcel.status && !statusNote) return;
    setBusy('status'); setErr('');
    try {
      await patchParcel({ status: newStatus, ...(statusNote && { eventNote: statusNote }) });
      flash('status'); onRefresh();
    } catch { setErr('Erreur lors de la mise à jour du statut.'); }
    setBusy('');
  };

  const saveNotes = async () => {
    setBusy('notes'); setErr('');
    try {
      await patchParcel({ notes });
      flash('notes'); onRefresh();
    } catch { setErr('Erreur lors de la sauvegarde des notes.'); }
    setBusy('');
  };

  const holdParcel = async () => {
    const reason = holdReason === 'Autre' ? customHoldReason : holdReason;
    setBusy('hold'); setErr('');
    try {
      await patchParcel({ status: 'ret', eventNote: reason });
      setNewStatus('ret'); setShowHold(false); flash('hold'); onRefresh();
    } catch { setErr('Erreur lors de la mise en retenu.'); }
    setBusy('');
  };

  const releaseParcel = async () => {
    setBusy('release'); setErr('');
    try {
      await patchParcel({ status: 'lib' });
      setNewStatus('lib'); flash('release'); onRefresh();
    } catch { setErr('Erreur lors de la libération.'); }
    setBusy('');
  };

  const submitPayment = async () => {
    const amt = Math.round(Number(payAmount));
    if (!amt || amt <= 0 || !parcel.payment) return;
    if (!payBureau) { setErr('Sélectionnez le bureau de collecte.'); return; }
    setBusy('payment'); setErr('');
    try {
      const clientId = parcel.client?.id ?? parcel.payment.clientId;
      const r = await fetch('/api/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId, amount: amt, method: payMethod,
          collectedAt: payBureau,
          ...(payRef && { reference: payRef }),
          allocations: [{ paymentId: parcel.payment.id, amount: amt }],
        }),
      });
      if (!r.ok) throw new Error();
      setPayRef(''); setPayBureau('');
      flash('payment'); onRefresh();
    } catch { setErr('Erreur lors de l\'enregistrement du paiement.'); }
    setBusy('');
  };

  const payStatus = parcel.payment?.status;
  const canPay    = payStatus === 'pending' || payStatus === 'partial';
  const payInfo   = PAYMENT_STATUS[payStatus] || { label: payStatus || '—', cls: 'neutral' };
  const isHeld    = newStatus === 'ret';

  const adjStatus  = parcel.adjustmentStatus;
  const adjConf    = parcel.confirmedPriceXaf;
  const basePrice  = parcel.priceXaf ?? parcel.payment?.amount ?? null;
  const supplement = (adjConf != null && basePrice != null) ? adjConf - basePrice : null;
  const totalDue   = (adjConf != null && adjStatus != null) ? adjConf : (parcel.payment?.amount ?? parcel.priceXaf ?? null);

  const inp = { width: '100%', padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 13, boxSizing: 'border-box', background: 'white' };
  const btnBrand = { padding: '8px 16px', borderRadius: 8, border: 'none', fontWeight: 700, fontSize: 13, cursor: 'pointer', background: 'var(--brand-600)', color: '#fff' };
  const btnGhost = { padding: '7px 14px', borderRadius: 8, border: '1px solid var(--border)', fontWeight: 600, fontSize: 12.5, cursor: 'pointer', background: 'transparent', color: 'var(--ink-600)' };
  const sec      = { paddingTop: 16, marginTop: 12, borderTop: '1px solid var(--border-soft)' };
  const secLabel = { fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', color: 'var(--ink-400)', marginBottom: 10, display: 'block' };

  return (
    <>
    <Modal title={null} onClose={onClose}>

      {/* ── Header ── */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <div style={{ fontFamily: 'var(--ff-mono)', fontWeight: 700, fontSize: 16, color: 'var(--brand-700)', marginBottom: 2 }}>
            {parcel.trackingCode || parcel.id}
          </div>
          <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--ink-800)' }}>{parcel.client?.name}</div>
          {parcel.client?.phone && <div style={{ fontSize: 11.5, color: 'var(--ink-400)', marginTop: 1 }}>{parcel.client.phone}</div>}
          {parcel.description && <div style={{ fontSize: 11.5, color: 'var(--ink-500)', marginTop: 3, fontStyle: 'italic' }}>{parcel.description}</div>}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
          <span className={`badge badge--dot badge--${payInfo.cls}`}>{payInfo.label}</span>
          <span className="badge badge--neutral">{PARCEL_STATUS[newStatus] || newStatus}</span>
          {parcel.weightKg != null && (
            <span style={{ fontSize: 11, color: 'var(--ink-400)', fontFamily: 'var(--ff-mono)', marginTop: 2 }}>{parcel.weightKg} kg</span>
          )}
        </div>
      </div>

      {/* ── Facturation ── */}
      <div>
        <span style={secLabel}>Facturation</span>

        {/* Montant principal */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <div>
            <div style={{ fontFamily: 'var(--ff-mono)', fontWeight: 700, fontSize: 22, color: 'var(--ink-900)', lineHeight: 1 }}>
              {totalDue != null ? totalDue.toLocaleString('fr') : '—'}
              <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink-400)', marginLeft: 5 }}>{routeCurrency}</span>
            </div>
            {parcel.payment?.interacRef && (
              <div style={{ fontSize: 11.5, color: 'var(--ink-400)', marginTop: 3 }}>Réf. {parcel.payment.interacRef}</div>
            )}
          </div>
          {(payStatus === 'completed' || payStatus === 'paid') && !adjStatus && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 13, color: 'var(--ok-600)', fontWeight: 700 }}>✓ {payStatus === 'paid' ? 'Encaissé' : 'Payé'}</span>
              {can('payments', 'validate') && parcel.payment?.id && (
                <button
                  style={{ fontSize: 11, padding: '3px 8px', borderRadius: 6, border: '1px solid var(--bad-200)', background: 'transparent', color: 'var(--bad-600)', cursor: 'pointer', fontWeight: 600 }}
                  onClick={() => setRevertPayment(true)}
                  title="Remettre en attente"
                >
                  ↵ Annuler
                </button>
              )}
            </div>
          )}
          {done.payment && (
            <span style={{ fontSize: 12, color: 'var(--ok-600)', fontWeight: 700 }}>✓ Paiement enregistré</span>
          )}
        </div>

        {/* Détail ajustement */}
        {adjStatus && adjConf != null && basePrice != null && (
          <div style={{
            borderRadius: 8, padding: '10px 12px', marginBottom: 12,
            background: adjStatus === 'pending' ? 'var(--info-50)' : 'var(--ok-50)',
            border: `1px solid ${adjStatus === 'pending' ? 'var(--info-200)' : 'var(--ok-200)'}`,
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-500)', fontSize: 12.5, marginBottom: 3 }}>
              <span>Prix de base</span>
              <span className="mono">{basePrice.toLocaleString('fr')} {routeCurrency}</span>
            </div>
            {supplement !== null && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 6,
                color: supplement >= 0 ? 'var(--info-700)' : 'var(--ok-700)' }}>
                <span>{supplement >= 0 ? 'Supplément' : 'Remise'}</span>
                <span className="mono" style={{ fontWeight: 700 }}>
                  {supplement >= 0 ? '+' : ''}{supplement.toLocaleString('fr')} {routeCurrency}
                </span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 6,
              borderTop: `1px solid ${adjStatus === 'pending' ? 'var(--info-200)' : 'var(--ok-200)'}`,
              fontWeight: 700, fontSize: 13 }}>
              <span style={{ color: 'var(--ink-700)' }}>Total</span>
              <span className="mono" style={{ color: 'var(--ink-900)' }}>{adjConf.toLocaleString('fr')} {routeCurrency}</span>
            </div>
            <div style={{ marginTop: 6, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.04em',
              color: adjStatus === 'pending' ? 'var(--info-600)' : 'var(--ok-600)' }}>
              {adjStatus === 'pending' ? '⏳ Supplément en attente de paiement'
                : adjStatus === 'paid'    ? '✓ Supplément réglé'
                :                          '✓ Remise appliquée'}
            </div>
          </div>
        )}

        {/* Formulaire d'encaissement */}
        {canPay && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.04em', color: 'var(--ink-400)' }}>
              Encaisser un paiement
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div>
                <div style={{ fontSize: 11, color: 'var(--ink-400)', marginBottom: 3 }}>Montant ({routeCurrency})</div>
                <input type="number" min="1" value={payAmount} onChange={e => setPayAmount(e.target.value)} placeholder="Ex: 81" style={inp} />
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--ink-400)', marginBottom: 3 }}>Méthode</div>
                <select value={payMethod} onChange={e => setPayMethod(e.target.value)} style={inp}>
                  {PAY_METHODS.filter(m => !m.canadaOnly || isCanadianBureau(payBureau)).map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
              </div>
            </div>
            {(payMethod === 'interac' || payMethod === 'virement') && (
              <div>
                <div style={{ fontSize: 11, color: 'var(--ink-400)', marginBottom: 3 }}>Référence (optionnel)</div>
                <input value={payRef} onChange={e => setPayRef(e.target.value)} placeholder="Ex: XK7F2A" style={inp} />
              </div>
            )}
            <div>
              <div style={{ fontSize: 11, color: 'var(--ink-400)', marginBottom: 3 }}>Perçu à <span style={{ color: 'var(--bad-500)' }}>*</span></div>
              <select value={payBureau} onChange={e => handleBureauChange(e.target.value)} style={inp}>
                <option value="">— Bureau de collecte —</option>
                {bureaux.map(b => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                disabled={!!busy || !payAmount || Number(payAmount) <= 0 || !payBureau}
                onClick={submitPayment}
                style={{ ...btnBrand, opacity: (!!busy || !payAmount || Number(payAmount) <= 0 || !payBureau) ? .5 : 1 }}
              >
                {busy === 'payment' ? '…' : '✓ Encaisser'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Statut ── */}
      <div style={sec}>
        <span style={secLabel}>Statut</span>

        {isHeld ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px',
            background: 'var(--bad-50)', border: '1px solid var(--bad-100)', borderRadius: 8 }}>
            <div style={{ flex: 1, fontSize: 12.5, color: 'var(--bad-700)', fontWeight: 600 }}>⚠️ Colis actuellement en retenu</div>
            <button disabled={!!busy} onClick={releaseParcel} style={{ ...btnBrand, opacity: busy ? .6 : 1, whiteSpace: 'nowrap' }}>
              {busy === 'release' ? '…' : done.release ? '✓ Libéré' : '↑ Libérer'}
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <select value={newStatus} onChange={e => setNewStatus(e.target.value)} style={inp}>
              {Object.entries(PARCEL_STATUS).map(([id, lbl]) => <option key={id} value={id}>{lbl}</option>)}
            </select>
            <textarea
              value={statusNote} onChange={e => setStatusNote(e.target.value)}
              placeholder="Note / raison (optionnel)…" rows={2}
              style={{ ...inp, resize: 'vertical', fontFamily: 'inherit', fontSize: 12.5 }}
            />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <button
                onClick={() => setShowHold(h => !h)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, color: 'var(--bad-500)', padding: 0, fontWeight: 600 }}
              >
                {showHold ? '▲ Annuler' : '⚠ Mettre en retenu'}
              </button>
              <button
                disabled={!!busy || (newStatus === parcel.status && !statusNote)}
                onClick={saveStatus}
                style={{ ...btnBrand, opacity: (!!busy || (newStatus === parcel.status && !statusNote)) ? .5 : 1 }}
              >
                {busy === 'status' ? '…' : done.status ? '✓ Enregistré' : 'Enregistrer'}
              </button>
            </div>
            {showHold && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '12px',
                background: 'var(--bad-50)', border: '1px solid var(--bad-100)', borderRadius: 8 }}>
                <select value={holdReason} onChange={e => setHoldReason(e.target.value)} style={inp}>
                  {HOLD_REASONS.map(r => <option key={r}>{r}</option>)}
                </select>
                {holdReason === 'Autre' && (
                  <input value={customHoldReason} onChange={e => setCustomHoldReason(e.target.value)}
                    placeholder="Précisez la raison…" style={inp} />
                )}
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    disabled={!!busy || (holdReason === 'Autre' && !customHoldReason)}
                    onClick={holdParcel}
                    style={{ ...btnGhost, border: '1px solid var(--bad-300)', color: 'var(--bad-600)',
                      opacity: (!!busy || (holdReason === 'Autre' && !customHoldReason)) ? .5 : 1 }}
                  >
                    {busy === 'hold' ? '…' : done.hold ? '✓ Mis en retenu' : 'Confirmer la mise en retenu'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Poids & Prix ── */}
      <div style={sec}>
        <span style={secLabel}>Poids &amp; Prix</span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div>
              <div style={{ fontSize: 11, color: 'var(--ink-400)', marginBottom: 3 }}>Poids (kg)</div>
              <input type="number" min="0.1" step="0.1" value={editWeight}
                onChange={e => { setEditWeight(e.target.value); setPricingResult(null); }} style={inp} />
            </div>
            <div>
              <div style={{ fontSize: 11, color: 'var(--ink-400)', marginBottom: 3 }}>Marge (%)</div>
              <input type="number" min="0" max="100" step="1" value={editMarginPct}
                onChange={e => { setEditMarginPct(e.target.value); setPricingResult(null); }} style={inp} />
            </div>
          </div>
          {pricingResult && (
            <div style={{ padding: '7px 10px', background: 'var(--ok-50)', borderRadius: 7, fontSize: 12,
              color: 'var(--ok-700)', border: '1px solid var(--ok-200)' }}>
              Prix calculé : <strong>{pricingResult.prixClient?.toLocaleString('fr')} {routeCurrency}</strong>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              disabled={!!busy || !editWeight || Number(editWeight) <= 0}
              onClick={async () => {
                setBusy('weight'); setErr('');
                try {
                  let newPrice = null;
                  if (routeId && editWeight) {
                    const calc = await fetch('/api/pricing/calculate', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ routeId, clientId: parcel.client?.id || undefined, weightKg: Number(editWeight), marginPct: Number(editMarginPct) || 0 }),
                    });
                    const calcData = await calc.json();
                    if (calcData.prixClient) { newPrice = calcData.prixClient; setPricingResult(calcData); }
                  }
                  await patchParcel({
                    weightKg:  Number(editWeight),
                    marginPct: Number(editMarginPct) || 0,
                    ...(newPrice != null ? { priceXaf: Math.round(newPrice) } : {}),
                  });
                  flash('weight'); onRefresh();
                } catch { setErr('Erreur lors de la mise à jour du poids.'); }
                setBusy('');
              }}
              style={{ ...btnGhost, opacity: (busy || !editWeight || Number(editWeight) <= 0) ? .5 : 1 }}
            >
              {busy === 'weight' ? '…' : done.weight ? '✓ Mis à jour' : 'Recalculer et sauvegarder'}
            </button>
          </div>
        </div>
      </div>

      {/* ── Notes internes ── */}
      <div style={sec}>
        <span style={secLabel}>Notes internes</span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <textarea
            value={notes} onChange={e => setNotes(e.target.value)}
            placeholder="Instructions, précautions, informations importantes…" rows={3}
            style={{ ...inp, resize: 'vertical', fontFamily: 'inherit', fontSize: 12.5 }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button disabled={!!busy} onClick={saveNotes} style={{ ...btnGhost, opacity: busy ? .6 : 1 }}>
              {busy === 'notes' ? '…' : done.notes ? '✓ Sauvegardé' : 'Sauvegarder les notes'}
            </button>
          </div>
        </div>
      </div>

      {/* ── Historique des modifications ── */}
      <div style={sec}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: showHistory ? 10 : 0 }}>
          <span style={secLabel}>Historique</span>
          <button
            onClick={() => { setShowHistory(!showHistory); if (!showHistory) loadHistory(); }}
            style={{ ...btnGhost, padding: '4px 10px', fontSize: 11.5 }}
          >
            {showHistory ? 'Masquer' : 'Afficher'}
          </button>
        </div>
        {showHistory && (
          <div>
            {trackingEvents === null ? (
              <div style={{ fontSize: 12.5, color: 'var(--ink-400)' }}>Chargement…</div>
            ) : trackingEvents.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--ink-400)' }}>Aucun événement enregistré.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {trackingEvents.map((ev, i) => (
                  <div key={ev.id || i} style={{ display: 'flex', gap: 10, fontSize: 12, borderLeft: '2px solid var(--border-soft)', paddingLeft: 10, paddingBottom: 6 }}>
                    <div style={{ flex: 1 }}>
                      <span className="badge badge--neutral" style={{ fontSize: 10, verticalAlign: 'middle', marginRight: 6 }}>
                        {PARCEL_STATUS[ev.status] || ev.status}
                      </span>
                      {ev.note && <span style={{ color: 'var(--ink-700)' }}>{ev.note}</span>}
                      {ev.location && <span style={{ color: 'var(--ink-400)', marginLeft: 4 }}>· {ev.location}</span>}
                    </div>
                    <div style={{ color: 'var(--ink-400)', whiteSpace: 'nowrap', fontSize: 11 }}>
                      {ev.createdBy?.name && <span style={{ marginRight: 4 }}>{ev.createdBy.name}</span>}
                      {new Date(ev.createdAt).toLocaleDateString('fr-CA', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Réattribution ── */}
      <div style={sec}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <span style={secLabel}>Réattribuer à une autre cargaison</span>
          <button
            onClick={() => { setShowReassign(!showReassign); if (!showReassign) loadReassignCampaigns(); }}
            style={{ ...btnGhost, padding: '4px 10px', fontSize: 11.5 }}
          >
            {showReassign ? 'Annuler' : 'Changer'}
          </button>
        </div>
        {showReassign && (
          <div style={{ display: 'grid', gap: 8 }}>
            {reassignCampaigns === null ? (
              <div style={{ fontSize: 12.5, color: 'var(--ink-400)' }}>Chargement…</div>
            ) : reassignCampaigns.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--ink-400)' }}>Aucune autre cargaison disponible sur cette route.</div>
            ) : (
              <>
                <select
                  className="input"
                  value={reassignTarget}
                  onChange={e => setReassignTarget(e.target.value)}
                >
                  <option value="">— Choisir une cargaison —</option>
                  {reassignCampaigns.map(c => (
                    <option key={c.id} value={c.id}>{c.code} · {STEP_LABELS[c.status] || c.status}</option>
                  ))}
                </select>
                <button
                  disabled={!reassignTarget || busy === 'reassign'}
                  onClick={submitReassign}
                  style={{ ...btnBrand, opacity: (!reassignTarget || busy === 'reassign') ? .5 : 1 }}
                >
                  {busy === 'reassign' ? 'Réattribution…' : done.reassign ? '✓ Réattribué' : 'Confirmer la réattribution'}
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {err && (
        <div style={{ marginTop: 12, padding: '8px 12px', background: 'var(--bad-50)', borderRadius: 6, fontSize: 12.5, color: 'var(--bad-700)' }}>
          {err}
        </div>
      )}

      {/* ── Footer ── */}
      <div style={{ marginTop: 20, paddingTop: 14, borderTop: '1px solid var(--border-soft)',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="btn btn--ghost btn--sm" onClick={() => window.open('/client/invoice/' + parcel.id, '_blank')}>
            📄 Facture
          </button>
          <button className="btn btn--ghost btn--sm" onClick={() => onNav('/parcels/' + parcel.id + '/labels')}>
            🏷 Étiquettes
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button className="btn btn--ghost btn--sm" onClick={onClose}>Fermer</button>
          <button className="btn btn--ghost btn--sm" onClick={() => onNav('/parcels/' + parcel.id)}
            style={{ color: 'var(--brand-600)', fontWeight: 700 }}>
            Fiche complète →
          </button>
        </div>
      </div>
    </Modal>

    {revertPayment && parcel.payment?.id && (
      <RevertPaymentModal
        payment={parcel.payment}
        label={parcel.trackingCode || parcel.id}
        onClose={() => setRevertPayment(false)}
        onDone={() => { setRevertPayment(false); onRefresh(); onClose(); }}
      />
    )}
    </>
  );
}

export default function CampaignDetailScreen({ id, onNav }) {
  const t = useAdminT();
  const can = useCan();
  const { currency, fmt, rates } = useCurrency();
  const [campaign,           setCampaign]           = useState(null);
  const [loading,            setLoading]            = useState(true);
  const [advancing,          setAdvancing]          = useState(false);
  const [advanceError,       setAdvanceError]       = useState('');
  const [showConfirmModal,   setShowConfirmModal]   = useState(null); // nextStep
  const [showDepartureModal, setShowDepartureModal] = useState(null); // targetStep
  const [statusNotes,        setStatusNotes]        = useState({});
  const [archiving,          setArchiving]          = useState(false);
  const [showBroadcast,      setShowBroadcast]      = useState(false);
  const [broadcastPreview,   setBroadcastPreview]   = useState(null); // { total, campaign }
  const [broadcasting,       setBroadcasting]       = useState(false);
  const [broadcastResult,    setBroadcastResult]    = useState(null); // { sent, failed, total }
  const [showRouteAlert,     setShowRouteAlert]     = useState(false);
  const [routeAlertPreview,  setRouteAlertPreview]  = useState(null); // { total, route }
  const [routeAlerting,      setRouteAlerting]      = useState(false);
  const [routeAlertResult,   setRouteAlertResult]   = useState(null);
  const [routeAlertScope,    setRouteAlertScope]    = useState('route'); // 'route' | 'all'
  const [parcelTab,          setParcelTab]          = useState('active'); // 'active' | 'cancelled'
  const [parcelStatusFilter, setParcelStatusFilter] = useState(null); // null = all
  const [showCsvImport,      setShowCsvImport]      = useState(false);
  const [deletingParcelId,   setDeletingParcelId]   = useState(null);
  const [deleteParcelErr,    setDeleteParcelErr]    = useState('');
  const [quickParcel,        setQuickParcel]        = useState(null);
  const [mainTab,            setMainTab]            = useState('colis'); // 'colis' | 'paiements'
  const [parcelSearch,       setParcelSearch]       = useState('');
  const [expandedPartners,   setExpandedPartners]   = useState(new Set());
  const [campaignTxs,        setCampaignTxs]       = useState(null);
  const [txLoading,          setTxLoading]         = useState(false);
  const [showCustomsInvoice, setShowCustomsInvoice] = useState(false);

  const loadCampaignTxs = async () => {
    if (campaignTxs !== null) return;
    setTxLoading(true);
    try {
      const code = campaign?.code;
      const url  = code ? `/api/transactions?campaignCode=${encodeURIComponent(code)}` : '/api/transactions';
      const data = await fetch(url).then(r => r.json());
      setCampaignTxs(Array.isArray(data) ? data : []);
    } catch { setCampaignTxs([]); }
    setTxLoading(false);
  };

  const reload = useCallback(() => {
    fetch('/api/campaigns/' + id)
      .then(r => r.json())
      .then(c => {
        setCampaign(c);
        setStatusNotes(c.statusNotes ?? {});
        // Refresh quick panel parcel data if open
        if (quickParcel) {
          const fresh = c.parcels?.find(p => p.id === quickParcel.id);
          if (fresh) setQuickParcel(fresh);
        }
      });
  }, [id, quickParcel]);

  useEffect(() => {
    fetch('/api/campaigns/' + id)
      .then(r => r.json())
      .then(c => {
        setCampaign(c);
        setStatusNotes(c.statusNotes ?? {});
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [id]);

  if (loading) return <PageLoading />;

  if (!campaign) {
    return (
      <div className="page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 320 }}>
        <div style={{ textAlign: 'center', color: 'var(--ink-400)' }}>
          <div style={{ fontSize: 28, marginBottom: 12 }}>📦</div>
          {/* TODO: i18n — no translation key for "Cargaison introuvable" */}
          <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink-700)' }}>Cargaison introuvable</div>
          <button className="btn btn--ghost" style={{ marginTop: 16 }} onClick={() => onNav('/')}>← {t.common.back}</button>
        </div>
      </div>
    );
  }

  const allParcels     = campaign.parcels || [];
  const parcels        = allParcels.filter(p => p.status !== 'ann');
  const cancelledParcels = allParcels.filter(p => p.status === 'ann');
  const shownParcels   = parcelTab === 'cancelled' ? cancelledParcels : parcels;

  const filteredParcels = (() => {
    let result = shownParcels;
    if (parcelStatusFilter) result = result.filter(p => p.status === parcelStatusFilter);
    if (parcelSearch.trim()) {
      const q = parcelSearch.toLowerCase();
      result = result.filter(p =>
        (p.trackingCode || '').toLowerCase().includes(q)
        || (p.client?.name || '').toLowerCase().includes(q)
        || (p.client?.phone || '').includes(q)
        || (p.recipName || '').toLowerCase().includes(q)
      );
    }
    return result;
  })();

  // Group partner parcels: multi-parcel partners → accordion groups (top), 1-parcel partners → single row with badge
  const parcelDisplayItems = (() => {
    const groups = {};
    const singles = [];
    for (const p of filteredParcels) {
      const ct = p.client?.clientType;
      const isPartner = ct === 'partenaire' || ct === 'commercial';
      if (isPartner && p.client?.id) {
        if (!groups[p.client.id]) groups[p.client.id] = { type: 'group', clientId: p.client.id, clientName: p.client.name, parcels: [] };
        groups[p.client.id].parcels.push(p);
      } else {
        singles.push({ type: 'single', parcel: p });
      }
    }
    const groupItems = [];
    for (const g of Object.values(groups)) {
      if (g.parcels.length === 1) {
        singles.unshift({ type: 'single', parcel: g.parcels[0], isPartner: true });
      } else {
        groupItems.push(g);
      }
    }
    groupItems.sort((a, b) => a.clientName.localeCompare(b.clientName, 'fr'));
    return [...groupItems, ...singles];
  })();

  const togglePartner = (clientId) => setExpandedPartners(prev => {
    const next = new Set(prev);
    if (next.has(clientId)) next.delete(clientId); else next.add(clientId);
    return next;
  });

  const totalWeight = parcels.reduce((s, p) => s + (p.weightKg || 0), 0);
  const capacityPct = campaign.capacityKg > 0 ? totalWeight / campaign.capacityKg : null;
  const capacityOver = campaign.capacityKg != null && totalWeight > campaign.capacityKg;
  const allParcelsDelivered = parcels.length > 0 && parcels.every(p => p.status === 'ok' || p.status === 'liv');
  const parcelsWithoutWeight = parcels.filter(p => !p.weightKg);
  const invoiced = parcels.reduce((s, p) => {
    const adj = p.adjustmentStatus, conf = p.confirmedPriceXaf;
    // Use confirmedPriceXaf whenever an adjustment exists (pending, paid, or discount)
    return s + (conf != null && adj != null
      ? conf : (p.payment?.amount ?? p.priceXaf ?? 0));
  }, 0);
  const collected = parcels.reduce((s, p) => {
    const adj = p.adjustmentStatus, conf = p.confirmedPriceXaf;
    const inv = conf != null && adj != null
      ? conf : (p.payment?.amount ?? p.priceXaf ?? 0);
    // Base invoice: fully paid = payment.amount; partial = use payment.amount as proxy for collected portion
    const baseStatus = p.payment?.status;
    const baseAmt    = p.payment?.amount ?? 0;
    const payAmt     = (baseStatus === 'completed' || baseStatus === 'partial') ? baseAmt : 0;
    // Supplement paid: conf - base price, only when adj === 'paid'
    const suppPaid   = adj === 'paid' && conf != null
      ? Math.max(0, conf - (p.priceXaf ?? baseAmt))
      : 0;
    return s + Math.min(payAmt + suppPaid, inv);
  }, 0);
  const outstanding = invoiced - collected;
  const pct = invoiced > 0 ? Math.round(collected / invoiced * 100) : 0;

  const currentStepIdx = STEPS.findIndex(s => s.id === campaign.status);
  const nextStep = currentStepIdx >= 0 && currentStepIdx < STEPS.length - 1 ? STEPS[currentStepIdx + 1] : null;
  const currentStepInfo = ALL_STEPS.find(s => s.id === campaign.status);

  const unpaidCount = parcels.filter(p => p.payment?.status !== 'completed').length;

  const handleDeleteParcel = async (parcelId, e) => {
    e.stopPropagation();
    if (deletingParcelId === parcelId) {
      // Second click = confirm
      setDeleteParcelErr('');
      try {
        const res = await fetch('/api/parcels/' + parcelId, { method: 'DELETE' });
        const json = await res.json().catch(() => ({}));
        if (res.ok) {
          setCampaign(c => ({ ...c, parcels: c.parcels.filter(p => p.id !== parcelId) }));
          setDeletingParcelId(null);
        } else {
          setDeleteParcelErr(json.error || 'Erreur');
          setDeletingParcelId(null);
        }
      } catch {
        setDeleteParcelErr('Erreur réseau');
        setDeletingParcelId(null);
      }
    } else {
      setDeleteParcelErr('');
      setDeletingParcelId(parcelId);
    }
  };

  const getPaymentLabel = (status) => {
    if (status === 'completed') return t.paymentStatus.completed;
    if (status === 'pending') return t.paymentStatus.pending;
    if (status === 'failed') return t.paymentStatus.cancelled; // TODO: no exact match for 'failed' status
    return PAYMENT_STATUS[status]?.label || status || '—';
  };

  async function doAdvance(targetStep, note) {
    setAdvancing(true);
    setAdvanceError('');
    try {
      const res = await fetch('/api/campaigns/' + id, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: targetStep.id, ...(note && { statusNote: note }) }),
      });
      const json = await res.json();
      if (!res.ok) {
        setAdvanceError(json.error || `${t.common.error} ${res.status}`);
      } else {
        const updated = await fetch('/api/campaigns/' + id).then(r => r.json());
        setCampaign(updated);
        setStatusNotes(updated.statusNotes ?? {});
      }
    } catch {
      setAdvanceError(t.common.networkError);
    } finally {
      setAdvancing(false);
    }
  }

  function handleAdvance() {
    if (!nextStep) return;
    setAdvanceError('');
    if (nextStep.id === 'exp' || nextStep.id === 'tra') {
      setShowDepartureModal(nextStep);
      return;
    }
    setShowConfirmModal(nextStep);
  }

  // Build a status → count map for the status filter pill list
  const statusCountMap = parcels.reduce((acc, p) => {
    acc[p.status] = (acc[p.status] || 0) + 1;
    return acc;
  }, {});

  const route = campaign.route || {};
  const depDate = campaign.departureDate ? new Date(campaign.departureDate).toLocaleDateString('fr-CA') : '—';
  const arrDate = campaign.arrivalDate ? new Date(campaign.arrivalDate).toLocaleDateString('fr-CA') : '—';

  return (
    <div className="page">
      {/* Breadcrumb */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--ink-400)', marginBottom: 8 }}>
        <a style={{ cursor: 'pointer' }} onClick={() => onNav('/')}>{t.nav.campaigns}</a>
        <I.ChevronRight style={{ width: 12, height: 12 }} />
        <span style={{ color: 'var(--ink-600)', fontWeight: 600 }}>{campaign.code}</span>
      </div>

      {/* Header */}
      <div className="page__head" style={{ marginBottom: 16 }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
            <h1 className="page__title" style={{ margin: 0 }}>{campaign.code}</h1>
            {route.origin && route.destination && (
              <RoutePill from={route.origin} to={route.destination} size="lg" />
            )}
            {campaign.status && (
              <span
                className="badge badge--dot badge--neutral"
                style={{ color: currentStepInfo?.color }}
              >
                {currentStepInfo?.icon} {STEP_LABELS[campaign.status] || campaign.status}
              </span>
            )}
          </div>
          <div className="page__sub">
            <I.Calendar style={{ width: 12, height: 12, display: 'inline', verticalAlign: -2, marginRight: 4 }} />
            {t.campaigns.fields.departure} <strong style={{ color: 'var(--ink-700)' }}>{depDate}</strong>
            {' · '}
            {t.campaigns.fields.arrival} <strong style={{ color: 'var(--ink-700)' }}>{arrDate}</strong>
          </div>
        </div>
        <div className="page__actions">
          <button className="btn btn--ghost" onClick={() => onNav('/admin/campaigns/' + campaign.id + '/edit')}>
            <I.Edit />{t.common.edit}
          </button>
          {can('campaigns', 'delete') && (
            <button
              className="btn btn--ghost"
              disabled={archiving}
              onClick={async () => {
                if (!confirm('Archiver cette cargaison ? Elle sera masquée mais pas supprimée.')) return;
                setArchiving(true);
                await fetch('/api/campaigns/' + id, { method: 'DELETE' });
                setArchiving(false);
                onNav('/');
              }}
            >
              <I.Archive /> {archiving ? '…' : 'Archiver'}
            </button>
          )}
          <button onClick={() => setShowCustomsInvoice(true)} style={{
            display: 'flex', alignItems: 'center', gap: 6,
            padding: '8px 14px', borderRadius: 8,
            border: '1px solid var(--info-400)', background: 'white',
            color: 'var(--info-700)', fontSize: 13, fontWeight: 700, cursor: 'pointer',
          }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="15" height="15"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
            Facture douanes
          </button>
          <button onClick={() => {
            setBroadcastResult(null);
            fetch('/api/campaigns/' + campaign.id + '/broadcast')
              .then(r => r.json()).then(d => setBroadcastPreview(d)).catch(() => {});
            setShowBroadcast(true);
          }} style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '8px 14px', borderRadius: 8,
            border: '1px solid #25D366', background: 'white',
            color: '#25D366', fontSize: 13, fontWeight: 700, cursor: 'pointer',
          }}>
            <svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16"><path d="M17.5 14.4c-.3-.1-1.7-.9-2-1s-.5-.1-.7.1c-.2.3-.7 1-.9 1.1-.2.2-.3.2-.6 0-.3-.1-1.2-.5-2.3-1.4-.8-.7-1.4-1.7-1.6-2-.2-.3 0-.5.1-.6l.5-.5c.1-.2.2-.3.3-.5 0-.2 0-.4-.1-.5 0-.1-.7-1.6-1-2.2-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.7.4-.3.3-1 1-1 2.4s1 2.8 1.2 3.1c.2.2 2 3 4.8 4.3.7.3 1.2.4 1.6.6.7.2 1.3.2 1.8.1.6-.1 1.7-.7 1.9-1.3.3-.7.3-1.2.2-1.3-.1-.2-.3-.3-.6-.4zM12 21a9 9 0 0 1-4.6-1.3L3 21l1.3-4.3A9 9 0 1 1 12 21z" /></svg>
            {/* TODO: i18n — no translation key for "Notifier les clients" */}
            Notifier les clients
          </button>
          <button onClick={() => {
            setRouteAlertResult(null);
            setRouteAlertScope('route');
            fetch('/api/campaigns/' + campaign.id + '/route-alert?scope=route')
              .then(r => r.json()).then(d => setRouteAlertPreview(d)).catch(() => {});
            setShowRouteAlert(true);
          }} style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '8px 14px', borderRadius: 8,
            border: '1px solid #8b5cf6', background: 'white',
            color: '#8b5cf6', fontSize: 13, fontWeight: 700, cursor: 'pointer',
          }}>
            <svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16"><path d="M17.5 14.4c-.3-.1-1.7-.9-2-1s-.5-.1-.7.1c-.2.3-.7 1-.9 1.1-.2.2-.3.2-.6 0-.3-.1-1.2-.5-2.3-1.4-.8-.7-1.4-1.7-1.6-2-.2-.3 0-.5.1-.6l.5-.5c.1-.2.2-.3.3-.5 0-.2 0-.4-.1-.5 0-.1-.7-1.6-1-2.2-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.7.4-.3.3-1 1-1 2.4s1 2.8 1.2 3.1c.2.2 2 3 4.8 4.3.7.3 1.2.4 1.6.6.7.2 1.3.2 1.8.1.6-.1 1.7-.7 1.9-1.3.3-.7.3-1.2.2-1.3-.1-.2-.3-.3-.6-.4zM12 21a9 9 0 0 1-4.6-1.3L3 21l1.3-4.3A9 9 0 1 1 12 21z" /></svg>
            Anciens clients du trajet
          </button>
          <button onClick={() => onNav('/messaging?campaignId=' + campaign.id)} style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '8px 14px', borderRadius: 8,
            border: '1px solid var(--border)', background: 'white',
            color: 'var(--ink-600)', fontSize: 13, fontWeight: 600, cursor: 'pointer',
          }}>
            <svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16"><path d="M17.5 14.4c-.3-.1-1.7-.9-2-1s-.5-.1-.7.1c-.2.3-.7 1-.9 1.1-.2.2-.3.2-.6 0-.3-.1-1.2-.5-2.3-1.4-.8-.7-1.4-1.7-1.6-2-.2-.3 0-.5.1-.6l.5-.5c.1-.2.2-.3.3-.5 0-.2 0-.4-.1-.5 0-.1-.7-1.6-1-2.2-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.7.4-.3.3-1 1-1 2.4s1 2.8 1.2 3.1c.2.2 2 3 4.8 4.3.7.3 1.2.4 1.6.6.7.2 1.3.2 1.8.1.6-.1 1.7-.7 1.9-1.3.3-.7.3-1.2.2-1.3-.1-.2-.3-.3-.6-.4zM12 21a9 9 0 0 1-4.6-1.3L3 21l1.3-4.3A9 9 0 1 1 12 21z" /></svg>
            {/* TODO: i18n — no translation key for "WhatsApp groupe" */}
            WhatsApp groupe
          </button>
          {campaign.status === 'enr' && (
            <button
              className="btn btn--brand"
              onClick={() => onNav('/parcels/new?campaign=' + id)}
            >
              <I.Plus />{t.parcels.new}
            </button>
          )}
        </div>
      </div>

      {/* KPI strip */}
      {(() => {
        const routeCurrency = campaign.route?.currency ?? 'CAD';
        const rateToCAD = routeCurrency !== 'CAD' ? (campaign.exchangeRateToCAD ?? rates[routeCurrency] ?? null) : null;
        // fmt using campaign-specific rate; fall back to native if no rate
        const fmtC = (amount) => {
          if (amount == null) return '—';
          if (routeCurrency === 'CAD') return fmt(amount, 'CAD');
          if (rateToCAD) return `${Math.round(amount * rateToCAD).toLocaleString('fr')} CAD`;
          return `${Math.round(amount).toLocaleString('fr')} ${routeCurrency}`;
        };
        const fmtOrig = (amount) => `${Math.round(amount).toLocaleString('fr')} ${routeCurrency}`;
        return (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', background: 'white', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden', marginBottom: rateToCAD ? 0 : 16, borderBottomLeftRadius: rateToCAD ? 0 : 12, borderBottomRightRadius: rateToCAD ? 0 : 12 }}>
              {[
                { l: t.campaigns.kpi.parcels,             v: parcels.length,                   u: '' },
                { l: 'Poids total', v: totalWeight.toLocaleString('fr'), u: 'kg', col: capacityOver ? 'var(--bad-600)' : undefined, sub: campaign.capacityKg != null ? `/ ${campaign.capacityKg} kg capacité${capacityOver ? ' ⚠ dépassé' : ''}` : null },
                { l: 'Facturé',                            v: fmtC(invoiced),     u: '', sub: rateToCAD ? fmtOrig(invoiced) : null },
                { l: 'Perçu',                              v: fmtC(collected),    u: '', col: 'var(--ok-600)', sub: rateToCAD ? fmtOrig(collected) : null },
                { l: 'Reste à percevoir',                  v: fmtC(outstanding),  u: '', col: outstanding > 0 ? 'var(--bad-600)' : 'var(--ok-600)', sub: rateToCAD ? fmtOrig(outstanding) : null },
                { l: 'Taux recouvrement',                  v: pct,                              u: '%', col: pct >= 95 ? 'var(--ok-600)' : 'var(--warn-700)' },
              ].map((k, i) => (
                <div key={i} style={{ padding: '14px 18px', borderRight: i < 5 ? '1px solid var(--border-soft)' : 'none' }}>
                  <div className="kpi__label" style={{ fontSize: 10.5, color: 'var(--ink-400)', textTransform: 'uppercase', letterSpacing: '.04em', fontWeight: 600, marginBottom: 4 }}>{k.l}</div>
                  <div className="kpi__value mono" style={{ fontSize: 18, fontWeight: 700, color: k.col || 'var(--ink-900)' }}>
                    {k.v}<span style={{ fontSize: 11, color: 'var(--ink-400)', fontWeight: 500, marginLeft: 4 }}>{k.u}</span>
                  </div>
                  {k.sub && <div style={{ fontSize: 10.5, color: 'var(--ink-400)', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{k.sub}</div>}
                </div>
              ))}
            </div>
            {rateToCAD && (
              <div style={{ background: 'var(--ink-50,#f9fafb)', border: '1px solid var(--border)', borderTop: 'none', borderBottomLeftRadius: 12, borderBottomRightRadius: 12, padding: '6px 18px', marginBottom: 16, fontSize: 11, color: 'var(--ink-400)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>💱</span>
                <span>Taux Jumla appliqué : <strong style={{ color: 'var(--ink-600)' }}>1 {routeCurrency} = {rateToCAD.toFixed(4)} CAD</strong> — les montants en {currency} sont calculés avec ce taux.</span>
              </div>
            )}
          </>
        );
      })()}

      {/* Status controls */}
      <div className="card" style={{ marginBottom: 16, padding: '14px 20px', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-500)', whiteSpace: 'nowrap' }}>{t.campaigns.detail.changeStatus}</span>
        <select
          className="input"
          style={{ flex: 1, minWidth: 220, maxWidth: 360 }}
          value={campaign.status}
          onChange={e => {
            const target = STEPS.find(s => s.id === e.target.value);
            if (!target) return;
            // TRA can be set multiple times (multiple stopovers)
            if (target.id !== 'tra' && target.id === campaign.status) return;
            if (target.id === 'exp' || target.id === 'tra') {
              setShowDepartureModal(target);
            } else {
              setShowConfirmModal(target);
            }
          }}
        >
          {/* TODO: i18n — optgroup and option labels are not in translation keys */}
          <optgroup label="Flux principal">
            <option value="enr">📝 Enregistré</option>
            <option value="exp">🚀 Expédié</option>
            <option value="tra">✈️ En transit</option>
            <option value="apd">🛬 Arrivé au pays de destination</option>
          </optgroup>
          <optgroup label="Douanes">
            <option value="dou">🛃 Présenté aux douanes</option>
            <option value="ins">🔎 En inspection douanière</option>
            <option value="ret">⚠️ Retenu par les douanes</option>
            <option value="lib">✅ Libéré par les douanes</option>
          </optgroup>
          <optgroup label="Livraison">
            <option value="ard">🏭 Arrivé entrepôt de destination</option>
            <option value="pdl">📦 Prêt pour livraison/retrait</option>
            <option value="ok">🔒 Clôturée</option>
          </optgroup>
        </select>
        {advanceError && (
          <span style={{ fontSize: 12, color: 'var(--bad-600)', fontWeight: 600 }}>✕ {advanceError}</span>
        )}
        {nextStep && (
          <button
            className={nextStep.id === 'ok' ? 'btn btn--danger' : 'btn btn--primary'}
            onClick={handleAdvance}
            disabled={advancing}
            style={{ whiteSpace: 'nowrap' }}
          >
            {/* TODO: i18n — "Clôturer" has no exact translation key */}
            {advancing ? t.common.saving : nextStep.id === 'ok' ? 'Clôturer' : `→ ${nextStep.label}`}
          </button>
        )}
      </div>

      {/* Generic confirmation modal (all non-transit steps) */}
      {showConfirmModal && (
        <ConfirmAdvanceModal
          campaign={campaign}
          targetStep={showConfirmModal}
          unpaidCount={unpaidCount}
          advancing={advancing}
          onClose={() => setShowConfirmModal(null)}
          onConfirm={() => {
            setShowConfirmModal(null);
            doAdvance(showConfirmModal);
          }}
        />
      )}

      {/* ── Parcel quick actions modal ── */}
      {quickParcel && (
        <ParcelQuickPanel
          parcel={quickParcel}
          routeCurrency={campaign.route?.currency ?? 'CAD'}
          routeId={campaign.route?.id}
          onClose={() => setQuickParcel(null)}
          onRefresh={reload}
          onNav={onNav}
        />
      )}

      {/* Departure note modal (transit steps) */}
      {showDepartureModal && (
        <DepartureNoteModal
          targetStep={showDepartureModal}
          advancing={advancing}
          missingWeightCount={showDepartureModal.id === 'exp' ? parcelsWithoutWeight.length : 0}
          onClose={() => setShowDepartureModal(null)}
          onConfirm={(note) => {
            setShowDepartureModal(null);
            doAdvance(showDepartureModal, note);
          }}
        />
      )}

      {/* ── Customs invoice modal ── */}
      {showCustomsInvoice && (
        <CustomsInvoiceModal campaign={campaign} onClose={() => setShowCustomsInvoice(false)} />
      )}

      {/* ── CSV import modal ── */}
      {showCsvImport && (
        <CsvImportModal
          campaignId={id}
          onClose={() => setShowCsvImport(false)}
          onDone={() => { setShowCsvImport(false); reload(); }}
        />
      )}

      {/* ── Broadcast modal ── */}
      {showBroadcast && (
        <Modal title={/* TODO: i18n */ 'Notifier tous les clients'} onClose={() => { setShowBroadcast(false); setBroadcastResult(null); }}>
          {broadcastResult ? (
            <div style={{ textAlign: 'center', padding: '8px 0 16px' }}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>{broadcastResult.failed === 0 ? '✅' : '⚠️'}</div>
              <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>
                {/* TODO: i18n — pluralized "messages envoyés" has no translation key */}
                {broadcastResult.sent} message{broadcastResult.sent > 1 ? 's' : ''} envoyé{broadcastResult.sent > 1 ? 's' : ''}
              </div>
              {broadcastResult.failed > 0 && (
                <div style={{ fontSize: 13, color: 'var(--bad-600)', marginBottom: 8 }}>
                  {/* TODO: i18n — failure count message has no translation key */}
                  {broadcastResult.failed} échec{broadcastResult.failed > 1 ? 's' : ''} — vérifiez les numéros manquants dans les fiches clients
                </div>
              )}
              {/* TODO: i18n — "clients contactés" has no translation key */}
              <div style={{ fontSize: 12, color: 'var(--ink-400)' }}>{broadcastResult.total} clients contactés</div>
              <button className="btn btn--brand" style={{ marginTop: 20 }} onClick={() => { setShowBroadcast(false); setBroadcastResult(null); }}>
                {t.common.close}
              </button>
            </div>
          ) : (
            <div>
              {(() => {
                const isChina =
                  campaign.from?.toUpperCase().startsWith('CHN') ||
                  campaign.to?.toUpperCase().startsWith('CHN');
                const depDate = campaign.departureDate
                  ? new Date(campaign.departureDate).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
                  : 'à définir';
                const arrDate = campaign.arrivalDate
                  ? new Date(campaign.arrivalDate).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
                  : 'à définir';
                const preview = isChina
                  ? `Bonjour [Prénom] 👋\n\n🇨🇳➡️🇨🇦 *Nouvelle cargaison Chine → Canada !*\n\nJumla Shipping ouvre une nouvelle cargaison maritime sur la route *${campaign.from} → ${campaign.to}*.\n\n📦 Idéal pour : électronique, vêtements, articles généraux\n🚢 Départ de Chine : *${depDate}*\n🗓 Arrivée estimée au Canada : *${arrDate}*\n\nRéservez votre place dès maintenant sur jumla.app\n\nJumla Shipping`
                  : `Bonjour [Prénom] 👋\n\nNouvelle cargaison disponible — départ prévu le ${depDate}.\n\nRéservez votre place dès maintenant.\n\nJumla Shipping`;
                return (
                  <div style={{ background: 'var(--bg-soft)', borderRadius: 10, padding: '14px 16px', marginBottom: 16, fontSize: 13, color: 'var(--ink-600)', lineHeight: 1.6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <strong>Message qui sera envoyé :</strong>
                      {isChina && <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: '#0369a1', background: '#e0f2fe', borderRadius: 999, padding: '2px 8px' }}>🇨🇳 Route Chine</span>}
                    </div>
                    <pre style={{ margin: 0, fontFamily: 'inherit', whiteSpace: 'pre-wrap', color: 'var(--ink-700)' }}>{preview}</pre>
                  </div>
                );
              })()}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: 'var(--info-50)', border: '1px solid var(--info-100)', borderRadius: 8, marginBottom: 20, fontSize: 13 }}>
                <span style={{ fontSize: 20 }}>👥</span>
                <div>
                  <strong style={{ color: 'var(--info-700)' }}>
                    {broadcastPreview ? broadcastPreview.total : '…'} client{broadcastPreview?.total !== 1 ? 's' : ''} actif{broadcastPreview?.total !== 1 ? 's' : ''}
                  </strong>
                  {/* TODO: i18n — "Tous les clients avec un numéro de téléphone" has no translation key */}
                  <div style={{ color: 'var(--info-600)', fontSize: 12 }}>Tous les clients avec un numéro de téléphone</div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button className="btn btn--ghost" onClick={() => setShowBroadcast(false)}>{t.common.cancel}</button>
                <button
                  className="btn btn--brand"
                  disabled={broadcasting || !broadcastPreview}
                  onClick={async () => {
                    setBroadcasting(true);
                    const res = await fetch('/api/campaigns/' + campaign.id + '/broadcast', { method: 'POST' });
                    const json = await res.json();
                    setBroadcasting(false);
                    setBroadcastResult(json);
                  }}
                >
                  {/* TODO: i18n — "Envoyer à X clients" has no translation key */}
                  {broadcasting ? t.common.sending : `Envoyer à ${broadcastPreview?.total ?? '…'} clients`}
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}

      {/* ── Route Alert modal ── */}
      {showRouteAlert && (
        <Modal title="Alerter les anciens clients du trajet" onClose={() => { setShowRouteAlert(false); setRouteAlertResult(null); }}>
          {routeAlertResult ? (
            <div style={{ textAlign: 'center', padding: '8px 0 16px' }}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>{routeAlertResult.failed === 0 ? '✅' : '⚠️'}</div>
              <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>
                {routeAlertResult.sent} message{routeAlertResult.sent > 1 ? 's' : ''} envoyé{routeAlertResult.sent > 1 ? 's' : ''}
              </div>
              {routeAlertResult.failed > 0 && (
                <div style={{ fontSize: 13, color: 'var(--bad-600)', marginBottom: 8 }}>
                  {routeAlertResult.failed} échec{routeAlertResult.failed > 1 ? 's' : ''} — vérifiez les numéros dans les fiches clients
                </div>
              )}
              <div style={{ fontSize: 12, color: 'var(--ink-400)' }}>{routeAlertResult.total} clients contactés</div>
              <button className="btn btn--brand" style={{ marginTop: 20 }} onClick={() => { setShowRouteAlert(false); setRouteAlertResult(null); }}>
                {t.common.close}
              </button>
            </div>
          ) : (
            <div>
              {/* Scope selector */}
              <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                {[
                  { value: 'route', label: '🎯 Anciens clients du trajet', desc: 'Déjà envoyé sur ce trajet, pas encore inscrits ici' },
                  { value: 'all',   label: '📢 Tous les clients',          desc: 'Tous les clients actifs du système avec un numéro' },
                ].map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => {
                      setRouteAlertScope(opt.value);
                      setRouteAlertPreview(null);
                      fetch('/api/campaigns/' + campaign.id + '/route-alert?scope=' + opt.value)
                        .then(r => r.json()).then(d => setRouteAlertPreview(d)).catch(() => {});
                    }}
                    style={{
                      flex: 1, textAlign: 'left', padding: '10px 12px', borderRadius: 8, cursor: 'pointer',
                      border: routeAlertScope === opt.value ? '2px solid #8b5cf6' : '1px solid var(--border)',
                      background: routeAlertScope === opt.value ? '#f5f3ff' : 'white',
                    }}
                  >
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: routeAlertScope === opt.value ? '#6d28d9' : 'var(--ink-800)' }}>{opt.label}</div>
                    <div style={{ fontSize: 11, color: 'var(--ink-400)', marginTop: 2 }}>{opt.desc}</div>
                  </button>
                ))}
              </div>

              <div style={{ background: 'var(--bg-soft)', borderRadius: 10, padding: '14px 16px', marginBottom: 16, fontSize: 13, color: 'var(--ink-600)', lineHeight: 1.6 }}>
                <strong>Message qui sera envoyé :</strong>
                <pre style={{ marginTop: 8, fontFamily: 'inherit', whiteSpace: 'pre-wrap', color: 'var(--ink-700)' }}>{`Bonjour [Prénom] 👋\n\nBonne nouvelle ! Une nouvelle cargaison est disponible sur votre trajet habituel :\n📦 ${routeAlertPreview?.route ?? '…'}\n🗓 Départ prévu : ${campaign.departureDate ? new Date(campaign.departureDate).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'à définir'}\n\nRéservez votre place dès maintenant sur jumla.app\n\nJumla Shipping`}</pre>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: 8, marginBottom: 16, fontSize: 13 }}>
                <span style={{ fontSize: 20 }}>🎯</span>
                <div>
                  <strong style={{ color: '#6d28d9' }}>
                    {routeAlertPreview ? routeAlertPreview.total : '…'} client{routeAlertPreview?.total !== 1 ? 's' : ''} ciblé{routeAlertPreview?.total !== 1 ? 's' : ''}
                  </strong>
                  <div style={{ color: '#7c3aed', fontSize: 12 }}>
                    {routeAlertScope === 'all' ? 'Tous les clients actifs avec un numéro WhatsApp' : 'Clients ayant déjà envoyé sur ce trajet, non encore inscrits'}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button className="btn btn--ghost" onClick={() => setShowRouteAlert(false)}>{t.common.cancel}</button>
                <button
                  style={{ padding: '8px 16px', borderRadius: 8, background: '#8b5cf6', color: 'white', fontWeight: 700, fontSize: 13, border: 'none', cursor: routeAlerting || !routeAlertPreview ? 'not-allowed' : 'pointer', opacity: routeAlerting || !routeAlertPreview ? .6 : 1 }}
                  disabled={routeAlerting || !routeAlertPreview}
                  onClick={async () => {
                    setRouteAlerting(true);
                    const res = await fetch('/api/campaigns/' + campaign.id + '/route-alert', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ scope: routeAlertScope }),
                    });
                    const json = await res.json();
                    setRouteAlerting(false);
                    setRouteAlertResult(json);
                  }}
                >
                  {routeAlerting ? t.common.sending : `Envoyer à ${routeAlertPreview?.total ?? '…'} clients`}
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}

      {/* ── Compagnies aériennes & AWB ── */}
      <CampaignLegsPanel campaignId={campaign.id} />

      {/* ── Campaign Timeline ── */}
      <CampaignTimeline campaign={campaign} route={route} />

      {/* ── Section Colis / Paiements ── */}
      <div className="card" style={{ overflow: 'hidden', padding: 0 }}>

        {/* ── Onglets principaux ── */}
        <div style={{ display: 'flex', alignItems: 'center', borderBottom: '1px solid var(--border)', padding: '0 20px', background: 'white' }}>
          {[
            { key: 'colis',     label: 'Colis',     count: parcels.length },
            { key: 'paiements', label: 'Paiements', count: campaignTxs?.length ?? null },
          ].map(tab => (
            <button
              key={tab.key}
              onClick={() => {
                setMainTab(tab.key);
                if (tab.key === 'paiements') loadCampaignTxs();
              }}
              style={{
                padding: '14px 4px', marginRight: 24, fontSize: 13.5, fontWeight: 600,
                cursor: 'pointer', background: 'none', border: 'none',
                borderBottom: mainTab === tab.key ? '2px solid var(--brand-600)' : '2px solid transparent',
                color: mainTab === tab.key ? 'var(--brand-700)' : 'var(--ink-400)',
                display: 'flex', alignItems: 'center', gap: 7, marginBottom: -1,
                transition: 'color .15s',
              }}
            >
              {tab.label}
              {tab.count != null && tab.count > 0 && (
                <span style={{
                  fontSize: 11, fontWeight: 700, minWidth: 20, height: 20,
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  borderRadius: 10, padding: '0 6px',
                  background: mainTab === tab.key ? 'var(--brand-600)' : 'var(--ink-100)',
                  color:      mainTab === tab.key ? 'white' : 'var(--ink-500)',
                }}>
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* ══ ONGLET COLIS ══ */}
        {mainTab === 'colis' && (
          <>
            {/* Banner : tous les colis livrés → suggérer clôture */}
            {allParcelsDelivered && campaign.status !== 'ok' && (
              <div style={{ padding: '10px 16px', background: 'var(--ok-50)', borderBottom: '1px solid var(--ok-200)', display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'var(--ok-800)' }}>
                <span style={{ fontSize: 16 }}>🎉</span>
                <span style={{ flex: 1 }}>Tous les colis sont livrés. Vous pouvez <strong>clôturer la cargaison</strong> pour l&apos;archiver.</span>
                {nextStep?.id === 'ok' && (
                  <button className="btn btn--sm" style={{ background: 'var(--ok-600)', color: 'white', border: 'none', fontWeight: 700 }} onClick={handleAdvance}>
                    Clôturer →
                  </button>
                )}
              </div>
            )}

            {/* Barre d'outils : filtre pills + search + nouveau */}
            <div style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '10px 16px', borderBottom: '1px solid var(--border-soft)',
              background: 'var(--bg-soft)',
              flexWrap: 'wrap',
            }}>
              {/* Segment control Actifs / Annulés */}
              <div style={{ display: 'flex', background: 'var(--border)', borderRadius: 8, padding: 3, gap: 2 }}>
                {[
                  { key: 'active',    label: 'Actifs',  count: parcels.length },
                  { key: 'cancelled', label: 'Annulés', count: cancelledParcels.length },
                ].map(seg => (
                  <button
                    key={seg.key}
                    onClick={() => { setParcelTab(seg.key); setDeletingParcelId(null); setDeleteParcelErr(''); setParcelSearch(''); setParcelStatusFilter(null); }}
                    style={{
                      padding: '5px 12px', borderRadius: 6, border: 'none', fontSize: 12.5, fontWeight: 600,
                      cursor: 'pointer', transition: 'all .15s', display: 'flex', alignItems: 'center', gap: 5,
                      background: parcelTab === seg.key ? 'white' : 'transparent',
                      color:      parcelTab === seg.key ? 'var(--ink-800)' : 'var(--ink-400)',
                      boxShadow:  parcelTab === seg.key ? '0 1px 3px rgba(0,0,0,.1)' : 'none',
                    }}
                  >
                    {seg.label}
                    {seg.count > 0 && (
                      <span style={{
                        fontSize: 10, fontWeight: 700, minWidth: 16, height: 16,
                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        borderRadius: 8, padding: '0 4px',
                        background: parcelTab === seg.key ? 'var(--brand-100)' : 'transparent',
                        color:      parcelTab === seg.key ? 'var(--brand-700)' : 'var(--ink-400)',
                      }}>
                        {seg.count}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              {/* Filtre par statut — affiché seulement pour l'onglet Actifs */}
              {parcelTab === 'active' && Object.keys(statusCountMap).length > 1 && (
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  <button
                    onClick={() => setParcelStatusFilter(null)}
                    style={{
                      padding: '4px 10px', borderRadius: 20, border: '1px solid var(--border)', fontSize: 11.5, fontWeight: 600,
                      cursor: 'pointer', transition: 'all .15s',
                      background: parcelStatusFilter === null ? 'var(--brand-600)' : 'white',
                      color: parcelStatusFilter === null ? 'white' : 'var(--ink-500)',
                    }}
                  >
                    Tous
                  </button>
                  {Object.entries(statusCountMap)
                    .sort((a, b) => b[1] - a[1])
                    .map(([st, cnt]) => (
                      <button
                        key={st}
                        onClick={() => setParcelStatusFilter(parcelStatusFilter === st ? null : st)}
                        style={{
                          padding: '4px 10px', borderRadius: 20, border: '1px solid var(--border)', fontSize: 11.5, fontWeight: 600,
                          cursor: 'pointer', transition: 'all .15s',
                          background: parcelStatusFilter === st ? 'var(--brand-600)' : 'white',
                          color: parcelStatusFilter === st ? 'white' : 'var(--ink-500)',
                        }}
                      >
                        {PARCEL_STATUS[st] || st} <span style={{ opacity: .7 }}>{cnt}</span>
                      </button>
                    ))
                  }
                </div>
              )}

              <div style={{ flex: 1 }} />

              {/* Barre de recherche */}
              <div style={{ position: 'relative' }}>
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8"
                  style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', width: 15, height: 15, color: 'var(--ink-400)', pointerEvents: 'none' }}>
                  <circle cx="8.5" cy="8.5" r="5.5"/><path d="M13.5 13.5L17 17" strokeLinecap="round"/>
                </svg>
                <input
                  value={parcelSearch}
                  onChange={e => setParcelSearch(e.target.value)}
                  placeholder="Rechercher un colis…"
                  style={{
                    padding: '7px 28px 7px 30px', fontSize: 13, border: '1px solid var(--border)',
                    borderRadius: 8, background: 'white', outline: 'none', width: 220,
                    color: 'var(--ink-800)', transition: 'border-color .15s',
                  }}
                />
                {parcelSearch && (
                  <button
                    onClick={() => setParcelSearch('')}
                    style={{
                      position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)',
                      background: 'none', border: 'none', cursor: 'pointer', padding: 2,
                      color: 'var(--ink-400)', fontSize: 14, lineHeight: 1,
                    }}
                  >✕</button>
                )}
              </div>

              {campaign.status === 'enr' && parcelTab === 'active' && (
                <>
                  <button className="btn btn--ghost btn--sm" onClick={() => setShowCsvImport(true)}>
                    📥 Importer CSV
                  </button>
                  <button className="btn btn--brand btn--sm" onClick={() => onNav('/parcels/new?campaign=' + id)}>
                    <I.Plus />{t.parcels.new}
                  </button>
                </>
              )}
            </div>

            {deleteParcelErr && (
              <div style={{ padding: '8px 16px', background: 'var(--bad-50)', fontSize: 12.5, color: 'var(--bad-700)', borderBottom: '1px solid var(--bad-100)' }}>
                {deleteParcelErr}
              </div>
            )}

          {filteredParcels.length === 0 ? (
            <div className="card" style={{ padding: '48px 24px', textAlign: 'center' }}>
              <div style={{ fontSize: 32, marginBottom: 12 }}>📦</div>
              <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink-700)', marginBottom: 6 }}>
                {parcelSearch ? `Aucun résultat pour « ${parcelSearch} »` : parcelTab === 'cancelled' ? 'Aucun colis annulé' : 'Aucun colis dans cette cargaison'}
              </div>
              {!parcelSearch && parcelTab === 'active' && (
                <div style={{ fontSize: 13, color: 'var(--ink-400)', marginBottom: 20 }}>Ajoutez le premier colis pour commencer.</div>
              )}
            </div>
          ) : (
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t.campaigns.detail.tableHeaders.tracking}</th>
                  <th>{t.parcels.table.client}</th>
                  <th>{t.parcels.table.weight}</th>
                  <th>{t.common.description}</th>
                  <th style={{ textAlign: 'right' }}>{t.parcels.table.amount}</th>
                  <th>{t.parcels.table.payment}</th>
                  <th>{t.parcels.table.status}</th>
                  {can('parcels') && parcelTab === 'active' && <th style={{ width: 60 }}></th>}
                </tr>
              </thead>
              <tbody>
                {parcelDisplayItems.map(item => {
                  const colCount = 7 + (can('parcels') && parcelTab === 'active' ? 1 : 0);

                  // ── Partner group row (multi-parcel) ──────────────────
                  if (item.type === 'group') {
                    const isOpen = expandedPartners.has(item.clientId);
                    const rc = campaign.route?.currency ?? 'CAD';
                    const paid = item.parcels.filter(p => p.payment?.status === 'completed').length;
                    const pending = item.parcels.length - paid;
                    const totalW = item.parcels.reduce((s, p) => s + (p.weightKg || 0), 0);
                    const groupTotal = item.parcels.reduce((s, p) => {
                      const raw = (p.confirmedPriceXaf != null && p.adjustmentStatus != null) ? p.confirmedPriceXaf : (p.payment?.amount ?? p.priceXaf ?? 0);
                      return s + Number(raw);
                    }, 0);
                    const payBadge = paid === item.parcels.length
                      ? <span className="badge badge--dot badge--ok">Tout payé</span>
                      : paid > 0
                        ? <span className="badge badge--dot badge--warn">{paid}/{item.parcels.length} payés</span>
                        : <span className="badge badge--dot badge--bad">{pending} en attente</span>;
                    return (
                      <React.Fragment key={'grp-' + item.clientId}>
                        <tr style={{ background: 'var(--brand-50)', cursor: 'pointer', borderBottom: '1px solid var(--brand-100)' }} onClick={() => togglePartner(item.clientId)}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <I.ChevronRight style={{ width: 13, height: 13, color: 'var(--brand-500)', transition: 'transform .15s', transform: isOpen ? 'rotate(90deg)' : 'none', flexShrink: 0 }} />
                              <span style={{ fontSize: 10, fontWeight: 700, background: 'var(--brand-100)', color: 'var(--brand-700)', borderRadius: 4, padding: '2px 7px', textTransform: 'uppercase', letterSpacing: '.05em', whiteSpace: 'nowrap' }}>Partenaire</span>
                            </div>
                          </td>
                          <td><strong style={{ fontSize: 13 }}>{item.clientName}</strong></td>
                          <td><span className="mono" style={{ fontSize: 12, color: 'var(--ink-500)' }}>{totalW > 0 ? totalW.toFixed(1) : '—'}</span></td>
                          <td><span style={{ fontSize: 12, color: 'var(--ink-500)' }}>{item.parcels.length} colis</span></td>
                          <td style={{ textAlign: 'right' }}><span className="mono" style={{ fontWeight: 700 }}>{groupTotal.toLocaleString('fr')} <span style={{ fontSize: 10, color: 'var(--ink-400)' }}>{rc}</span></span></td>
                          <td>{payBadge}</td>
                          <td />
                          {can('parcels') && parcelTab === 'active' && <td />}
                        </tr>
                        {isOpen && item.parcels.map(p => {
                          const payInfo  = PAYMENT_STATUS[p.payment?.status] || { cls: 'neutral' };
                          const payLabel = PAYMENT_STATUS[p.payment?.status]?.label ?? getPaymentLabel(p.payment?.status);
                          const parcelLabel = PARCEL_STATUS[p.status] || p.status || '—';
                          const isConfirming = deletingParcelId === p.id;
                          const rc2 = campaign.route?.currency ?? 'CAD';
                          const raw = (p.confirmedPriceXaf != null && p.adjustmentStatus != null) ? p.confirmedPriceXaf : (p.payment?.amount ?? p.priceXaf);
                          return (
                            <tr key={p.id} style={{ cursor: 'pointer', background: isConfirming ? 'var(--bad-50)' : 'var(--bg-soft)', borderLeft: '3px solid var(--brand-200)' }} onClick={() => { if (!isConfirming) setQuickParcel(p); }}>
                              <td style={{ paddingLeft: 20 }}>
                                <span className="mono" style={{ fontWeight: 700, color: 'var(--brand-700)', fontSize: 12 }}>{p.trackingCode || p.id}</span>
                              </td>
                              <td>
                                <div style={{ fontSize: 12.5, fontWeight: 500 }}>{p.recipName || '—'}</div>
                                {p.recipCity && <div style={{ fontSize: 11, color: 'var(--ink-400)' }}>{p.recipCity}</div>}
                              </td>
                              <td><span className="mono" style={{ fontWeight: 600, fontSize: 12 }}>{p.weightKg != null ? p.weightKg : '—'}</span></td>
                              <td style={{ maxWidth: 180, fontSize: 12, color: 'var(--ink-600)' }}>
                                <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.description || '—'}</div>
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                {raw == null ? <span style={{ color: 'var(--ink-300)' }}>—</span>
                                  : <span className="mono" style={{ fontWeight: 700 }}>{Number(raw).toLocaleString('fr')} <span style={{ fontSize: 10, color: 'var(--ink-400)' }}>{rc2}</span></span>}
                              </td>
                              <td>
                                <span className={`badge badge--dot badge--${payInfo.cls}`}>{payLabel}</span>
                                {p.adjustmentStatus === 'pending' && <div style={{ fontSize: 10.5, color: 'var(--info-600)', marginTop: 2, fontWeight: 600 }}>+ Supplément en att.</div>}
                                {p.adjustmentStatus === 'paid' && <div style={{ fontSize: 10.5, color: 'var(--ok-600)', marginTop: 2 }}>✓ Supplément payé</div>}
                              </td>
                              <td><span className="badge badge--neutral" style={{ fontSize: 11 }}>{parcelLabel}</span></td>
                              {can('parcels') && parcelTab === 'active' && (
                                <td onClick={e => e.stopPropagation()}>
                                  {isConfirming ? (
                                    <div style={{ display: 'flex', gap: 4 }}>
                                      <button className="btn btn--sm" style={{ background: 'var(--bad-600)', color: '#fff', border: 'none', fontSize: 11, padding: '3px 8px' }} onClick={e => handleDeleteParcel(p.id, e)}>Confirmer</button>
                                      <button className="btn btn--ghost btn--sm" style={{ fontSize: 11, padding: '3px 8px' }} onClick={e => { e.stopPropagation(); setDeletingParcelId(null); }}>Annuler</button>
                                    </div>
                                  ) : (
                                    <button className="btn btn--ghost btn--sm" style={{ color: 'var(--ink-300)', padding: '4px 6px' }} title="Supprimer" onClick={e => handleDeleteParcel(p.id, e)}>
                                      <I.Trash style={{ width: 13, height: 13 }} />
                                    </button>
                                  )}
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    );
                  }

                  // ── Regular parcel row ─────────────────────────────────
                  const p = item.parcel;
                  const payInfo  = PAYMENT_STATUS[p.payment?.status] || { label: p.payment?.status || '—', cls: 'neutral' };
                  const payLabel = PAYMENT_STATUS[p.payment?.status]?.label ?? getPaymentLabel(p.payment?.status);
                  const parcelLabel = PARCEL_STATUS[p.status] || p.status || '—';
                  const clientName = p.client?.name || '—';
                  const initials = clientName.split(' ').map(x => x[0]).join('').slice(0, 2).toUpperCase();
                  const isConfirming = deletingParcelId === p.id;
                  return (
                    <tr
                      key={p.id}
                      style={{ cursor: 'pointer', background: isConfirming ? 'var(--bad-50)' : undefined }}
                      onClick={() => { if (!isConfirming) setQuickParcel(p); }}
                    >
                      <td>
                        <span className="mono" style={{ fontWeight: 700, color: 'var(--brand-700)' }}>
                          {p.trackingCode || p.id}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {!item.isPartner && <Avatar initials={initials} size="sm" />}
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                              <span style={{ fontWeight: 600 }}>{clientName}</span>
                              {item.isPartner && <span style={{ fontSize: 9, fontWeight: 700, background: 'var(--brand-100)', color: 'var(--brand-700)', borderRadius: 3, padding: '1px 5px', textTransform: 'uppercase', letterSpacing: '.05em' }}>Partenaire</span>}
                            </div>
                            {p.client?.phone && (
                              <div className="mono" style={{ fontSize: 11, color: 'var(--ink-400)' }}>{p.client.phone}</div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="mono" style={{ fontWeight: 600 }}>{p.weightKg != null ? p.weightKg : '—'}</span>
                      </td>
                      <td style={{ maxWidth: 180, fontSize: 12, color: 'var(--ink-600)' }}>
                        <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {p.description || '—'}
                        </div>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {(() => {
                          const rc = campaign.route?.currency ?? 'CAD';
                          const raw = (p.confirmedPriceXaf != null && p.adjustmentStatus != null)
                            ? p.confirmedPriceXaf
                            : (p.payment?.amount ?? p.priceXaf);
                          if (raw == null) return <span style={{ color: 'var(--ink-300)' }}>—</span>;
                          const cadRate = rc !== 'CAD' ? (campaign.exchangeRateToCAD ?? rates[rc] ?? null) : null;
                          const cadAmt = (cadRate && cadRate !== 1) ? Math.round(raw * cadRate) : null;
                          return (
                            <div>
                              <span className="mono" style={{ fontWeight: 700, color: 'var(--ink-900)' }}>
                                {raw.toLocaleString('fr')} <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--ink-400)' }}>{rc}</span>
                              </span>
                              {cadAmt != null && (
                                <div style={{ fontSize: 10.5, color: 'var(--ink-400)', marginTop: 1 }}>
                                  ≈ {cadAmt.toLocaleString('fr')} CAD
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td>
                        <span className={`badge badge--dot badge--${payInfo.cls}`}>
                          {payLabel}
                        </span>
                        {p.adjustmentStatus === 'pending' && (
                          <div style={{ fontSize: 10.5, color: 'var(--info-600)', marginTop: 2, fontWeight: 600 }}>
                            + Supplément en att.
                          </div>
                        )}
                        {p.adjustmentStatus === 'paid' && (
                          <div style={{ fontSize: 10.5, color: 'var(--ok-600)', marginTop: 2 }}>
                            ✓ Supplément payé
                          </div>
                        )}
                        {p.adjustmentStatus === 'discount' && (
                          <div style={{ fontSize: 10.5, color: 'var(--ink-400)', marginTop: 2 }}>
                            Remise appliquée
                          </div>
                        )}
                        {p.payment?.status === 'partial' && p.payment?.amount != null && !p.adjustmentStatus && (
                          <div style={{ fontSize: 10.5, color: 'var(--ink-400)', marginTop: 2 }}>
                            / {fmt(p.payment.amount, campaign.route?.currency ?? 'CAD')}
                          </div>
                        )}
                        {!p.payment && p.priceXaf != null && (
                          <div style={{ fontSize: 10.5, color: 'var(--ink-400)', marginTop: 2 }}>
                            Aucune facture
                          </div>
                        )}
                      </td>
                      <td>
                        <span className="badge badge--neutral">{parcelLabel}</span>
                      </td>
                      {can('parcels') && parcelTab === 'active' && (
                        <td onClick={e => e.stopPropagation()}>
                          {isConfirming ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              <button
                                className="btn btn--sm"
                                style={{ background: 'var(--bad-600)', color: '#fff', border: 'none', fontSize: 11, padding: '3px 8px' }}
                                onClick={e => handleDeleteParcel(p.id, e)}
                              >
                                Confirmer
                              </button>
                              <button
                                className="btn btn--ghost btn--sm"
                                style={{ fontSize: 11, padding: '3px 8px' }}
                                onClick={e => { e.stopPropagation(); setDeletingParcelId(null); }}
                              >
                                Annuler
                              </button>
                            </div>
                          ) : (
                            <button
                              className="btn btn--ghost btn--sm"
                              style={{ color: 'var(--ink-300)', padding: '4px 6px' }}
                              title="Supprimer ce colis"
                              onClick={e => handleDeleteParcel(p.id, e)}
                            >
                              <I.Trash style={{ width: 13, height: 13 }} />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          <div style={{ padding: '10px 16px 12px', fontSize: 12, color: 'var(--ink-400)', display: 'flex', alignItems: 'center', gap: 10 }}>
            <span>
              {(parcelSearch || parcelStatusFilter)
                ? `${filteredParcels.length} résultat${filteredParcels.length > 1 ? 's' : ''} sur ${parcels.length} colis`
                : `${parcels.length} colis actifs`
              }
            </span>
            {campaign.capacityKg != null && (
              <span style={{ color: capacityOver ? 'var(--bad-600)' : 'var(--ink-400)', fontWeight: capacityOver ? 700 : 400 }}>
                · {totalWeight.toLocaleString('fr')} / {campaign.capacityKg} kg{capacityOver ? ' ⚠ Dépassement' : ''}
              </span>
            )}
          </div>
        </>
      )}

      {/* ══ ONGLET PAIEMENTS ══ */}
      {mainTab === 'paiements' && (
        <div>
          {txLoading ? (
            <div style={{ padding: '48px 0', textAlign: 'center', color: 'var(--ink-400)', fontSize: 14 }}>Chargement…</div>
          ) : !campaignTxs || campaignTxs.length === 0 ? (
            <div className="card" style={{ padding: '48px 24px', textAlign: 'center' }}>
              <div style={{ fontSize: 32, marginBottom: 12 }}>💳</div>
              <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink-700)' }}>Aucun paiement enregistré</div>
              <div style={{ fontSize: 13, color: 'var(--ink-400)', marginTop: 6 }}>Les encaissements apparaîtront ici au fur et à mesure.</div>
            </div>
          ) : (
            <>
              {/* ── Résumé par bureau ── */}
              {(() => {
                const rc = campaign.route?.currency ?? 'CAD';
                const byBureau = {};
                let noOffice = 0;
                for (const tx of campaignTxs) {
                  if (tx.collectedAt) byBureau[tx.collectedAt] = (byBureau[tx.collectedAt] || 0) + Number(tx.amount);
                  else noOffice += Number(tx.amount);
                }
                const entries = Object.entries(byBureau).sort((a, b) => b[1] - a[1]);
                const grandTotal = campaignTxs.reduce((s, tx) => s + Number(tx.amount), 0);
                return (
                  <div style={{ padding: '14px 20px', background: 'var(--bg-soft)', borderBottom: '1px solid var(--border)', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', minWidth: 110, padding: '8px 14px', background: 'var(--ok-50)', border: '1px solid var(--ok-200)', borderRadius: 8 }}>
                      <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--ok-600)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 2 }}>Total perçu</span>
                      <span className="mono" style={{ fontSize: 16, fontWeight: 700, color: 'var(--ok-800)' }}>{grandTotal.toLocaleString('fr')}</span>
                      <span style={{ fontSize: 10, color: 'var(--ok-600)' }}>{rc} · {campaignTxs.length} encaissement{campaignTxs.length > 1 ? 's' : ''}</span>
                    </div>
                    <div style={{ width: 1, height: 44, background: 'var(--border)', alignSelf: 'center' }} />
                    {entries.map(([bureau, total]) => {
                      const pct = grandTotal > 0 ? Math.round(total / grandTotal * 100) : 0;
                      return (
                        <div key={bureau} style={{ display: 'flex', flexDirection: 'column', minWidth: 100, padding: '8px 14px', background: 'var(--info-50)', border: '1px solid var(--info-100)', borderRadius: 8 }}>
                          <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--info-600)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 2 }}>{bureau}</span>
                          <span className="mono" style={{ fontSize: 15, fontWeight: 700, color: 'var(--info-800)' }}>{total.toLocaleString('fr')}</span>
                          <span style={{ fontSize: 10, color: 'var(--info-500)' }}>{rc} · {pct}%</span>
                        </div>
                      );
                    })}
                    {noOffice > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', minWidth: 100, padding: '8px 14px', background: 'var(--bg-soft)', border: '1px solid var(--border)', borderRadius: 8 }}>
                        <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--ink-400)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 2 }}>Non assigné</span>
                        <span className="mono" style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-600)' }}>{noOffice.toLocaleString('fr')}</span>
                        <span style={{ fontSize: 10, color: 'var(--ink-400)' }}>{rc}</span>
                      </div>
                    )}
                  </div>
                );
              })()}

              <table className="tbl" style={{ borderRadius: 0 }}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Client</th>
                    <th style={{ textAlign: 'right' }}>Montant</th>
                    <th>Méthode</th>
                    <th>Bureau</th>
                    <th>Référence</th>
                    <th>Colis</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {campaignTxs.map(tx => {
                    const campAllocs = tx.allocations?.filter(a => a.campaignCode === campaign.code) ?? [];
                    const methodLabels = { interac: 'Interac', cash: 'Espèces', virement: 'Virement', mobile_money: 'Mobile Money' };
                    return (
                      <tr key={tx.id}>
                        <td style={{ fontSize: 12, color: 'var(--ink-500)', whiteSpace: 'nowrap' }}>
                          {new Date(tx.createdAt).toLocaleDateString('fr-CA')}
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, fontSize: 13 }}>{tx.clientName}</div>
                          {tx.clientPhone && <div className="mono" style={{ fontSize: 11, color: 'var(--ink-400)' }}>{tx.clientPhone}</div>}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <span className="mono" style={{ fontWeight: 700, color: 'var(--ok-700)' }}>
                            {Number(tx.amount).toLocaleString('fr')}
                          </span>
                          <span style={{ fontSize: 10.5, color: 'var(--ink-400)', marginLeft: 4 }}>{campaign.route?.currency ?? 'CAD'}</span>
                        </td>
                        <td style={{ fontSize: 12.5 }}>
                          {methodLabels[tx.method] ?? tx.method ?? '—'}
                        </td>
                        <td>
                          {tx.collectedAt
                            ? <span style={{ fontSize: 12, fontWeight: 600, background: 'var(--info-50)', color: 'var(--info-700)', border: '1px solid var(--info-100)', borderRadius: 5, padding: '2px 8px' }}>{tx.collectedAt}</span>
                            : <span style={{ color: 'var(--ink-300)', fontSize: 12 }}>—</span>
                          }
                        </td>
                        <td>
                          {tx.reference
                            ? <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: 'var(--brand-700)', background: 'var(--brand-50)', padding: '2px 6px', borderRadius: 4 }}>{tx.reference}</span>
                            : <span style={{ color: 'var(--ink-300)' }}>—</span>
                          }
                        </td>
                        <td style={{ fontSize: 12 }}>
                          {campAllocs.length > 0 ? (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                              {campAllocs.map(a => (
                                <span
                                  key={a.paymentId}
                                  className="mono"
                                  style={{ fontSize: 11, fontWeight: 600, color: 'var(--brand-700)', background: 'var(--brand-50)', padding: '1px 5px', borderRadius: 4, cursor: 'pointer' }}
                                  onClick={() => {
                                    const p = parcels.find(x => x.trackingCode === a.trackingCode);
                                    if (p) { setMainTab('colis'); setQuickParcel(p); }
                                  }}
                                >
                                  {a.trackingCode}
                                </span>
                              ))}
                            </div>
                          ) : '—'}
                        </td>
                        <td>
                          <button
                            className="btn btn--ghost btn--sm"
                            style={{ fontSize: 11, padding: '3px 8px' }}
                            onClick={() => onNav('/admin/receipts/' + tx.id)}
                          >
                            Reçu →
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </>
          )}
        </div>
      )}
    </div>
  </div>
  );
}

/* ── Campaign Legs (airlines + AWB) ── */
function CampaignLegsPanel({ campaignId }) {
  const t = useAdminT();
  const [legs,     setLegs]     = useState(null);
  const [airlines, setAirlines] = useState([]);
  const [adding,   setAdding]   = useState(false);
  const [editId,   setEditId]   = useState(null);
  const [form,     setForm]     = useState({ airlineId: '', awbNumber: '', weightKg: '', notes: '' });
  const [saving,   setSaving]   = useState(false);
  const [err,      setErr]      = useState('');

  const load = useCallback(() => {
    fetch(`/api/campaigns/${campaignId}/legs`).then(r => r.json()).then(setLegs);
  }, [campaignId]);

  useEffect(() => {
    load();
    fetch('/api/airlines').then(r => r.json()).then(setAirlines);
  }, [load]);

  function startAdd() {
    setForm({ airlineId: airlines[0]?.id ?? '', awbNumber: '', weightKg: '', notes: '' });
    setEditId(null);
    setAdding(true);
    setErr('');
  }

  function startEdit(leg) {
    setForm({ airlineId: leg.airlineId, awbNumber: leg.awbNumber ?? '', weightKg: leg.weightKg ?? '', notes: leg.notes ?? '' });
    setEditId(leg.id);
    setAdding(true);
    setErr('');
  }

  async function handleSave() {
    if (!form.airlineId) { setErr(/* TODO: i18n */ 'Sélectionnez une compagnie'); return; }
    setSaving(true);
    setErr('');
    const body = editId
      ? { legId: editId, ...form }
      : form;
    const res  = await fetch(`/api/campaigns/${campaignId}/legs`, {
      method: editId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) { setErr(data.error ?? t.common.error); setSaving(false); return; }
    setSaving(false);
    setAdding(false);
    setEditId(null);
    load();
  }

  async function handleDelete(legId) {
    await fetch(`/api/campaigns/${campaignId}/legs`, {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ legId }),
    });
    load();
  }

  const upd = (k, v) => setForm(f => ({ ...f, [k]: v }));

  return (
    <div className="card" style={{ marginBottom: 16, padding: '16px 20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div className="section-title" style={{ flex: 1, marginBottom: 0 }}>
          {/* TODO: i18n — using t.airlines.title as close match for "Compagnies aériennes"; "& AWB" suffix has no key */}
          <I.Plane style={{ width: 14, height: 14, color: 'var(--brand-600)' }} /> {t.airlines.title} & AWB
        </div>
        {!adding && (
          <button className="btn btn--ghost btn--sm" onClick={startAdd}>
            <I.Plus style={{ width: 13, height: 13 }} /> {t.common.add}
          </button>
        )}
      </div>

      {/* Add / Edit form */}
      {adding && (
        <div style={{ marginBottom: 14, padding: '14px 16px', background: 'var(--bg-soft)', borderRadius: 8, border: '1px solid var(--border)' }}>
          {err && <div style={{ marginBottom: 10, padding: '8px 12px', background: 'var(--bad-50)', borderRadius: 6, fontSize: 12.5, color: 'var(--bad-700)' }}>{err}</div>}
          <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr', gap: 10, marginBottom: 10 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              {/* TODO: i18n — "Compagnie" label has no translation key */}
              <label className="label">Compagnie *</label>
              <select className="input" value={form.airlineId} onChange={e => upd('airlineId', e.target.value)}>
                {/* TODO: i18n — "— Sélectionner —" has no translation key */}
                <option value="">— Sélectionner —</option>
                {airlines.filter(a => a.active).map(a => (
                  <option key={a.id} value={a.id}>{a.iata ? `${a.iata} — ` : ''}{a.name}</option>
                ))}
              </select>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              {/* TODO: i18n — "N° AWB" has no translation key */}
              <label className="label">N° AWB</label>
              <input className="input" value={form.awbNumber} onChange={e => upd('awbNumber', e.target.value)} placeholder="Ex: 220-12345678" />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label">{t.common.weight}</label>
              <input className="input" type="number" min="0" value={form.weightKg} onChange={e => upd('weightKg', e.target.value)} placeholder="Ex: 120" />
            </div>
          </div>
          <div className="field" style={{ marginBottom: 10 }}>
            <label className="label">{t.common.note}</label>
            <input className="input" value={form.notes} onChange={e => upd('notes', e.target.value)} placeholder="Ex: Poissons fumés, Effets personnels…" />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn--brand btn--sm" disabled={saving} onClick={handleSave}>
              <I.Check style={{ width: 13, height: 13 }} /> {saving ? '…' : editId ? t.common.update : t.common.add}
            </button>
            <button className="btn btn--ghost btn--sm" onClick={() => { setAdding(false); setEditId(null); }}>{t.common.cancel}</button>
          </div>
        </div>
      )}

      {/* Legs list */}
      {legs === null ? (
        <div style={{ fontSize: 13, color: 'var(--ink-400)', padding: '8px 0' }}>{t.common.loading}</div>
      ) : legs.length === 0 ? (
        <div style={{ fontSize: 13, color: 'var(--ink-400)', padding: '8px 0', textAlign: 'center' }}>
          {/* TODO: i18n — "Aucune compagnie assignée" message has no translation key */}
          Aucune compagnie assignée — cliquez "Ajouter" pour lier des transporteurs.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {legs.map(leg => (
            <div key={leg.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', background: 'var(--bg-soft)', borderRadius: 8, border: '1px solid var(--border-soft)' }}>
              <div style={{ width: 36, height: 36, borderRadius: 8, background: 'var(--brand-50)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                <I.Plane style={{ width: 16, height: 16, color: 'var(--brand-500)' }} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 14, fontWeight: 700 }}>{leg.airline?.name ?? '—'}</span>
                  {leg.airline?.iata && (
                    <span className="mono" style={{ fontSize: 11, fontWeight: 700, padding: '2px 6px', background: 'var(--brand-50)', color: 'var(--brand-700)', borderRadius: 5, border: '1px solid var(--brand-100)' }}>
                      {leg.airline.iata}
                    </span>
                  )}
                  {leg.awbNumber && (
                    <span className="mono" style={{ fontSize: 12, color: 'var(--ink-600)', background: 'var(--ink-50)', padding: '2px 8px', borderRadius: 5, border: '1px solid var(--border)' }}>
                      AWB {leg.awbNumber}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 12, color: 'var(--ink-400)', marginTop: 2 }}>
                  {leg.weightKg ? `${leg.weightKg} kg` : '— kg'}{leg.notes ? ` · ${leg.notes}` : ''}
                </div>
              </div>
              <button className="btn btn--ghost btn--sm" onClick={() => startEdit(leg)}>
                <I.Edit style={{ width: 12, height: 12 }} />
              </button>
              <button className="btn btn--sm" onClick={() => handleDelete(leg.id)}
                style={{ background: 'var(--bad-50)', color: 'var(--bad-600)', border: '1px solid var(--bad-100)', padding: '5px 8px' }}>
                <I.Trash style={{ width: 12, height: 12 }} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Campaign Timeline (horizontal stepper) ── */
// Steps that only appear if the campaign actually passed through them.
// lib (Libéré par les douanes) is always shown — it's a normal milestone after dou.
// Only ins and ret are truly exceptional (inspection, detention).
const OPTIONAL_STEPS = new Set(['ins', 'ret']);

function CampaignTimeline({ campaign }) {
  const t = useAdminT();
  const rawNotes = campaign.statusNotes ?? {};

  // Helper: get { at, note } from statusNotes entry (handles legacy string format)
  const getNoteData = (id) => {
    const v = rawNotes[id];
    if (!v) return null;
    if (typeof v === 'string') return { at: null, note: v };
    return { at: v.at ?? null, note: v.note ?? null };
  };

  // Only show optional steps if they were actually visited (recorded in statusNotes)
  // or if the campaign is currently at that step
  const visibleSteps = STEPS.filter(step => {
    if (!OPTIONAL_STEPS.has(step.id)) return true;
    return campaign.status === step.id || !!rawNotes[step.id];
  });

  const currentIdx = visibleSteps.findIndex(s => s.id === campaign.status);
  const n = visibleSteps.length;

  const fmtDate = (d) => d
    ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
    : null;

  const getStepDate = (step) => {
    const nd = getNoteData(step.id);
    if (nd?.at) return nd.at;
    if (step.id === 'enr') return campaign.createdAt;
    if (step.id === 'exp') return campaign.departureDate;
    if (step.id === 'ard') return campaign.arrivalDate;
    return null;
  };

  return (
    <div className="card" style={{ padding: '18px 22px', marginBottom: 16 }}>
      <div className="section-title" style={{ marginBottom: 20 }}>
        {/* TODO: i18n — "Timeline de la cargaison" has no translation key */}
        <I.History style={{ width: 14, height: 14, color: 'var(--brand-600)' }} /> Timeline de la cargaison
      </div>
      <div style={{ overflowX: 'auto' }}>
        <div style={{ position: 'relative', minWidth: n * 80 }}>
          {/* Background line */}
          <div style={{
            position: 'absolute', top: 17, zIndex: 0,
            left: `calc(100% / ${n * 2})`, right: `calc(100% / ${n * 2})`,
            height: 2, background: '#e5e7eb', borderRadius: 1,
          }} />
          {/* Progress line */}
          {currentIdx > 0 && (
            <div style={{
              position: 'absolute', top: 17, zIndex: 0,
              left: `calc(100% / ${n * 2})`,
              width: `calc(${currentIdx} * 100% / ${n})`,
              height: 2, background: '#86efac', borderRadius: 1,
            }} />
          )}
          {/* Steps grid */}
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${n}, 1fr)`, position: 'relative', zIndex: 1 }}>
            {visibleSteps.map((step, i) => {
              const isDone    = i < currentIdx || step.id === 'enr';
              const isCurrent = i === currentIdx && step.id !== 'enr';

              const circleBg  = isCurrent ? step.color : isDone ? '#f0fdf4' : 'white';
              const border    = isCurrent ? step.color : isDone ? '#86efac' : '#e5e7eb';
              const iconColor = isCurrent ? 'white'    : isDone ? '#16a34a' : '#d1d5db';
              const txtColor  = isCurrent ? step.color : isDone ? '#374151' : '#9ca3af';

              const date = (isDone || isCurrent) ? fmtDate(getStepDate(step)) : null;
              const note = getNoteData(step.id)?.note ?? null;

              return (
                <div key={step.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <div style={{
                    width: 34, height: 34, borderRadius: '50%', flexShrink: 0,
                    background: circleBg, border: `2px solid ${border}`,
                    display: 'grid', placeItems: 'center',
                    fontSize: isCurrent ? 16 : 13, color: iconColor,
                    boxShadow: isCurrent ? `0 0 0 3px ${step.color}22` : 'none',
                  }}>
                    {isCurrent ? step.icon : isDone ? '✓' : ''}
                  </div>
                  <div style={{ marginTop: 6, textAlign: 'center', width: '100%', padding: '0 3px' }}>
                    <div style={{
                      fontSize: 10, lineHeight: 1.3,
                      fontWeight: isCurrent ? 700 : isDone ? 500 : 400,
                      color: txtColor,
                    }}>
                      {step.label}
                    </div>
                    {isCurrent && (
                      <div style={{
                        marginTop: 3, fontSize: 8, fontWeight: 700, letterSpacing: '.05em',
                        background: step.color, color: 'white',
                        padding: '1px 4px', borderRadius: 3, display: 'inline-block',
                      }}>{/* TODO: i18n — "ACTUEL" has no translation key */}ACTUEL</div>
                    )}
                    {date && (
                      <div style={{ fontSize: 9, color: isCurrent ? step.color : '#9ca3af', marginTop: 2, fontWeight: isCurrent ? 600 : 400 }}>{date}</div>
                    )}
                    {note && (
                      <div style={{ fontSize: 9, color: '#6b7280', fontStyle: 'italic', marginTop: 1, lineHeight: 1.2 }}>{note}</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Customs invoice modal (fullscreen) ── */
function CustomsInvoiceModal({ campaign, onClose }) {
  const today = new Date().toISOString().slice(0, 10);
  const awbDefault = (() => {
    const legs = campaign.legs || [];
    const leg = legs.find(l => l.awbNumber) || legs[0];
    return leg?.awbNumber || '';
  })();

  const invoiceKey  = `customs_invoices_${campaign.id}`;
  const templateKey = 'customs_templates';

  const [invoiceDate,  setInvoiceDate]  = useState(today);
  const [awb,          setAwb]          = useState(awbDefault);
  const [expediteur,   setExpediteur]   = useState({ name: 'TATICO SARL', address: 'BP: Douala Cameroun', tel: '' });
  const [destinataire, setDestinataire] = useState({ name: 'Jumla Shipping', contact: '', address: '', tel: '' });
  const [rows, setRows] = useState([{ description: '', hsCode: '', texture: '', nbPieces: '', qty: '', unitValue: '' }]);

  // DB-backed templates + saved invoices
  const [templates,     setTemplates]     = useState([]);
  const [savedInvoices, setSavedInvoices] = useState([]);
  const [dbLoading,     setDbLoading]     = useState(true);
  const [saving,        setSaving]        = useState(false);
  const [saveMsg,       setSaveMsg]       = useState('');

  // Template UI
  const [selectedTpl,  setSelectedTpl]  = useState('');
  const [saveNameMode, setSaveNameMode] = useState(false);
  const [tplName,      setTplName]      = useState('');

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    fetch('/api/settings')
      .then(r => r.json())
      .then(d => {
        try { setTemplates(JSON.parse(d[templateKey] || '[]')); } catch {}
        try { setSavedInvoices(JSON.parse(d[invoiceKey] || '[]')); } catch {}
      })
      .catch(() => {})
      .finally(() => setDbLoading(false));
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, invoiceKey]);

  const persistTemplates = async (updated) => {
    setTemplates(updated);
    await fetch('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ [templateKey]: JSON.stringify(updated) }) });
  };

  const persistInvoices = async (updated) => {
    setSavedInvoices(updated);
    await fetch('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ [invoiceKey]: JSON.stringify(updated) }) });
  };

  const emptyRow = () => ({ description: '', hsCode: '', texture: '', nbPieces: '', qty: '', unitValue: '' });
  const addRow    = () => setRows(r => [...r, emptyRow()]);
  const removeRow = (i) => setRows(r => r.filter((_, idx) => idx !== i));
  const updateRow = (i, k, v) => setRows(r => r.map((row, idx) => idx === i ? { ...row, [k]: v } : row));

  const loadFromInvoice = (inv) => {
    setInvoiceDate(inv.invoiceDate || today);
    setAwb(inv.awb || '');
    setExpediteur({ ...inv.expediteur });
    setDestinataire({ ...inv.destinataire });
    setRows(inv.rows.map(r => ({ ...r })));
  };

  const deleteInvoice = async (id) => {
    await persistInvoices(savedInvoices.filter(i => i.id !== id));
  };

  const saveInvoice = async () => {
    setSaving(true);
    const inv = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), invoiceDate, awb, expediteur, destinataire, rows };
    await persistInvoices([inv, ...savedInvoices]);
    setSaving(false);
    setSaveMsg('Facture sauvegardée ✓');
    setTimeout(() => setSaveMsg(''), 2500);
  };

  const loadTemplate = () => {
    const tpl = templates.find(t => t.name === selectedTpl);
    if (tpl) setRows(tpl.rows.map(r => ({ ...r })));
  };

  const saveTemplate = async () => {
    if (!tplName.trim() || !rows.some(r => r.description || r.hsCode)) return;
    const updated = [...templates.filter(t => t.name !== tplName.trim()), { name: tplName.trim(), rows }];
    await persistTemplates(updated);
    setSelectedTpl(tplName.trim());
    setSaveNameMode(false);
    setTplName('');
  };

  const deleteTemplate = async (name) => {
    const updated = templates.filter(t => t.name !== name);
    await persistTemplates(updated);
    if (selectedTpl === name) setSelectedTpl('');
  };

  const grandTotal = rows.reduce((s, r) => s + (parseFloat(r.qty) || 0) * (parseFloat(r.unitValue) || 0), 0);

  const inp  = { width: '100%', padding: '8px 11px', border: '1px solid var(--border)', borderRadius: 7, fontSize: 13.5, boxSizing: 'border-box', background: 'white' };
  const inpS = { width: '100%', padding: '5px 7px', border: '1px solid var(--border)', borderRadius: 5, fontSize: 12.5, boxSizing: 'border-box', background: 'white' };
  const lbl  = { fontSize: 12.5, fontWeight: 600, color: 'var(--ink-500)', display: 'block', marginBottom: 6 };
  const fld  = { display: 'grid', gap: 4 };
  const secH = { fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--ink-400)', margin: '20px 0 12px', paddingTop: 18, borderTop: '1px solid var(--border-soft)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 };

  const handlePrint = () => {
    const el = document.getElementById('customs-invoice-preview');
    if (!el) return;
    const w = window.open('', '_blank', 'width=900,height=700');
    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Facture Commerciale — ${campaign.code}</title>
    <style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:'Arial',sans-serif;font-size:11px;color:#000;background:#fff;padding:24px}table{width:100%;border-collapse:collapse}td,th{border:1px solid #000;padding:4px 6px;vertical-align:top}</style>
    </head><body>${el.innerHTML}</body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => { w.print(); w.close(); }, 400);
  };

  const previewContent = (
    <div id="customs-invoice-preview" style={{ fontFamily: 'Arial, sans-serif', fontSize: 11, color: '#000', lineHeight: 1.4 }}>
      <div style={{ textAlign: 'center', marginBottom: 12 }}>
        <div style={{ fontSize: 20, fontWeight: 'bold', letterSpacing: 1, marginBottom: 2 }}>FACTURE COMMERCIALE</div>
        <div style={{ fontSize: 11 }}>COMMERCIAL INVOICE</div>
      </div>
      <table style={{ borderCollapse: 'collapse', marginBottom: 8 }}>
        <tbody><tr>
          <td style={{ border: '1px solid #000', padding: '4px 8px', width: '50%' }}><strong>Date :</strong> {invoiceDate || '—'}</td>
          <td style={{ border: '1px solid #000', padding: '4px 8px', width: '50%' }}><strong>AWB N° :</strong> {awb || '—'}</td>
        </tr></tbody>
      </table>
      <table style={{ borderCollapse: 'collapse', marginBottom: 8 }}>
        <thead><tr>
          <th style={{ border: '1px solid #000', padding: '5px 8px', background: '#f0f0f0', width: '50%', textAlign: 'left' }}>EXPÉDITEUR / SHIPPER</th>
          <th style={{ border: '1px solid #000', padding: '5px 8px', background: '#f0f0f0', width: '50%', textAlign: 'left' }}>DESTINATAIRE / CONSIGNEE</th>
        </tr></thead>
        <tbody><tr>
          <td style={{ border: '1px solid #000', padding: '6px 8px', verticalAlign: 'top' }}>
            <div><strong>{expediteur.name || '—'}</strong></div>
            {expediteur.address && <div>{expediteur.address}</div>}
            {expediteur.tel && <div>Tél : {expediteur.tel}</div>}
          </td>
          <td style={{ border: '1px solid #000', padding: '6px 8px', verticalAlign: 'top' }}>
            <div><strong>{destinataire.name || '—'}</strong></div>
            {destinataire.contact && <div>Contact : {destinataire.contact}</div>}
            {destinataire.address && <div>{destinataire.address}</div>}
            {destinataire.tel && <div>Tél : {destinataire.tel}</div>}
          </td>
        </tr></tbody>
      </table>
      <table style={{ borderCollapse: 'collapse', marginBottom: 4 }}>
        <thead><tr>
          {['Description', 'Code SH', 'Texture', 'Nbre pièces', 'Qté (kg)', 'Val. unit. (CAD)', 'Val. totale (CAD)'].map(h => (
            <th key={h} style={{ border: '1px solid #000', padding: '4px 5px', background: '#f0f0f0', textAlign: 'center', fontSize: 10, fontWeight: 700 }}>{h}</th>
          ))}
        </tr></thead>
        <tbody>
          {rows.map((row, i) => {
            const tot = (parseFloat(row.qty) || 0) * (parseFloat(row.unitValue) || 0);
            return (
              <tr key={i}>
                <td style={{ border: '1px solid #000', padding: '4px 5px' }}>{row.description}</td>
                <td style={{ border: '1px solid #000', padding: '4px 5px', textAlign: 'center' }}>{row.hsCode}</td>
                <td style={{ border: '1px solid #000', padding: '4px 5px', textAlign: 'center' }}>{row.texture}</td>
                <td style={{ border: '1px solid #000', padding: '4px 5px', textAlign: 'center' }}>{row.nbPieces}</td>
                <td style={{ border: '1px solid #000', padding: '4px 5px', textAlign: 'right' }}>{row.qty}</td>
                <td style={{ border: '1px solid #000', padding: '4px 5px', textAlign: 'right' }}>{row.unitValue}</td>
                <td style={{ border: '1px solid #000', padding: '4px 5px', textAlign: 'right', fontWeight: 600 }}>
                  {tot > 0 ? tot.toLocaleString('fr', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot><tr>
          <td colSpan={6} style={{ border: '1px solid #000', padding: '5px 8px', textAlign: 'right', fontWeight: 700, background: '#f8f8f8' }}>TOTAL CAD</td>
          <td style={{ border: '1px solid #000', padding: '5px 8px', textAlign: 'right', fontWeight: 700, background: '#f8f8f8' }}>
            {grandTotal.toLocaleString('fr', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </td>
        </tr></tfoot>
      </table>
      <table style={{ borderCollapse: 'collapse', marginTop: 12 }}>
        <tbody><tr>
          <td style={{ border: '1px solid #000', padding: '36px 8px 8px', width: '50%', verticalAlign: 'bottom', fontWeight: 700 }}>Signature et cachet de l'expéditeur</td>
          <td style={{ border: '1px solid #000', padding: '36px 8px 8px', width: '50%', verticalAlign: 'bottom', fontWeight: 700 }}>Signature et cachet du destinataire</td>
        </tr></tbody>
      </table>
    </div>
  );

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(15,23,42,.45)', display: 'flex', flexDirection: 'column' }} onClick={onClose}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: 'var(--white)', margin: '16px', borderRadius: 16, boxShadow: '0 24px 80px rgba(0,0,0,.25)', overflow: 'hidden' }} onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 22px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--ink-900)', letterSpacing: '-.01em' }}>Facture douanes</div>
            <div style={{ fontSize: 12.5, color: 'var(--ink-400)', marginTop: 1 }}>Cargaison {campaign.code}</div>
          </div>
          {saveMsg && <span style={{ fontSize: 12.5, color: 'var(--ok-600)', fontWeight: 600 }}>{saveMsg}</span>}
          <button
            onClick={saveInvoice}
            disabled={saving || dbLoading}
            style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid var(--ok-300)', background: 'var(--ok-50)', color: 'var(--ok-700)', fontWeight: 700, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, opacity: saving ? .6 : 1 }}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="14" height="14"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
            {saving ? 'Sauvegarde…' : 'Sauvegarder cette facture'}
          </button>
          <button onClick={handlePrint} style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: 'var(--brand-600)', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="14" height="14"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
            Imprimer / PDF
          </button>
          <button className="icon-btn" onClick={onClose}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        {/* Saved invoices strip */}
        {savedInvoices.length > 0 && (
          <div style={{ padding: '8px 22px', borderBottom: '1px solid var(--border)', background: 'var(--bg-soft)', display: 'flex', alignItems: 'center', gap: 8, overflowX: 'auto', flexShrink: 0 }}>
            <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', color: 'var(--ink-400)', whiteSpace: 'nowrap' }}>Factures sauvegardées ({savedInvoices.length})</span>
            {savedInvoices.map(inv => {
              const invTotal = inv.rows.reduce((s, r) => s + (parseFloat(r.qty)||0)*(parseFloat(r.unitValue)||0), 0);
              const d = new Date(inv.createdAt);
              const label = `${d.toLocaleDateString('fr-FR', { day:'2-digit', month:'short' })} · AWB ${inv.awb || '—'} · ${invTotal.toLocaleString('fr', { maximumFractionDigits: 0 })} CAD`;
              return (
                <div key={inv.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 10px', borderRadius: 8, border: '1px solid var(--info-200)', background: 'white', whiteSpace: 'nowrap', flexShrink: 0 }}>
                  <button onClick={() => loadFromInvoice(inv)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, color: 'var(--info-700)', fontWeight: 600, padding: 0 }}>
                    {label}
                  </button>
                  <button onClick={() => deleteInvoice(inv.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--bad-400)', padding: 0, lineHeight: 1, fontSize: 14 }}>×</button>
                </div>
              );
            })}
          </div>
        )}

        {/* Body: 50/50 form + preview */}
        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', overflow: 'hidden' }}>

          {/* Left: form */}
          <div style={{ borderRight: '1px solid var(--border)', overflowY: 'auto', padding: '22px 28px', display: 'flex', flexDirection: 'column' }}>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <div style={fld}>
                <label style={lbl}>Date de la facture</label>
                <input type="date" style={inp} value={invoiceDate} onChange={e => setInvoiceDate(e.target.value)} />
              </div>
              <div style={fld}>
                <label style={lbl}>N° AWB</label>
                <input style={inp} value={awb} onChange={e => setAwb(e.target.value)} placeholder="ex: 124-12345678" />
              </div>
            </div>

            <div style={secH}><span>Expéditeur</span></div>
            <div style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div style={fld}><label style={lbl}>Nom / Société</label><input style={inp} value={expediteur.name} onChange={e => setExpediteur(x => ({ ...x, name: e.target.value }))} /></div>
                <div style={fld}><label style={lbl}>Téléphone</label><input style={inp} value={expediteur.tel} onChange={e => setExpediteur(x => ({ ...x, tel: e.target.value }))} placeholder="+237 6XX XXX XXX" /></div>
              </div>
              <div style={fld}><label style={lbl}>Adresse</label><input style={inp} value={expediteur.address} onChange={e => setExpediteur(x => ({ ...x, address: e.target.value }))} /></div>
            </div>

            <div style={secH}><span>Destinataire</span></div>
            <div style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div style={fld}><label style={lbl}>Nom / Société</label><input style={inp} value={destinataire.name} onChange={e => setDestinataire(x => ({ ...x, name: e.target.value }))} /></div>
                <div style={fld}><label style={lbl}>Contact</label><input style={inp} value={destinataire.contact} onChange={e => setDestinataire(x => ({ ...x, contact: e.target.value }))} /></div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div style={fld}><label style={lbl}>Adresse</label><input style={inp} value={destinataire.address} onChange={e => setDestinataire(x => ({ ...x, address: e.target.value }))} /></div>
                <div style={fld}><label style={lbl}>Téléphone</label><input style={inp} value={destinataire.tel} onChange={e => setDestinataire(x => ({ ...x, tel: e.target.value }))} /></div>
              </div>
            </div>

            {/* Marchandises + template controls */}
            <div style={secH}>
              <span>Marchandises</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                {templates.length > 0 && (
                  <>
                    <select value={selectedTpl} onChange={e => setSelectedTpl(e.target.value)} style={{ padding: '4px 8px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12, background: 'white', maxWidth: 150 }}>
                      <option value="">— Modèle —</option>
                      {templates.map(t => <option key={t.name} value={t.name}>{t.name}</option>)}
                    </select>
                    <button onClick={loadTemplate} disabled={!selectedTpl} style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid var(--info-300)', background: 'var(--info-50)', color: 'var(--info-700)', fontWeight: 600, fontSize: 11.5, cursor: selectedTpl ? 'pointer' : 'default', opacity: selectedTpl ? 1 : .5 }}>Charger</button>
                  </>
                )}
                {!saveNameMode ? (
                  <button onClick={() => { setSaveNameMode(true); setTplName(''); }} style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid var(--ok-300)', background: 'var(--ok-50)', color: 'var(--ok-700)', fontWeight: 600, fontSize: 11.5, cursor: 'pointer' }}>
                    Sauvegarder modèle
                  </button>
                ) : (
                  <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                    <input autoFocus style={{ padding: '4px 8px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12, width: 130 }} value={tplName} onChange={e => setTplName(e.target.value)} placeholder="Nom du modèle" onKeyDown={e => { if (e.key === 'Enter') saveTemplate(); if (e.key === 'Escape') setSaveNameMode(false); }} />
                    <button onClick={saveTemplate} style={{ padding: '4px 9px', borderRadius: 6, border: 'none', background: 'var(--ok-600)', color: '#fff', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>✓</button>
                    <button onClick={() => setSaveNameMode(false)} style={{ padding: '4px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'white', fontSize: 12, cursor: 'pointer' }}>✕</button>
                  </div>
                )}
              </div>
            </div>

            {templates.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 12, marginTop: -6 }}>
                {templates.map(t => (
                  <span key={t.name} onClick={() => setSelectedTpl(t.name === selectedTpl ? '' : t.name)} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 9px', borderRadius: 20, background: selectedTpl === t.name ? 'var(--info-100)' : 'var(--bg-soft)', border: `1px solid ${selectedTpl === t.name ? 'var(--info-300)' : 'var(--border)'}`, fontSize: 12, color: selectedTpl === t.name ? 'var(--info-700)' : 'var(--ink-600)', cursor: 'pointer' }}>
                    {t.name}
                    <button onClick={e => { e.stopPropagation(); deleteTemplate(t.name); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--bad-400)', padding: 0, lineHeight: 1, fontSize: 14 }}>×</button>
                  </span>
                ))}
              </div>
            )}

            {/* Goods inline table */}
            <div style={{ overflowX: 'auto', marginBottom: 10 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ background: 'var(--bg-soft)' }}>
                    {['Description', 'Code SH', 'Texture', 'Pcs', 'Qté kg', 'Val/kg CAD', 'Total', ''].map((h, i) => (
                      <th key={i} style={{ padding: '7px 8px', border: '1px solid var(--border)', fontWeight: 700, fontSize: 11.5, color: 'var(--ink-500)', textAlign: i >= 4 ? 'right' : 'left', whiteSpace: 'nowrap' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => {
                    const rowTotal = (parseFloat(row.qty) || 0) * (parseFloat(row.unitValue) || 0);
                    return (
                      <tr key={i} style={{ background: i % 2 === 0 ? 'white' : 'var(--bg-soft)' }}>
                        <td style={{ border: '1px solid var(--border)', padding: 4 }}><input style={inpS} value={row.description} onChange={e => updateRow(i, 'description', e.target.value)} placeholder="ex: Vêtements" /></td>
                        <td style={{ border: '1px solid var(--border)', padding: 4, width: 86 }}><input style={inpS} value={row.hsCode} onChange={e => updateRow(i, 'hsCode', e.target.value)} placeholder="6309.00" /></td>
                        <td style={{ border: '1px solid var(--border)', padding: 4, width: 76 }}><input style={inpS} value={row.texture} onChange={e => updateRow(i, 'texture', e.target.value)} placeholder="Coton" /></td>
                        <td style={{ border: '1px solid var(--border)', padding: 4, width: 58 }}><input style={{ ...inpS, textAlign: 'right' }} type="number" min="0" value={row.nbPieces} onChange={e => updateRow(i, 'nbPieces', e.target.value)} /></td>
                        <td style={{ border: '1px solid var(--border)', padding: 4, width: 74 }}><input style={{ ...inpS, textAlign: 'right' }} type="number" min="0" step="0.1" value={row.qty} onChange={e => updateRow(i, 'qty', e.target.value)} /></td>
                        <td style={{ border: '1px solid var(--border)', padding: 4, width: 84 }}><input style={{ ...inpS, textAlign: 'right' }} type="number" min="0" step="0.01" value={row.unitValue} onChange={e => updateRow(i, 'unitValue', e.target.value)} /></td>
                        <td style={{ border: '1px solid var(--border)', padding: '4px 8px', width: 84, textAlign: 'right', fontWeight: 600, color: rowTotal > 0 ? 'var(--ok-700)' : 'var(--ink-300)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                          {rowTotal > 0 ? rowTotal.toLocaleString('fr', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—'}
                        </td>
                        <td style={{ border: '1px solid var(--border)', padding: 4, width: 30, textAlign: 'center' }}>
                          {rows.length > 1 && <button onClick={() => removeRow(i)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--bad-400)', fontSize: 17, lineHeight: 1, padding: 0, width: 22 }}>×</button>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <button onClick={addRow} style={{ padding: '7px 14px', borderRadius: 7, border: '1px dashed var(--brand-300)', background: 'var(--brand-50)', color: 'var(--brand-700)', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>
                + Ajouter une ligne
              </button>
              <div style={{ padding: '8px 16px', background: 'var(--bg-soft)', borderRadius: 8, display: 'flex', gap: 10, alignItems: 'center' }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-600)' }}>TOTAL</span>
                <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--ok-700)', fontVariantNumeric: 'tabular-nums' }}>
                  {grandTotal.toLocaleString('fr', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} CAD
                </span>
              </div>
            </div>
          </div>

          {/* Right: preview */}
          <div style={{ overflowY: 'auto', padding: '24px 32px', background: '#f0ede8' }}>
            <div style={{ background: 'white', boxShadow: '0 2px 16px rgba(0,0,0,.12)', borderRadius: 4, padding: '32px 36px', maxWidth: 740, margin: '0 auto' }}>
              {previewContent}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Confirmation modal for non-transit steps ── */
function ConfirmAdvanceModal({ campaign, targetStep, unpaidCount, advancing, onClose, onConfirm }) {
  const t = useAdminT();
  const isClosure = targetStep.id === 'ok';
  const effect = STEP_EFFECTS[targetStep.id];

  return (
    <Modal
      title={/* TODO: i18n */ isClosure ? 'Clôturer la cargaison' : 'Confirmer le changement de statut'}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn--ghost" onClick={onClose} disabled={advancing}>{t.common.cancel}</button>
          <button
            className={isClosure ? 'btn btn--danger' : 'btn btn--primary'}
            onClick={onConfirm}
            disabled={advancing}
          >
            {/* TODO: i18n — "Confirmer la clôture" / "Confirmer →" have no translation keys */}
            {advancing ? t.common.saving : isClosure ? 'Confirmer la clôture' : `Confirmer → ${targetStep.label}`}
          </button>
        </>
      }
    >
      <div style={{ padding: '4px 0 8px', display: 'grid', gap: 14 }}>
        <p style={{ fontSize: 14, color: 'var(--ink-700)', margin: 0 }}>
          {/* TODO: i18n — status change description text has no translation key */}
          Vous êtes sur le point de faire passer la cargaison{' '}
          <strong>{campaign.code}</strong> au statut{' '}
          <strong style={{ color: targetStep.color }}>{targetStep.label}</strong>.
        </p>

        {effect && (
          <div style={{
            background: isClosure ? 'var(--warn-50)' : 'var(--info-50)',
            border: `1px solid ${isClosure ? 'var(--warn-200)' : 'var(--info-200)'}`,
            borderRadius: 8, padding: '10px 14px',
            fontSize: 13, color: isClosure ? 'var(--warn-700)' : 'var(--info-700)',
          }}>
            {effect}
          </div>
        )}

        {isClosure && unpaidCount > 0 && (
          <div style={{ background: 'var(--bad-50)', border: '1px solid var(--bad-200)', borderRadius: 8, padding: '10px 14px' }}>
            <div style={{ fontWeight: 700, color: 'var(--bad-700)', marginBottom: 4 }}>
              {/* TODO: i18n — "colis non payé" has no translation key */}
              ⚠️ {unpaidCount} colis non payé{unpaidCount > 1 ? 's' : ''}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--bad-600)' }}>
              {/* TODO: i18n */}
              Ces colis resteront en attente de paiement après la clôture.
            </div>
          </div>
        )}

        {isClosure && unpaidCount === 0 && (
          <div style={{ background: 'var(--ok-50)', border: '1px solid var(--ok-200)', borderRadius: 8, padding: '10px 14px' }}>
            {/* TODO: i18n — "Tous les colis sont réglés" has no translation key */}
            <div style={{ fontWeight: 700, color: 'var(--ok-700)' }}>✓ Tous les colis sont réglés</div>
          </div>
        )}
      </div>
    </Modal>
  );
}

/* ── Departure note modal (transit steps) ── */
function DepartureNoteModal({ targetStep, advancing, onClose, onConfirm, missingWeightCount = 0 }) {
  const t = useAdminT();
  const [note, setNote] = useState('');
  return (
    <Modal
      width={420}
      onClose={onClose}
      title={/* TODO: i18n */ 'Confirmer le départ'}
      sub={targetStep.label}
      footer={
        <>
          <button className="btn btn--ghost" onClick={onClose} disabled={advancing}>{t.common.cancel}</button>
          <button className="btn btn--brand" onClick={() => onConfirm(note)} disabled={advancing}>
            {/* TODO: i18n — "Confirmer le départ" has no translation key */}
            {advancing ? t.common.saving : 'Confirmer le départ'}
          </button>
        </>
      }
    >
      <div style={{ display: 'grid', gap: 14 }}>
        {missingWeightCount > 0 && targetStep.id === 'exp' && (
          <div style={{ padding: '10px 14px', background: 'var(--bad-50)', border: '1px solid var(--bad-200)', borderRadius: 8, fontSize: 13, color: 'var(--bad-700)', display: 'flex', alignItems: 'flex-start', gap: 8 }}>
            <span>⚠️</span>
            <span><strong>{missingWeightCount} colis</strong> n&apos;ont pas de poids confirmé. Les prix ne peuvent pas être calculés automatiquement.</span>
          </div>
        )}
        <p style={{ margin: 0, fontSize: 13.5, color: 'var(--ink-700)' }}>
          {/* TODO: i18n — departure confirmation message has no translation key */}
          Tous les colis reçus seront automatiquement passés en transit.
        </p>
        <div>
          <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-600)', display: 'block', marginBottom: 6 }}>
            {t.common.note} <span style={{ fontWeight: 400, color: 'var(--ink-400)' }}>({t.common.optional} · ex: DLA → BRU)</span>
          </label>
          <input
            className="input"
            value={note}
            onChange={e => setNote(e.target.value)}
            placeholder="DLA → BRU"
            autoFocus
          />
        </div>
      </div>
    </Modal>
  );
}

// CSV columns: Téléphone*,Nom client,Description,Poids(kg),Prix(XAF),Notes
const CSV_TEMPLATE_HEADER = 'Téléphone,Nom client,Description,Poids(kg),Prix(XAF),Notes';
const CSV_EXAMPLE = `${CSV_TEMPLATE_HEADER}
+237690000001,Jean Dupont,Carton vêtements,5,25000,Fragile
+237690000002,Marie Doe,Électronique,2,,`;

function parseCsvRows(text) {
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter(l => l.trim());
  if (lines.length < 2) return [];
  return lines.slice(1).map(line => {
    const [clientPhone = '', clientName = '', description = '', weightKg = '', priceXaf = '', notes = ''] =
      line.split(',').map(c => c.trim().replace(/^"|"$/g, ''));
    return {
      clientPhone, clientName: clientName || undefined,
      description: description || undefined,
      weightKg: weightKg ? Number(weightKg) : undefined,
      priceXaf: priceXaf ? Number(priceXaf) : undefined,
      notes: notes || undefined,
    };
  }).filter(r => r.clientPhone);
}

function CsvImportModal({ campaignId, onClose, onDone }) {
  const [step,   setStep]   = useState('upload'); // 'upload' | 'preview' | 'result'
  const [rows,   setRows]   = useState([]);
  const [busy,   setBusy]   = useState(false);
  const [result, setResult] = useState(null);
  const [err,    setErr]    = useState('');

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const parsed = parseCsvRows(ev.target.result);
      if (parsed.length === 0) { setErr("Fichier vide ou format invalide. Vérifiez l'en-tête."); return; }
      setRows(parsed); setErr(''); setStep('preview');
    };
    reader.readAsText(file, 'UTF-8');
  };

  const submit = async () => {
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/parcels/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ campaignId, rows }),
      });
      const json = await r.json();
      if (!r.ok) throw new Error(json.error || 'Erreur');
      setResult(json); setStep('result');
    } catch (e) { setErr(e.message || 'Erreur réseau'); }
    setBusy(false);
  };

  const downloadTemplate = () => {
    const blob = new Blob([CSV_EXAMPLE], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'modele-import-colis.csv';
    a.click(); URL.revokeObjectURL(url);
  };

  const footer = (
    <>
      {step === 'upload' && <button className="btn btn--ghost" onClick={onClose}>Annuler</button>}
      {step === 'preview' && (
        <>
          <button className="btn btn--ghost" onClick={() => setStep('upload')} disabled={busy}>Retour</button>
          <button className="btn btn--brand" onClick={submit} disabled={busy}>
            {busy ? 'Import en cours…' : `Importer ${rows.length} colis`}
          </button>
        </>
      )}
      {step === 'result' && <button className="btn btn--brand" onClick={onDone}>Fermer</button>}
    </>
  );

  return (
    <Modal title="Importer des colis (CSV)" onClose={onClose} footer={footer}>
      {step === 'upload' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div style={{ padding: '12px 14px', background: 'var(--info-50)', border: '1px solid var(--info-100)', borderRadius: 8, fontSize: 12.5, color: 'var(--info-700)' }}>
            <strong>Format attendu :</strong> fichier CSV avec les colonnes dans cet ordre :<br />
            <code style={{ fontSize: 11, background: 'var(--bg-soft)', padding: '2px 6px', borderRadius: 4, display: 'block', marginTop: 6, wordBreak: 'break-all' }}>
              {CSV_TEMPLATE_HEADER}
            </code>
            <div style={{ marginTop: 8 }}>
              <button className="btn btn--ghost btn--sm" onClick={downloadTemplate}>📥 Télécharger le modèle</button>
            </div>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-600)', display: 'block', marginBottom: 6 }}>
              Fichier CSV <span style={{ color: 'var(--bad-500)' }}>*</span>
            </label>
            <input type="file" accept=".csv,text/csv" onChange={handleFile} style={{ fontSize: 13 }} />
          </div>
          {err && <div style={{ padding: '8px 12px', background: 'var(--bad-50)', borderRadius: 6, fontSize: 12.5, color: 'var(--bad-700)' }}>{err}</div>}
        </div>
      )}

      {step === 'preview' && (
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ fontSize: 13, color: 'var(--ink-600)' }}>{rows.length} colis à importer. Vérifiez avant de confirmer.</div>
          <div style={{ maxHeight: 300, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
            <table className="tbl" style={{ borderRadius: 0 }}>
              <thead>
                <tr>
                  <th>#</th><th>Téléphone</th><th>Nom</th><th>Description</th><th>Poids</th><th>Prix</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td style={{ color: 'var(--ink-400)', fontSize: 11 }}>{i + 1}</td>
                    <td style={{ fontFamily: 'var(--ff-mono)', fontSize: 12 }}>{r.clientPhone}</td>
                    <td>{r.clientName || <span style={{ color: 'var(--ink-300)' }}>—</span>}</td>
                    <td>{r.description || <span style={{ color: 'var(--ink-300)' }}>—</span>}</td>
                    <td>{r.weightKg != null ? r.weightKg + ' kg' : '—'}</td>
                    <td>{r.priceXaf != null ? r.priceXaf.toLocaleString('fr') : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {err && <div style={{ padding: '8px 12px', background: 'var(--bad-50)', borderRadius: 6, fontSize: 12.5, color: 'var(--bad-700)' }}>{err}</div>}
        </div>
      )}

      {step === 'result' && result && (
        <div style={{ textAlign: 'center', padding: '8px 0 16px' }}>
          <div style={{ fontSize: 36, marginBottom: 10 }}>{result.errors?.length === 0 ? '✅' : '⚠️'}</div>
          <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6, color: 'var(--ok-700)' }}>
            {result.created} colis importé{result.created > 1 ? 's' : ''}
          </div>
          {result.errors?.length > 0 && (
            <div style={{ marginTop: 10, textAlign: 'left', maxHeight: 160, overflowY: 'auto' }}>
              {result.errors.map((e, i) => (
                <div key={i} style={{ fontSize: 12.5, color: 'var(--bad-700)', padding: '4px 0', borderBottom: '1px solid var(--border-soft)' }}>
                  Ligne {e.row} : {e.error}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
