'use client';
import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';

const QrScanner = dynamic(() => import('@/src/components/QrScanner.jsx'), { ssr: false });

const STATUS_META = {
  enr: { label: 'Enregistré', color: '#1B4FD8', bg: '#EFF6FF' },
  rec: { label: 'Entrepôt',   color: '#0087A8', bg: '#E0F9FF' },
  pre: { label: 'Préparé',    color: '#059669', bg: '#ECFDF5' },
  exp: { label: 'Expédié',    color: '#7C3AED', bg: '#EDE9FE' },
  tra: { label: 'Transit',    color: '#B45309', bg: '#FFFBEB' },
  apd: { label: 'Arrivée',    color: '#0D9488', bg: '#F0FDFA' },
  dou: { label: 'Douane',     color: '#DC2626', bg: '#FEF2F2' },
  lib: { label: 'Libéré',     color: '#059669', bg: '#ECFDF5' },
  ard: { label: 'Entrepôt.',  color: '#1B4FD8', bg: '#EFF6FF' },
  pdl: { label: 'Prêt',       color: '#10B981', bg: '#ECFDF5' },
  ok:  { label: 'Livré',      color: '#6B7280', bg: '#F4F5F7' },
};

// Quick statuses shown after scan
const QUICK_STATUSES = [
  { id: 'rec', label: '📥 Reçu entrepôt',  color: '#0087A8' },
  { id: 'ard', label: '🏭 Entrepôt dest.', color: '#1B4FD8' },
  { id: 'pdl', label: '✅ Prêt retrait',   color: '#10B981' },
  { id: 'ok',  label: '🎉 Livré',           color: '#6B7280' },
];

export default function AgentScanPage() {
  const router = useRouter();
  const [query,       setQuery]       = useState('');
  const [result,      setResult]      = useState(null);  // parcel found
  const [results,     setResults]     = useState([]);    // multiple results
  const [loading,     setLoading]     = useState(false);
  const [saving,      setSaving]      = useState(false);
  const [error,       setError]       = useState('');
  const [success,     setSuccess]     = useState('');
  const [history,     setHistory]     = useState([]);
  const [showScanner, setShowScanner] = useState(true);  // auto-open camera
  const [chainMode,   setChainMode]   = useState(true);  // scan en chaîne
  const inputRef = useRef(null);

  useEffect(() => {
    try {
      const h = JSON.parse(localStorage.getItem('agent_scan_history') || '[]');
      setHistory(h);
    } catch {}
  }, []);

  const pushHistory = (code) => {
    setHistory(prev => {
      const next = [code, ...prev.filter(c => c !== code)].slice(0, 10);
      try { localStorage.setItem('agent_scan_history', JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const resetToScan = () => {
    setResult(null);
    setResults([]);
    setError('');
    setSuccess('');
    setQuery('');
    if (chainMode) {
      setTimeout(() => setShowScanner(true), 400);
    }
  };

  const search = async (code) => {
    const q = (code ?? query).trim().toUpperCase();
    if (!q) return;
    setShowScanner(false);
    setLoading(true);
    setError('');
    setResult(null);
    setResults([]);
    try {
      const res = await fetch(`/api/agent/parcels?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!Array.isArray(data) || data.length === 0) {
        setError(`Aucun colis trouvé pour « ${q} »`);
        try { navigator.vibrate?.([80, 60, 80]); } catch {}
      } else if (data.length === 1) {
        pushHistory(q);
        setResult(data[0]);
        try { navigator.vibrate?.(40); } catch {}
      } else {
        setResults(data);
        pushHistory(q);
      }
    } catch {
      setError('Erreur de connexion');
    } finally {
      setLoading(false);
    }
  };

  const applyStatus = async (parcelId, statusId) => {
    setSaving(true);
    setError('');
    try {
      const res = await fetch(`/api/parcels/${parcelId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: statusId }),
      });
      if (!res.ok) {
        const d = await res.json();
        setError(d.error || 'Erreur');
        setSaving(false);
        return;
      }
      const statusLabel = STATUS_META[statusId]?.label ?? statusId;
      setSuccess(`${result?.trackingCode} → ${statusLabel}`);
      try { navigator.vibrate?.(60); } catch {}
      // In chain mode: short delay then reset to scan
      setTimeout(() => resetToScan(), chainMode ? 1200 : 2500);
    } catch {
      setError('Erreur réseau');
    } finally {
      setSaving(false);
    }
  };

  const handleKey = (e) => { if (e.key === 'Enter') search(); };

  const StatusPill = ({ status }) => {
    const m = STATUS_META[status] ?? { label: status, color: '#6B7280', bg: '#F4F5F7' };
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', padding: '2px 7px', borderRadius: 999, fontSize: 11, fontWeight: 700, color: m.color, background: m.bg }}>
        {m.label}
      </span>
    );
  };

  return (
    <div>
      {/* Camera scanner overlay */}
      {showScanner && (
        <QrScanner
          debug
          onScan={(code) => { setShowScanner(false); setQuery(code); search(code); }}
          onClose={() => setShowScanner(false)}
        />
      )}

      {/* Topbar */}
      <div style={{ background: 'white', borderBottom: '1px solid #E5E7EB', padding: '12px 14px', position: 'sticky', top: 0, zIndex: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: '#111827' }}>Scan</div>
          {/* Chain mode toggle */}
          <button
            onClick={() => setChainMode(v => !v)}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              background: chainMode ? '#EFF6FF' : '#F4F5F7',
              color: chainMode ? '#1B4FD8' : '#6B7280',
              border: `1.5px solid ${chainMode ? '#1B4FD8' : '#E5E7EB'}`,
              borderRadius: 8, padding: '4px 10px', fontSize: 11, fontWeight: 700,
              cursor: 'pointer', fontFamily: 'inherit',
            }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <path d="M5 12h14M12 5l7 7-7 7"/>
            </svg>
            Scan en chaîne {chainMode ? 'ON' : 'OFF'}
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={() => { setResult(null); setResults([]); setError(''); setShowScanner(true); }}
            className="agent-btn agent-btn--ghost"
            style={{ flexShrink: 0, minWidth: 48, fontSize: 18, padding: '0 12px' }}
            title="Scanner avec la caméra"
          >
            📷
          </button>
          <input
            ref={inputRef}
            className="agent-input"
            placeholder="Code de suivi…"
            value={query}
            onChange={e => setQuery(e.target.value.toUpperCase())}
            onKeyDown={handleKey}
            style={{ flex: 1, marginBottom: 0, textTransform: 'uppercase', fontFamily: 'monospace', letterSpacing: '.05em' }}
          />
          <button
            onClick={() => search()}
            disabled={loading || !query.trim()}
            className="agent-btn agent-btn--brand"
            style={{ flexShrink: 0, minWidth: 56 }}
          >
            {loading ? '…' : '→'}
          </button>
        </div>
      </div>

      <div style={{ padding: '12px 14px' }}>
        {/* Success banner */}
        {success && (
          <div style={{ background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: 10, padding: '12px 14px', color: '#047857', fontSize: 13, fontWeight: 700, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 16 }}>✓</span> {success}
          </div>
        )}

        {/* Error */}
        {error && !saving && (
          <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 10, padding: '12px 14px', color: '#DC2626', fontSize: 13, fontWeight: 600, marginBottom: 12 }}>
            {error}
            <button onClick={() => { setError(''); setShowScanner(true); }} style={{ marginLeft: 10, background: 'none', border: 'none', color: '#1B4FD8', cursor: 'pointer', fontWeight: 700, fontSize: 12, fontFamily: 'inherit' }}>
              Rescanner →
            </button>
          </div>
        )}

        {/* Single parcel found — quick actions */}
        {result && !success && (
          <div>
            {/* Parcel mini-card */}
            <div style={{ background: 'white', borderRadius: 12, padding: '14px', marginBottom: 12, boxShadow: '0 1px 3px rgba(0,0,0,.07)', borderLeft: `3px solid ${STATUS_META[result.status]?.color ?? '#E5E7EB'}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
                <span style={{ fontFamily: 'monospace', fontSize: 14, fontWeight: 800, color: '#111827' }}>{result.trackingCode}</span>
                <StatusPill status={result.status} />
              </div>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#1F2937', marginBottom: 2 }}>
                {result.recipName || result.client?.name}
              </div>
              <div style={{ fontSize: 11, color: '#6B7280' }}>
                {result.campaign?.code} · {result.weightKg ? `${result.weightKg} kg` : '—'}
              </div>
              {result.payment && result.payment.status !== 'completed' && (
                <div style={{ marginTop: 5, fontSize: 11, color: '#DC2626', fontWeight: 700 }}>
                  ⚠ Paiement en attente · {(result.payment.amount ?? 0).toLocaleString('fr')} CAD
                </div>
              )}
            </div>

            {/* Quick status buttons */}
            <div style={{ fontSize: 11, fontWeight: 700, color: '#374151', letterSpacing: '.04em', textTransform: 'uppercase', marginBottom: 8 }}>
              Mise à jour rapide
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
              {QUICK_STATUSES.map(s => (
                <button key={s.id}
                  disabled={saving || result.status === s.id}
                  onClick={() => applyStatus(result.id, s.id)}
                  style={{
                    padding: '12px 8px', borderRadius: 10,
                    border: result.status === s.id ? `2px solid ${s.color}` : '2px solid #E5E7EB',
                    background: result.status === s.id ? s.color + '15' : 'white',
                    color: result.status === s.id ? s.color : '#374151',
                    fontSize: 13, fontWeight: 700, cursor: result.status === s.id ? 'default' : 'pointer',
                    fontFamily: 'inherit', opacity: saving ? 0.6 : 1,
                    textAlign: 'center',
                  }}
                >
                  {saving ? '…' : s.label}
                  {result.status === s.id && <div style={{ fontSize: 10, fontWeight: 600, marginTop: 2 }}>(actuel)</div>}
                </button>
              ))}
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                onClick={() => router.push(`/agent/parcels/${result.id}`)}
                style={{ flex: 2, padding: '11px', borderRadius: 9, border: '1.5px solid #1B4FD8', background: '#EFF6FF', color: '#1B4FD8', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}
              >
                Voir la fiche →
              </button>
              <button
                onClick={resetToScan}
                style={{ flex: 1, padding: '11px', borderRadius: 9, border: '1px solid #E5E7EB', background: 'white', color: '#6B7280', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}
              >
                ← Scan
              </button>
            </div>
          </div>
        )}

        {/* Multiple results */}
        {results.length > 0 && (
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#6B7280', letterSpacing: '.06em', textTransform: 'uppercase', marginBottom: 8 }}>
              {results.length} résultats
            </div>
            {results.map(p => {
              const m = STATUS_META[p.status] ?? { label: p.status, color: '#6B7280', bg: '#F4F5F7' };
              return (
                <div key={p.id}
                  onClick={() => router.push(`/agent/parcels/${p.id}`)}
                  style={{
                    background: 'white', borderRadius: 12, padding: '12px 14px', marginBottom: 8,
                    boxShadow: '0 1px 3px rgba(0,0,0,.07)', cursor: 'pointer',
                    borderLeft: `3px solid ${m.color}`,
                  }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <span style={{ fontFamily: 'monospace', fontSize: 13, fontWeight: 700, color: '#111827' }}>{p.trackingCode}</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', padding: '2px 7px', borderRadius: 999, fontSize: 11, fontWeight: 700, color: m.color, background: m.bg }}>{m.label}</span>
                  </div>
                  <div style={{ fontSize: 13, color: '#374151', fontWeight: 600 }}>{p.recipName || p.client?.name}</div>
                  <div style={{ fontSize: 11, color: '#6B7280', marginTop: 2 }}>{p.campaign?.code}</div>
                </div>
              );
            })}
          </div>
        )}

        {/* Empty + history state */}
        {!result && results.length === 0 && !error && !success && (
          <div>
            {history.length > 0 ? (
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#6B7280', letterSpacing: '.06em', textTransform: 'uppercase', marginBottom: 8 }}>
                  Recherches récentes
                </div>
                <div style={{ background: 'white', borderRadius: 12, overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,.07)' }}>
                  {history.map((code, i) => (
                    <button key={code} onClick={() => { setQuery(code); search(code); }}
                      style={{
                        width: '100%', display: 'flex', alignItems: 'center', gap: 10,
                        padding: '12px 14px', background: 'none', border: 'none', cursor: 'pointer',
                        borderBottom: i < history.length - 1 ? '1px solid #F4F5F7' : 'none',
                        fontFamily: 'inherit', textAlign: 'left',
                      }}>
                      <span style={{ fontSize: 16, color: '#9CA3AF' }}>↺</span>
                      <span style={{ fontFamily: 'monospace', fontSize: 13, fontWeight: 600, color: '#111827', letterSpacing: '.04em' }}>{code}</span>
                    </button>
                  ))}
                </div>
                <button onClick={() => { setHistory([]); localStorage.removeItem('agent_scan_history'); }}
                  style={{ background: 'none', border: 'none', color: '#9CA3AF', fontSize: 12, cursor: 'pointer', marginTop: 8, fontFamily: 'inherit' }}>
                  Effacer l'historique
                </button>
              </div>
            ) : (
              <div style={{ padding: '48px 20px', textAlign: 'center', color: '#9CA3AF' }}>
                <div style={{ fontSize: 40, marginBottom: 12 }}>📷</div>
                <div style={{ fontSize: 14, fontWeight: 600, color: '#374151', marginBottom: 6 }}>Caméra prête</div>
                <div style={{ fontSize: 13, lineHeight: 1.5 }}>Pointez vers un QR code ou entrez un code de suivi manuellement</div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
