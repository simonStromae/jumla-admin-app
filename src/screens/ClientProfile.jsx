'use client';
import { useState, useEffect } from 'react';
import { signOut } from 'next-auth/react';
import I from '../components/Icons.jsx';
import { useT } from '../lib/i18n';
import { useAdminT } from '../lib/useAdminT.js';
import PhoneInput from '../components/PhoneInput.jsx';

const ADDR_KEY = 'jumla_addresses';

function loadAddresses() {
  try {
    return JSON.parse(localStorage.getItem(ADDR_KEY) || '[]');
  } catch {
    return [];
  }
}

function saveAddresses(list) {
  localStorage.setItem(ADDR_KEY, JSON.stringify(list));
}

const fieldStyle = { marginBottom: 14 };
const btnGhost = { padding: '7px 14px', borderRadius: 8, border: '1px solid var(--border)', fontWeight: 600, fontSize: 12.5, cursor: 'pointer', background: 'transparent', color: 'var(--ink-600)' };

const UPGRADE_TYPE_LABELS = {
  commercial: 'Commercial',
  partenaire: 'Partenaire / Groupeur',
};

export default function ClientProfile() {
  const t = useT();
  const adminT = useAdminT();

  // --- Profile info ---
  const [profile, setProfile] = useState({ name: '', email: '', phone: '', city: '' });
  const [clientType, setClientType] = useState(null);
  const [partnerPricing, setPartnerPricing] = useState(null);

  // --- Upgrade request ---
  const [upgradeRequest, setUpgradeRequest] = useState(undefined); // undefined = loading
  const [showUpgradeForm, setShowUpgradeForm] = useState(false);
  const [upgradeType, setUpgradeType] = useState('commercial');
  const [upgradeCompany, setUpgradeCompany] = useState('');
  const [upgradeBilling, setUpgradeBilling] = useState('');
  const [upgradeSaving, setUpgradeSaving] = useState(false);
  const [upgradeMsg, setUpgradeMsg] = useState('');
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');

  useEffect(() => {
    fetch('/api/me/profile')
      .then(r => r.json())
      .then(d => {
        setProfile({ name: d.name ?? '', email: d.email ?? '', phone: d.phone ?? '', city: d.city ?? '' });
        setClientType(d.clientType ?? null);
        setPartnerPricing({
          rateCadPerKg:    d.partnerRateCadPerKg      ?? null,
          envelopeRateCad: d.partnerEnvelopeRateCad   ?? null,
          marginType:      d.partnerMarginType        ?? null,
          marginValue:     d.partnerMarginValue       ?? null,
          paymentTerms:    d.partnerPaymentTerms      ?? null,
        });
        setAddresses(Array.isArray(d.savedAddresses) ? d.savedAddresses : []);
        setRecipients(Array.isArray(d.savedRecipients) ? d.savedRecipients : []);
        setProfileLoading(false);
      })
      .catch(() => setProfileLoading(false));

    fetch('/api/me/upgrade-request')
      .then(r => r.json())
      .then(d => setUpgradeRequest(d.request ?? null))
      .catch(() => setUpgradeRequest(null));
  }, []);

  const handleUpgradeSubmit = async (e) => {
    e.preventDefault();
    setUpgradeMsg('');
    setUpgradeSaving(true);
    try {
      const res = await fetch('/api/me/upgrade-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestedType: upgradeType, companyName: upgradeCompany || null, billingAddress: upgradeBilling || null }),
      });
      const d = await res.json();
      if (!res.ok) {
        setUpgradeMsg('error:' + (d.error ?? 'Erreur'));
      } else {
        setUpgradeRequest({ requestedType: upgradeType, status: 'pending', adminNote: null, createdAt: new Date().toISOString() });
        setShowUpgradeForm(false);
      }
    } catch {
      setUpgradeMsg('error:Erreur réseau');
    }
    setUpgradeSaving(false);
  };

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setProfileMsg('');
    if (!profile.name.trim()) { setProfileMsg('error:' + t('profile.info.name')); return; }
    setProfileSaving(true);
    try {
      const res = await fetch('/api/me/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: profile.name, phone: profile.phone, city: profile.city }),
      });
      if (!res.ok) {
        const d = await res.json();
        setProfileMsg('error:' + (d.error || t('error.network')));
      } else {
        setProfileMsg('success');
      }
    } catch {
      setProfileMsg('error:' + t('error.network'));
    }
    setProfileSaving(false);
  };

  // --- Addresses (stored in DB) ---
  const [addresses, setAddresses] = useState([]);
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [newAddr, setNewAddr] = useState({ label: '', address: '', apt: '', city: '', province: '', postal: '' });

  // --- Recipients (stored in DB) ---
  const [recipients, setRecipients] = useState([]);
  const [showRecipForm, setShowRecipForm] = useState(false);
  const [newRecip, setNewRecip] = useState({ label: '', name: '', phone: '', city: '' });

  const saveAddressesToDB = async (list) => {
    try {
      await fetch('/api/me/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ savedAddresses: list }),
      });
    } catch {}
  };

  const handleAddAddress = async () => {
    if (!newAddr.address.trim()) return;
    const entry = { ...newAddr, id: Date.now().toString() };
    const updated = [...addresses, entry];
    setAddresses(updated);
    await saveAddressesToDB(updated);
    setNewAddr({ label: '', address: '', apt: '', city: '', province: '', postal: '' });
    setShowAddrForm(false);
  };

  const handleDeleteAddress = async (id) => {
    const updated = addresses.filter(a => a.id !== id);
    setAddresses(updated);
    await saveAddressesToDB(updated);
  };

  const saveRecipientsToDB = async (list) => {
    try {
      await fetch('/api/me/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ savedRecipients: list }),
      });
    } catch {}
  };

  const handleAddRecipient = async () => {
    if (!newRecip.name.trim()) return;
    const entry = { ...newRecip, id: Date.now().toString() };
    const updated = [...recipients, entry];
    setRecipients(updated);
    await saveRecipientsToDB(updated);
    setNewRecip({ label: '', name: '', phone: '', city: '' });
    setShowRecipForm(false);
  };

  const handleDeleteRecipient = async (id) => {
    const updated = recipients.filter(r => r.id !== id);
    setRecipients(updated);
    await saveRecipientsToDB(updated);
  };

  // --- Delete account ---
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteErr, setDeleteErr] = useState('');

  const handleDeleteAccount = async () => {
    setDeleting(true);
    setDeleteErr('');
    try {
      const res = await fetch('/api/client/account', { method: 'DELETE' });
      const d = await res.json();
      if (!res.ok) {
        setDeleteErr(d.error || adminT.common.error);
        setDeleting(false);
        return;
      }
      signOut({ callbackUrl: '/' });
    } catch {
      setDeleteErr(adminT.common.networkError);
      setDeleting(false);
    }
  };

  // --- Password ---
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState('');

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwMsg('');
    if (!pw.currentPassword) { setPwMsg('error:' + t('profile.security.current')); return; }
    if (pw.newPassword.length < 8) { setPwMsg('error:' + t('error.passwordMismatch')); return; }
    if (pw.newPassword !== pw.confirmPassword) { setPwMsg('error:' + t('error.passwordMismatch')); return; }
    setPwSaving(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: pw.currentPassword, newPassword: pw.newPassword }),
      });
      const d = await res.json();
      if (!res.ok) {
        setPwMsg('error:' + (d.error || t('error.network')));
      } else {
        setPwMsg('success');
        setPw({ currentPassword: '', newPassword: '', confirmPassword: '' });
      }
    } catch {
      setPwMsg('error:' + t('error.network'));
    }
    setPwSaving(false);
  };

  return (
    <div style={{ maxWidth: 640, margin: '0 auto' }}>
      <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink-900)', marginBottom: 24 }}>
        {t('profile.title')}
      </div>

      {/* Card 1 — info */}
      <div className="card">
        <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)', marginBottom: 18 }}>{t('profile.info.title')}</div>
        {profileLoading ? (
          <div style={{ fontSize: 13, color: 'var(--ink-400)' }}>{t('loading')}</div>
        ) : (
          <form onSubmit={handleProfileSave}>
            <div style={fieldStyle}>
              <label className="form__label">{t('profile.info.name')}</label>
              <input
                className="input"
                type="text"
                value={profile.name}
                onChange={e => setProfile(p => ({ ...p, name: e.target.value }))}
                placeholder={t('profile.info.namePlaceholder')}
                autoComplete="name"
              />
            </div>
            <div style={fieldStyle}>
              <label className="form__label">{t('profile.info.email')}</label>
              <input
                className="input" style={{ background: 'var(--bg-soft)', color: 'var(--ink-400)', cursor: 'not-allowed' }}
                type="email"
                value={profile.email}
                readOnly
                tabIndex={-1}
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
              <div>
                <label className="form__label">{t('profile.info.phone')}</label>
                <PhoneInput
                  value={profile.phone}
                  onChange={v => setProfile(p => ({ ...p, phone: v }))}
                />
              </div>
              <div>
                <label className="form__label">{t('profile.info.city')}</label>
                <input
                  className="input"
                  type="text"
                  value={profile.city}
                  onChange={e => setProfile(p => ({ ...p, city: e.target.value }))}
                  placeholder={t('profile.info.cityPlaceholder')}
                />
              </div>
            </div>

            {profileMsg && profileMsg !== 'success' && (
              <div className="alert alert--bad">{profileMsg.replace('error:', '')}</div>
            )}
            {profileMsg === 'success' && (
              <div className="alert alert--ok">
                <I.Check style={{ width: 14, height: 14, flexShrink: 0 }} />
                {t('profile.info.saved')}
              </div>
            )}

            <button type="submit" className="btn btn--brand" disabled={profileSaving}>
              {profileSaving ? t('profile.info.saving') : t('profile.info.save')}
            </button>
          </form>
        )}
      </div>

      {/* Card 1b — Upgrade request (standard clients only) */}
      {clientType !== 'partenaire' && clientType !== 'commercial' && upgradeRequest !== undefined && (
        <div className="card">
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)', marginBottom: 14 }}>
            Compte professionnel
          </div>

          {upgradeRequest === null && !showUpgradeForm && (
            <>
              <div style={{ fontSize: 13, color: 'var(--ink-500)', marginBottom: 14 }}>
                Vous êtes actuellement sur un compte standard. Vous pouvez faire une demande pour accéder à un compte commercial ou partenaire.
              </div>
              <button
                onClick={() => setShowUpgradeForm(true)}
                className="btn btn--brand"
                style={{ width: 'auto' }}
              >
                Faire une demande
              </button>
            </>
          )}

          {upgradeRequest === null && showUpgradeForm && (
            <form onSubmit={handleUpgradeSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-500)', display: 'block', marginBottom: 6 }}>Type de compte souhaité</label>
                <div style={{ display: 'flex', gap: 10 }}>
                  {[['commercial','Commercial'],['partenaire','Partenaire / Groupeur']].map(([k, l]) => (
                    <button key={k} type="button" onClick={() => setUpgradeType(k)} style={{
                      flex: 1, padding: '10px 12px', borderRadius: 10,
                      border: `2px solid ${upgradeType === k ? 'var(--brand-500)' : 'var(--border)'}`,
                      background: upgradeType === k ? 'var(--brand-50)' : 'white',
                      color: upgradeType === k ? 'var(--brand-700)' : 'var(--ink-600)',
                      fontSize: 13, fontWeight: 700, cursor: 'pointer',
                    }}>{l}</button>
                  ))}
                </div>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-500)', display: 'block', marginBottom: 5 }}>
                  Raison sociale <span style={{ fontWeight: 400, color: 'var(--ink-400)' }}>(optionnel)</span>
                </label>
                <input
                  value={upgradeCompany}
                  onChange={e => setUpgradeCompany(e.target.value)}
                  placeholder="Ex : SARL Logistique Douala"
                  style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 10, fontSize: 14, boxSizing: 'border-box', outline: 'none' }}
                />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-500)', display: 'block', marginBottom: 5 }}>
                  Adresse de facturation <span style={{ fontWeight: 400, color: 'var(--ink-400)' }}>(optionnel)</span>
                </label>
                <textarea
                  value={upgradeBilling}
                  onChange={e => setUpgradeBilling(e.target.value)}
                  placeholder="Ex : BP 1234, Douala, Cameroun"
                  rows={2}
                  style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 10, fontSize: 14, resize: 'none', boxSizing: 'border-box', outline: 'none' }}
                />
              </div>
              {upgradeMsg && (
                <div style={{ padding: '8px 12px', borderRadius: 8, background: 'var(--bad-50)', color: 'var(--bad-700)', fontSize: 13 }}>
                  {upgradeMsg.replace('error:', '')}
                </div>
              )}
              <div style={{ display: 'flex', gap: 10 }}>
                <button type="button" onClick={() => setShowUpgradeForm(false)} style={{ padding: '10px 16px', borderRadius: 10, border: '1px solid var(--border)', background: 'white', color: 'var(--ink-600)', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
                  Annuler
                </button>
                <button type="submit" disabled={upgradeSaving} className="btn btn--brand" style={{ flex: 1 }}>
                  {upgradeSaving ? 'Envoi…' : 'Envoyer la demande'}
                </button>
              </div>
            </form>
          )}

          {upgradeRequest !== null && upgradeRequest?.status === 'pending' && (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '14px 16px', background: 'var(--info-50,#eef2ff)', borderRadius: 12, border: '1px solid var(--info-200,#c7d2fe)' }}>
              <span style={{ fontSize: 20 }}>⏳</span>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--info-700,#4338ca)' }}>
                  Demande en cours — {UPGRADE_TYPE_LABELS[upgradeRequest.requestedType] ?? upgradeRequest.requestedType}
                </div>
                <div style={{ fontSize: 12, color: 'var(--info-600,#4f46e5)', marginTop: 4 }}>
                  Votre demande est en cours d'examen. Vous recevrez une notification une fois la décision prise.
                </div>
              </div>
            </div>
          )}

          {upgradeRequest !== null && upgradeRequest?.status === 'approved' && (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '14px 16px', background: 'var(--ok-50)', borderRadius: 12, border: '1px solid var(--ok-200)' }}>
              <span style={{ fontSize: 20 }}>✅</span>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ok-700)' }}>
                  Demande approuvée — {UPGRADE_TYPE_LABELS[upgradeRequest.requestedType] ?? upgradeRequest.requestedType}
                </div>
                <div style={{ fontSize: 12, color: 'var(--ok-600)', marginTop: 4 }}>
                  Votre compte a été mis à jour. Reconnectez-vous pour voir les nouvelles fonctionnalités.
                </div>
              </div>
            </div>
          )}

          {upgradeRequest !== null && upgradeRequest?.status === 'rejected' && (
            <div>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '14px 16px', background: 'var(--bad-50)', borderRadius: 12, border: '1px solid var(--bad-200)', marginBottom: 12 }}>
                <span style={{ fontSize: 20 }}>❌</span>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--bad-700)' }}>
                    Demande refusée — {UPGRADE_TYPE_LABELS[upgradeRequest.requestedType] ?? upgradeRequest.requestedType}
                  </div>
                  {upgradeRequest.adminNote && (
                    <div style={{ fontSize: 12, color: 'var(--bad-600)', marginTop: 4 }}>
                      Motif : {upgradeRequest.adminNote}
                    </div>
                  )}
                </div>
              </div>
              <button
                onClick={() => { setUpgradeRequest(null); setShowUpgradeForm(true); }}
                className="btn btn--brand"
                style={{ width: 'auto' }}
              >
                Faire une nouvelle demande
              </button>
            </div>
          )}
        </div>
      )}

      {/* Card 1c — Partner pricing (read-only, partners only) */}
      {clientType === 'partenaire' && partnerPricing && (
        <div className="card">
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)', marginBottom: 18 }}>Tarification partenaire</div>
          {partnerPricing.rateCadPerKg == null ? (
            <div style={{ fontSize: 13, color: 'var(--ink-400)', padding: '8px 0' }}>
              Aucun tarif configuré. Contactez-nous pour le définir.
            </div>
          ) : (() => {
            const rate = partnerPricing.rateCadPerKg;
            const mv   = partnerPricing.marginValue ?? 0;
            const mt   = partnerPricing.marginType  ?? 'fixed';
            const resel = rate + (mt === 'fixed' ? mv : rate * mv / 100);
            const TERMS = { on_shipment: "À l'expédition", net7: 'Net 7 j', net15: 'Net 15 j', net30: 'Net 30 j' };
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                  <div style={{ background: 'var(--bg-soft)', borderRadius: 8, padding: '12px 14px' }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-500)', textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: 4 }}>Tarif négocié</div>
                    <div style={{ fontSize: 17, fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--ink-900)' }}>{rate.toFixed(2)} CAD/kg</div>
                  </div>
                  {partnerPricing.envelopeRateCad != null && (
                    <div style={{ background: 'var(--bg-soft)', borderRadius: 8, padding: '12px 14px' }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-500)', textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: 4 }}>Tarif enveloppe</div>
                      <div style={{ fontSize: 17, fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--ink-900)' }}>{partnerPricing.envelopeRateCad.toFixed(2)} CAD</div>
                    </div>
                  )}
                  <div style={{ background: 'var(--brand-50)', borderRadius: 8, padding: '12px 14px' }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--brand-600)', textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: 4 }}>Prix de revente</div>
                    <div style={{ fontSize: 17, fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--brand-700)' }}>{resel.toFixed(2)} CAD/kg</div>
                  </div>
                </div>
                {partnerPricing.paymentTerms && (
                  <div style={{ fontSize: 12, color: 'var(--ink-500)' }}>
                    Conditions de paiement : <strong>{TERMS[partnerPricing.paymentTerms] ?? partnerPricing.paymentTerms}</strong>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* Card 2 — Addresses */}
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)', marginBottom: 18 }}>{t('profile.addresses.title')}</div>
          <button
            type="button"
            style={{ ...btnGhost, height: 30, fontSize: 12 }}
            onClick={() => setShowAddrForm(v => !v)}
          >
            <I.Plus style={{ width: 12, height: 12 }} />
            {t('profile.addresses.add')}
          </button>
        </div>

        {addresses.length === 0 && !showAddrForm && (
          <div style={{ fontSize: 13, color: 'var(--ink-400)', padding: '12px 0' }}>
            {t('profile.addresses.empty')}
          </div>
        )}

        {addresses.map(a => (
          <div key={a.id} style={{
            display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
            padding: '12px 14px', marginBottom: 8,
            background: 'var(--bg-soft)', borderRadius: 8,
            border: '1px solid var(--border-soft)',
          }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              {a.label && (
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-700)', marginBottom: 3 }}>
                  {a.label}
                </div>
              )}
              <div style={{ fontSize: 13, color: 'var(--ink-800)' }}>
                {a.address}{a.apt ? `, apt. ${a.apt}` : ''}
              </div>
              <div style={{ fontSize: 12, color: 'var(--ink-400)', marginTop: 2 }}>
                {[a.city, a.province, a.postal].filter(Boolean).join(', ')}
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleDeleteAddress(a.id)}
              style={{
                background: 'none', border: 'none', cursor: 'pointer',
                color: 'var(--ink-400)', padding: 4, marginLeft: 8, flexShrink: 0,
              }}
              title={t('profile.addresses.delete')}
            >
              <I.Trash style={{ width: 14, height: 14 }} />
            </button>
          </div>
        ))}

        {showAddrForm && (
          <div style={{
            padding: 16, marginTop: 12,
            background: 'var(--bg-soft)', borderRadius: 10,
            border: '1px solid var(--border)',
          }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-800)', marginBottom: 12 }}>
              {t('profile.addresses.new')}
            </div>
            <div style={fieldStyle}>
              <label className="form__label">{t('profile.addresses.label')} <span style={{ fontWeight: 400, color: 'var(--ink-400)' }}>({t('profile.addresses.optional')})</span></label>
              <input className="input" type="text" placeholder={t('profile.addresses.labelPlaceholder')}
                value={newAddr.label} onChange={e => setNewAddr(a => ({ ...a, label: e.target.value }))} />
            </div>
            <div style={fieldStyle}>
              <label className="form__label">{t('profile.addresses.address')}</label>
              <input className="input" type="text" placeholder={t('profile.addresses.addressPlaceholder')}
                value={newAddr.address} onChange={e => setNewAddr(a => ({ ...a, address: e.target.value }))} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
              <div>
                <label className="form__label">{t('profile.addresses.apt')} <span style={{ fontWeight: 400, color: 'var(--ink-400)' }}>({t('profile.addresses.optional')})</span></label>
                <input className="input" type="text" placeholder={t('profile.addresses.aptPlaceholder')}
                  value={newAddr.apt} onChange={e => setNewAddr(a => ({ ...a, apt: e.target.value }))} />
              </div>
              <div>
                <label className="form__label">{t('profile.info.city')}</label>
                <input className="input" type="text" placeholder={t('profile.info.cityPlaceholder')}
                  value={newAddr.city} onChange={e => setNewAddr(a => ({ ...a, city: e.target.value }))} />
              </div>
              <div>
                <label className="form__label">{t('profile.addresses.province')}</label>
                <input className="input" type="text" placeholder="QC"
                  value={newAddr.province} onChange={e => setNewAddr(a => ({ ...a, province: e.target.value }))} />
              </div>
              <div>
                <label className="form__label">{t('profile.addresses.postal')}</label>
                <input className="input" type="text" placeholder="H1A 1A1"
                  value={newAddr.postal} onChange={e => setNewAddr(a => ({ ...a, postal: e.target.value }))} />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn--brand" onClick={handleAddAddress}
                disabled={!newAddr.address.trim()}>
                <I.Check style={{ width: 13, height: 13 }} />
                {t('profile.addresses.addBtn')}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => {
                setShowAddrForm(false);
                setNewAddr({ label: '', address: '', apt: '', city: '', province: '', postal: '' });
              }}>
                {t('profile.addresses.cancel')}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Card 3 — Recipients */}
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)', marginBottom: 18 }}>{t('profile.recipients.title')}</div>
          <button
            type="button"
            style={{ ...btnGhost, height: 30, fontSize: 12 }}
            onClick={() => setShowRecipForm(v => !v)}
          >
            <I.Plus style={{ width: 12, height: 12 }} />
            {t('profile.recipients.add')}
          </button>
        </div>

        {recipients.length === 0 && !showRecipForm && (
          <div style={{ fontSize: 13, color: 'var(--ink-400)', padding: '12px 0' }}>
            {t('profile.recipients.empty')}
          </div>
        )}

        {recipients.map(r => (
          <div key={r.id} style={{
            display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
            padding: '10px 14px', marginBottom: 8,
            background: 'var(--bg-soft)', borderRadius: 8,
            border: '1px solid var(--border-soft)',
          }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              {r.label && (
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-500)', textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: 2 }}>{r.label}</div>
              )}
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-800)' }}>{r.name}</div>
              <div style={{ fontSize: 12, color: 'var(--ink-400)', marginTop: 1 }}>
                {[r.phone, r.city].filter(Boolean).join(' · ')}
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleDeleteRecipient(r.id)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ink-400)', padding: 4, marginLeft: 8, flexShrink: 0 }}
              title={t('profile.recipients.delete')}
            >
              <I.Trash style={{ width: 14, height: 14 }} />
            </button>
          </div>
        ))}

        {showRecipForm && (
          <div style={{ padding: 16, marginTop: 12, background: 'var(--bg-soft)', borderRadius: 10, border: '1px solid var(--border)' }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-800)', marginBottom: 12 }}>{t('profile.recipients.new')}</div>
            <div style={fieldStyle}>
              <label className="form__label">{t('profile.recipients.label')} <span style={{ fontWeight: 400, color: 'var(--ink-400)' }}>({t('profile.recipients.optional')})</span></label>
              <input className="input" type="text" placeholder={t('profile.recipients.labelPlaceholder')}
                value={newRecip.label} onChange={e => setNewRecip(r => ({ ...r, label: e.target.value }))} />
            </div>
            <div style={fieldStyle}>
              <label className="form__label">{t('profile.recipients.name')}</label>
              <input className="input" type="text" placeholder={t('profile.recipients.namePlaceholder')}
                value={newRecip.name} onChange={e => setNewRecip(r => ({ ...r, name: e.target.value }))} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
              <div>
                <label className="form__label">{t('profile.recipients.phone')}</label>
                <PhoneInput
                  value={newRecip.phone}
                  onChange={v => setNewRecip(r => ({ ...r, phone: v }))}
                />
              </div>
              <div>
                <label className="form__label">{t('profile.recipients.city')}</label>
                <input className="input" type="text" placeholder={t('profile.recipients.cityPlaceholder')}
                  value={newRecip.city} onChange={e => setNewRecip(r => ({ ...r, city: e.target.value }))} />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn--brand" onClick={handleAddRecipient} disabled={!newRecip.name.trim()}>
                <I.Check style={{ width: 13, height: 13 }} />
                {t('profile.recipients.addBtn')}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => {
                setShowRecipForm(false);
                setNewRecip({ label: '', name: '', phone: '', city: '' });
              }}>
                {t('profile.recipients.cancel')}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Card 4 — Security */}
      <div className="card">
        <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)', marginBottom: 18 }}>{t('profile.security.title')}</div>
        <form onSubmit={handlePasswordChange}>
          <div style={fieldStyle}>
            <label className="form__label">{t('profile.security.current')}</label>
            <input
              className="input"
              type="password"
              value={pw.currentPassword}
              onChange={e => setPw(p => ({ ...p, currentPassword: e.target.value }))}
              placeholder="••••••••"
              autoComplete="current-password"
            />
          </div>
          <div style={fieldStyle}>
            <label className="form__label">{t('profile.security.new')}</label>
            <input
              className="input"
              type="password"
              value={pw.newPassword}
              onChange={e => setPw(p => ({ ...p, newPassword: e.target.value }))}
              placeholder={t('profile.security.newHint')}
              autoComplete="new-password"
            />
          </div>
          <div style={{ ...fieldStyle, marginBottom: 18 }}>
            <label className="form__label">{t('profile.security.confirm')}</label>
            <input
              className="input"
              type="password"
              value={pw.confirmPassword}
              onChange={e => setPw(p => ({ ...p, confirmPassword: e.target.value }))}
              placeholder="••••••••"
              autoComplete="new-password"
            />
          </div>

          {pwMsg && pwMsg !== 'success' && (
            <div className="alert alert--bad">{pwMsg.replace('error:', '')}</div>
          )}
          {pwMsg === 'success' && (
            <div className="alert alert--ok">
              <I.Check style={{ width: 14, height: 14, flexShrink: 0 }} />
              {t('profile.security.success')}
            </div>
          )}

          <button type="submit" className="btn btn--brand" disabled={pwSaving}>
            {pwSaving ? t('profile.security.updating') : t('profile.security.update')}
          </button>
        </form>
      </div>

      {/* Card 5 — Danger */}
      <div className="card">
        <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)', marginBottom: 18 }}>{t('profile.danger.title')}</div>
        <div style={{ fontSize: 13, color: 'var(--ink-500)', marginBottom: 16 }}>
          {t('profile.danger.logoutHint')}
        </div>
        <button
          type="button"
          className="btn btn--ghost" style={{ color: 'var(--bad-600)', borderColor: 'var(--bad-200)' }}
          onClick={() => signOut({ callbackUrl: '/login' })}
        >
          <I.Logout style={{ width: 14, height: 14 }} />
          {t('profile.danger.logout')}
        </button>

        <div style={{ marginTop: 24, paddingTop: 20, borderTop: '1px solid var(--border-soft)' }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--bad-700)', marginBottom: 6 }}>
            {/* TODO: add profile.danger.deleteTitle key — no exact admin-i18n match */}
            Supprimer mon compte
          </div>
          <div style={{ fontSize: 13, color: 'var(--ink-500)', marginBottom: 14 }}>
            {/* TODO: add profile.danger.deleteDesc key — no exact admin-i18n match */}
            Cette action est irréversible. Votre compte et vos données seront définitivement supprimés.
          </div>
          {deleteErr && (
            <div style={{ ...alertBad, marginBottom: 14 }}>{deleteErr}</div>
          )}
          {!deleteConfirm ? (
            <button type="button" className="btn btn--ghost" style={{ color: 'var(--bad-600)', borderColor: 'var(--bad-200)' }} onClick={() => setDeleteConfirm(true)}>
              <I.Trash style={{ width: 14, height: 14 }} />
              {/* TODO: add profile.danger.deleteBtn key — no exact admin-i18n match */}
              Supprimer mon compte
            </button>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--bad-700)' }}>
                {/* TODO: add profile.danger.confirmMsg key — no exact admin-i18n match */}
                Êtes-vous sûr ? Cette action ne peut pas être annulée.
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  style={{ ...btnDanger, background: 'var(--bad-600)', color: 'white', border: 'none' }}
                  onClick={handleDeleteAccount}
                  disabled={deleting}
                >
                  <I.Trash style={{ width: 14, height: 14 }} />
                  {/* TODO: add profile.danger.deleting key for "Suppression…" — no exact admin-i18n match */}
                  {deleting ? 'Suppression...' : adminT.common.confirm}
                </button>
                <button type="button" className="btn btn--ghost" onClick={() => { setDeleteConfirm(false); setDeleteErr(''); }}>
                  {adminT.common.cancel}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
