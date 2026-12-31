import { useState } from 'react';
import { Modal } from './Shell.jsx';

/**
 * Modale de remise en attente d'un paiement encaissé par erreur.
 * Props:
 *   payment  – objet { id, amount? }  ou null
 *   label    – texte identifiant le paiement (ex: code colis)
 *   onClose  – fermer sans action
 *   onDone   – appelé après succès (refresh côté parent)
 */
export default function RevertPaymentModal({ payment, label, onClose, onDone }) {
  const [reason, setReason]   = useState('');
  const [loading, setLoading] = useState(false);
  const [err, setErr]         = useState('');

  if (!payment) return null;

  const submit = async () => {
    if (!reason.trim()) { setErr('Le motif est obligatoire.'); return; }
    setLoading(true); setErr('');
    const res = await fetch(`/api/payments/${payment.id}`, {
      method:  'PUT',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ status: 'pending', reason }),
    });
    setLoading(false);
    if (res.ok) { onDone?.(); onClose(); }
    else {
      const d = await res.json().catch(() => ({}));
      setErr(d.error || 'Erreur lors de la remise en attente.');
    }
  };

  return (
    <Modal title="Annuler un paiement encaisse" onClose={onClose} width={440}>
      <div style={{ padding: '0 24px 24px' }}>
        <p style={{ margin: '0 0 16px', color: 'var(--ink-600)', fontSize: 14, lineHeight: 1.5 }}>
          Le paiement <strong>{label}</strong> sera remis en{' '}
          <span style={{ fontWeight: 600, color: 'var(--warn-600)' }}>En cours</span>.<br />
          Cette action est tracee dans le journal.
        </p>
        <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
          Motif <span style={{ color: 'var(--bad-500)' }}>*</span>
        </label>
        <textarea
          className="input"
          rows={3}
          placeholder="Ex : saisi par erreur, doublon, mauvais client..."
          value={reason}
          onChange={e => { setReason(e.target.value); setErr(''); }}
          style={{ width: '100%', resize: 'vertical' }}
          autoFocus
        />
        {err && <p style={{ marginTop: 8, color: 'var(--bad-600)', fontSize: 13 }}>{err}</p>}
        <div style={{ display: 'flex', gap: 8, marginTop: 16, justifyContent: 'flex-end' }}>
          <button className="btn btn--ghost" onClick={onClose}>Annuler</button>
          <button className="btn btn--danger" disabled={loading || !reason.trim()} onClick={submit}>
            {loading ? 'En cours...' : 'Remettre en attente'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
