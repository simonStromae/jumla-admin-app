import { useState, useEffect, useRef } from 'react';
import I from '../components/Icons.jsx';
import { Bi, Avatar, Modal, Progress, Skel, useCan, PageLoading } from '../components/Shell.jsx';
import { useAdminT } from '../lib/useAdminT.js';
import { useCurrency } from '../lib/useCurrency.js';

// TODO: i18n — module-level constants cannot use hooks; labels translated inline in components via t.payments.methods / t.paymentStatus
const METHOD_LABELS = {
  interac:     'Virement Interac',   // → t.payments.methods.interac
  cash:        'Espèces',            // → t.payments.methods.cash
  mobilemoney: 'Mobile Money',       // TODO: i18n — no translation key
  cheque:      'Chèque',             // TODO: i18n — no translation key
  virement:    'Virement bancaire',  // → t.payments.methods.virement
};

// TODO: i18n — no translation keys for type labels
const TYPE_LABELS = {
  payment: 'Paiement',
  credit:  'Crédit accordé',
};

const BUREAUX_DEFAULT = ['Douala', 'Montréal', 'Chine', 'Nigeria'];

// Interac is Canada-only — exclude it when the bureau is clearly not in Canada
const isCanadianBureau = (b) => !b || /montr[eé]al|mtl|canada|qu[eé]bec|toronto|ottawa|vancouver|calgary|edmonton/i.test(b);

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

const PAY_STATUS = {
  completed:    { label: 'Payé',              cls: 'ok'      },
  paid:         { label: 'Payé',              cls: 'ok'      },
  pending:      { label: 'En cours',          cls: 'warn'    },
  partial:      { label: 'Partiel',           cls: 'warn'    },
  unpaid:       { label: 'En cours',          cls: 'warn'    },
  failed:       { label: 'Échoué',            cls: 'bad'     },
  refunded:     { label: 'Remboursé',         cls: 'neutral' },
  cancelled:    { label: 'Annulé',            cls: 'neutral' },
  written_off:  { label: 'Soldé (clôture)',   cls: 'neutral' },
};

/* ─── Record Payment Modal ───────────────────────────────── */

function RecordPaymentModal({ preselectedClient, preselectedPaymentId, onClose, onSave }) {
  const t = useAdminT();
  const { currency, fmt } = useCurrency();
  const bureaux = useBureaux();
  const [form, setForm]             = useState({ type: 'payment', amount: '', method: 'interac', reference: '', note: '', collectedAt: '' });
  const [clientQuery, setClientQuery] = useState(preselectedClient?.name || '');
  const [clients, setClients]       = useState([]);
  const [selectedClient, setSelectedClient] = useState(preselectedClient || null);
  const [balance, setBalance]       = useState(null);
  const [allocations, setAllocations] = useState({});  // paymentId → amount string
  const [saving, setSaving]         = useState(false);
  const [err, setErr]               = useState('');
  const searchRef = useRef(null);

  const upd = (k, v) => setForm(f => {
    const next = { ...f, [k]: v };
    // Interac not available outside Canada — auto-switch to cash
    if (k === 'collectedAt' && !isCanadianBureau(v) && next.method === 'interac') {
      next.method = 'cash';
    }
    return next;
  });

  // Client autocomplete
  useEffect(() => {
    if (!clientQuery || clientQuery.length < 2 || selectedClient) { setClients([]); return; }
    const timer = setTimeout(() => {
      fetch(`/api/clients?search=${encodeURIComponent(clientQuery)}&limit=8`)
        .then(r => r.json()).then(d => setClients(Array.isArray(d) ? d : []));
    }, 250);
    return () => clearTimeout(timer);
  }, [clientQuery, selectedClient]);

  // Load balance when client selected
  useEffect(() => {
    if (!selectedClient) { setBalance(null); return; }
    fetch(`/api/clients/${selectedClient.id}/balance`)
      .then(r => r.ok ? r.json() : Promise.reject(r.status))
      .then(d => {
        setBalance(d);
        if (preselectedPaymentId) {
          const inv = d.unpaidInvoices?.find(i => i.id === preselectedPaymentId);
          if (inv) {
            setAllocations({ [preselectedPaymentId]: String(inv.remaining) });
            setForm(f => ({ ...f, amount: String(inv.remaining) }));
          }
        }
      })
      .catch(() => setBalance({ totalDue: 0, creditBalance: 0, unpaidInvoices: [], allInvoices: [] }));
  }, [selectedClient, preselectedPaymentId]);

  const totalAmount    = Number(form.amount) || 0;
  const totalAllocated = Object.values(allocations).reduce((s, a) => s + (Number(a) || 0), 0);
  const credit         = totalAmount - totalAllocated;

  const autoAllocate = () => {
    if (!balance?.unpaidInvoices?.length || !totalAmount) return;
    let left = totalAmount;
    const allocs = {};
    for (const inv of balance.unpaidInvoices) {
      if (left <= 0) break;
      const amt = Math.min(left, inv.remaining);
      allocs[inv.id] = String(amt);
      left -= amt;
    }
    setAllocations(allocs);
  };

  const clearClient = () => { setSelectedClient(null); setClientQuery(''); setBalance(null); setAllocations({}); };

  const handleSave = async () => {
    if (!selectedClient)   { setErr('Sélectionnez un client'); return; }
    if (!totalAmount)      { setErr('Montant requis'); return; }
    if (!form.collectedAt) { setErr('Sélectionnez le bureau de collecte'); return; }
    if (credit < 0)        { setErr('Le montant alloué dépasse le montant reçu'); return; }
    setSaving(true); setErr('');
    const allocs = Object.entries(allocations)
      .filter(([, a]) => Number(a) > 0)
      .map(([paymentId, amount]) => ({ paymentId, amount: Number(amount) }));
    try {
      const res = await fetch('/api/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId:    selectedClient.id,
          amount:      totalAmount,
          type:        form.type,
          method:      form.method,
          reference:   form.reference || null,
          note:        form.note || null,
          collectedAt: form.collectedAt,
          allocations: allocs,
        }),
      });
      let json = {};
      try { json = await res.json(); } catch { /* non-JSON body */ }
      if (res.ok && json.ok) {
        onSave(json.transactionId);
      } else {
        setErr(json.error || /* TODO: i18n — no translation key */ `Erreur ${res.status} — vérifiez que /api/db-migrate a été lancé.`);
        setSaving(false);
      }
    } catch {
      setErr(t.common.networkError);
      setSaving(false);
    }
  };

  const unpaid = balance?.unpaidInvoices ?? [];

  return (
    <Modal width={740} onClose={onClose}
      title={/* TODO: i18n — no translation key */ "Enregistrer un paiement reçu"}
      sub={/* TODO: i18n — no translation key */ "Associez le règlement aux factures impayées du client"}
      footer={
        <>
          <button className="btn btn--ghost" onClick={onClose}>{t.common.cancel}</button>
          <div style={{ flex: 1 }} />
          {err && <span style={{ fontSize: 12, color: 'var(--bad-600)' }}>{err}</span>}
          {totalAmount > 0 && totalAllocated === 0 && (
            <span style={{ fontSize: 11.5, color: 'var(--warn-600)' }}>{/* TODO: i18n — no translation key */}⚠️ Aucune facture allouée → crédit client</span>
          )}
          <button className="btn btn--brand" onClick={handleSave} disabled={saving || !selectedClient || !totalAmount}>
            <I.Check />{saving ? t.common.saving : t.common.save}
          </button>
        </>
      }>

      <div style={{ display: 'grid', gridTemplateColumns: '290px 1fr', gap: 20 }}>
        {/* ── Left: Payment info ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--ink-400)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 12 }}>
            {/* TODO: i18n — no translation key */}Informations du paiement
          </div>

          {/* Client */}
          <div className="field">
            <label className="label">{t.payments.table.client} <span style={{ color: 'var(--bad-500)' }}>*</span></label>
            {selectedClient ? (
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '8px 12px', border: '1px solid var(--brand-200)', borderRadius: 8,
                background: 'var(--brand-50)',
              }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{selectedClient.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--ink-500)' }}>{selectedClient.phone || selectedClient.email}</div>
                </div>
                <button style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ink-400)', fontSize: 17, lineHeight: 1 }} onClick={clearClient}>✕</button>
              </div>
            ) : (
              <div style={{ position: 'relative' }}>
                <input ref={searchRef} className="input" value={clientQuery}
                  onChange={e => setClientQuery(e.target.value)}
                  placeholder={'Rechercher un client, colis…'} />
                {clients.length > 0 && (
                  <div style={{
                    position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 200,
                    background: 'white', border: '1px solid var(--border)', borderRadius: 8,
                    boxShadow: 'var(--sh-lg)', marginTop: 4, overflow: 'hidden',
                  }}>
                    {clients.map(c => (
                      <div key={c.id} style={{ padding: '9px 12px', cursor: 'pointer', fontSize: 13 }}
                        onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-soft)'}
                        onMouseLeave={e => e.currentTarget.style.background = 'white'}
                        onClick={() => { setSelectedClient(c); setClientQuery(c.name); setClients([]); }}>
                        <div style={{ fontWeight: 600 }}>{c.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--ink-400)' }}>{c.phone || c.email}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Balance mini-card */}
          {balance && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 14, padding: '10px 12px', background: 'var(--bg-soft)', borderRadius: 8, fontSize: 12 }}>
              <div>
                <div style={{ fontSize: 10, color: 'var(--ink-400)', fontWeight: 700, textTransform: 'uppercase', marginBottom: 2 }}>{/* TODO: i18n — no translation key */}Total dû</div>
                <div style={{ fontWeight: 800, fontSize: 15, color: balance.totalDue > 0 ? 'var(--bad-600)' : 'var(--ok-600)', fontFamily: 'var(--font-mono)' }}>
                  {fmt(balance.totalDue, 'CAD')}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 10, color: 'var(--ink-400)', fontWeight: 700, textTransform: 'uppercase', marginBottom: 2 }}>{/* TODO: i18n — no translation key */}Crédit disponible</div>
                <div style={{ fontWeight: 800, fontSize: 15, color: balance.creditBalance > 0 ? 'var(--brand-600)' : 'var(--ink-400)', fontFamily: 'var(--font-mono)' }}>
                  {fmt(balance.creditBalance, 'CAD')}
                </div>
              </div>
            </div>
          )}

          {/* Type */}
          <div className="field">
            <label className="label">{/* TODO: i18n — no translation key */}Type de mouvement</label>
            <select className="select" value={form.type} onChange={e => upd('type', e.target.value)}>
              <option value="payment">{/* TODO: i18n — no translation key */}Paiement reçu du client</option>
              <option value="credit">{/* TODO: i18n — no translation key */}Crédit accordé (geste commercial)</option>
            </select>
          </div>

          {/* Amount */}
          <div className="field">
            <label className="label">{t.payments.table.amount} <span style={{ color: 'var(--bad-500)' }}>*</span></label>
            <div style={{ position: 'relative' }}>
              <input className="input mono" type="number" min="0" value={form.amount}
                onChange={e => upd('amount', e.target.value)} placeholder="0" style={{ paddingRight: 48 }} />
              <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 12, color: 'var(--ink-400)', pointerEvents: 'none' }}>{currency}</span>
            </div>
          </div>

          {/* Method */}
          <div className="field">
            <label className="label">{t.payments.table.method}</label>
            <select className="select" value={form.method} onChange={e => upd('method', e.target.value)}>
              {isCanadianBureau(form.collectedAt) && <option value="interac">{t.payments.methods.interac}</option>}
              <option value="cash">{t.payments.methods.cash}</option>
              <option value="mobilemoney">Mobile Money</option>
              <option value="cheque">Chèque</option>
              <option value="virement">{t.payments.methods.transfer}</option>
            </select>
          </div>

          {/* Reference */}
          <div className="field">
            <label className="label">{t.payments.table.reference} <span className="opt">{t.common.optional}</span></label>
            <input className="input mono" value={form.reference} onChange={e => upd('reference', e.target.value)} placeholder="ex: XK7F2A" />
          </div>

          {/* Perçu à (bureau) */}
          <div className="field">
            <label className="label">Perçu à <span style={{ color: 'var(--bad-500)' }}>*</span></label>
            <select className="select" value={form.collectedAt} onChange={e => upd('collectedAt', e.target.value)}>
              <option value="">— Sélectionner un bureau —</option>
              {bureaux.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>

          {/* Note */}
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label">{t.common.note} <span className="opt">{t.common.optional}</span></label>
            <input className="input" value={form.note} onChange={e => upd('note', e.target.value)} placeholder="Contentieux, accord, …" />
          </div>
        </div>

        {/* ── Right: Invoice allocation ── */}
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--ink-400)', textTransform: 'uppercase', letterSpacing: '.06em' }}>
              {/* TODO: i18n — no translation key */}Affecter aux factures impayées
            </div>
            {unpaid.length > 0 && totalAmount > 0 && (
              <button className="btn btn--soft btn--xs" onClick={autoAllocate} style={{ fontSize: 11.5 }}>
                {/* TODO: i18n — no translation key */}✨ Auto-répartir
              </button>
            )}
          </div>

          {!selectedClient ? (
            <div style={{
              flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'var(--bg-soft)', borderRadius: 10, border: '2px dashed var(--border)',
              color: 'var(--ink-400)', fontSize: 13, minHeight: 180,
            }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 28, marginBottom: 8 }}>👤</div>
                {/* TODO: i18n — no translation key */}Sélectionnez un client pour voir ses factures
              </div>
            </div>
          ) : !balance ? (
            <PageLoading />
          ) : unpaid.length === 0 ? (
            <div style={{
              flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 8,
              background: 'var(--ok-50)', borderRadius: 10, border: '1px solid var(--ok-100)', minHeight: 120,
            }}>
              <div style={{ fontSize: 26 }}>✅</div>
              <div style={{ color: 'var(--ok-700)', fontWeight: 600, fontSize: 13 }}>{/* TODO: i18n — no translation key */}Toutes les factures sont réglées</div>
              <div style={{ color: 'var(--ok-600)', fontSize: 12 }}>{/* TODO: i18n — no translation key */}Ce montant sera crédité au compte client</div>
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7, flex: 1, maxHeight: 300, overflowY: 'auto', paddingRight: 4 }}>
                {unpaid.map(inv => {
                  const alloc   = Number(allocations[inv.id] || 0);
                  const checked = alloc > 0;
                  const isSupp  = inv.isSupplement;
                  return (
                    <div key={inv.id} style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      padding: '10px 12px', borderRadius: 8,
                      border: `1px solid ${checked ? (isSupp ? 'var(--info-600)' : 'var(--brand-300)') : (isSupp ? 'var(--info-100)' : 'var(--border)')}`,
                      background: checked ? (isSupp ? 'var(--info-50)' : 'var(--brand-50)') : (isSupp ? 'var(--info-50)' : 'white'),
                      transition: 'all .12s',
                    }}>
                      <input type="checkbox" checked={checked}
                        style={{ width: 15, height: 15, cursor: 'pointer', accentColor: isSupp ? 'var(--info-600)' : 'var(--brand-600)', flexShrink: 0 }}
                        onChange={e => {
                          if (e.target.checked) setAllocations(a => ({ ...a, [inv.id]: String(inv.remaining) }));
                          else setAllocations(a => { const n = { ...a }; delete n[inv.id]; return n; });
                        }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 13, color: 'var(--ink-900)' }}>
                            {inv.trackingCode}
                          </span>
                          {isSupp && (
                            <span style={{ fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 4, background: 'var(--info-100)', color: 'var(--info-700)', textTransform: 'uppercase', letterSpacing: '.04em' }}>
                              {/* TODO: i18n — no translation key */}Supplément
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--ink-500)', marginTop: 1 }}>
                          {/* TODO: i18n — mixed dynamic/static content, no translation keys for "Cargaison", "supplément dû", "solde dû" */}
                          Cargaison <strong>{inv.campaignCode}</strong> · {isSupp ? 'supplément dû' : 'solde dû'} : <strong style={{ color: isSupp ? 'var(--info-700)' : 'var(--bad-600)' }}>{fmt(inv.remaining, 'CAD')}</strong>
                        </div>
                      </div>
                      {checked && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                          <input type="number" min="0" max={inv.remaining}
                            value={allocations[inv.id] || ''}
                            onChange={e => setAllocations(a => ({ ...a, [inv.id]: e.target.value }))}
                            style={{ width: 88, padding: '4px 8px', border: `1px solid ${isSupp ? 'var(--info-600)' : 'var(--brand-300)'}`, borderRadius: 6, fontFamily: 'var(--font-mono)', fontSize: 13, textAlign: 'right' }} />
                          <span style={{ fontSize: 11, color: 'var(--ink-400)' }}>{currency}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Running totals bar */}
              {totalAmount > 0 && (
                <div style={{ marginTop: 12, background: 'var(--bg-soft)', borderRadius: 8, padding: '12px 14px', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                  {/* TODO: i18n — no translation keys for 'Reçu', 'Alloué', 'Crédit client', 'Dépassement' */}
                  {[
                    { label: 'Reçu',     val: totalAmount,    color: 'var(--ink-800)' },
                    { label: 'Alloué',   val: totalAllocated, color: 'var(--ok-700)' },
                    { label: credit >= 0 ? 'Crédit client' : 'Dépassement', val: Math.abs(credit), color: credit > 0 ? 'var(--brand-600)' : credit < 0 ? 'var(--bad-600)' : 'var(--ink-400)' },
                  ].map(k => (
                    <div key={k.label}>
                      <div style={{ fontSize: 10, color: 'var(--ink-400)', fontWeight: 700, textTransform: 'uppercase', marginBottom: 3 }}>{k.label}</div>
                      <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 15, color: k.color }}>
                        {fmt(k.val, 'CAD')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {credit > 0 && totalAmount > 0 && (
                <div style={{ marginTop: 8, fontSize: 12, color: 'var(--brand-700)', background: 'var(--brand-50)', padding: '8px 12px', borderRadius: 7, border: '1px solid var(--brand-100)' }}>
                  {/* TODO: i18n — no translation key */}
                  💳 {fmt(credit, 'CAD')} non alloués seront crédités sur le compte de {selectedClient?.name?.split(' ')[0]}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}

/* ─── Regularize legacy payments modal ──────────────────── */

function RegularizeModal({ legacyRows, bureaux, onClose, onSave }) {
  const { fmt } = useCurrency();
  const [selected, setSelected]   = useState(new Set(legacyRows.map(r => r.id)));
  const [bureau, setBureau]       = useState('');
  const [agentId, setAgentId]     = useState('');
  const [method, setMethod]       = useState('interac');
  const [agents, setAgents]       = useState([]);
  const [saving, setSaving]       = useState(false);
  const [err, setErr]             = useState('');
  const [results, setResults]     = useState(null);

  useEffect(() => {
    fetch('/api/users').then(r => r.json()).then(d => {
      setAgents(Array.isArray(d) ? d : []);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!isCanadianBureau(bureau) && method === 'interac') setMethod('cash');
  }, [bureau]);

  const toggleAll = () => {
    if (selected.size === legacyRows.length) setSelected(new Set());
    else setSelected(new Set(legacyRows.map(r => r.id)));
  };
  const toggle = (id) => setSelected(prev => {
    const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next;
  });

  const selectedRows  = legacyRows.filter(r => selected.has(r.id));
  const totalSelected = selectedRows.reduce((s, r) => s + r.amount, 0);

  const submit = async () => {
    if (!selected.size) { setErr('Sélectionnez au moins un paiement.'); return; }
    if (!bureau)        { setErr('Sélectionnez le bureau de collecte.'); return; }
    setSaving(true); setErr('');

    // Group selected rows by clientId → one transaction per client
    const byClient = {};
    for (const row of selectedRows) {
      if (!byClient[row.clientId]) byClient[row.clientId] = [];
      byClient[row.clientId].push(row);
    }

    const out = [];
    for (const [clientId, clientRows] of Object.entries(byClient)) {
      const amount      = clientRows.reduce((s, r) => s + r.amount, 0);
      const allocations = clientRows.map(r => ({
        paymentId: r.allocations?.[0]?.paymentId ?? r.id,
        amount:    r.amount,
      }));
      try {
        const res  = await fetch('/api/transactions', {
          method:  'POST',
          headers: { 'Content-Type': 'application/json' },
          body:    JSON.stringify({
            clientId, amount, method, collectedAt: bureau,
            ...(agentId && { recordedById: agentId }),
            allocations,
          }),
        });
        const json = await res.json().catch(() => ({}));
        out.push({ clientId, name: clientRows[0].clientName, ok: res.ok, count: clientRows.length, error: json.error });
      } catch {
        out.push({ clientId, name: clientRows[0].clientName, ok: false, count: clientRows.length, error: 'Erreur réseau' });
      }
    }

    setSaving(false);
    setResults(out);
    if (out.every(r => r.ok)) onSave();
  };

  const inp = { padding: '6px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 13, width: '100%' };

  return (
    <Modal title="Régulariser les anciens paiements" width={740} onClose={onClose}
      footer={results ? (
        <>
          <div style={{ flex: 1 }} />
          <button className="btn btn--ghost" onClick={onClose}>Fermer</button>
        </>
      ) : (
        <>
          {err && <span style={{ fontSize: 12, color: 'var(--bad-600)', flex: 1 }}>{err}</span>}
          <div style={{ flex: 1 }} />
          <button className="btn btn--ghost" onClick={onClose} disabled={saving}>Annuler</button>
          <button
            onClick={submit} disabled={saving || !selected.size || !bureau}
            style={{ background: 'var(--brand-600)', color: '#fff', border: 'none', borderRadius: 7, padding: '7px 18px', fontWeight: 600, cursor: 'pointer', opacity: (saving || !selected.size || !bureau) ? .5 : 1 }}
          >
            {saving ? 'Création…' : `Créer ${Object.keys(Object.fromEntries(selectedRows.map(r => [r.clientId, 1]))).length} transaction(s)`}
          </button>
        </>
      )}
    >
      {results ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {results.map(r => (
            <div key={r.clientId} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', borderRadius: 8, background: r.ok ? 'var(--ok-50)' : 'var(--bad-50)', border: `1px solid ${r.ok ? 'var(--ok-200)' : 'var(--bad-200)'}` }}>
              <span style={{ fontSize: 18 }}>{r.ok ? '✅' : '❌'}</span>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{r.name}</div>
                <div style={{ fontSize: 12, color: r.ok ? 'var(--ok-700)' : 'var(--bad-600)' }}>
                  {r.ok ? `${r.count} paiement(s) régularisé(s)` : r.error}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          {/* Config row */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 16 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--ink-500)', marginBottom: 4 }}>Bureau de collecte <span style={{ color: 'var(--bad-500)' }}>*</span></div>
              <select value={bureau} onChange={e => setBureau(e.target.value)} style={inp}>
                <option value="">— Sélectionner —</option>
                {bureaux.map(b => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--ink-500)', marginBottom: 4 }}>Agent</div>
              <select value={agentId} onChange={e => setAgentId(e.target.value)} style={inp}>
                <option value="">— Non spécifié —</option>
                {agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--ink-500)', marginBottom: 4 }}>Méthode</div>
              <select value={method} onChange={e => setMethod(e.target.value)} style={inp}>
                {isCanadianBureau(bureau) && <option value="interac">Virement Interac</option>}
                <option value="cash">Espèces</option>
                <option value="mobile_money">Mobile Money</option>
                <option value="virement">Virement bancaire</option>
              </select>
            </div>
          </div>

          {/* Summary bar */}
          {selected.size > 0 && (
            <div style={{ padding: '8px 12px', background: 'var(--brand-50)', border: '1px solid var(--brand-200)', borderRadius: 8, fontSize: 13, marginBottom: 12, display: 'flex', gap: 16, alignItems: 'center' }}>
              <span style={{ fontWeight: 600, color: 'var(--brand-700)' }}>{selected.size} paiement(s) sélectionné(s)</span>
              <span style={{ color: 'var(--ink-500)' }}>Total :</span>
              <span className="mono" style={{ fontWeight: 700, color: 'var(--ok-700)' }}>{totalSelected.toLocaleString('fr')} CAD</span>
            </div>
          )}

          {/* Payments table */}
          <div style={{ maxHeight: 380, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
            <table className="tbl" style={{ margin: 0, borderRadius: 0 }}>
              <thead>
                <tr>
                  <th style={{ width: 36, borderRadius: 0 }}>
                    <input type="checkbox" checked={selected.size === legacyRows.length} onChange={toggleAll}
                      ref={el => { if (el) el.indeterminate = selected.size > 0 && selected.size < legacyRows.length; }}
                      style={{ accentColor: 'var(--brand-500)' }} />
                  </th>
                  <th>Date</th>
                  <th>Client</th>
                  <th>Colis</th>
                  <th style={{ textAlign: 'right' }}>Montant</th>
                </tr>
              </thead>
              <tbody>
                {legacyRows.map(r => {
                  const alloc = r.allocations?.[0];
                  return (
                    <tr key={r.id} style={{ cursor: 'pointer', background: selected.has(r.id) ? 'var(--brand-25, #f8fbff)' : undefined }}
                      onClick={() => toggle(r.id)}>
                      <td onClick={e => e.stopPropagation()}>
                        <input type="checkbox" checked={selected.has(r.id)} onChange={() => toggle(r.id)}
                          style={{ accentColor: 'var(--brand-500)' }} />
                      </td>
                      <td style={{ fontSize: 12, color: 'var(--ink-500)', whiteSpace: 'nowrap' }}>
                        {new Date(r.createdAt).toLocaleDateString('fr-CA')}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{r.clientName}</div>
                        <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-400)' }}>{r.clientPhone}</div>
                      </td>
                      <td>
                        {alloc?.trackingCode && (
                          <span className="mono" style={{ fontSize: 11, fontWeight: 600, color: 'var(--brand-700)', background: 'var(--brand-50)', padding: '1px 6px', borderRadius: 4 }}>
                            {alloc.trackingCode}
                          </span>
                        )}
                        {alloc?.campaignCode && <span style={{ fontSize: 11, color: 'var(--ink-400)', marginLeft: 5 }}>{alloc.campaignCode}</span>}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <span className="mono" style={{ fontWeight: 700, color: 'var(--ok-700)' }}>{r.amount.toLocaleString('fr')}</span>
                        <span style={{ fontSize: 10, color: 'var(--ink-400)', marginLeft: 3 }}>CAD</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Modal>
  );
}

/* ─── Transactions list tab ──────────────────────────────── */

function TransactionsTab({ onRecord, onNav }) {
  const t = useAdminT();
  const bureaux = useBureaux();
  const { currency, fmt } = useCurrency();
  const [rows, setRows]         = useState([]);
  const [loading, setLoading]   = useState(true);
  const [search, setSearch]     = useState('');
  const [filterBureau, setFilterBureau]     = useState('');
  const [filterCampaign, setFilterCampaign] = useState('');
  const [queryErr, setQueryErr] = useState('');
  const [regularizeOpen, setRegularizeOpen] = useState(false);

  const load = () => {
    setLoading(true);
    fetch('/api/transactions').then(r => {
      const err = r.headers.get('X-Query-Error');
      setQueryErr(err || '');
      return r.json();
    }).then(d => {
      setRows(Array.isArray(d) ? d : []);
      setLoading(false);
    }).catch(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  // Campaign codes from all rows
  const campaignCodes = [...new Set(
    rows.flatMap(r => (r.allocations || []).map(a => a.campaignCode).filter(Boolean))
  )].sort();

  const filtered = rows.filter(r => {
    if (filterCampaign && !r.allocations?.some(a => a.campaignCode === filterCampaign)) return false;
    if (filterBureau && r.collectedAt !== filterBureau) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return r.clientName?.toLowerCase().includes(q)
      || r.reference?.toLowerCase().includes(q)
      || r.allocations?.some(a => a.trackingCode?.toLowerCase().includes(q));
  });

  // Stats by bureau (real transactions only, not legacy); filtered by campaign if set
  const realRows = rows.filter(r => {
    if (r.isLegacy || !r.collectedAt) return false;
    if (filterCampaign && !r.allocations?.some(a => a.campaignCode === filterCampaign)) return false;
    return true;
  });
  const bureauStats = bureaux.map(b => ({
    label: b,
    total: realRows.filter(r => r.collectedAt === b).reduce((s, r) => s + r.amount, 0),
    count: realRows.filter(r => r.collectedAt === b).length,
  })).filter(s => s.count > 0);

  return (
    <>
      {queryErr && (
        <div style={{ margin: '8px 0', padding: '10px 14px', background: 'var(--bad-50)', border: '1px solid var(--bad-200)', borderRadius: 8, fontSize: 12, color: 'var(--bad-700)' }}>
          <strong>Erreur de chargement des transactions :</strong> {queryErr}<br />
          <span style={{ opacity: .8 }}>Visitez <code>/api/db-migrate</code> pour mettre à jour le schéma, puis rechargez.</span>
        </div>
      )}
      {bureauStats.length > 0 && (
        <div style={{ display: 'flex', gap: 10, padding: '12px 0 4px', flexWrap: 'wrap' }}>
          {bureauStats.map(s => (
            <button key={s.label} onClick={() => setFilterBureau(f => f === s.label ? '' : s.label)} style={{
              display: 'flex', flexDirection: 'column', padding: '10px 16px', borderRadius: 10, cursor: 'pointer',
              border: `1px solid ${filterBureau === s.label ? 'var(--brand-400)' : 'var(--border)'}`,
              background: filterBureau === s.label ? 'var(--brand-50)' : 'var(--bg-soft)',
            }}>
              <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', color: filterBureau === s.label ? 'var(--brand-500)' : 'var(--ink-400)', marginBottom: 3 }}>{s.label}</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: 15, color: filterBureau === s.label ? 'var(--brand-700)' : 'var(--ink-800)' }}>{fmt(s.total, 'CAD')}</span>
              <span style={{ fontSize: 11, color: 'var(--ink-400)', marginTop: 1 }}>{s.count} encaissement{s.count > 1 ? 's' : ''}</span>
            </button>
          ))}
        </div>
      )}

      <div className="toolbar">
        <div style={{ position: 'relative' }}>
          <I.Search style={{ position: 'absolute', left: 10, top: 9, width: 14, height: 14, color: 'var(--ink-400)' }} />
          <input className="input input--sm" placeholder={'Rechercher un client, colis…'} style={{ width: 260, paddingLeft: 32 }}
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <select className="select input--sm" value={filterBureau} onChange={e => setFilterBureau(e.target.value)} style={{ width: 180 }}>
          <option value="">Tous les bureaux</option>
          {bureaux.map(b => <option key={b} value={b}>{b}</option>)}
        </select>
        {campaignCodes.length > 0 && (
          <select className="select input--sm" value={filterCampaign} onChange={e => setFilterCampaign(e.target.value)} style={{ width: 180 }}>
            <option value="">Toutes les cargaisons</option>
            {campaignCodes.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
        {rows.filter(r => r.isLegacy).length > 0 && (
          <button className="btn btn--ghost btn--sm" style={{ marginLeft: 'auto', borderColor: 'var(--info-300)', color: 'var(--info-700)' }}
            onClick={() => setRegularizeOpen(true)}>
            <I.History style={{ width: 13, height: 13 }} />
            Régulariser ({rows.filter(r => r.isLegacy).length} anciens)
          </button>
        )}
      </div>

      <table className="tbl" style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0 }}>
        <thead>
          <tr>
            <th style={{ borderRadius: 0 }}>{t.common.date}</th>
            <th>{t.payments.table.client}</th>
            <th>{t.common.type}</th>
            <th style={{ textAlign: 'right' }}>{t.payments.table.amount}</th>
            <th>Bureau</th>
            <th>{t.payments.table.method}</th>
            <th>{t.payments.table.reference}</th>
            <th>Colis soldés</th>
            <th>Crédit généré</th>
            <th>Agent</th>
            <th style={{ borderRadius: 0 }}>{t.common.note}</th>
            <th style={{ borderRadius: 0 }}></th>
          </tr>
        </thead>
        <tbody>
          {loading && [1,2,3,4].map(i => (
            <tr key={i}>
              <td><Skel w={72} h={12} /></td>
              <td><Skel w={110} h={13} style={{ marginBottom: 4 }} /><Skel w={80} h={10} /></td>
              <td><Skel w={70} h={20} r={999} /></td>
              <td><Skel w={70} h={13} style={{ marginLeft: 'auto' }} /></td>
              <td><Skel w={72} h={20} r={999} /></td>
              <td><Skel w={80} h={12} /></td>
              <td><Skel w={60} h={12} /></td>
              <td><Skel w={120} h={12} /></td>
              <td><Skel w={60} h={12} /></td>
              <td><Skel w={28} h={28} r={999} /></td>
              <td><Skel w={80} h={12} /></td>
              <td></td>
            </tr>
          ))}
          {!loading && filtered.length === 0 && (
            <tr>
              <td colSpan={12} style={{ textAlign: 'center', padding: 40, color: 'var(--ink-400)', fontSize: 13 }}>
                {search ? t.common.noData : /* TODO: i18n — no translation key */ 'Aucune transaction enregistrée'}
              </td>
            </tr>
          )}
          {!loading && filtered.map(r => {
            const allocs = Array.isArray(r.allocations) ? r.allocations : [];
            const credit = r.amount - r.totalAllocated;
            const dateStr = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(r.createdAt));
            return (
              <tr key={r.id} style={r.isLegacy ? { background: 'var(--surface-soft, #fafafa)', color: 'var(--ink-600)' } : undefined}>
                <td className="mono" style={{ fontSize: 12, color: 'var(--ink-500)' }}>{dateStr}</td>
                <td>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{r.clientName}</div>
                  <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-400)' }}>{r.clientPhone ?? '—'}</div>
                </td>
                <td>
                  <span className={'badge badge--dot badge--' + (r.isLegacy ? 'neutral' : r.type === 'credit' ? 'brand' : 'ok')}>
                    {/* TODO: i18n — TYPE_LABELS has no translation keys; 'Direct (ancien)' also has no key */}
                    {r.isLegacy ? 'Direct (ancien)' : (TYPE_LABELS[r.type] ?? r.type)}
                  </span>
                </td>
                <td style={{ textAlign: 'right' }}>
                  <span className="mono" style={{ fontWeight: 700, color: 'var(--ok-700)', fontSize: 13 }}>
                    {fmt(r.amount, 'CAD')}
                  </span>
                </td>
                <td>
                  {r.collectedAt
                    ? <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: 'var(--info-50)', color: 'var(--info-700)', border: '1px solid var(--info-100)', whiteSpace: 'nowrap' }}>{r.collectedAt}</span>
                    : <span style={{ color: 'var(--ink-300)', fontSize: 12 }}>—</span>}
                </td>
                <td style={{ fontSize: 12, color: 'var(--ink-600)' }}>{t.payments.methods?.[r.method] ?? METHOD_LABELS[r.method] ?? r.method}</td>
                <td className="mono" style={{ fontSize: 12, color: 'var(--ink-600)' }}>{r.reference ?? '—'}</td>
                <td style={{ fontSize: 12 }}>
                  {allocs.length === 0 ? (
                    <span style={{ color: 'var(--ink-300)' }}>—</span>
                  ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                      {allocs.map((a, i) => (
                        <span key={i} style={{ fontFamily: 'var(--font-mono)', fontSize: 11, background: 'var(--ok-50)', color: 'var(--ok-700)', padding: '2px 7px', borderRadius: 999, border: '1px solid var(--ok-100)', fontWeight: 600 }}>
                          {a.trackingCode}
                        </span>
                      ))}
                    </div>
                  )}
                </td>
                <td>
                  {credit > 0 ? (
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700, color: 'var(--brand-600)' }}>+{fmt(credit, 'CAD')}</span>
                  ) : (
                    <span style={{ color: 'var(--ink-300)' }}>—</span>
                  )}
                </td>
                <td>
                  {r.recordedByName
                    ? <Avatar initials={r.recordedByName.split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase()} size="sm" />
                    : <span style={{ color: 'var(--ink-300)', fontSize: 12 }}>—</span>}
                </td>
                <td style={{ fontSize: 12, color: 'var(--ink-500)', maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {r.note ?? '—'}
                </td>
                <td>
                  {!r.isLegacy && onNav && (
                    <button
                      className="btn btn--ghost btn--xs"
                      onClick={() => onNav('/admin/receipts/' + r.id)}
                      title="Voir le reçu"
                    >
                      📄
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {regularizeOpen && (
        <RegularizeModal
          legacyRows={rows.filter(r => r.isLegacy)}
          bureaux={bureaux}
          onClose={() => setRegularizeOpen(false)}
          onSave={() => { setRegularizeOpen(false); load(); }}
        />
      )}
    </>
  );
}

/* ─── Invoice preview modal ──────────────────────────────── */

function fmt(date) {
  if (!date) return '—';
  return new Date(date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

function InvoicePreviewModal({ parcelId, onClose }) {
  const t = useAdminT();
  const { currency, fmt: fmtCur } = useCurrency();
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');
  const [paymentEmail, setPaymentEmail] = useState('incjumla@gmail.com');
  const [adjMode, setAdjMode] = useState(false);

  useEffect(() => {
    fetch('/api/public/config').then(r => r.json()).then(d => {
      if (d.paymentEmail) setPaymentEmail(d.paymentEmail);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    fetch('/api/admin/invoice/' + parcelId)
      .then(r => r.json())
      .then(json => { if (json.error) setError(json.error); else setData(json); setLoading(false); })
      .catch(() => { setError(t.common.networkError); setLoading(false); });
  }, [parcelId]);

  function printInvoice() {
    const el = document.getElementById('invoice-print-area');
    if (!el) return;
    const win = window.open('', '_blank', 'width=860,height=900');
    win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Facture</title>
      <style>
        body { font-family: system-ui, sans-serif; margin: 0; background: white; }
        * { box-sizing: border-box; }
      </style>
    </head><body>${el.innerHTML}</body></html>`);
    win.document.close();
    win.focus();
    win.print();
  }

  const paid = data?.payment?.status === 'completed' || data?.payment?.status === 'paid';
  const hasAdj = data?.confirmedPriceXaf != null && data?.adjustmentStatus !== 'none';
  const supplement = hasAdj ? (data.confirmedPriceXaf - (data.priceXaf ?? 0)) : 0;

  return (
    <Modal title={adjMode ? 'Facture — Supplément' : 'Facture'} onClose={onClose} width={780}>
      {loading && <PageLoading />}
      {error && (
        <div style={{ padding: 40, textAlign: 'center', color: 'var(--bad-600)' }}>{error}</div>
      )}
      {data && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16, gap: 8, alignItems: 'center' }}>
            {hasAdj ? (
              <div style={{ display: 'flex', background: 'var(--bg-soft)', borderRadius: 8, padding: 3, gap: 3 }}>
                <button
                  className={'btn btn--xs ' + (!adjMode ? 'btn--brand' : 'btn--ghost')}
                  onClick={() => setAdjMode(false)}
                >{/* TODO: i18n — no translation key */}Facture principale</button>
                <button
                  className={'btn btn--xs ' + (adjMode ? 'btn--brand' : 'btn--ghost')}
                  onClick={() => setAdjMode(true)}
                >{/* TODO: i18n — no translation key */}Facture supplément</button>
              </div>
            ) : <div />}
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn--ghost btn--sm" onClick={onClose}>{t.common.close}</button>
              <button className="btn btn--brand btn--sm" onClick={printInvoice}>
                <I.Print style={{ width: 14, height: 14 }} />
                {t.common.print}{/* TODO: i18n — "/ PDF" suffix has no translation key */} / PDF
              </button>
            </div>
          </div>

          {/* TODO: i18n — invoice print body below is a customer-facing document template; all labels within use French and are not translated via t.* */}
          <div id="invoice-print-area" style={{ background: 'white', borderRadius: 10, overflow: 'hidden', border: '1px solid #e5e7eb' }}>
            {/* Header */}
            <div style={{ background: adjMode ? 'var(--info-700)' : '#1e3a5f', color: 'white', padding: '28px 36px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.02em' }}>Jumla Shipping</div>
                <div style={{ fontSize: 12, opacity: .7, marginTop: 3 }}>Fret international · Douala · Montréal</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 20, fontWeight: 700, fontFamily: 'monospace' }}>
                  {adjMode ? data.invoiceNumber + '-SUP' : data.invoiceNumber}
                </div>
                <div style={{ fontSize: 12, opacity: .7, marginTop: 3 }}>Émis le {fmt(data.issueDate)}</div>
                {adjMode && <div style={{ fontSize: 11, opacity: .8, marginTop: 2 }}>Facture de supplément</div>}
                <div style={{
                  display: 'inline-block', marginTop: 8, padding: '3px 10px', borderRadius: 999,
                  background: paid ? '#16a34a' : '#f59e0b', fontSize: 11, fontWeight: 700,
                }}>
                  {paid ? '✓ PAYÉ' : '⏳ EN ATTENTE'}
                </div>
              </div>
            </div>

            <div style={{ padding: '28px 36px' }}>
              {/* Bill to / Campaign */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 32, marginBottom: 28 }}>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.08em', color: '#6b7280', marginBottom: 6 }}>Facturé à</div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: '#111827' }}>{data.client.name}</div>
                  {data.client.city  && <div style={{ fontSize: 13, color: '#4b5563', marginTop: 2 }}>{data.client.city}</div>}
                  {data.client.phone && <div style={{ fontSize: 13, color: '#4b5563', fontFamily: 'monospace' }}>{data.client.phone}</div>}
                  {data.client.email && <div style={{ fontSize: 13, color: '#4b5563' }}>{data.client.email}</div>}
                </div>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.08em', color: '#6b7280', marginBottom: 6 }}>Cargaison</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#111827', fontFamily: 'monospace' }}>{data.campaign.code}</div>
                  <div style={{ fontSize: 13, color: '#4b5563', marginTop: 2 }}>{data.campaign.from} → {data.campaign.to}</div>
                  <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>Départ : {fmt(data.campaign.departureDate)}</div>
                  <div style={{ fontSize: 12, color: '#6b7280' }}>Arrivée estimée : {fmt(data.campaign.arrivalDate)}</div>
                </div>
              </div>

              {/* Items table */}
              <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 20 }}>
                <thead>
                  <tr style={{ background: '#f9fafb' }}>
                    {['Description', 'Poids', 'Montant'].map(h => (
                      <th key={h} style={{ padding: '9px 12px', textAlign: h === 'Montant' ? 'right' : 'left', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', color: '#6b7280', borderBottom: '1px solid #e5e7eb' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {adjMode ? (
                    <>
                      <tr>
                        <td style={{ padding: '12px', borderBottom: '1px solid #f3f4f6', color: '#111827', fontSize: 13 }}>
                          <div style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--info-700)', marginBottom: 2 }}>{data.trackingCode}</div>
                          <div style={{ fontSize: 12, color: '#6b7280' }}>Estimation initiale (réservation)</div>
                        </td>
                        <td style={{ padding: '12px', borderBottom: '1px solid #f3f4f6', color: '#9ca3af', fontFamily: 'monospace', fontSize: 13 }}>—</td>
                        <td style={{ padding: '12px', borderBottom: '1px solid #f3f4f6', textAlign: 'right', fontFamily: 'monospace', fontSize: 13, color: '#9ca3af', textDecoration: 'line-through' }}>
                          {fmtCur(data.priceXaf ?? 0, 'CAD')}
                        </td>
                      </tr>
                      <tr style={{ background: 'var(--info-50)' }}>
                        <td style={{ padding: '12px', borderBottom: '1px solid #f3f4f6', color: 'var(--info-700)', fontSize: 13 }}>
                          <div style={{ fontWeight: 700 }}>Ajustement de prix</div>
                          <div style={{ fontSize: 12, color: 'var(--info-600)', marginTop: 2 }}>Poids réel mesuré à l'entrepôt — supplément dû</div>
                        </td>
                        <td style={{ padding: '12px', borderBottom: '1px solid #f3f4f6', color: 'var(--info-600)', fontFamily: 'monospace', fontSize: 13 }}>
                          {data.weightKg ? data.weightKg + ' kg' : '—'}
                        </td>
                        <td style={{ padding: '12px', borderBottom: '1px solid #f3f4f6', textAlign: 'right', fontFamily: 'monospace', fontSize: 14, fontWeight: 700, color: 'var(--info-700)' }}>
                          +{fmtCur(supplement, 'CAD')}
                        </td>
                      </tr>
                    </>
                  ) : (
                    <tr>
                      <td style={{ padding: '12px', borderBottom: '1px solid #f3f4f6', color: '#111827', fontSize: 13 }}>
                        <div style={{ fontFamily: 'monospace', fontWeight: 700, color: '#1e3a5f', marginBottom: 2 }}>{data.trackingCode}</div>
                        <div style={{ fontSize: 12, color: '#6b7280' }}>{data.description || 'Fret international'}</div>
                        {data.bordereaux.length > 0 && (
                          <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 3 }}>
                            {data.bordereaux.length} bordereau{data.bordereaux.length > 1 ? 'x' : ''} · {data.bordereaux.reduce((s, b) => s + (b.nbPieces || 0), 0)} pièce{data.bordereaux.reduce((s, b) => s + (b.nbPieces || 0), 0) > 1 ? 's' : ''}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '12px', borderBottom: '1px solid #f3f4f6', color: '#374151', fontFamily: 'monospace', fontSize: 13 }}>
                        {data.weightKg ? data.weightKg + ' kg' : '—'}
                      </td>
                      <td style={{ padding: '12px', borderBottom: '1px solid #f3f4f6', textAlign: 'right', fontFamily: 'monospace', fontSize: 14, fontWeight: 700, color: '#111827' }}>
                        {fmtCur(data.amount, 'CAD')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              {/* Total */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 24 }}>
                <div style={{ minWidth: 240 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', background: adjMode ? 'var(--info-700)' : '#1e3a5f', borderRadius: 8, color: 'white' }}>
                    <span style={{ fontWeight: 700 }}>{adjMode ? 'Supplément dû' : 'Total'}</span>
                    <span style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: 16 }}>
                      {fmtCur(adjMode ? supplement : data.amount, 'CAD')}
                    </span>
                  </div>
                  {paid && data.payment?.paidAt && (
                    <div style={{ textAlign: 'right', fontSize: 11, color: '#16a34a', marginTop: 5, fontWeight: 600 }}>
                      Payé le {fmt(data.payment.paidAt)}
                      {data.payment.interacRef && <span> · Réf. {data.payment.interacRef}</span>}
                    </div>
                  )}
                </div>
              </div>

              {/* Payment instructions if unpaid */}
              {!paid && (
                <div style={{ background: 'var(--info-50)', border: '1px solid var(--info-100)', borderRadius: 8, padding: '14px 18px', marginBottom: 20 }}>
                  <div style={{ fontWeight: 700, color: 'var(--info-700)', marginBottom: 5, fontSize: 13 }}>Modalités de paiement</div>
                  <div style={{ fontSize: 12, color: '#78350f', lineHeight: 1.6 }}>
                    Effectuez un virement Interac e-Transfert à <strong>{paymentEmail}</strong> pour le montant de{' '}
                    <strong>{fmtCur(adjMode ? supplement : data.amount, 'CAD')}</strong>.
                    Indiquez le code <strong style={{ fontFamily: 'monospace' }}>{data.trackingCode}</strong> en message.
                  </div>
                </div>
              )}

              {/* Footer */}
              <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: 16, display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#9ca3af' }}>
                <span>Jumla Shipping Inc. · info@jumlas.com</span>
                <span>Douala · Montréal · Lagos · Bruxelles</span>
              </div>
            </div>
          </div>
        </>
      )}
    </Modal>
  );
}

/* ─── Invoice Settle Modal (focused per-invoice) ─────────── */

function InvoiceSettleModal({ invoice, onClose, onSave }) {
  const t = useAdminT();
  const bureaux = useBureaux();
  const { currency, fmt } = useCurrency();
  const [balance, setBalance] = useState(null);
  const [mode, setMode]       = useState('full');
  const [form, setForm]       = useState({ method: 'interac', reference: '', note: '', amount: '', collectedAt: '' });
  const [checked, setChecked] = useState({});
  const [saving, setSaving]   = useState(false);
  const [err, setErr]         = useState('');

  useEffect(() => {
    fetch(`/api/clients/${invoice.clientId}/balance`)
      .then(r => r.json())
      .then(d => {
        setBalance(d);
        const init = {};
        if (d.unpaidInvoices?.find(i => i.id === invoice.id)) init[invoice.id] = true;
        const suppId = 'sup_' + invoice.parcelId;
        if (d.unpaidInvoices?.find(i => i.id === suppId)) init[suppId] = true;
        setChecked(init);
      })
      .catch(() => setBalance({ unpaidInvoices: [] }));
  }, [invoice.clientId, invoice.id, invoice.parcelId]);

  const allLines     = balance?.unpaidInvoices ?? [];
  const lines        = allLines.filter(l => l.id === invoice.id || l.id === 'sup_' + invoice.parcelId);
  const selected     = lines.filter(l => checked[l.id]);
  const totalDue     = selected.reduce((s, l) => s + l.remaining, 0);
  const amount       = mode === 'full' ? totalDue : (Number(form.amount) || 0);

  const handleSave = async () => {
    if (!amount)           { setErr('Montant requis'); return; }
    if (selected.length === 0) { setErr('Sélectionnez au moins une ligne'); return; }
    if (!form.collectedAt) { setErr('Sélectionnez le bureau de collecte'); return; }
    setSaving(true); setErr('');
    let left = amount;
    const allocs = [];
    for (const line of selected) {
      if (left <= 0) break;
      const a = Math.min(left, line.remaining);
      allocs.push({ paymentId: line.id, amount: a });
      left -= a;
    }
    const res = await fetch('/api/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: invoice.clientId, amount,
        type: 'payment', method: form.method,
        reference: form.reference || null,
        note: form.note || null,
        collectedAt: form.collectedAt,
        allocations: allocs,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.ok) onSave(json.transactionId);
    else {
      const msg = json.error || /* TODO: i18n — no translation key */ 'Erreur serveur';
      setErr(msg.includes('non initialisées') || msg.includes('does not exist')
        ? 'Tables manquantes — visitez /api/db-migrate dans votre navigateur puis réessayez.'
        : msg);
      setSaving(false);
    }
  };

  return (
    <Modal width={500} onClose={onClose}
      title={/* TODO: i18n — "Règlement" has no translation key */ `Règlement · ${invoice.parcel}`}
      sub={`${invoice.recipName} · Cargaison ${invoice.campaign}`}
      footer={
        <>
          <button className="btn btn--ghost" onClick={onClose}>{t.common.cancel}</button>
          <div style={{ flex: 1 }} />
          {err && <span style={{ fontSize: 12, color: 'var(--bad-600)' }}>{err}</span>}
          <button className="btn btn--brand" onClick={handleSave}
            disabled={saving || !amount || selected.length === 0}>
            <I.Check />{saving ? t.common.saving : t.common.save}
          </button>
        </>
      }
    >
      {!balance ? (
        <PageLoading />
      ) : lines.length === 0 ? (
        <div style={{ padding: '32px 0', textAlign: 'center', color: 'var(--ok-600)', fontSize: 14, fontWeight: 600 }}>{/* TODO: i18n — no translation key */}✓ Toutes les lignes sont réglées</div>
      ) : (
        <>
          {/* Lines */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--ink-400)', marginBottom: 10 }}>{/* TODO: i18n — no translation key */}Lignes à régler</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {lines.map(line => {
                const on = !!checked[line.id];
                const sup = line.isSupplement;
                return (
                  <label key={line.id} style={{
                    display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px',
                    borderRadius: 8, cursor: 'pointer', transition: 'all .12s',
                    border: `1px solid ${on ? (sup ? 'var(--info-600)' : 'var(--brand-300)') : 'var(--border)'}`,
                    background: on ? (sup ? 'var(--info-50)' : 'var(--brand-50)') : 'white',
                  }}>
                    <input type="checkbox" checked={on}
                      style={{ width: 15, height: 15, accentColor: sup ? 'var(--info-600)' : 'var(--brand-600)', flexShrink: 0 }}
                      onChange={e => setChecked(c => ({ ...c, [line.id]: e.target.checked }))} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: sup ? 'var(--info-700)' : 'var(--ink-900)', display: 'flex', alignItems: 'center', gap: 6 }}>
                        {/* TODO: i18n — no translation keys for 'Supplément — ajustement de prix' / 'Facture principale' */}
                        {sup ? 'Supplément — ajustement de prix' : 'Facture principale'}
                        {sup && <span style={{ fontSize: 10, padding: '1px 6px', background: 'var(--info-100)', color: 'var(--info-700)', borderRadius: 4, fontWeight: 700 }}>SUP</span>}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--ink-400)', marginTop: 2 }}>{/* TODO: i18n — no translation key */}Solde restant</div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 15, color: sup ? 'var(--info-700)' : 'var(--ink-900)' }}>
                        {fmt(line.remaining, 'CAD')}
                      </span>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Mode toggle */}
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--ink-400)', marginBottom: 8 }}>{/* TODO: i18n — no translation key */}Mode de règlement</div>
            <div style={{ display: 'flex', gap: 8 }}>
              {/* TODO: i18n — no translation keys for 'Intégral', 'Acompte / Partiel', 'Montant à saisir' */}
              {[
                { id: 'full',    label: 'Intégral',         sub: fmt(totalDue, 'CAD') },
                { id: 'partial', label: 'Acompte / Partiel', sub: 'Montant à saisir' },
              ].map(m => (
                <button key={m.id} onClick={() => setMode(m.id)} style={{
                  flex: 1, padding: '10px 12px', borderRadius: 8, cursor: 'pointer', textAlign: 'left',
                  border: `1px solid ${mode === m.id ? 'var(--brand-400)' : 'var(--border)'}`,
                  background: mode === m.id ? 'var(--brand-50)' : 'white',
                }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: mode === m.id ? 'var(--brand-700)' : 'var(--ink-800)' }}>{m.label}</div>
                  <div style={{ fontSize: 11, color: mode === m.id ? 'var(--brand-500)' : 'var(--ink-400)', marginTop: 2 }}>{m.sub}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Partial amount */}
          {mode === 'partial' && (
            <div className="field" style={{ marginBottom: 16 }}>
              <label className="label">{/* TODO: i18n — no translation key */}Montant reçu</label>
              <div style={{ position: 'relative' }}>
                <input className="input mono" type="number" min="0" max={totalDue}
                  value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))}
                  placeholder="0" style={{ paddingRight: 48 }} />
                <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 12, color: 'var(--ink-400)', pointerEvents: 'none' }}>{currency}</span>
              </div>
            </div>
          )}

          {/* Total recap */}
          <div style={{ background: 'var(--bg-soft)', borderRadius: 8, padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <span style={{ fontSize: 13, color: 'var(--ink-600)', fontWeight: 600 }}>
              {/* TODO: i18n — no translation keys for 'Montant à enregistrer' / 'Versement' */}
              {mode === 'full' ? 'Montant à enregistrer' : 'Versement'}
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: 16, color: 'var(--ink-900)' }}>
              {fmt(amount || 0, 'CAD')}
            </span>
          </div>

          {/* Method + Reference */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
            <div className="field">
              <label className="label">{t.payments.table.method}</label>
              <select className="input" value={form.method} onChange={e => setForm(f => ({ ...f, method: e.target.value }))}>
                {Object.entries(METHOD_LABELS).map(([v, l]) => <option key={v} value={v}>{t.payments.methods?.[v] ?? l}</option>)}
              </select>
            </div>
            <div className="field">
              <label className="label">{t.payments.table.reference} <span style={{ color: 'var(--ink-400)', fontWeight: 400 }}>{t.common.optional}</span></label>
              <input className="input" value={form.reference} onChange={e => setForm(f => ({ ...f, reference: e.target.value }))} placeholder="ex: XK7F2A" />
            </div>
          </div>
          <div className="field">
            <label className="label">{t.common.note} <span style={{ color: 'var(--ink-400)', fontWeight: 400 }}>{t.common.optional}</span></label>
            <input className="input" value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))} placeholder="Contentieux, accord, …" />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label">Perçu à <span style={{ color: 'var(--bad-500)' }}>*</span></label>
            <select className="input" value={form.collectedAt} onChange={e => setForm(f => ({ ...f, collectedAt: e.target.value }))}>
              <option value="">— Sélectionner un bureau —</option>
              {bureaux.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
        </>
      )}
    </Modal>
  );
}

/* ─── Invoices list tab (existing payments) ──────────────── */

function InvoicesTab({ onReload, onNav }) {
  const t = useAdminT();
  const can = useCan();
  const { currency, fmt } = useCurrency();
  const [payments, setPayments]         = useState([]);
  const [loading, setLoading]           = useState(true);
  const [tab, setTab]                   = useState('all');
  const [search, setSearch]             = useState('');
  const [invoiceParcelId, setInvoiceParcelId] = useState(null);
  const [settleInvoice, setSettleInvoice] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);
  const [cancelling, setCancelling]     = useState(false);
  const [revertPayment, setRevertPayment] = useState(null);  // payment to revert
  const [revertReason, setRevertReason]   = useState('');
  const [reverting, setReverting]         = useState(false);
  const [revertErr, setRevertErr]         = useState('');
  const [historyPayment, setHistoryPayment] = useState(null);  // payment to show history
  const [history, setHistory]             = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Bulk force-settle
  const [bulkSelected, setBulkSelected]     = useState(new Set());
  const [bulkConfirm, setBulkConfirm]       = useState(false);
  const [bulkSettling, setBulkSettling]     = useState(false);
  const [bulkMsg, setBulkMsg]               = useState('');

  const loadPayments = () => {
    setLoading(true);
    fetch('/api/payments').then(r => r.json()).then(d => {
      setPayments(Array.isArray(d) ? d : []);
      setLoading(false);
    });
  };

  useEffect(() => { loadPayments(); }, []);

  const cancelPayment = async (paymentId) => {
    setCancelling(true);
    const res = await fetch(`/api/payments/${paymentId}`, {
      method:  'PUT',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ status: 'cancelled' }),
    });
    setCancelling(false);
    if (res.ok) {
      setCancellingId(null);
      loadPayments();
      onReload?.();
    }
  };

  const [filterFy, setFilterFy] = useState('');

  const isEnCours = p => p.status === 'pending' || p.status === 'unpaid' || p.status === 'partial';

  const toggleBulk = (id) => setBulkSelected(prev => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  const submitBulkSettle = async () => {
    setBulkSettling(true);
    const res = await fetch('/api/payments/bulk-settle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: [...bulkSelected] }),
    });
    setBulkSettling(false);
    setBulkConfirm(false);
    if (res.ok) {
      const d = await res.json();
      setBulkSelected(new Set());
      setBulkMsg(`${d.settled} facture(s) soldée(s).`);
      loadPayments();
      onReload?.();
      setTimeout(() => setBulkMsg(''), 4000);
    }
  };

  // Unique fiscal years from payments
  const fyList = [...new Set(payments.map(p => p.fiscalYear).filter(Boolean))].sort((a, b) => b - a);

  const basePayments = filterFy ? payments.filter(p => String(p.fiscalYear) === String(filterFy)) : payments;

  const tabs = [
    { id: 'all',          l: 'Tous',              n: basePayments.filter(p => p.status !== 'cancelled' && p.status !== 'written_off').length },
    { id: 'paid',         l: 'Payés',             n: basePayments.filter(p => p.status === 'paid' || p.status === 'completed').length, cls: 'ok' },
    { id: 'encours',      l: 'En cours',          n: basePayments.filter(isEnCours).length,                           cls: 'warn'    },
    { id: 'partial',      l: 'Partiel',           n: basePayments.filter(p => p.status === 'partial').length,         cls: 'warn'    },
    { id: 'written_off',  l: 'Soldés (clôture)',  n: basePayments.filter(p => p.status === 'written_off').length,     cls: 'neutral' },
    { id: 'cancelled',    l: 'Annulés',           n: basePayments.filter(p => p.status === 'cancelled').length,       cls: 'neutral' },
  ];

  const filtered = basePayments
    .filter(p => tab === 'all' ? (p.status !== 'cancelled' && p.status !== 'written_off') : (tab === 'encours' ? isEnCours(p) : (tab === 'paid' ? (p.status === 'paid' || p.status === 'completed') : p.status === tab)))
    .filter(p => {
      if (!search) return true;
      const q = search.toLowerCase();
      return p.recipName?.toLowerCase().includes(q) || p.parcel?.toLowerCase().includes(q) || p.campaign?.toLowerCase().includes(q);
    });

  return (
    <>
      <div className="toolbar">
        <div className="tabs">
          {tabs.map(tabItem => (
            <button key={tabItem.id} className={'tab ' + (tab === tabItem.id ? 'is-active' : '')} onClick={() => setTab(tabItem.id)}>
              {tabItem.l} <span className="count">{tabItem.n}</span>
            </button>
          ))}
        </div>
        <div className="spacer" />
        {fyList.length > 0 && (
          <select className="select input--sm" value={filterFy} onChange={e => setFilterFy(e.target.value)} style={{ width: 160 }}>
            <option value="">Toutes les années</option>
            {fyList.map(fy => <option key={fy} value={fy}>{fy}–{fy + 1}</option>)}
          </select>
        )}
        <div style={{ position: 'relative' }}>
          <I.Search style={{ position: 'absolute', left: 10, top: 9, width: 14, height: 14, color: 'var(--ink-400)' }} />
          <input className="input input--sm" placeholder={'Rechercher un client, colis…'} style={{ width: 240, paddingLeft: 32 }}
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>
      </div>

      {invoiceParcelId && (
        <InvoicePreviewModal parcelId={invoiceParcelId} onClose={() => setInvoiceParcelId(null)} />
      )}
      {settleInvoice && (
        <InvoiceSettleModal
          invoice={settleInvoice}
          onClose={() => setSettleInvoice(null)}
          onSave={(txId) => { setSettleInvoice(null); loadPayments(); onReload?.(); if (txId && onNav) onNav('/admin/receipts/' + txId); }}
        />
      )}

      {revertPayment && (
        <Modal title="Annuler un paiement encaisse" onClose={() => { setRevertPayment(null); setRevertReason(''); setRevertErr(''); }} width={440}>
          <div style={{ padding: '0 24px 24px' }}>
            <p style={{ margin: '0 0 16px', color: 'var(--ink-600)', fontSize: 14, lineHeight: 1.5 }}>
              Le paiement de <strong>{revertPayment.recipName}</strong> ({revertPayment.parcel}) sera remis
              en <span style={{ fontWeight: 600, color: 'var(--warn-600)' }}>En cours</span>.<br />
              Cette action est tracee dans le journal.
            </p>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
              Motif <span style={{ color: 'var(--bad-500)' }}>*</span>
            </label>
            <textarea
              className="input"
              rows={3}
              placeholder="Ex : saisi par erreur, doublon, mauvais client..."
              value={revertReason}
              onChange={e => { setRevertReason(e.target.value); setRevertErr(''); }}
              style={{ width: '100%', resize: 'vertical' }}
            />
            {revertErr && <p style={{ marginTop: 8, color: 'var(--bad-600)', fontSize: 13 }}>{revertErr}</p>}
            <div style={{ display: 'flex', gap: 8, marginTop: 16, justifyContent: 'flex-end' }}>
              <button className="btn btn--ghost" onClick={() => { setRevertPayment(null); setRevertReason(''); setRevertErr(''); }}>
                Annuler
              </button>
              <button className="btn btn--danger" disabled={reverting || !revertReason.trim()} onClick={submitRevert}>
                {reverting ? 'En cours...' : 'Remettre en attente'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {historyPayment && (
        <Modal title={'Historique — ' + historyPayment.parcel} onClose={() => setHistoryPayment(null)} width={520}>
          <div style={{ padding: '0 24px 24px' }}>
            {historyLoading && <div style={{ padding: 32, textAlign: 'center', color: 'var(--ink-400)' }}>Chargement...</div>}
            {!historyLoading && history.length === 0 && (
              <div style={{ padding: 32, textAlign: 'center', color: 'var(--ink-400)', fontSize: 13 }}>
                Aucune manipulation enregistree pour ce paiement.
              </div>
            )}
            {!historyLoading && history.map((h, i) => {
              const meta = h.meta ?? {};
              const actionLabel = h.action === 'payment.revert' ? 'Remis en attente'
                : h.action === 'payment.cancel' ? 'Annule'
                : h.action === 'payment.force_settle' ? 'Soldé (solde forcé)'
                : h.action === 'payment.status' ? 'Statut change'
                : h.action;
              const dateStr = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(h.createdAt));
              return (
                <div key={h.id ?? i} style={{ display: 'flex', gap: 12, padding: '12px 0', borderBottom: i < history.length - 1 ? '1px solid var(--ink-100)' : 'none' }}>
                  <div style={{ width: 36, height: 36, borderRadius: '50%', background: h.action === 'payment.revert' ? 'var(--warn-100)' : 'var(--ink-100)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <I.History style={{ width: 16, height: 16, color: h.action === 'payment.revert' ? 'var(--warn-600)' : 'var(--ink-500)' }} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{actionLabel}</div>
                    {meta.from && <div style={{ fontSize: 12, color: 'var(--ink-500)', marginTop: 2 }}>
                      {meta.from} &rarr; {meta.to}
                    </div>}
                    {meta.reason && <div style={{ fontSize: 12, color: 'var(--ink-600)', marginTop: 4, padding: '4px 8px', background: 'var(--warn-50)', borderRadius: 6, borderLeft: '3px solid var(--warn-300)' }}>
                      {meta.reason}
                    </div>}
                    <div style={{ fontSize: 11, color: 'var(--ink-400)', marginTop: 4 }}>
                      {h.actorName ?? 'Admin'} &middot; {dateStr}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Modal>
      )}

      {/* Bulk force-settle confirmation modal */}
      {bulkConfirm && (() => {
        const sel = filtered.filter(p => bulkSelected.has(p.id) && isEnCours(p));
        const total = sel.reduce((s, p) => s + (p.invoiced ?? p.due ?? 0), 0);
        return (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 9000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
            <div style={{ background: 'var(--white)', borderRadius: 14, padding: 28, maxWidth: 420, width: '100%', boxShadow: '0 20px 60px rgba(0,0,0,0.25)' }}>
              <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--ink-900)', marginBottom: 10 }}>
                Solder {sel.length} facture(s) ?
              </div>
              <p style={{ fontSize: 13, color: 'var(--ink-600)', lineHeight: 1.6, margin: '0 0 14px' }}>
                Ces factures seront marquées <strong>Payées</strong> et compteront comme revenus encaissés dans Finance.
              </p>
              <div style={{ padding: '10px 14px', borderRadius: 8, background: 'var(--ink-50)', fontSize: 13, marginBottom: 16 }}>
                <div><strong>{sel.length}</strong> facture(s) — total facturé <strong>{total.toLocaleString('fr-CA')} CAD</strong></div>
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button className="btn btn--ghost" onClick={() => setBulkConfirm(false)} disabled={bulkSettling}>Annuler</button>
                <button className="btn btn--brand" disabled={bulkSettling} onClick={submitBulkSettle}>
                  {bulkSettling ? 'En cours…' : `Solder ${sel.length} facture(s)`}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Bulk action bar */}
      {bulkSelected.size > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px', background: 'var(--brand-50, #eff8ff)', borderBottom: '1px solid var(--brand-200, #bfdbfe)', fontSize: 13 }}>
          <span style={{ fontWeight: 600, color: 'var(--brand-700)' }}>{bulkSelected.size} facture(s) sélectionnée(s)</span>
          <button className="btn btn--brand btn--sm" onClick={() => setBulkConfirm(true)}>
            <I.Wallet style={{ width: 13, height: 13 }} /> Solder la sélection
          </button>
          <button className="btn btn--ghost btn--sm" onClick={() => setBulkSelected(new Set())}>Désélectionner tout</button>
          {bulkMsg && <span style={{ color: 'var(--ok-600)', fontWeight: 600 }}>{bulkMsg}</span>}
        </div>
      )}

      <table className="tbl" style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0 }}>
        <thead>
          <tr>
            <th style={{ borderRadius: 0, width: 36 }}></th>
            <th>{t.common.date}</th>
            <th>{t.payments.table.client}</th>
            <th>{/* TODO: i18n — no "Cargaison" key in t.payments.table */}Cargaison</th>
            <th>{/* TODO: i18n — no "Colis" key in t.payments.table */}Colis</th>
            <th style={{ textAlign: 'right' }}>{/* TODO: i18n — no "Facturé" key, closest is t.payments.table.amount */}Facturé</th>
            <th>{t.common.status}</th>
            <th>{t.payments.table.reference}</th>
            <th style={{ borderRadius: 0, width: 140 }}></th>
          </tr>
        </thead>
        <tbody>
          {loading && [1,2,3,4,5].map(i => (
            <tr key={i}>
              <td></td>
              <td><Skel w={72} h={12} /></td>
              <td><Skel w={100} h={13} style={{ marginBottom: 4 }} /><Skel w={80} h={10} /></td>
              <td><Skel w={64} h={13} /></td>
              <td><Skel w={80} h={13} /></td>
              <td><Skel w={60} h={13} style={{ marginLeft: 'auto' }} /></td>
              <td><Skel w={70} h={20} r={999} /></td>
              <td><Skel w={60} h={12} /></td>
              <td><Skel w={80} h={26} r={6} /></td>
            </tr>
          ))}
          {!loading && filtered.length === 0 && (
            <tr><td colSpan={9} style={{ textAlign: 'center', padding: 40, color: 'var(--ink-400)', fontSize: 13 }}>Aucun paiement</td></tr>
          )}
          {!loading && filtered.flatMap(p => {
            const s = PAY_STATUS[p.status] ?? { label: p.status, cls: 'neutral' };
            const suppAmt = p.confirmedPriceXaf != null && p.adjustmentStatus === 'pending'
              ? Math.max(0, p.confirmedPriceXaf - (p.priceXaf ?? p.amount ?? 0))
              : 0;
            const suppAmtPaid = p.confirmedPriceXaf != null && p.adjustmentStatus === 'paid'
              ? Math.max(0, p.confirmedPriceXaf - (p.priceXaf ?? p.amount ?? 0))
              : 0;
            const hasChildRow = suppAmt > 0 || suppAmtPaid > 0;
            const canSelect = isEnCours(p);

            const mainRow = (
              <tr key={p.id} style={{ borderBottom: hasChildRow ? 'none' : undefined, background: bulkSelected.has(p.id) ? 'var(--brand-25, #f8fbff)' : undefined }}>
                <td style={{ width: 36, textAlign: 'center' }}>
                  {canSelect && (
                    <input type="checkbox" checked={bulkSelected.has(p.id)}
                      onChange={() => toggleBulk(p.id)}
                      style={{ cursor: 'pointer', accentColor: 'var(--brand-600)' }} />
                  )}
                </td>
                <td className="mono" style={{ fontSize: 12, color: 'var(--ink-500)' }}>{p.date}</td>
                <td>
                  <div style={{ fontWeight: 600 }}>{p.recipName}</div>
                  <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-400)' }}>{p.recipPhone}</div>
                </td>
                <td className="mono" style={{ fontSize: 12, fontWeight: 600 }}>{p.campaign}</td>
                <td className="mono" style={{ fontSize: 12, fontWeight: 600 }}>{p.parcel}</td>
                <td style={{ textAlign: 'right' }}>
                  <div>
                    <span className="mono" style={{ fontWeight: 700 }}>{fmt(p.invoiced ?? p.due ?? 0, 'CAD')}</span>
                  </div>
                  {p.status !== 'paid' && p.status !== 'completed' && p.status !== 'cancelled' && p.status !== 'written_off' && (
                    <div style={{ fontSize: 11, marginTop: 2 }}>
                      {(p.collected ?? 0) > 0
                        ? <><span style={{ color: 'var(--ok-600)', fontWeight: 600 }}>{(p.collected).toLocaleString('fr')} reçu</span>
                            {' · '}<span style={{ color: 'var(--bad-500)', fontWeight: 600 }}>{(p.remaining ?? 0).toLocaleString('fr')} restant</span></>
                        : <span style={{ color: 'var(--bad-500)' }}>rien reçu</span>
                      }
                    </div>
                  )}
                </td>
                <td><span className={'badge badge--dot badge--' + s.cls}>{s.label}</span></td>
                <td className="mono" style={{ fontSize: 12, color: 'var(--ink-500)' }}>{p.interacRef ?? '—'}</td>
                <td>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'flex-end' }}>
                    <button className="btn btn--ghost btn--xs" title="Voir la facture"
                      onClick={() => setInvoiceParcelId(p.parcelId)} style={{ padding: '4px 8px' }}>
                      <I.FileText style={{ width: 13, height: 13 }} />
                    </button>
                    <button className="btn btn--ghost btn--xs" title="Historique des manipulations"
                      onClick={() => openHistory(p)} style={{ padding: '4px 8px' }}>
                      <I.History style={{ width: 13, height: 13 }} />
                    </button>
                    {p.status === 'cancelled' ? (
                      <span style={{ fontSize: 12, color: 'var(--ink-400)' }}>—</span>
                    ) : p.status === 'written_off' ? (
                      <span style={{ fontSize: 12, color: 'var(--ink-400)' }}>Soldé à la clôture</span>
                    ) : p.status === 'paid' || p.status === 'completed' ? (
                      <span style={{ fontSize: 12, color: 'var(--ok-600)' }}>✓ {t.paymentStatus.completed}</span>
                    ) : can('payments', 'validate') ? (
                      <>
                        <button className="btn btn--brand btn--xs" onClick={() => setSettleInvoice(p)}>
                          <I.Wallet />{t.payments.settle}
                        </button>
                        {cancellingId === p.id ? (
                          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                            <span style={{ fontSize: 11, color: 'var(--bad-600)', whiteSpace: 'nowrap' }}>Annuler ?</span>
                            <button className="btn btn--danger btn--xs" disabled={cancelling}
                              onClick={() => cancelPayment(p.id)}>
                              Oui
                            </button>
                            <button className="btn btn--ghost btn--xs" onClick={() => setCancellingId(null)}>Non</button>
                          </div>
                        ) : (
                          <button className="btn btn--ghost btn--xs" title="Annuler ce paiement"
                            onClick={() => setCancellingId(p.id)}
                            style={{ color: 'var(--bad-500)', padding: '4px 8px' }}>
                            ✕
                          </button>
                        )}
                      </>
                    ) : (
                      <span style={{ fontSize: 12, color: 'var(--ink-400)' }}>{t.paymentStatus.pending}</span>
                    )}
                  </div>
                </td>
              </tr>
            );

            if (!hasChildRow) return [mainRow];

            // Supplement child row
            const suppRow = suppAmt > 0
              ? (
              <tr key={'sup_' + p.parcelId} style={{ background: 'var(--info-50)', borderBottom: '1px solid var(--info-100)' }}>
                <td style={{ paddingLeft: 24, fontSize: 13, color: 'var(--info-600)' }}>↳</td>
                <td>
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--info-700)' }}>
                    {/* TODO: i18n — no translation key */}Ajustement de prix
                  </span>
                  <span style={{ marginLeft: 6, fontSize: 10, padding: '1px 6px', background: 'var(--info-100)', color: 'var(--info-700)', borderRadius: 4, fontWeight: 700 }}>SUP</span>
                </td>
                <td className="mono" style={{ fontSize: 12, color: 'var(--ink-400)' }}>{p.campaign}</td>
                <td className="mono" style={{ fontSize: 12, color: 'var(--info-700)' }}>{p.parcel}</td>
                <td style={{ textAlign: 'right' }}>
                  <span className="mono" style={{ fontWeight: 700, color: 'var(--info-700)' }}>{fmt(suppAmt, 'CAD')}</span>
                </td>
                <td><span className="badge badge--dot badge--warn">{t.paymentStatus.pending}</span></td>
                <td style={{ color: 'var(--ink-300)', fontSize: 12 }}>—</td>
                <td>
                  <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', alignItems: 'center' }}>
                    <button className="btn btn--ghost btn--xs" title={/* TODO: i18n — no translation key */ "Facture supplément"}
                      onClick={() => setInvoiceParcelId(p.parcelId)} style={{ padding: '4px 8px' }}>
                      <I.FileText style={{ width: 13, height: 13 }} />
                    </button>
                    {can('payments', 'validate') && (
                      <button
                        onClick={() => setSettleInvoice({ ...p, id: 'sup_' + p.parcelId, due: suppAmt, status: 'pending' })}
                        style={{ padding: '4px 12px', borderRadius: 6, border: '1px solid var(--info-600)', background: 'var(--info-50)', color: 'var(--info-700)', cursor: 'pointer', fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
                        <I.Wallet style={{ width: 12, height: 12 }} />{/* TODO: i18n — no translation key */}Régler suppl.
                      </button>
                    )}
                  </div>
                </td>
              </tr>
              ) : (
              // Paid supplement — green "Réglé" row
              <tr key={'sup_' + p.parcelId} style={{ background: '#f0fdf4', borderBottom: '1px solid #bbf7d0' }}>
                <td style={{ paddingLeft: 24, fontSize: 13, color: 'var(--ok-600)' }}>↳</td>
                <td>
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ok-700)' }}>
                    {/* TODO: i18n — no translation key */}Ajustement de prix
                  </span>
                  <span style={{ marginLeft: 6, fontSize: 10, padding: '1px 6px', background: '#dcfce7', color: 'var(--ok-700)', borderRadius: 4, fontWeight: 700 }}>SUP</span>
                </td>
                <td className="mono" style={{ fontSize: 12, color: 'var(--ink-400)' }}>{p.campaign}</td>
                <td className="mono" style={{ fontSize: 12, color: 'var(--ok-700)' }}>{p.parcel}</td>
                <td style={{ textAlign: 'right' }}>
                  <span className="mono" style={{ fontWeight: 700, color: 'var(--ok-700)' }}>{fmt(suppAmtPaid, 'CAD')}</span>
                </td>
                <td><span className="badge badge--dot badge--ok">{t.paymentStatus.completed}</span></td>
                <td style={{ color: 'var(--ink-300)', fontSize: 12 }}>—</td>
                <td>
                  <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', alignItems: 'center' }}>
                    <button className="btn btn--ghost btn--xs" title={/* TODO: i18n — no translation key */ "Facture supplément"}
                      onClick={() => setInvoiceParcelId(p.parcelId)} style={{ padding: '4px 8px' }}>
                      <I.FileText style={{ width: 13, height: 13 }} />
                    </button>
                    <span style={{ fontSize: 12, color: 'var(--ok-600)' }}>✓ {t.paymentStatus.completed}</span>
                  </div>
                </td>
              </tr>
              );

            return [mainRow, suppRow];
          })}
        </tbody>
      </table>
    </>
  );
}

/* ─── Main Payments screen ───────────────────────────────── */

export default function PaymentsScreen({ onNav }) {
  const t = useAdminT();
  const can = useCan();
  const { currency, fmt } = useCurrency();
  const [mainTab, setMainTab]   = useState('transactions');
  const [modal, setModal]       = useState(null);
  const [payments, setPayments] = useState([]);
  const [loadingKpi, setLoadingKpi] = useState(true);

  useEffect(() => {
    fetch('/api/payments').then(r => r.json()).then(d => {
      setPayments(Array.isArray(d) ? d : []);
      setLoadingKpi(false);
    });
  }, []);

  // KPIs — exclude cancelled and written_off payments from all calculations
  const activePayments = payments.filter(p => p.status !== 'cancelled' && p.status !== 'written_off');
  const facture   = activePayments.reduce((s, p) => s + (p.invoiced ?? p.amount ?? 0), 0);
  const percu     = activePayments.reduce((s, p) => s + (p.collected ?? (p.status === 'paid' ? p.amount : 0)), 0);
  const impayes   = activePayments.reduce((s, p) => s + (p.remaining ?? (p.status !== 'paid' && p.status !== 'refunded' ? p.amount : 0)), 0);
  const taux      = facture > 0 ? Math.round(percu / facture * 100) : 0;
  const nbImpayes = activePayments.filter(p => (p.remaining ?? 0) > 0).length;

  const reloadKpi = () => {
    fetch('/api/payments').then(r => r.json()).then(d => setPayments(Array.isArray(d) ? d : []));
  };

  return (
    <div className="page">
      <div className="page__head">
        <div>
          <div className="page__title">{t.payments.title}</div>
          <div className="page__sub">{/* TODO: i18n — no translation key */}Transactions reçues et suivi des factures</div>
        </div>
        <div className="page__actions">
          <button className="btn btn--ghost"><I.Download />{t.parcels.exportCsv}</button>
          {can('payments', 'validate') && (
            <button className="btn btn--brand" onClick={() => setModal({})}>
              <I.Plus />{/* TODO: i18n — no "Record payment" key; t.payments.settle is closest */}Enregistrer paiement
            </button>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="stagger" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 18 }}>
        {/* TODO: i18n — KPI labels 'Facturé', 'Perçu', 'Impayés', 'Taux recouvrement' have no keys in t.payments or t.analytics.kpi */}
        <div className="kpi kpi--brand hover-lift">
          <div className="kpi__label">Total facturé</div>
          <div className="kpi__value">{fmt(facture, 'CAD')}</div>
          <div className="kpi__delta">{activePayments.length} facture{activePayments.length !== 1 ? 's' : ''} actives</div>
        </div>
        <div className="kpi kpi--ok hover-lift">
          <div className="kpi__label">Total encaissé</div>
          <div className="kpi__value">{fmt(percu, 'CAD')}</div>
          <Progress pct={taux} />
        </div>
        <div className={`kpi ${impayes > 0 ? 'kpi--bad' : 'kpi--ok'} hover-lift`}>
          <div className="kpi__label">Restant à encaisser</div>
          <div className="kpi__value">{fmt(impayes, 'CAD')}</div>
          <div className="kpi__delta">
            {nbImpayes} facture{nbImpayes !== 1 ? 's' : ''} en attente
          </div>
        </div>
        <div className="kpi hover-lift">
          <div className="kpi__label">Taux d'encaissement</div>
          <div className="kpi__value">{taux}<span style={{ fontSize: 14, color: 'var(--ink-400)' }}>%</span></div>
          <Progress pct={taux} />
        </div>
      </div>

      {/* Main tabs */}
      <div style={{ display: 'flex', gap: 0, borderBottom: '1px solid var(--border)', marginBottom: 16 }}>
        {/* TODO: i18n — no translation keys for tab labels 'Paiements reçus' / 'Factures' */}
        {[
          { id: 'transactions', label: 'Paiements reçus', icon: '💳' },
          { id: 'invoices',     label: 'Factures',         icon: '📄' },
        ].map(tabItem => (
          <button key={tabItem.id}
            onClick={() => setMainTab(tabItem.id)}
            style={{
              padding: '11px 20px', border: 'none', cursor: 'pointer',
              background: 'none', fontSize: 13.5, fontWeight: mainTab === tabItem.id ? 700 : 400,
              color: mainTab === tabItem.id ? 'var(--brand-700)' : 'var(--ink-500)',
              borderBottom: mainTab === tabItem.id ? '2px solid var(--brand-500)' : '2px solid transparent',
              marginBottom: -1,
            }}>
            {tabItem.icon} {tabItem.label}
          </button>
        ))}
      </div>

      {mainTab === 'transactions' && (
        <TransactionsTab key="tx" onRecord={() => setModal({})} onNav={onNav} />
      )}
      {mainTab === 'invoices' && (
        <InvoicesTab key="inv" onReload={reloadKpi} onNav={onNav} />
      )}

      {modal !== null && (
        <RecordPaymentModal
          preselectedClient={modal.preselectedClient || null}
          preselectedPaymentId={modal.preselectedPaymentId || null}
          onClose={() => setModal(null)}
          onSave={(txId) => { setModal(null); reloadKpi(); if (txId && onNav) onNav('/admin/receipts/' + txId); }}
        />
      )}
    </div>
  );
}
