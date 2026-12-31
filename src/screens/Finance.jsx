'use client';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useCurrency } from '../lib/useCurrency.js';
import I from '../components/Icons.jsx';
import { PageLoading } from '../components/Shell.jsx';
const fmt2 = (v) => new Intl.NumberFormat('fr-CA', { maximumFractionDigits: 2, minimumFractionDigits: 2 }).format(v || 0);

function fiscalYearOf(date) {
  const d = new Date(date);
  return d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1;
}
function fiscalLabel(y) { return `${y}–${y + 1}`; }
function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const NAV_ITEMS = [
  { id: 'dashboard',  label: 'Tableau de bord',       icon: I.Activity  },
  { id: 'cashflow',   label: 'Trésorerie',             icon: I.Sparkle   },
  { id: 'posts',      label: 'Postes de coûts',        icon: I.FileText  },
  { id: 'cargo',      label: 'Cargaisons',             icon: I.Plane     },
  { id: 'margin',     label: 'Marge',                  icon: I.Scale     },
  { id: 'finance',    label: 'Gestion des exercices',  icon: I.Archive   },
  { id: 'transport',  label: 'Transport & Douane',     icon: I.Truck     },
  { id: 'routes',     label: 'Rentabilité par ligne',  icon: I.Route     },
  { id: 'budget',     label: 'Budget annuel',          icon: I.Calculator},
  { id: 'payroll',    label: 'Paie Québec',            icon: I.Users     },
  { id: 'hyp',        label: 'Hypothèses / kg',        icon: I.Settings  },
  { id: 'scenarios',  label: 'Scénarios & Break-even', icon: I.Sparkle   },
  { id: 'guide',      label: 'Guide',                  icon: I.Help      },
];

// ─── KPI Card ────────────────────────────────────────────────
function KpiCard({ label, value, sub, color, tileVariant }) {
  return (
    <div className={'kpi' + (tileVariant ? ' kpi--' + tileVariant : '')} style={color ? { borderLeft: `3px solid ${color}` } : undefined}>
      <div className="kpi__label">{label}</div>
      <div className="kpi__value">{value}</div>
      {sub && <div className="kpi__delta">{sub}</div>}
    </div>
  );
}

// ─── Sparkline SVG ───────────────────────────────────────────
function Sparkline({ values, color = 'var(--info-500)', height = 48, width = 220 }) {
  if (!values || values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  const pad = 4;
  const pts = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (width - pad * 2);
    const y = pad + (1 - (v - min) / range) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <svg width={width} height={height} style={{ display: 'block', overflow: 'visible' }}>
      <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {values.map((v, i) => {
        const [x, y] = pts[i].split(',').map(Number);
        return i === values.length - 1
          ? <circle key={i} cx={x} cy={y} r={3} fill={color} />
          : null;
      })}
    </svg>
  );
}

// ─── Dashboard Tab ───────────────────────────────────────────
const MONTHS_FR = ['juil.','août','sept.','oct.','nov.','déc.','janv.','févr.','mars','avr.','mai','juin'];

function DashboardTab({ activeFy }) {
  const { fmt: money } = useCurrency();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch('/api/finance/dashboard' + (activeFy ? '?fy=' + activeFy : ''))
      .then(r => r.json())
      .then(setData)
      .finally(() => setLoading(false));
  }, [activeFy]);

  if (loading) return <PageLoading />;
  if (!data) return null;

  const marginColor = data.marginPct >= 20 ? 'var(--ok-500)' : data.marginPct >= 0 ? 'var(--info-500)' : 'var(--bad-500)';
  const netColor = data.netResult >= 0 ? 'var(--ok-500)' : 'var(--bad-500)';

  const revValues  = (data.byMonth ?? []).map(m => m.revenue);
  const margValues = (data.byMonth ?? []).map(m => m.grossMargin);
  const monthLabels = (data.byMonth ?? []).map(m => {
    const [y, mo] = m.month.split('-').map(Number);
    const idx = mo >= 7 ? mo - 7 : mo + 5;
    return MONTHS_FR[idx];
  });

  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--info-600)', marginBottom: 6 }}>
          Exercice {fiscalLabel(data.fiscalYear)} · YTD au {data.ytdThrough}
        </div>
        <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--ink-900)' }}>Tableau de bord financier</div>
        <div style={{ fontSize: 14, color: 'var(--ink-400)', marginTop: 4 }}>{data.campaignCount} cargaison{data.campaignCount !== 1 ? 's' : ''} dans l{"'"}exercice en cours</div>
      </div>

      {/* Completeness alert */}
      {data.incompleteCampaigns > 0 && (
        <div style={{ background: 'var(--info-50)', border: '1px solid var(--info-200)', borderRadius: 8, padding: '10px 14px', fontSize: 13, color: 'var(--info-700)', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontWeight: 700 }}>⚠ {data.incompleteCampaigns} cargaison{data.incompleteCampaigns > 1 ? 's' : ''} sans coûts variables</span>
          <span style={{ color: 'var(--info-600)' }}>— la marge affichée est provisoire.</span>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 14, marginBottom: 24 }}>
        <KpiCard label="CA facturé YTD" value={money(data.totalRevenueCad)} sub="Paiements reçus" color="var(--info-500)" tileVariant="brand" />
        <KpiCard label="Coûts variables YTD" value={money(data.totalVariableCosts)} sub="Dépenses par cargaison" color="var(--bad-400)" tileVariant="bad" />
        <KpiCard label="Charges fixes YTD" value={money(data.totalFixedCosts)} sub="Frais généraux" color="var(--bad-300)" />
        <KpiCard label="Marge brute YTD" value={data.marginPct !== null ? fmt2(data.marginPct) + ' %' : '—'}
          sub={money(data.grossMargin)} color={marginColor} tileVariant={data.grossMargin >= 0 ? 'ok' : 'bad'} />
        <KpiCard label="Résultat net YTD" value={money(data.netResult)} sub="Après toutes charges" color={netColor} />
      </div>

      {/* Sparklines */}
      {revValues.length >= 2 && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 24 }}>
          {[
            { label: 'Évolution du CA', values: revValues, color: 'var(--info-500)' },
            { label: 'Évolution de la marge brute', values: margValues, color: marginColor },
          ].map(({ label, values, color }) => {
            const hasData = values.some(v => v > 0);
            return (
              <div key={label} style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 10, padding: '14px 16px' }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-500)', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '.05em' }}>{label}</div>
                {hasData ? (
                  <>
                    <Sparkline values={values} color={color} width={320} height={52} />
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--ink-300)', marginTop: 6 }}>
                      {monthLabels.map((ml, i) => (
                        <span key={i} style={{ flex: 1, textAlign: i === 0 ? 'left' : i === monthLabels.length - 1 ? 'right' : 'center' }}>
                          {i === 0 || i === monthLabels.length - 1 ? ml : ''}
                        </span>
                      ))}
                    </div>
                  </>
                ) : (
                  <div style={{ fontSize: 13, color: 'var(--ink-300)', padding: '12px 0' }}>Pas encore de données ce mois-ci.</div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div style={{ background: 'var(--bg-soft)', border: '1px solid var(--border)', borderRadius: 10, padding: 16, fontSize: 13, color: 'var(--ink-500)' }}>
        <strong style={{ color: 'var(--ink-700)' }}>Formule :</strong> CA facturé ({money(data.totalRevenueCad)}) − Coûts variables ({money(data.totalVariableCosts)}) = Marge brute ({money(data.grossMargin)}) − Charges fixes ({money(data.totalFixedCosts)}) = <strong style={{ color: netColor }}>Résultat net {money(data.netResult)}</strong>
      </div>
    </div>
  );
}

// ─── Cashflow Tab ────────────────────────────────────────────
const MONTHS_FR_CF = ['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];

function monthLabel(m) {
  const [y, mo] = m.split('-').map(Number);
  return `${MONTHS_FR_CF[mo - 1]} ${y}`;
}

function CashflowTab({ activeFy }) {
  const { fmt: money } = useCurrency();
  const [data, setData]   = useState(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(null);

  useEffect(() => {
    setLoading(true);
    fetch('/api/finance/cashflow' + (activeFy ? '?fy=' + activeFy : ''))
      .then(r => r.json())
      .then(setData)
      .finally(() => setLoading(false));
  }, [activeFy]);

  if (loading) return <PageLoading />;
  if (!data) return null;

  const { rows } = data;

  const maxRevenue = Math.max(...rows.map(r => r.revenue), 1);

  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--info-600)', marginBottom: 6 }}>
          Projection · 6 prochains mois
        </div>
        <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--ink-900)' }}>Prévisions de trésorerie</div>
        <div style={{ fontSize: 14, color: 'var(--ink-400)', marginTop: 4 }}>
          Entrées attendues (cargaisons) vs sorties prévues (charges fixes + variables)
        </div>
      </div>

      {/* Month cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14, marginBottom: 28 }}>
        {rows.map(row => {
          const isOpen = expanded === row.month;
          const netColor = row.net >= 0 ? 'var(--ok-600)' : 'var(--bad-500)';
          const cumColor = row.cumulative >= 0 ? 'var(--ok-600)' : 'var(--bad-500)';
          const barW = row.revenue > 0 ? Math.min(row.revenue / maxRevenue * 100, 100) : 0;
          return (
            <div key={row.month} style={{
              background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 12,
              borderTop: row.isCurrent ? '3px solid var(--info-500)' : row.isPast ? '3px solid var(--border)' : '3px solid transparent',
              opacity: row.isPast ? 0.75 : 1,
            }}>
              <div style={{ padding: '14px 16px 10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: row.isCurrent ? 'var(--info-600)' : 'var(--ink-500)', textTransform: 'uppercase', letterSpacing: '.06em' }}>
                      {monthLabel(row.month)}{row.isCurrent ? ' · En cours' : row.isPast ? ' · Passé' : ''}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 15, fontWeight: 800, color: netColor }}>{money(row.net)}</div>
                    <div style={{ fontSize: 11, color: 'var(--ink-400)' }}>net du mois</div>
                  </div>
                </div>

                {/* Revenue bar */}
                <div style={{ height: 6, background: 'var(--bg-soft)', borderRadius: 3, marginBottom: 10 }}>
                  <div style={{ height: '100%', width: barW + '%', background: 'var(--info-400)', borderRadius: 3, transition: 'width .3s' }} />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--ink-500)' }}>Entrées attendues</span>
                    <span style={{ fontWeight: 700, color: 'var(--ok-600)', fontVariantNumeric: 'tabular-nums' }}>{row.revenue > 0 ? '+' + money(row.revenue) : '—'}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--ink-500)' }}>Coûts variables</span>
                    <span style={{ color: row.variableCosts > 0 ? 'var(--bad-500)' : 'var(--ink-300)', fontVariantNumeric: 'tabular-nums' }}>{row.variableCosts > 0 ? '−' + money(row.variableCosts) : '—'}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--ink-500)' }}>
                      Charges fixes{row.fixedIsEstimated ? <span style={{ fontSize: 10, color: 'var(--ink-300)', marginLeft: 4 }}>estimé</span> : ''}
                    </span>
                    <span style={{ color: 'var(--bad-400)', fontVariantNumeric: 'tabular-nums' }}>{row.fixedCosts > 0 ? '−' + money(row.fixedCosts) : '—'}</span>
                  </div>
                </div>

                <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span style={{ color: 'var(--ink-400)' }}>Cumul</span>
                  <span style={{ fontWeight: 700, color: cumColor, fontVariantNumeric: 'tabular-nums' }}>{money(row.cumulative)}</span>
                </div>
              </div>

              {/* Expand campaigns */}
              {row.campaigns.length > 0 && (
                <button onClick={() => setExpanded(isOpen ? null : row.month)}
                  style={{ width: '100%', border: 'none', borderTop: '1px solid var(--border)', background: 'var(--bg-soft)', color: 'var(--info-700)', fontSize: 12, fontWeight: 600, padding: '8px 16px', cursor: 'pointer', borderRadius: '0 0 12px 12px', textAlign: 'left' }}>
                  {isOpen ? '▲' : '▼'} {row.campaigns.length} cargaison{row.campaigns.length > 1 ? 's' : ''}
                </button>
              )}

              {isOpen && (
                <div style={{ padding: '10px 16px 12px', borderTop: '1px solid var(--border)', background: 'var(--bg-soft)' }}>
                  {row.campaigns.map(c => (
                    <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '4px 0', borderBottom: '1px solid var(--border)' }}>
                      <span style={{ fontWeight: 600, color: 'var(--ink-700)' }}>{c.code}</span>
                      <span style={{ color: c.hasVariableCosts ? 'var(--ink-700)' : 'var(--ink-300)', fontVariantNumeric: 'tabular-nums' }}>
                        {money(c.revenueCad)}{!c.hasVariableCosts && <span style={{ marginLeft: 4, color: 'var(--info-500)' }}>⚠</span>}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div style={{ background: 'var(--bg-soft)', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 16px', fontSize: 12, color: 'var(--ink-500)', display: 'flex', flexWrap: 'wrap', gap: 16 }}>
        <span><strong>Entrées</strong> : CA des cargaisons arrivant ce mois (paiements reçus + en attente)</span>
        <span><strong>Coûts variables</strong> : montants réels saisis, ou 0 si non renseignés (⚠)</span>
        <span><strong>Charges fixes</strong> : montant saisi pour le mois, ou moyenne des 3 derniers mois si non saisi (mention « estimé »)</span>
      </div>
    </div>
  );
}

// ─── Posts Tab ───────────────────────────────────────────────
function PostsTab() {
  const { fmt: money, currency } = useCurrency();
  const [posts, setPosts] = useState([]);
  const [dataMode, setDataMode] = useState('historical'); // historical | real
  const [realCategory, setRealCategory] = useState('variable'); // variable | fixed
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Variable costs state
  const [campaigns, setCampaigns] = useState([]);
  const [selectedCampaign, setSelectedCampaign] = useState('');
  const [campaignInfo, setCampaignInfo] = useState(null);
  const [cargoCosts, setCargoCosts] = useState({});
  const [cargoLoading, setCargoLoading] = useState(false);

  // Fixed costs state
  const [selectedMonth, setSelectedMonth] = useState(currentMonth());
  const [fixedCosts, setFixedCosts] = useState({});
  const [fixedYtd, setFixedYtd] = useState({});
  const [fixedLoading, setFixedLoading] = useState(false);

  // Add post modal
  const [showAdd, setShowAdd] = useState(false);
  const [addName, setAddName] = useState('');
  const [addType, setAddType] = useState('variable');
  const [adding, setAdding] = useState(false);

  // Edit / delete post
  const [editId, setEditId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [deleteError, setDeleteError] = useState(null); // { id, msg }

  const saveTimer = useRef({});

  useEffect(() => {
    Promise.all([
      fetch('/api/finance/posts').then(r => r.json()),
      fetch('/api/campaigns').then(r => r.json()),
    ]).then(([p, c]) => {
      setPosts(p);
      const list = Array.isArray(c) ? c : (c.campaigns ?? []);
      setCampaigns(list.filter(x => !x.deletedAt).sort((a, b) =>
        new Date(b.departureDate || b.createdAt) - new Date(a.departureDate || a.createdAt)));
    }).finally(() => setLoading(false));
  }, []);

  const loadCargoCosts = useCallback((campaignId) => {
    if (!campaignId) return;
    setCargoLoading(true);
    fetch(`/api/finance/cargo-costs/${campaignId}`)
      .then(r => r.json())
      .then(d => {
        setCampaignInfo(d.campaign);
        setCargoCosts(d.costs || {});
      })
      .finally(() => setCargoLoading(false));
  }, []);

  const loadFixedCosts = useCallback((month) => {
    setFixedLoading(true);
    fetch(`/api/finance/fixed-costs/${month}`)
      .then(r => r.json())
      .then(d => {
        setFixedCosts(d.costs || {});
        setFixedYtd(d.ytd || {});
      })
      .finally(() => setFixedLoading(false));
  }, []);

  useEffect(() => { if (selectedCampaign) loadCargoCosts(selectedCampaign); }, [selectedCampaign, loadCargoCosts]);
  useEffect(() => { if (dataMode === 'real' && realCategory === 'fixed') loadFixedCosts(selectedMonth); }, [dataMode, realCategory, selectedMonth, loadFixedCosts]);

  const handleCargoCostChange = (postId, raw) => {
    const val = raw === '' ? null : parseFloat(raw);
    setCargoCosts(prev => ({ ...prev, [postId]: val === null ? undefined : val }));
    clearTimeout(saveTimer.current[postId]);
    saveTimer.current[postId] = setTimeout(() => {
      fetch(`/api/finance/cargo-costs/${selectedCampaign}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ costs: { [postId]: val } }),
      });
    }, 600);
  };

  const handleFixedCostChange = (postId, raw) => {
    const val = raw === '' ? null : parseFloat(raw);
    setFixedCosts(prev => ({ ...prev, [postId]: val === null ? undefined : val }));
    clearTimeout(saveTimer.current[`f${postId}`]);
    saveTimer.current[`f${postId}`] = setTimeout(() => {
      fetch(`/api/finance/fixed-costs/${selectedMonth}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [postId]: val }),
      });
    }, 600);
  };

  const handleAddPost = async () => {
    if (!addName.trim()) return;
    setAdding(true);
    const r = await fetch('/api/finance/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: addName.trim(), type: addType }),
    });
    const p = await r.json();
    setPosts(prev => [...prev, p]);
    setAddName(''); setShowAdd(false); setAdding(false);
  };

  const handleRenamePost = async (id) => {
    if (!editName.trim()) return;
    setEditSaving(true);
    const r = await fetch(`/api/finance/posts/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: editName.trim() }),
    });
    const updated = await r.json();
    setPosts(prev => prev.map(p => p.id === id ? { ...p, name: updated.name } : p));
    setEditId(null); setEditSaving(false);
  };

  const handleDeletePost = async (id) => {
    setDeleteError(null);
    const r = await fetch(`/api/finance/posts/${id}`, { method: 'DELETE' });
    if (r.ok) {
      setPosts(prev => prev.filter(p => p.id !== id));
    } else {
      const data = await r.json();
      setDeleteError({ id, msg: data.error ?? 'Erreur lors de la suppression' });
    }
  };

  const variablePosts = posts.filter(p => p.type === 'variable');
  const fixedPosts    = posts.filter(p => p.type === 'fixed');

  const filtered = (dataMode === 'real'
    ? (realCategory === 'variable' ? variablePosts : fixedPosts)
    : posts.filter(p => p.type !== 'excluded')
  ).filter(p => !search || p.name.toLowerCase().includes(search.toLowerCase()));

  const totalHistorical = filtered.reduce((s, p) => s + (p.historicalAmt || 0), 0);

  // Compute margin for variable tab
  const totalVariable = variablePosts.reduce((s, p) => s + (cargoCosts[p.id] ?? 0), 0);
  const revCad = campaignInfo?.revenueCad ?? 0;
  const wKg    = campaignInfo?.weightKg ?? 0;
  const grossMargin = revCad > 0 ? revCad - totalVariable : null;
  const marginPct   = grossMargin !== null && revCad > 0 ? grossMargin / revCad * 100 : null;

  const totalFixed = fixedPosts.reduce((s, p) => s + (fixedCosts[p.id] ?? 0), 0);
  const totalFixedYtd = fixedPosts.reduce((s, p) => s + (fixedYtd[p.id] ?? 0), 0);

  if (loading) return <PageLoading />;

  const s = { // table cell styles
    th: { padding: '10px 12px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', color: 'var(--ink-400)', background: 'var(--bg-soft)', whiteSpace: 'nowrap', textAlign: 'left' },
    td: { padding: '8px 12px', fontSize: 13, borderBottom: '1px solid var(--border)', color: 'var(--ink-700)' },
    num: { textAlign: 'right', fontVariantNumeric: 'tabular-nums' },
    input: { border: '1px solid var(--border)', borderRadius: 6, padding: '5px 8px', fontSize: 13, width: '100%', background: 'var(--white)', color: 'var(--ink-900)', textAlign: 'right' },
  };

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--ink-900)' }}>Postes de coûts</div>
          <div style={{ fontSize: 14, color: 'var(--ink-400)', marginTop: 4 }}>
            {variablePosts.length} postes variables · {fixedPosts.length} postes fixes
          </div>
        </div>
        <button className="btn btn--brand" onClick={() => setShowAdd(true)}>
          + Ajouter un poste
        </button>
      </div>

      {/* Mode toggle */}
      <div style={{ display: 'flex', gap: 6, background: 'var(--bg-soft)', border: '1px solid var(--border)', borderRadius: 10, padding: 5, width: 'fit-content', marginBottom: 20 }}>
        {[['historical', 'Historique'], ['real', 'Réel']].map(([m, label]) => (
          <button key={m} onClick={() => setDataMode(m)} style={{
            border: 'none', borderRadius: 7, padding: '9px 18px', cursor: 'pointer', fontSize: 14, fontWeight: 700,
            background: dataMode === m ? 'var(--brand-gradient)' : 'transparent',
            color: dataMode === m ? '#fff' : 'var(--ink-600)',
          }}>{label}</button>
        ))}
      </div>

      {/* Real mode: category tabs */}
      {dataMode === 'real' && (
        <div style={{ display: 'flex', gap: 6, marginBottom: 20 }}>
          {[['variable', 'Coûts variables'], ['fixed', 'Coûts fixes']].map(([c, label]) => (
            <button key={c} onClick={() => setRealCategory(c)} style={{
              border: `2px solid ${realCategory === c ? 'var(--info-500)' : 'var(--border)'}`,
              borderRadius: 8, padding: '8px 16px', cursor: 'pointer', fontSize: 13, fontWeight: 700,
              background: realCategory === c ? 'var(--info-50)' : 'var(--white)',
              color: realCategory === c ? 'var(--info-700)' : 'var(--ink-500)',
            }}>{label}</button>
          ))}
        </div>
      )}

      {/* Variable costs: cargo selector + summary */}
      {dataMode === 'real' && realCategory === 'variable' && (
        <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 12, padding: 18, marginBottom: 20 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-700)', marginBottom: 10 }}>Cargaison</div>
          <select value={selectedCampaign} onChange={e => setSelectedCampaign(e.target.value)}
            style={{ width: '100%', maxWidth: 520, padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 14, fontWeight: 600, background: 'var(--white)', color: 'var(--ink-900)' }}>
            <option value="">— Sélectionner une cargaison —</option>
            {campaigns.map(c => (
              <option key={c.id} value={c.id}>
                {c.code} · {c.from && c.to ? `${c.from} → ${c.to}` : ''} · {c.departureDate ? new Date(c.departureDate).toLocaleDateString('fr-CA') : '—'}
              </option>
            ))}
          </select>

          {campaignInfo && !cargoLoading && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 12, marginTop: 14 }}>
              <div style={{ background: 'var(--bg-soft)', borderRadius: 8, padding: '10px 14px' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-400)', textTransform: 'uppercase', marginBottom: 4 }}>CA facturé</div>
                <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--ink-900)' }}>{money(campaignInfo.revenueCad)}</div>
                {campaignInfo.revenueCadIsOverride && <div style={{ fontSize: 11, color: 'var(--info-600)' }}>Valeur manuelle</div>}
              </div>
              <div style={{ background: 'var(--bg-soft)', borderRadius: 8, padding: '10px 14px' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-400)', textTransform: 'uppercase', marginBottom: 4 }}>Coûts variables</div>
                <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--ink-900)' }}>{money(totalVariable)}</div>
              </div>
              {grossMargin !== null && (
                <div style={{ background: grossMargin >= 0 ? 'var(--ok-50)' : 'var(--bad-50)', borderRadius: 8, padding: '10px 14px' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-400)', textTransform: 'uppercase', marginBottom: 4 }}>Marge brute</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: grossMargin >= 0 ? 'var(--ok-600)' : 'var(--bad-600)' }}>
                    {money(grossMargin)} ({fmt2(marginPct)} %)
                  </div>
                </div>
              )}
              {wKg > 0 && totalVariable > 0 && (
                <div style={{ background: 'var(--bg-soft)', borderRadius: 8, padding: '10px 14px' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-400)', textTransform: 'uppercase', marginBottom: 4 }}>Coût / kg</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--ink-900)' }}>{fmt2(totalVariable / wKg)} {currency}</div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Fixed costs: month selector + YTD summary */}
      {dataMode === 'real' && realCategory === 'fixed' && (
        <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 12, padding: 18, marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-700)', marginBottom: 6 }}>Mois</div>
              <input type="month" value={selectedMonth} onChange={e => setSelectedMonth(e.target.value)}
                style={{ padding: '8px 12px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 14, background: 'var(--white)', color: 'var(--ink-900)' }} />
            </div>
            <div style={{ background: 'var(--bg-soft)', borderRadius: 8, padding: '10px 16px' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-400)', textTransform: 'uppercase', marginBottom: 2 }}>Total du mois</div>
              <div style={{ fontSize: 17, fontWeight: 800 }}>{money(totalFixed)}</div>
            </div>
            <div style={{ background: 'var(--bg-soft)', borderRadius: 8, padding: '10px 16px' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-400)', textTransform: 'uppercase', marginBottom: 2 }}>Cumul YTD</div>
              <div style={{ fontSize: 17, fontWeight: 800 }}>{money(totalFixedYtd)}</div>
            </div>
          </div>
        </div>
      )}

      {/* Search */}
      <div style={{ marginBottom: 12 }}>
        <input placeholder="Rechercher un poste…" value={search} onChange={e => setSearch(e.target.value)}
          style={{ width: '100%', maxWidth: 360, padding: '9px 12px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 14, background: 'var(--white)', color: 'var(--ink-900)' }} />
      </div>

      {/* Posts table */}
      {(dataMode === 'historical' || (dataMode === 'real' && (realCategory === 'variable' ? true : true))) && (
        <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto', maxHeight: 560 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 520 }}>
              <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                <tr>
                  <th style={s.th}>#</th>
                  <th style={s.th}>Poste de coûts</th>
                  {dataMode === 'historical' && <th style={{ ...s.th, textAlign: 'right' }}>Montant historique</th>}
                  {dataMode === 'real' && realCategory === 'variable' && <th style={{ ...s.th, textAlign: 'right' }}>Montant réel (CAD)</th>}
                  {dataMode === 'real' && realCategory === 'fixed' && (
                    <>
                      <th style={{ ...s.th, textAlign: 'right' }}>Mois {selectedMonth}</th>
                      <th style={{ ...s.th, textAlign: 'right' }}>Cumul YTD</th>
                    </>
                  )}
                  <th style={{ ...s.th, width: 72 }}></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(post => (
                  <tr key={post.id} style={{ background: 'var(--white)' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-soft)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'var(--white)'}>
                    <td style={{ ...s.td, color: 'var(--ink-300)', fontSize: 11, width: 40 }}>{post.id}</td>
                    <td style={s.td}>
                      {editId === post.id ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <input autoFocus value={editName} onChange={e => setEditName(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter') handleRenamePost(post.id); if (e.key === 'Escape') setEditId(null); }}
                            style={{ flex: 1, padding: '4px 8px', border: '1px solid var(--info-400)', borderRadius: 6, fontSize: 13, fontWeight: 600 }} />
                          <button onClick={() => handleRenamePost(post.id)} disabled={editSaving}
                            style={{ background: 'var(--ok-500)', color: '#fff', border: 'none', borderRadius: 6, padding: '4px 10px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                            {editSaving ? '…' : '✓'}
                          </button>
                          <button onClick={() => setEditId(null)}
                            style={{ background: 'var(--bg-soft)', color: 'var(--ink-500)', border: '1px solid var(--border)', borderRadius: 6, padding: '4px 8px', fontSize: 12, cursor: 'pointer' }}>
                            ✕
                          </button>
                        </div>
                      ) : (
                        <>
                          <span style={{ fontWeight: 600 }}>{post.name}</span>
                          {post.customAdded && <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, background: 'var(--info-100)', color: 'var(--info-700)', borderRadius: 999, padding: '2px 6px' }}>personnalisé</span>}
                          {deleteError?.id === post.id && (
                            <div style={{ fontSize: 11, color: 'var(--bad-600)', marginTop: 2 }}>{deleteError.msg}</div>
                          )}
                        </>
                      )}
                    </td>
                    {dataMode === 'historical' && (
                      <td style={{ ...s.td, ...s.num }}>{post.historicalAmt !== 0 ? money(post.historicalAmt) : <span style={{ color: 'var(--ink-300)' }}>—</span>}</td>
                    )}
                    {dataMode === 'real' && realCategory === 'variable' && (
                      <td style={{ ...s.td, ...s.num, width: 160 }}>
                        {selectedCampaign ? (
                          <input type="number" step="0.01" placeholder="—"
                            value={cargoCosts[post.id] !== undefined ? cargoCosts[post.id] : ''}
                            onChange={e => handleCargoCostChange(post.id, e.target.value)}
                            style={s.input} />
                        ) : <span style={{ color: 'var(--ink-300)' }}>Choisir une cargaison</span>}
                      </td>
                    )}
                    {dataMode === 'real' && realCategory === 'fixed' && (
                      <>
                        <td style={{ ...s.td, ...s.num, width: 160 }}>
                          {fixedLoading ? '…' : (
                            <input type="number" step="0.01" placeholder="—"
                              value={fixedCosts[post.id] !== undefined ? fixedCosts[post.id] : ''}
                              onChange={e => handleFixedCostChange(post.id, e.target.value)}
                              style={s.input} />
                          )}
                        </td>
                        <td style={{ ...s.td, ...s.num, fontWeight: 700 }}>
                          {fixedYtd[post.id] ? money(fixedYtd[post.id]) : <span style={{ color: 'var(--ink-300)' }}>—</span>}
                        </td>
                      </>
                    )}
                    <td style={{ ...s.td, width: 72, textAlign: 'right' }}>
                      {editId !== post.id && (
                        <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
                          <button title="Renommer" onClick={() => { setEditId(post.id); setEditName(post.name); setDeleteError(null); }}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ink-400)', padding: '3px 5px', borderRadius: 5, fontSize: 14 }}
                            onMouseEnter={e => e.currentTarget.style.color = 'var(--info-600)'}
                            onMouseLeave={e => e.currentTarget.style.color = 'var(--ink-400)'}>
                            ✎
                          </button>
                          {post.customAdded && (
                            <button title="Supprimer" onClick={() => handleDeletePost(post.id)}
                              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ink-400)', padding: '3px 5px', borderRadius: 5, fontSize: 14 }}
                              onMouseEnter={e => e.currentTarget.style.color = 'var(--bad-500)'}
                              onMouseLeave={e => e.currentTarget.style.color = 'var(--ink-400)'}>
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr><td colSpan={4} style={{ ...s.td, textAlign: 'center', color: 'var(--ink-300)', padding: 24 }}>Aucun poste trouvé</td></tr>
                )}
              </tbody>
              {dataMode === 'historical' && (
                <tfoot>
                  <tr style={{ background: 'var(--bg-soft)' }}>
                    <td colSpan={2} style={{ ...s.td, fontWeight: 700, fontSize: 12 }}>Total affiché</td>
                    <td style={{ ...s.td, ...s.num, fontWeight: 800, fontSize: 14 }}>{money(totalHistorical)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {/* Add post modal */}
      {showAdd && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          onClick={() => setShowAdd(false)}>
          <div style={{ background: 'var(--white)', borderRadius: 14, padding: 28, width: 400, boxShadow: '0 20px 60px rgba(0,0,0,.2)' }} onClick={e => e.stopPropagation()}>
            <div style={{ fontSize: 18, fontWeight: 800, marginBottom: 20 }}>Nouveau poste de coûts</div>
            <div style={{ marginBottom: 14 }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-500)', display: 'block', marginBottom: 6 }}>Nom du poste</label>
              <input value={addName} onChange={e => setAddName(e.target.value)}
                placeholder="ex. Nouveau frais douanier"
                style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 14, background: 'var(--white)', color: 'var(--ink-900)' }} />
            </div>
            <div style={{ marginBottom: 20 }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-500)', display: 'block', marginBottom: 6 }}>Type</label>
              <select value={addType} onChange={e => setAddType(e.target.value)}
                style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 14, background: 'var(--white)', color: 'var(--ink-900)' }}>
                <option value="variable">Variable (par cargaison)</option>
                <option value="fixed">Fixe (par mois, entreprise)</option>
              </select>
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button onClick={() => setShowAdd(false)} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer', background: 'var(--white)', color: 'var(--ink-700)' }}>Annuler</button>
              <button onClick={handleAddPost} disabled={!addName.trim() || adding}
                style={{ background: 'var(--brand-gradient)', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: 13, fontWeight: 700, cursor: addName.trim() ? 'pointer' : 'not-allowed', opacity: addName.trim() ? 1 : .5 }}>
                {adding ? 'Création…' : 'Créer le poste'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Cargo Margin Tab ────────────────────────────────────────
function CargoTab() {
  const { fmt: money, currency } = useCurrency();
  const [campaigns, setCampaigns] = useState([]);
  const [selected, setSelected] = useState('');
  const [data, setData] = useState(null);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch('/api/campaigns').then(r => r.json()),
      fetch('/api/finance/posts').then(r => r.json()),
    ]).then(([c, p]) => {
      const list = Array.isArray(c) ? c : (c.campaigns ?? []);
      setCampaigns(list.filter(x => !x.deletedAt));
      setPosts(p.filter(x => x.type === 'variable'));
    }).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selected) { setData(null); return; }
    fetch(`/api/finance/cargo-costs/${selected}`).then(r => r.json()).then(setData);
  }, [selected]);

  if (loading) return <PageLoading />;

  const costsMap = data?.costs ?? {};
  const totalVarCosts = posts.reduce((s, p) => s + (costsMap[p.id] ?? 0), 0);
  const filledCount   = posts.filter(p => costsMap[p.id] !== undefined).length;
  const revCad = data?.campaign?.revenueCad ?? 0;
  const wKg    = data?.campaign?.weightKg;
  const gross  = revCad > 0 && filledCount > 0 ? revCad - totalVarCosts : null;
  const pct    = gross !== null && revCad > 0 ? gross / revCad * 100 : null;

  const s = {
    td: { padding: '8px 12px', fontSize: 13, borderBottom: '1px solid var(--border)', color: 'var(--ink-700)' },
    th: { padding: '9px 12px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', color: 'var(--ink-400)', background: 'var(--bg-soft)', textAlign: 'left' },
  };

  return (
    <div>
      <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--ink-900)', marginBottom: 20 }}>Marge par cargaison</div>

      <select value={selected} onChange={e => setSelected(e.target.value)}
        style={{ width: '100%', maxWidth: 520, padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 14, fontWeight: 600, background: 'var(--white)', color: 'var(--ink-900)', marginBottom: 20 }}>
        <option value="">— Sélectionner une cargaison —</option>
        {campaigns.map(c => (
          <option key={c.id} value={c.id}>
            {c.code} · {c.from && c.to ? `${c.from} → ${c.to}` : ''} · {c.departureDate ? new Date(c.departureDate).toLocaleDateString('fr-CA') : '—'}
          </option>
        ))}
      </select>

      {data && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 12, marginBottom: 20 }}>
            <KpiCard label="CA facturé" value={money(revCad)} sub={data.campaign.revenueCadIsOverride ? 'Valeur manuelle' : 'Paiements reçus'} color="var(--info-500)" />
            <KpiCard label="Coûts variables" value={money(totalVarCosts)} sub={`${filledCount}/${posts.length} postes renseignés`} color="var(--bad-400)" />
            {gross !== null && <KpiCard label="Marge brute" value={money(gross)} sub={fmt2(pct) + ' %'} color={gross >= 0 ? 'var(--ok-500)' : 'var(--bad-500)'} />}
            {wKg && <KpiCard label="Coût / kg" value={fmt2(totalVarCosts / wKg) + ' ' + currency} sub={`Poids AWB : ${wKg} kg`} />}
          </div>

          {filledCount < posts.length && (
            <div style={{ background: 'var(--info-50)', border: '1px solid var(--info-200)', borderRadius: 8, padding: '10px 14px', fontSize: 13, color: 'var(--info-700)', marginBottom: 16 }}>
              {posts.length - filledCount} poste{posts.length - filledCount > 1 ? 's' : ''} sans montant — marge provisoire. Pour saisir les coûts, aller dans <strong>Postes de coûts → Coûts réels → Coûts variables</strong>.
            </div>
          )}

          <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
            <div style={{ overflowX: 'auto', maxHeight: 420 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 400 }}>
                <thead style={{ position: 'sticky', top: 0 }}>
                  <tr>
                    <th style={s.th}>Poste</th>
                    <th style={{ ...s.th, textAlign: 'right' }}>Montant (CAD)</th>
                  </tr>
                </thead>
                <tbody>
                  {posts.map(p => (
                    <tr key={p.id}>
                      <td style={s.td}>{p.name}</td>
                      <td style={{ ...s.td, textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: costsMap[p.id] ? 600 : 400, color: costsMap[p.id] ? 'var(--ink-900)' : 'var(--ink-300)' }}>
                        {costsMap[p.id] !== undefined ? money(costsMap[p.id]) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr style={{ background: 'var(--bg-soft)' }}>
                    <td style={{ ...s.td, fontWeight: 700 }}>Total coûts variables</td>
                    <td style={{ ...s.td, textAlign: 'right', fontWeight: 800, fontSize: 14 }}>{money(totalVarCosts)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ─── Margin Analysis Tab ─────────────────────────────────────
function MarginAnalysisTab({ activeFy }) {
  const { fmt: money } = useCurrency();
  const [internalFy,   setInternalFy]   = useState(null);
  const [cutoffMonth,  setCutoffMonth]  = useState(null);
  const [routeId,      setRouteId]      = useState('');
  const [data,         setData]         = useState(null);
  const [loading,      setLoading]      = useState(true);
  const [view,         setView]         = useState('month'); // 'month' | 'route' | 'campaign'

  const effectiveFy = internalFy ?? activeFy ?? fiscalYearOf(new Date());
  const realFy      = activeFy   ?? fiscalYearOf(new Date());

  // Available FY options
  const fyOptions = [effectiveFy, effectiveFy - 1, effectiveFy - 2];

  // Available cutoff months for selected FY
  const cutoffOptions = (() => {
    const opts = [];
    const isCurrent = effectiveFy === realFy;
    const nowStr = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
    for (let m = 7; m <= 12; m++) {
      const s = `${effectiveFy}-${String(m).padStart(2, '0')}`;
      if (!isCurrent || s <= nowStr) opts.push(s);
    }
    for (let m = 1; m <= 6; m++) {
      const s = `${effectiveFy + 1}-${String(m).padStart(2, '0')}`;
      if (!isCurrent || s <= nowStr) opts.push(s);
    }
    return opts;
  })();

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ fy: String(effectiveFy) });
    if (cutoffMonth) params.set('cutoff', cutoffMonth);
    if (routeId)     params.set('route',  routeId);
    fetch('/api/finance/margin-analysis?' + params)
      .then(r => r.json())
      .then(setData)
      .finally(() => setLoading(false));
  }, [effectiveFy, cutoffMonth, routeId]);

  const pct2 = v => v !== null && v !== undefined ? fmt2(v) + ' %' : '—';
  const marginColor = v => v === null ? 'var(--ink-400)' : v >= 20 ? 'var(--ok-600)' : v >= 0 ? 'var(--info-600)' : 'var(--bad-500)';

  const MONTHS_FR_LONG = ['Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre', 'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin'];
  const MONTHS_FR_SHORT = ['juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.', 'janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin'];
  const monthLabel = (m, long = false) => {
    const [y, mo] = m.split('-').map(Number);
    const idx = mo >= 7 ? mo - 7 : mo + 5;
    return `${(long ? MONTHS_FR_LONG : MONTHS_FR_SHORT)[idx]} ${y}`;
  };

  const fyLabel = fy => `${fy}–${fy + 1} · 1er juillet ${fy} au 30 juin ${fy + 1}`;

  const s = {
    th:   { padding: '9px 10px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', color: 'var(--ink-400)', background: 'var(--bg-soft)', textAlign: 'right', borderBottom: '2px solid var(--border)', whiteSpace: 'nowrap' },
    thL:  { padding: '9px 10px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', color: 'var(--ink-400)', background: 'var(--bg-soft)', textAlign: 'left',  borderBottom: '2px solid var(--border)', whiteSpace: 'nowrap' },
    td:   { padding: '8px 10px', fontSize: 13, borderBottom: '1px solid var(--border)', textAlign: 'right', fontVariantNumeric: 'tabular-nums' },
    tdL:  { padding: '8px 10px', fontSize: 13, borderBottom: '1px solid var(--border)', textAlign: 'left' },
    tot:  { padding: '9px 10px', fontSize: 13, fontWeight: 800, background: 'var(--bg-soft)', textAlign: 'right', fontVariantNumeric: 'tabular-nums' },
    totL: { padding: '9px 10px', fontSize: 13, fontWeight: 800, background: 'var(--bg-soft)', textAlign: 'left' },
  };

  const selectStyle = { padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)', fontSize: 13, background: 'var(--white)', color: 'var(--ink-900)', cursor: 'pointer', minWidth: 240 };

  const ctot   = data?.currentFY?.totals;
  const ptot   = data?.prevFY?.totals;
  const qual   = data?.currentFY?.quality;
  const kgStat = data?.currentFY?.kgStats;
  const isHistoric = internalFy !== null && internalFy !== realFy;

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--info-600)', marginBottom: 4 }}>
          Marge / Marges brutes YTD · par cargaison · par route · par mois
        </div>
        <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--ink-900)' }}>ANALYSE DES MARGES — EXERCICES FINANCIERS</div>
        <div style={{ fontSize: 13, color: 'var(--ink-400)', marginTop: 4 }}>
          Exercice du 1er juillet au 30 juin. Comparaison à période équivalente : même nombre de mois écoulés dans l'exercice. Les coûts fixes restent hors marge brute.
        </div>
      </div>

      {/* Bannière info exercice courant */}
      <div style={{ padding: '10px 14px', borderRadius: 8, background: isHistoric ? 'var(--bad-50, #fef2f2)' : 'var(--info-50, #eff6ff)', border: `1px solid ${isHistoric ? 'var(--bad-200, #fecaca)' : 'var(--info-200, #bfdbfe)'}`, color: isHistoric ? 'var(--bad-700)' : 'var(--info-700)', fontSize: 13, marginBottom: 16 }}>
        {isHistoric
          ? <><strong>Mode consultation historique :</strong> données de l'exercice {internalFy}–{internalFy + 1} en lecture seule.</>
          : <><strong>Exercice réel courant : {realFy}–{realFy + 1}.</strong> Toute sélection d'un exercice antérieur dans les analyses de marge correspond à une consultation <em>historique</em>, et non à des données réelles modifiables.</>
        }
      </div>

      {/* Filtres */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-500)', marginBottom: 6 }}>Exercice financier</div>
          <select style={selectStyle} value={internalFy ?? effectiveFy}
            onChange={e => { setInternalFy(Number(e.target.value)); setCutoffMonth(null); }}>
            {fyOptions.map(fy => <option key={fy} value={fy}>{fyLabel(fy)}</option>)}
          </select>
        </div>
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-500)', marginBottom: 6 }}>Comparer jusqu'au mois (date d'arrêté)</div>
          <select style={selectStyle} value={cutoffMonth ?? ''}
            onChange={e => setCutoffMonth(e.target.value || null)}>
            <option value="">(mois courant)</option>
            {cutoffOptions.map(m => <option key={m} value={m}>{monthLabel(m, true)} {m.split('-')[0]}</option>)}
          </select>
        </div>
      </div>

      {/* Filtre route */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-500)', marginBottom: 6 }}>Route</div>
        <select style={{ ...selectStyle, minWidth: 320 }} value={routeId}
          onChange={e => setRouteId(e.target.value)}>
          <option value="">Toutes les routes</option>
          {(data?.currentFY?.byRoute ?? []).map(r => (
            <option key={r.routeId} value={r.routeId}>{r.route}</option>
          ))}
        </select>
      </div>

      {loading && <PageLoading />}
      {!loading && data && (<>

        {/* KPI cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12, marginBottom: 24 }}>
          <KpiCard label={`CA YTD ${effectiveFy}`}       value={money(ctot.revenue)}       sub={`N-1 : ${money(ptot.revenue)}`}       color="var(--info-500)" />
          <KpiCard label="Coûts variables YTD"            value={money(ctot.variableCosts)} sub={`N-1 : ${money(ptot.variableCosts)}`} color="var(--bad-400)" />
          <KpiCard label="Marge brute YTD ($)"            value={money(ctot.grossMargin)}   sub={pct2(ctot.marginPct)}                 color={marginColor(ctot.marginPct)} />
          <KpiCard label="Marge brute YTD (%)"            value={pct2(ctot.marginPct)}      sub={`N-1 : ${pct2(ptot.marginPct)}`}      color={marginColor(ctot.marginPct)} />
        </div>

        {/* Comparaison N vs N-1 */}
        <div style={{ marginBottom: 24 }}>
          <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Comparaison avec l'exercice précédent, à date équivalente</div>
          <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={s.thL}>Exercice financier</th>
                  <th style={s.th}>CA facturé</th>
                  <th style={s.th}>Coûts variables</th>
                  <th style={s.th}>Marge brute ($)</th>
                  <th style={s.th}>Marge brute (%)</th>
                  <th style={s.thL}>Qualité des données</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { label: `${effectiveFy}–${effectiveFy + 1} · YTD`,       tot: ctot, q: qual },
                  { label: `${effectiveFy - 1}–${effectiveFy} · même période`, tot: ptot, q: data.prevFY.quality },
                ].map(({ label, tot, q }) => {
                  const qLabel = q.total === 0
                    ? <span style={{ color: 'var(--ink-300)' }}>À renseigner</span>
                    : q.complete < q.total
                      ? <span style={{ color: 'var(--info-600)' }}>{q.complete}/{q.total} complètes</span>
                      : <span style={{ color: 'var(--ok-600)' }}>✓ {q.complete}/{q.total}</span>;
                  return (
                    <tr key={label} style={{ background: 'var(--white)' }}>
                      <td style={{ ...s.tdL, fontWeight: 600 }}>{label}</td>
                      <td style={s.td}>{tot.revenue > 0 ? money(tot.revenue) : <span style={{ color: 'var(--ink-300)' }}>—</span>}</td>
                      <td style={s.td}>{tot.variableCosts > 0 ? money(tot.variableCosts) : <span style={{ color: 'var(--ink-300)' }}>—</span>}</td>
                      <td style={{ ...s.td, fontWeight: 700, color: tot.grossMargin >= 0 ? 'var(--ok-600)' : 'var(--bad-500)' }}>{tot.revenue > 0 ? money(tot.grossMargin) : <span style={{ color: 'var(--ink-300)' }}>—</span>}</td>
                      <td style={{ ...s.td, color: marginColor(tot.marginPct), fontWeight: 700 }}>{pct2(tot.marginPct)}</td>
                      <td style={s.tdL}>{qLabel}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div style={{ fontSize: 12, color: 'var(--ink-400)', marginTop: 6 }}>La comparaison utilise le même intervalle juillet → mois sélectionné pour chaque exercice.</div>
        </div>

        {/* État de complétude */}
        <div style={{ marginBottom: 24 }}>
          <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>État de complétude</div>
          {qual.total === 0 ? (
            <div style={{ padding: '12px 16px', borderRadius: 8, background: 'var(--info-50, #eff6ff)', border: '1px solid var(--info-200, #bfdbfe)', color: 'var(--info-700)', fontSize: 13 }}>
              Aucune cargaison sur cet exercice. Les données de démonstration ne sont pas des chiffres comptables certifiés.
            </div>
          ) : (
            <div style={{ fontSize: 13, color: 'var(--ink-600)' }}>
              {qual.withRevenue}/{qual.total} cargaisons avec chiffre d'affaires et {qual.withVariableCosts}/{qual.total} avec coûts variables partiellement renseignés.{' '}
              <strong>{qual.complete} cargaison(s) entièrement renseignée(s).</strong>
            </div>
          )}
        </div>

        {/* Vue toggle */}
        <div style={{ display: 'flex', gap: 6, background: 'var(--bg-soft)', border: '1px solid var(--border)', borderRadius: 10, padding: 4, width: 'fit-content', marginBottom: 20 }}>
          {[{ id: 'month', label: 'Par mois' }, { id: 'route', label: 'Par route' }, { id: 'campaign', label: 'Par cargaison' }].map(v => (
            <button key={v.id} onClick={() => setView(v.id)} style={{
              padding: '6px 16px', borderRadius: 7, border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 600,
              background: view === v.id ? 'var(--white)' : 'transparent',
              color: view === v.id ? 'var(--ink-900)' : 'var(--ink-400)',
              boxShadow: view === v.id ? '0 1px 3px rgba(0,0,0,.08)' : 'none',
            }}>{v.label}</button>
          ))}
        </div>

        {/* Vue par mois */}
        {view === 'month' && (<>
          <div style={{ marginBottom: 24 }}>
            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Évolution mensuelle de la marge brute (%)</div>
            {data.currentFY.byMonth.map(row => {
              const pct = row.marginPct ?? 0;
              const barW = Math.max(0, Math.min(100, pct));
              return (
                <div key={row.month} style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
                  <div style={{ width: 110, fontSize: 13, color: 'var(--ink-600)', flexShrink: 0 }}>{monthLabel(row.month, true)}</div>
                  <div style={{ flex: 1, background: 'var(--bg-soft)', borderRadius: 4, height: 16, overflow: 'hidden' }}>
                    {row.revenue > 0 && <div style={{ width: `${barW}%`, height: '100%', background: marginColor(row.marginPct), borderRadius: 4 }} />}
                    {row.revenue === 0 && <span style={{ fontSize: 11, color: 'var(--ink-300)', lineHeight: '16px', paddingLeft: 6 }}>Sans données</span>}
                  </div>
                  <div style={{ width: 60, textAlign: 'right', fontSize: 13, fontWeight: 700, color: marginColor(row.marginPct) }}>
                    {row.revenue > 0 ? pct2(row.marginPct) : '—'}
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden', marginBottom: 24 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={s.thL}>Mois</th>
                  <th style={s.th}>CA facturé</th>
                  <th style={s.th}>Coûts variables</th>
                  <th style={s.th}>Marge brute ($)</th>
                  <th style={s.th}>Marge brute (%)</th>
                  <th style={s.th}>Cargaisons</th>
                </tr>
              </thead>
              <tbody>
                {data.currentFY.byMonth.map(row => (
                  <tr key={row.month} style={{ background: 'var(--white)', opacity: row.revenue > 0 || row.variableCosts > 0 ? 1 : 0.4 }}>
                    <td style={{ ...s.tdL, fontWeight: 600 }}>{monthLabel(row.month, true)}</td>
                    <td style={s.td}>{row.revenue > 0 ? money(row.revenue) : <span style={{ color: 'var(--ink-300)' }}>—</span>}</td>
                    <td style={s.td}>{row.variableCosts > 0 ? money(row.variableCosts) : <span style={{ color: 'var(--ink-300)' }}>—</span>}</td>
                    <td style={{ ...s.td, fontWeight: 700, color: row.revenue > 0 ? (row.grossMargin >= 0 ? 'var(--ok-600)' : 'var(--bad-500)') : 'var(--ink-300)' }}>
                      {row.revenue > 0 ? money(row.grossMargin) : '—'}
                    </td>
                    <td style={{ ...s.td, fontWeight: 700, color: marginColor(row.marginPct) }}>{pct2(row.marginPct)}</td>
                    <td style={s.td}>{row.campaignCount > 0 ? row.campaignCount : <span style={{ color: 'var(--ink-300)' }}>—</span>}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td style={s.totL}>Total</td>
                  <td style={s.tot}>{money(ctot.revenue)}</td>
                  <td style={s.tot}>{money(ctot.variableCosts)}</td>
                  <td style={{ ...s.tot, color: ctot.grossMargin >= 0 ? 'var(--ok-600)' : 'var(--bad-500)' }}>{money(ctot.grossMargin)}</td>
                  <td style={{ ...s.tot, color: marginColor(ctot.marginPct) }}>{pct2(ctot.marginPct)}</td>
                  <td style={s.tot}>{qual.total}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>)}

        {/* Vue par route */}
        {view === 'route' && (
          <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden', marginBottom: 24 }}>
            <div style={{ fontSize: 15, fontWeight: 700, padding: '14px 16px', borderBottom: '1px solid var(--border)' }}>Marge brute par route (%)</div>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={s.thL}>Route</th>
                  <th style={s.th}>CA facturé</th>
                  <th style={s.th}>Coûts variables</th>
                  <th style={s.th}>Marge brute ($)</th>
                  <th style={s.th}>Marge brute (%)</th>
                  <th style={s.th}>Cargaisons</th>
                </tr>
              </thead>
              <tbody>
                {data.currentFY.byRoute.length === 0
                  ? <tr><td colSpan={6} style={{ ...s.tdL, color: 'var(--ink-300)', textAlign: 'center', padding: 24 }}>Aucune données pour cet exercice</td></tr>
                  : data.currentFY.byRoute.map(r => (
                      <tr key={r.routeId} style={{ background: 'var(--white)' }}>
                        <td style={{ ...s.tdL, fontWeight: 600 }}>{r.route}</td>
                        <td style={s.td}>{r.revenue > 0 ? money(r.revenue) : <span style={{ color: 'var(--ink-300)' }}>—</span>}</td>
                        <td style={s.td}>{r.variableCosts > 0 ? money(r.variableCosts) : <span style={{ color: 'var(--ink-300)' }}>—</span>}</td>
                        <td style={{ ...s.td, fontWeight: 700, color: r.grossMargin >= 0 ? 'var(--ok-600)' : 'var(--bad-500)' }}>{money(r.grossMargin)}</td>
                        <td style={{ ...s.td, fontWeight: 700, color: marginColor(r.marginPct) }}>{pct2(r.marginPct)}</td>
                        <td style={s.td}>{r.campaignCount}</td>
                      </tr>
                    ))
                }
              </tbody>
            </table>
          </div>
        )}

        {/* Vue par cargaison */}
        {view === 'campaign' && (
          <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden', marginBottom: 24 }}>
            <div style={{ fontSize: 15, fontWeight: 700, padding: '14px 16px', borderBottom: '1px solid var(--border)' }}>Marges par cargaison</div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
                <thead>
                  <tr>
                    <th style={s.thL}>Cargaison</th>
                    <th style={s.thL}>Route</th>
                    <th style={s.thL}>Mois</th>
                    <th style={s.th}>CA facturé</th>
                    <th style={s.th}>Coûts variables</th>
                    <th style={s.th}>Marge brute ($)</th>
                    <th style={s.th}>Marge brute (%)</th>
                    <th style={s.th}>Poids (kg)</th>
                  </tr>
                </thead>
                <tbody>
                  {data.currentFY.campaigns.length === 0
                    ? <tr><td colSpan={8} style={{ ...s.tdL, color: 'var(--ink-300)', textAlign: 'center', padding: 24 }}>Aucune cargaison sur cet exercice</td></tr>
                    : data.currentFY.campaigns.map(c => {
                        const dot = c.hasRevenue && c.hasVariableCosts ? 'var(--ok-500)' : (c.hasRevenue || c.hasVariableCosts) ? 'var(--info-500)' : 'var(--ink-200)';
                        return (
                          <tr key={c.id} style={{ background: 'var(--white)' }}>
                            <td style={s.tdL}>
                              <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: dot, marginRight: 8, verticalAlign: 'middle' }} />
                              <strong>{c.code}</strong>
                            </td>
                            <td style={{ ...s.tdL, color: 'var(--ink-500)' }}>{c.route}</td>
                            <td style={{ ...s.tdL, color: 'var(--ink-500)' }}>{monthLabel(c.month, true)}</td>
                            <td style={s.td}>{c.revenue > 0 ? money(c.revenue) : <span style={{ color: 'var(--ink-300)' }}>—</span>}</td>
                            <td style={s.td}>{c.variableCosts > 0 ? money(c.variableCosts) : <span style={{ color: 'var(--ink-300)' }}>—</span>}</td>
                            <td style={{ ...s.td, fontWeight: 700, color: c.grossMargin >= 0 ? 'var(--ok-600)' : 'var(--bad-500)' }}>
                              {c.revenue > 0 || c.variableCosts > 0 ? money(c.grossMargin) : <span style={{ color: 'var(--ink-300)' }}>—</span>}
                            </td>
                            <td style={{ ...s.td, fontWeight: 700, color: marginColor(c.marginPct) }}>{pct2(c.marginPct)}</td>
                            <td style={s.td}>{c.weightKg > 0 ? fmt2(c.weightKg) : <span style={{ color: 'var(--ink-300)' }}>—</span>}</td>
                          </tr>
                        );
                      })
                  }
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* KPIs bas de page */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12, marginBottom: 24 }}>
          <KpiCard label="Cargaisons sur la période"            value={String(qual.total)}                                          color="var(--info-500)" />
          <KpiCard label="Poids facturable exploitable"         value={kgStat.totalWeightKg > 0 ? `${fmt2(kgStat.totalWeightKg)} kg` : '—'} color="var(--ink-400)" />
          <KpiCard label="Prix moyen / kg"                      value={kgStat.avgPricePerKg !== null ? money(kgStat.avgPricePerKg) : '—'}        color="var(--ok-500)" />
          <KpiCard label="Coûts variables / kg"                 value={kgStat.avgVariableCostPerKg !== null ? money(kgStat.avgVariableCostPerKg) : '—'} color="var(--bad-400)" />
        </div>

        {/* Règles de calcul */}
        <div style={{ padding: '14px 16px', borderRadius: 8, background: 'var(--bg-soft)', border: '1px solid var(--border)', fontSize: 13 }}>
          <div style={{ fontWeight: 700, marginBottom: 6 }}>Règles de calcul</div>
          <div><strong>Marge brute ($)</strong> = CA facturé − coûts variables. <strong>Marge brute (%)</strong> = marge brute ÷ CA facturé × 100. <strong>YTD fiscal</strong> = du 1er juillet à la date d'arrêté choisie.</div>
          <div style={{ marginTop: 6, color: 'var(--ink-400)' }}>Les coûts fixes (loyer, salaires) sont exclus du calcul de la marge brute. Ils apparaissent dans l'onglet Transport & douane.</div>
        </div>

        {/* Bouton saisie coûts variables */}
        <div style={{ marginTop: 16 }}>
          <button
            onClick={() => window.dispatchEvent(new CustomEvent('finance:nav', { detail: 'posts' }))}
            style={{ padding: '10px 20px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 14, fontWeight: 700, background: 'linear-gradient(135deg, #00B4D8, #1B4FD8)', color: '#fff' }}>
            Saisir les coûts variables
          </button>
        </div>

      </>)}
    </div>
  );
}

// ─── Fiscal Management Tab ───────────────────────────────────
function SnapshotsTab() {
  const { fmt: money } = useCurrency();
  const currentFY = fiscalYearOf(new Date());

  // Fiscal settings state
  const [fsLoading, setFsLoading] = useState(true);
  const [mode,      setMode]      = useState('auto');
  const [activeFy,  setActiveFy]  = useState(currentFY);
  const [auditLog,  setAuditLog]  = useState([]);
  const [fsSnapshots, setFsSnapshots] = useState([]);
  const [closedYears, setClosedYears] = useState([]);
  const [saving,    setSaving]    = useState(false);

  // Archived snapshots state
  const [snapshots, setSnapshots] = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [selected,  setSelected]  = useState(null);
  const [archiving, setArchiving] = useState(false);
  const [archiveMsg, setArchiveMsg] = useState('');

  // Close fiscal year state
  const [closeConfirm, setCloseConfirm] = useState(false);
  const [closeDryRun,  setCloseDryRun]  = useState(null);
  const [closing,      setClosing]      = useState(false);
  const [closeMsg,     setCloseMsg]     = useState('');
  const [closeTargetFy, setCloseTargetFy] = useState(null); // null = currentFY - 1

  const loadFiscalSettings = () =>
    fetch('/api/finance/fiscal-settings')
      .then(r => r.json())
      .then(d => {
        setMode(d.mode);
        setActiveFy(d.activeFy);
        setAuditLog(d.auditLog ?? []);
        setFsSnapshots(d.snapshots ?? []);
        setClosedYears(d.closedYears ?? []);
      })
      .finally(() => setFsLoading(false));

  useEffect(() => {
    loadFiscalSettings();
    fetch('/api/finance/snapshots')
      .then(r => r.json())
      .then(s => {
        setSnapshots(s);
        if (s.length > 0) setSelected(s[0].fiscalYear);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleModeChange = async (newMode) => {
    setSaving(true);
    await fetch('/api/finance/fiscal-settings', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: newMode }),
    });
    await loadFiscalSettings();
    setSaving(false);
  };

  const handleActiveFyChange = async (newFy) => {
    setSaving(true);
    await fetch('/api/finance/fiscal-settings', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ activeFy: parseInt(newFy) }),
    });
    await loadFiscalSettings();
    setSaving(false);
  };

  const handleArchive = async () => {
    setArchiving(true);
    setArchiveMsg('');
    const res = await fetch('/api/finance/archive-fiscal-year', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) });
    const d = await res.json();
    if (d.alreadyExists) {
      setArchiveMsg(`L'exercice ${d.fiscalYear}–${d.fiscalYear + 1} est déjà archivé.`);
    } else if (d.ok) {
      setArchiveMsg(`Exercice ${d.label} archivé (${d.campaignCount} cargaisons).`);
      const updated = await fetch('/api/finance/snapshots').then(r => r.json());
      setSnapshots(updated);
      setSelected(d.fiscalYear);
    } else {
      setArchiveMsg('Erreur lors de l\'archivage.');
    }
    setArchiving(false);
  };

  const handleCloseClick = async () => {
    setCloseMsg('');
    const fyToClose = closeTargetFy ?? currentFY - 1;
    const res = await fetch('/api/finance/close-fiscal-year', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fiscalYear: fyToClose, dryRun: true }),
    });
    const d = await res.json();
    setCloseDryRun(d);
    setCloseConfirm(true);
  };

  const handleCloseConfirm = async () => {
    if (!closeDryRun) return;
    setClosing(true);
    const res = await fetch('/api/finance/close-fiscal-year', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fiscalYear: closeDryRun.fiscalYear }),
    });
    const d = await res.json();
    setCloseConfirm(false);
    setCloseDryRun(null);
    setClosing(false);
    if (d.alreadyClosed) {
      setCloseMsg(`L'exercice ${d.fiscalYear}–${d.fiscalYear + 1} est déjà clôturé.`);
    } else if (d.ok) {
      setCloseMsg(`Exercice ${d.label} clôturé — ${d.carriedOver} paiement(s) reporté(s) comme dettes. Exercice actif : ${d.nextActiveFy}–${d.nextActiveFy + 1}.`);
      await loadFiscalSettings();
      const updated = await fetch('/api/finance/snapshots').then(r => r.json());
      setSnapshots(updated);
      if (updated.length > 0) setSelected(updated[0].fiscalYear);
    } else {
      setCloseMsg('Erreur lors de la clôture.');
    }
  };

  const pct2 = v => v !== null && v !== undefined ? fmt2(v) + ' %' : '—';
  const marginColor = v => v === null ? 'var(--ink-400)' : v >= 20 ? 'var(--ok-600)' : v >= 0 ? 'var(--info-600)' : 'var(--bad-500)';
  const FRENCH_MONTHS = ['juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.', 'janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin'];
  const monthLabel = (m) => {
    const [y, mo] = m.split('-').map(Number);
    const idx = mo >= 7 ? mo - 7 : mo + 5;
    return `${FRENCH_MONTHS[idx]} ${y}`;
  };

  const s = {
    th: { padding: '9px 10px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', color: 'var(--ink-400)', background: 'var(--bg-soft)', textAlign: 'right', borderBottom: '2px solid var(--border)' },
    thL: { padding: '9px 10px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', color: 'var(--ink-400)', background: 'var(--bg-soft)', textAlign: 'left', borderBottom: '2px solid var(--border)' },
    td: { padding: '8px 10px', fontSize: 13, borderBottom: '1px solid var(--border)', textAlign: 'right', fontVariantNumeric: 'tabular-nums' },
    tdL: { padding: '8px 10px', fontSize: 13, borderBottom: '1px solid var(--border)', textAlign: 'left' },
    tot: { padding: '9px 10px', fontSize: 13, fontWeight: 800, background: 'var(--bg-soft)', textAlign: 'right', fontVariantNumeric: 'tabular-nums' },
    totL: { padding: '9px 10px', fontSize: 13, fontWeight: 800, background: 'var(--bg-soft)', textAlign: 'left' },
  };

  const selectStyle = { padding: '10px 14px', borderRadius: 8, border: '1px solid var(--border)', fontSize: 14, background: 'var(--white)', color: 'var(--ink-900)', cursor: 'pointer', width: '100%' };

  // Build active FY options: current FY + all closed snapshots
  const fyOptions = [{ value: currentFY, label: `${currentFY}–${currentFY + 1} (courant)` }];
  for (const snap of fsSnapshots) {
    if (snap.fiscalYear !== currentFY) {
      fyOptions.push({ value: snap.fiscalYear, label: `${snap.fiscalYear}–${snap.fiscalYear + 1} (clôturé)` });
    }
  }

  const snap = snapshots.find(s => s.fiscalYear === selected);
  const payload = snap?.payload;

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--info-600)', marginBottom: 6 }}>Réservé à l'administrateur</div>
        <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--ink-900)' }}>Gestion des exercices financiers</div>
        <div style={{ fontSize: 13, color: 'var(--ink-400)', marginTop: 4 }}>Marges brutes YTD · par cargaison · par route · par mois</div>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12, marginBottom: 24 }}>
        <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 10, padding: '16px 20px' }}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: 'var(--ink-400)', marginBottom: 6 }}>Exercice selon la date</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--ink-900)' }}>{currentFY}–{currentFY + 1}</div>
        </div>
        <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 10, padding: '16px 20px' }}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: 'var(--ink-400)', marginBottom: 6 }}>Exercice actif</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: activeFy !== currentFY ? 'var(--bad-500)' : 'var(--ink-900)' }}>{fsLoading ? '…' : `${activeFy}–${activeFy + 1}`}</div>
        </div>
        <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 10, padding: '16px 20px' }}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: 'var(--ink-400)', marginBottom: 6 }}>Mode</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: mode === 'manual' ? 'var(--bad-500)' : 'var(--ink-900)' }}>{fsLoading ? '…' : mode === 'auto' ? 'Automatique' : 'Manuel'}</div>
        </div>
      </div>

      {/* Controls */}
      <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 12, padding: 24, marginBottom: 20 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--ink-500)', marginBottom: 6 }}>Mode de gestion</label>
            <select value={mode} disabled={saving || fsLoading}
              onChange={e => handleModeChange(e.target.value)} style={selectStyle}>
              <option value="auto">Automatique (recommandé)</option>
              <option value="manual">Manuel — administrateur</option>
            </select>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--ink-500)', marginBottom: 6 }}>Exercice actif</label>
            <select value={activeFy} disabled={saving || fsLoading || mode === 'auto'}
              onChange={e => handleActiveFyChange(e.target.value)} style={{ ...selectStyle, opacity: mode === 'auto' ? 0.5 : 1 }}>
              {fyOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
        </div>

        {/* Rules / warning box */}
        <div style={{ marginTop: 20, padding: '12px 16px', borderRadius: 8, background: mode === 'auto' ? 'var(--info-50)' : 'var(--bad-50)', borderLeft: `4px solid ${mode === 'auto' ? 'var(--info-400)' : 'var(--bad-400)'}`, fontSize: 13, color: mode === 'auto' ? 'var(--info-800)' : 'var(--bad-700)', lineHeight: 1.6 }}>
          {mode === 'auto' ? (
            <><strong>Règles :</strong> 1er juillet au 30 juin · Archivage prévu le 1er juillet à 00 h 59 (heure du Québec). Le mode manuel est une dérogation administrative. Les écritures conservent leur date et leur exercice d'origine. Une réouverture doit être justifiée.</>
          ) : (
            <><strong>⚠ Mode manuel actif</strong> — l'archivage automatique du 1er juillet est suspendu. L'exercice actif a été forcé manuellement. Les écritures conservent leur date et leur exercice d'origine. Une réouverture doit être justifiée.</>
          )}
        </div>
      </div>

      {/* Admin journal */}
      {auditLog.length > 0 && (
        <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 12, padding: 24, marginBottom: 28 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-800)', marginBottom: 14 }}>Journal des actions administrateur</div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={s.thL}>Date</th>
                <th style={s.thL}>Action</th>
                <th style={s.thL}>Motif / détail</th>
              </tr>
            </thead>
            <tbody>
              {auditLog.map((row, i) => (
                <tr key={i}>
                  <td style={{ ...s.tdL, color: 'var(--ink-500)', fontSize: 12, whiteSpace: 'nowrap' }}>
                    {new Date(row.createdAt).toLocaleString('fr-CA', { timeZone: 'America/Toronto', dateStyle: 'short', timeStyle: 'medium' })}
                  </td>
                  <td style={{ ...s.tdL, fontWeight: 600, color: row.action === 'fy.close' ? 'var(--bad-700)' : 'var(--info-700)' }}>
                    {row.action === 'fy.mode' ? 'Mode automatique' : row.action === 'fy.active' ? 'Exercice actif' : row.action === 'fy.close' ? 'Clôture exercice' : row.action}
                  </td>
                  <td style={{ ...s.tdL, color: 'var(--info-600)' }}>{row.targetName ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Close confirmation modal */}
      {closeConfirm && closeDryRun && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 9000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: 'var(--white)', borderRadius: 14, padding: 28, maxWidth: 460, width: '100%', boxShadow: '0 20px 60px rgba(0,0,0,0.25)' }}>
            <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--ink-900)', marginBottom: 8 }}>Clôturer l'exercice {closeDryRun.fiscalYear}–{closeDryRun.fiscalYear + 1} ?</div>
            <div style={{ fontSize: 13, color: 'var(--ink-500)', lineHeight: 1.6, marginBottom: 16 }}>
              Cette action est <strong>irréversible</strong>. Elle va :
            </div>
            <ul style={{ fontSize: 13, color: 'var(--ink-700)', lineHeight: 1.8, margin: '0 0 16px 0', paddingLeft: 20 }}>
              <li>Archiver le snapshot financier de l'exercice {closeDryRun.fiscalYear}–{closeDryRun.fiscalYear + 1}</li>
              <li>Reporter <strong>{closeDryRun.pendingCount} paiement(s) impayé(s)</strong> ({closeDryRun.pendingTotal?.toLocaleString('fr-CA')} XAF) comme dettes sur le nouvel exercice</li>
              <li>Passer l'exercice actif à {closeDryRun.fiscalYear + 1}–{closeDryRun.fiscalYear + 2}</li>
            </ul>
            {closeDryRun.pendingCount > 0 && (
              <div style={{ padding: '10px 14px', borderRadius: 8, background: 'var(--info-50, #eff6ff)', borderLeft: '4px solid var(--info-400, #60a5fa)', fontSize: 12, color: 'var(--info-700, #1d4ed8)', marginBottom: 16 }}>
                Les dettes reportées restent visibles dans Paiements &gt; En cours. Tu pourras les solder manuellement depuis l'onglet Factures.
              </div>
            )}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button onClick={() => setCloseConfirm(false)} disabled={closing}
                style={{ padding: '9px 18px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--white)', color: 'var(--ink-700)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                Annuler
              </button>
              <button onClick={handleCloseConfirm} disabled={closing}
                style={{ padding: '9px 18px', borderRadius: 8, border: 'none', background: 'var(--bad-500)', color: '#fff', fontSize: 13, fontWeight: 700, cursor: closing ? 'not-allowed' : 'pointer', opacity: closing ? .6 : 1 }}>
                {closing ? 'Clôture en cours…' : `Clôturer l'exercice ${closeDryRun.fiscalYear}–${closeDryRun.fiscalYear + 1}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Archived snapshots */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-800)' }}>Exercices clôturés</div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          {(archiveMsg || closeMsg) && <span style={{ fontSize: 13, color: 'var(--ink-500)' }}>{closeMsg || archiveMsg}</span>}
          {/* Year selector + close button: show years from currentFY down to currentFY-5 that aren't already closed */}
          {(() => {
            const availableYears = [];
            for (let y = currentFY; y >= currentFY - 5; y--) {
              if (!closedYears.includes(y)) availableYears.push(y);
            }
            const selectedFy = closeTargetFy ?? (availableYears[0] ?? currentFY - 1);
            if (availableYears.length === 0) return null;
            return (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <select value={selectedFy} onChange={e => setCloseTargetFy(parseInt(e.target.value))}
                  style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)', fontSize: 13, background: 'var(--white)', cursor: 'pointer' }}>
                  {availableYears.map(y => <option key={y} value={y}>{y}–{y + 1}{y === currentFY ? ' (en cours)' : ''}</option>)}
                </select>
                <button onClick={handleCloseClick} disabled={archiving || closing}
                  style={{ background: 'var(--bad-500)', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: 13, fontWeight: 700, cursor: (archiving || closing) ? 'not-allowed' : 'pointer', opacity: (archiving || closing) ? .6 : 1 }}>
                  Clôturer cet exercice
                </button>
              </div>
            );
          })()}
          <button onClick={handleArchive} disabled={archiving}
            style={{ background: 'var(--white)', color: 'var(--ink-700)', border: '1px solid var(--border)', borderRadius: 8, padding: '9px 18px', fontSize: 13, fontWeight: 600, cursor: archiving ? 'not-allowed' : 'pointer', opacity: archiving ? .6 : 1 }}>
            {archiving ? 'Archivage…' : 'Archiver seulement'}
          </button>
        </div>
      </div>

      {snapshots.length === 0 ? (
        <div style={{ background: 'var(--bg-soft)', border: '1px solid var(--border)', borderRadius: 10, padding: 32, textAlign: 'center', color: 'var(--ink-400)', fontSize: 14 }}>
          Aucun exercice archivé. Le cron du 1er juillet archivera automatiquement l{"'"}exercice écoulé.<br />
          Vous pouvez aussi archiver manuellement via le bouton ci-dessus.
        </div>
      ) : (
        <>
          {/* Year selector */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 20 }}>
            {snapshots.map(sn => (
              <button key={sn.fiscalYear} onClick={() => setSelected(sn.fiscalYear)} style={{
                padding: '7px 14px', borderRadius: 8, border: '1px solid var(--border)', cursor: 'pointer', fontSize: 13, fontWeight: 600,
                background: selected === sn.fiscalYear ? 'var(--info-50)' : 'var(--white)',
                color: selected === sn.fiscalYear ? 'var(--info-700)' : 'var(--ink-700)',
                display: 'flex', alignItems: 'center', gap: 6,
              }}>
                {sn.fiscalYear}–{sn.fiscalYear + 1}
                {closedYears.includes(sn.fiscalYear) && (
                  <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: 'var(--ok-100)', color: 'var(--ok-700)' }}>Clôturé</span>
                )}
              </button>
            ))}
          </div>

          {payload && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12, marginBottom: 24 }}>
                <KpiCard label="CA total" value={money(payload.totals.revenue)} sub={`${payload.campaignCount} cargaisons`} color="var(--info-500)" />
                <KpiCard label="Coûts variables" value={money(payload.totals.variableCosts)} color="var(--bad-400)" />
                <KpiCard label="Charges fixes" value={money(payload.totals.fixedCosts)} color="var(--bad-300)" />
                <KpiCard label="Marge brute" value={money(payload.totals.grossMargin)} sub={pct2(payload.totals.marginPct)} color={marginColor(payload.totals.marginPct)} />
                <KpiCard label="Résultat net" value={money(payload.totals.netResult)} color={payload.totals.netResult >= 0 ? 'var(--ok-500)' : 'var(--bad-500)'} />
              </div>

              <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 600 }}>
                    <thead>
                      <tr>
                        <th style={s.thL}>Mois</th>
                        <th style={s.th}>CA</th>
                        <th style={s.th}>Coûts var.</th>
                        <th style={s.th}>Charges fixes</th>
                        <th style={s.th}>Marge brute</th>
                        <th style={s.th}>Marge %</th>
                        <th style={s.th}>Résultat net</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payload.byMonth.map(row => (
                        <tr key={row.month}
                          style={{ background: row.revenue > 0 ? 'var(--white)' : 'transparent', opacity: row.revenue > 0 ? 1 : 0.4 }}
                          onMouseEnter={e => { if (row.revenue > 0) e.currentTarget.style.background = 'var(--bg-soft)'; }}
                          onMouseLeave={e => { if (row.revenue > 0) e.currentTarget.style.background = 'var(--white)'; }}>
                          <td style={{ ...s.tdL, fontWeight: 600 }}>{monthLabel(row.month)}</td>
                          <td style={s.td}>{row.revenue > 0 ? money(row.revenue) : <span style={{ color: 'var(--ink-300)' }}>—</span>}</td>
                          <td style={s.td}>{row.variableCosts > 0 ? money(row.variableCosts) : <span style={{ color: 'var(--ink-300)' }}>—</span>}</td>
                          <td style={s.td}>{row.fixedCosts > 0 ? money(row.fixedCosts) : <span style={{ color: 'var(--ink-300)' }}>—</span>}</td>
                          <td style={{ ...s.td, fontWeight: 700, color: row.revenue > 0 ? (row.grossMargin >= 0 ? 'var(--ok-600)' : 'var(--bad-500)') : 'var(--ink-300)' }}>
                            {row.revenue > 0 ? money(row.grossMargin) : '—'}
                          </td>
                          <td style={{ ...s.td, color: marginColor(row.marginPct), fontWeight: 700 }}>{pct2(row.marginPct)}</td>
                          <td style={{ ...s.td, color: row.netResult >= 0 ? 'var(--ok-600)' : 'var(--bad-500)' }}>
                            {row.revenue > 0 ? money(row.netResult) : <span style={{ color: 'var(--ink-300)' }}>—</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td style={s.totL}>Total exercice</td>
                        <td style={s.tot}>{money(payload.totals.revenue)}</td>
                        <td style={s.tot}>{money(payload.totals.variableCosts)}</td>
                        <td style={s.tot}>{money(payload.totals.fixedCosts)}</td>
                        <td style={{ ...s.tot, color: payload.totals.grossMargin >= 0 ? 'var(--ok-600)' : 'var(--bad-500)' }}>{money(payload.totals.grossMargin)}</td>
                        <td style={{ ...s.tot, color: marginColor(payload.totals.marginPct) }}>{pct2(payload.totals.marginPct)}</td>
                        <td style={{ ...s.tot, color: payload.totals.netResult >= 0 ? 'var(--ok-600)' : 'var(--bad-500)' }}>{money(payload.totals.netResult)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {payload.byRoute.length > 0 && (
                <div style={{ marginTop: 24 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink-700)', marginBottom: 12 }}>Répartition par ligne</div>
                  <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr>
                          <th style={s.thL}>Ligne</th>
                          <th style={s.th}>CA</th>
                          <th style={s.th}>Coûts var.</th>
                          <th style={s.th}>Marge brute</th>
                          <th style={s.th}>Marge %</th>
                          <th style={s.th}>Cargaisons</th>
                        </tr>
                      </thead>
                      <tbody>
                        {payload.byRoute.map(r => (
                          <tr key={r.routeId} style={{ background: 'var(--white)' }}
                            onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-soft)'}
                            onMouseLeave={e => e.currentTarget.style.background = 'var(--white)'}>
                            <td style={{ ...s.tdL, fontWeight: 600 }}>{r.route}</td>
                            <td style={s.td}>{money(r.revenue)}</td>
                            <td style={s.td}>{money(r.variableCosts)}</td>
                            <td style={{ ...s.td, fontWeight: 700, color: r.grossMargin >= 0 ? 'var(--ok-600)' : 'var(--bad-500)' }}>{money(r.grossMargin)}</td>
                            <td style={{ ...s.td, color: marginColor(r.marginPct), fontWeight: 700 }}>{pct2(r.marginPct)}</td>
                            <td style={s.td}>{r.campaignCount}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

// ─── Budget & Scenarios Tab (Phase 4) ────────────────────────
function BudgetTab() {
  const { fmt: money } = useCurrency();
  const [data,      setData]      = useState(null);
  const [loading,   setLoading]   = useState(true);
  const [budget,    setBudget]    = useState({});
  const [locked,    setLocked]    = useState([]);
  const [appliedAt, setAppliedAt] = useState(null);
  const [saving,    setSaving]    = useState(false);
  const [saved,     setSaved]     = useState(false);
  const [applying,  setApplying]  = useState(false);
  const [fy,        setFy]        = useState(null);
  const [view,      setView]      = useState('budget');
  const [editingId, setEditingId] = useState(null);
  const [editVal,   setEditVal]   = useState('');
  const [newName,   setNewName]   = useState('');
  const [addingPost, setAddingPost] = useState(false);
  const saveTimer = useRef(null);

  const currentFY = fiscalYearOf(new Date());
  const activeFY  = fy ?? currentFY;

  const reload = () => {
    setLoading(true);
    fetch(`/api/finance/budget?fy=${activeFY}`)
      .then(r => r.json())
      .then(d => {
        setData(d);
        setBudget(d.budget || {});
        setLocked(d.locked || []);
        setAppliedAt(d.appliedAt || null);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => { reload(); }, [activeFY]);

  const saveBudget = async (next) => {
    setSaving(true);
    await fetch(`/api/finance/budget?fy=${activeFY}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next),
    });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const startEdit = (post) => {
    setEditingId(post.id);
    setEditVal(budget[post.id] !== undefined ? String(budget[post.id]) : '');
  };

  const commitEdit = async () => {
    const val = editVal === '' ? undefined : parseFloat(editVal);
    const next = { ...budget };
    if (val === undefined || isNaN(val)) delete next[editingId]; else next[editingId] = val;
    setBudget(next);
    setEditingId(null);
    clearTimeout(saveTimer.current);
    await saveBudget(next);
  };

  const handleLock = async (postId) => {
    const res = await fetch('/api/finance/budget', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'lock', postId: String(postId), fy: activeFY }),
    });
    const d = await res.json();
    if (d.locked) setLocked(d.locked);
  };

  const handleDelete = async (postId) => {
    if (!confirm('Supprimer ce poste budgetaire ?')) return;
    await fetch(`/api/finance/budget?id=${postId}`, { method: 'DELETE' });
    reload();
  };

  const handleApply = async () => {
    if (!confirm(`Appliquer le budget annuel au modele financier pour ${activeFY}-${activeFY + 1} ?\n\nCela ecrasera les charges fixes mensuelles existantes pour cet exercice.`)) return;
    setApplying(true);
    const res = await fetch('/api/finance/budget', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'apply', fy: activeFY }),
    });
    const d = await res.json();
    if (d.appliedAt) setAppliedAt(d.appliedAt);
    setApplying(false);
  };

  const handleAddPost = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setAddingPost(true);
    await fetch('/api/finance/budget', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName.trim() }),
    });
    setNewName('');
    setAddingPost(false);
    reload();
  };

  if (loading) return <PageLoading />;
  if (!data)   return null;

  const varPosts = data.posts.filter(p => p.type === 'variable');
  const fixPosts = data.posts.filter(p => p.type === 'fixed');
  const pct2 = v => v !== null && v !== undefined ? fmt2(v) + ' %' : '—';

  const totalBudgetFix = fixPosts.reduce((s, p) => s + (budget[p.id] ?? 0), 0);
  const totalBudgetVar = varPosts.reduce((s, p) => s + (budget[p.id] ?? 0), 0);
  const totalActualVar = varPosts.reduce((s, p) => s + (data.actualVariable[p.id] ?? 0), 0);
  const totalActualFix = fixPosts.reduce((s, p) => s + (data.actualFixed[p.id] ?? 0), 0);
  const totalBudget    = totalBudgetVar + totalBudgetFix;
  const totalAnnualFix = fixPosts.reduce((s, p) => s + (data.annualFixed[p.id] ?? 0), 0);
  const postsWithBudget = fixPosts.filter(p => (budget[p.id] ?? 0) > 0).length;

  const budgetRevenue = data.totalRevenue > 0 ? data.totalRevenue : null;
  const varRatio      = budgetRevenue && totalActualVar > 0 ? totalActualVar / budgetRevenue
                        : (totalBudgetVar > 0 && totalBudget > 0 ? totalBudgetVar / (totalBudget + 1) : null);
  const cmRatio   = varRatio !== null ? 1 - varRatio : null;
  const breakEven = cmRatio && cmRatio > 0 && totalAnnualFix > 0 ? totalAnnualFix / cmRatio : null;

  const baseRevenue  = budgetRevenue ?? 0;
  const baseVarCosts = totalActualVar > 0 ? totalActualVar : totalBudgetVar;
  const scenarios = [0, 10, 20].map(pctChange => {
    const rev   = baseRevenue * (1 + pctChange / 100);
    const varC  = varRatio !== null ? rev * varRatio : baseVarCosts * (1 + pctChange / 100);
    const gross = rev - varC;
    const net   = gross - totalAnnualFix;
    const margin = rev > 0 ? gross / rev * 100 : null;
    return { pctChange, rev, varC, gross, net, margin };
  });

  const s = {
    th:   { padding: '8px 10px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', color: 'var(--ink-400)', background: 'var(--bg-soft)', textAlign: 'right', borderBottom: '2px solid var(--border)', whiteSpace: 'nowrap' },
    thL:  { padding: '8px 10px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', color: 'var(--ink-400)', background: 'var(--bg-soft)', textAlign: 'left', borderBottom: '2px solid var(--border)', whiteSpace: 'nowrap' },
    td:   { padding: '7px 10px', fontSize: 13, borderBottom: '1px solid var(--border)', textAlign: 'right', fontVariantNumeric: 'tabular-nums' },
    tdL:  { padding: '7px 10px', fontSize: 13, borderBottom: '1px solid var(--border)', textAlign: 'left' },
    tot:  { padding: '8px 10px', fontSize: 13, fontWeight: 800, background: 'var(--bg-soft)', textAlign: 'right', fontVariantNumeric: 'tabular-nums' },
    totL: { padding: '8px 10px', fontSize: 13, fontWeight: 800, background: 'var(--bg-soft)', textAlign: 'left' },
    input: { width: 110, padding: '4px 8px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 13, textAlign: 'right', background: 'var(--white)', color: 'var(--ink-900)', fontVariantNumeric: 'tabular-nums' },
    btn: { padding: '4px 10px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 12, cursor: 'pointer', fontWeight: 600, background: 'var(--white)', color: 'var(--ink-700)' },
  };

  const availableYears = [currentFY, currentFY - 1, currentFY - 2];

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--ink-900)' }}>Budget annuel</div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          {saved && <span style={{ fontSize: 12, color: 'var(--ok-600)', fontWeight: 600 }}>Enregistre</span>}
          {saving && <span style={{ fontSize: 12, color: 'var(--ink-400)' }}>Enregistrement...</span>}
          <select value={activeFY} onChange={e => setFy(parseInt(e.target.value))}
            style={{ padding: '6px 10px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 13, background: 'var(--white)', color: 'var(--ink-900)' }}>
            {availableYears.map(y => <option key={y} value={y}>{y}--{y + 1}</option>)}
          </select>
        </div>
      </div>

      {/* View toggle */}
      <div style={{ display: 'flex', gap: 6, background: 'var(--bg-soft)', border: '1px solid var(--border)', borderRadius: 10, padding: 4, width: 'fit-content', marginBottom: 24 }}>
        {[{ id: 'budget', label: 'Budget' }, { id: 'breakeven', label: 'Break-even' }, { id: 'scenarios', label: 'Scenarios' }].map(v => (
          <button key={v.id} onClick={() => setView(v.id)} style={{
            padding: '6px 14px', borderRadius: 7, border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 600,
            background: view === v.id ? 'var(--white)' : 'transparent',
            color: view === v.id ? 'var(--ink-900)' : 'var(--ink-400)',
            boxShadow: view === v.id ? '0 1px 3px rgba(0,0,0,.08)' : 'none',
          }}>{v.label}</button>
        ))}
      </div>

      {view === 'budget' && (
        <>
          {/* KPI cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 14, marginBottom: 24 }}>
            <KpiCard label="Budget annuel saisi" value={totalBudgetFix > 0 ? money(totalBudgetFix) : '--'} sub="Charges fixes totales" color="var(--info-500)" />
            <KpiCard label="Budget mensuel moyen" value={totalBudgetFix > 0 ? money(totalBudgetFix / 12) : '--'} sub="÷ 12 mois" color="var(--info-400)" />
            <KpiCard label="Postes budgetaires" value={`${postsWithBudget} / ${fixPosts.length}`} sub="avec montant saisi" color="var(--ink-400)" />
            <KpiCard label="Applique au modele" value={appliedAt ? new Date(appliedAt).toLocaleDateString('fr-CA', { month: 'short', day: 'numeric' }) : 'Non'} sub={appliedAt ? 'Derniere application' : 'Jamais applique'} color={appliedAt ? 'var(--ok-500)' : 'var(--bad-400)'} />
          </div>

          {/* Fixed posts table */}
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-600)', marginBottom: 10 }}>Charges fixes</div>
            <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 560 }}>
                <thead>
                  <tr>
                    <th style={s.thL}>Poste</th>
                    <th style={s.th}>Budget annuel</th>
                    <th style={s.th}>Reel YTD</th>
                    <th style={s.th}>Ecart</th>
                    <th style={{ ...s.th, textAlign: 'center' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {fixPosts.map(post => {
                    const bud     = budget[post.id] ?? 0;
                    const act     = data.actualFixed[post.id] ?? 0;
                    const delta   = act - bud;
                    const isLocked = locked.includes(String(post.id));
                    const isEditing = editingId === post.id;
                    return (
                      <tr key={post.id}
                        style={{ background: isLocked ? 'var(--ok-50, #f0fdf4)' : 'var(--white)', opacity: isLocked ? 0.85 : 1 }}
                        onMouseEnter={e => { if (!isLocked) e.currentTarget.style.background = 'var(--bg-soft)'; }}
                        onMouseLeave={e => { e.currentTarget.style.background = isLocked ? 'var(--ok-50, #f0fdf4)' : 'var(--white)'; }}>
                        <td style={{ ...s.tdL, display: 'flex', alignItems: 'center', gap: 6 }}>
                          {isLocked && <span style={{ fontSize: 11, color: 'var(--ok-600)', background: 'var(--ok-100, #dcfce7)', borderRadius: 4, padding: '1px 5px', fontWeight: 700 }}>Passee</span>}
                          <span>{post.name}</span>
                        </td>
                        <td style={{ ...s.td, width: 160 }}>
                          {isEditing ? (
                            <span style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
                              <input type="number" step="0.01" autoFocus
                                value={editVal}
                                onChange={e => setEditVal(e.target.value)}
                                onKeyDown={e => { if (e.key === 'Enter') commitEdit(); if (e.key === 'Escape') setEditingId(null); }}
                                style={{ ...s.input, width: 90 }} />
                              <button onClick={commitEdit} style={{ ...s.btn, background: 'var(--ok-600)', color: 'var(--white)', border: 'none' }}>OK</button>
                            </span>
                          ) : (
                            <span style={{ fontWeight: bud > 0 ? 700 : 400, color: bud > 0 ? 'var(--ink-900)' : 'var(--ink-300)' }}>
                              {bud > 0 ? money(bud) : '--'}
                            </span>
                          )}
                        </td>
                        <td style={s.td}>{act > 0 ? money(act) : <span style={{ color: 'var(--ink-300)' }}>--</span>}</td>
                        <td style={{ ...s.td, fontWeight: bud > 0 ? 700 : 400, color: bud > 0 ? (delta > 0 ? 'var(--bad-500)' : 'var(--ok-600)') : 'var(--ink-300)' }}>
                          {bud > 0 && act > 0 ? (delta > 0 ? '+' : '') + money(delta) : '--'}
                        </td>
                        <td style={{ ...s.td, textAlign: 'center' }}>
                          <span style={{ display: 'flex', gap: 4, justifyContent: 'center' }}>
                            {!isLocked && (
                              <button onClick={() => startEdit(post)} style={s.btn}>Modifier</button>
                            )}
                            <button onClick={() => handleLock(post.id)}
                              style={{ ...s.btn, color: isLocked ? 'var(--ok-700)' : 'var(--ink-500)', borderColor: isLocked ? 'var(--ok-400)' : 'var(--border)' }}>
                              {isLocked ? 'Annuler' : 'Marquer passee'}
                            </button>
                            {post.customAdded && (
                              <button onClick={() => handleDelete(post.id)} style={{ ...s.btn, color: 'var(--bad-500)', borderColor: 'var(--bad-200)' }}>Supprimer</button>
                            )}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td style={s.totL}>Total</td>
                    <td style={s.tot}>{totalBudgetFix > 0 ? money(totalBudgetFix) : '--'}</td>
                    <td style={s.tot}>{totalActualFix > 0 ? money(totalActualFix) : '--'}</td>
                    <td style={{ ...s.tot, color: totalActualFix > totalBudgetFix ? 'var(--bad-500)' : totalBudgetFix > 0 ? 'var(--ok-600)' : 'var(--ink-400)' }}>
                      {totalBudgetFix > 0 && totalActualFix > 0
                        ? (totalActualFix - totalBudgetFix > 0 ? '+' : '') + money(totalActualFix - totalBudgetFix)
                        : '--'}
                    </td>
                    <td style={s.tot} />
                  </tr>
                  {/* Add post row */}
                  <tr>
                    <td colSpan={5} style={{ padding: '10px 10px', borderTop: '1px dashed var(--border)' }}>
                      <form onSubmit={handleAddPost} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <input
                          type="text"
                          placeholder="Nom du nouveau poste..."
                          value={newName}
                          onChange={e => setNewName(e.target.value)}
                          style={{ flex: 1, padding: '6px 10px', border: '1px solid var(--border)', borderRadius: 7, fontSize: 13, color: 'var(--ink-900)', background: 'var(--white)' }}
                        />
                        <button type="submit" disabled={addingPost || !newName.trim()} style={{ ...s.btn, padding: '6px 14px', background: 'var(--bg-soft)', fontSize: 13 }}>
                          {addingPost ? '...' : '+ Ajouter un poste'}
                        </button>
                      </form>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Apply to model button */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 12, marginTop: 8 }}>
            {appliedAt && (
              <span style={{ fontSize: 12, color: 'var(--ok-600)' }}>
                Applique le {new Date(appliedAt).toLocaleString('fr-CA', { dateStyle: 'medium', timeStyle: 'short' })}
              </span>
            )}
            <button onClick={handleApply} disabled={applying || totalBudgetFix === 0}
              style={{ padding: '9px 20px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 700, background: 'linear-gradient(90deg,#00B4D8,#1B4FD8)', color: 'var(--white)', opacity: (applying || totalBudgetFix === 0) ? 0.6 : 1 }}>
              {applying ? 'Application...' : 'Appliquer au modele financier'}
            </button>
          </div>
          <div style={{ fontSize: 12, color: 'var(--ink-400)', textAlign: 'right', marginTop: 4 }}>
            Repartit chaque budget annuel sur 12 mois dans les charges fixes
          </div>
        </>
      )}

      {view === 'breakeven' && (
        <div>
          <div style={{ fontSize: 13, color: 'var(--ink-500)', marginBottom: 20 }}>
            Base sur les couts fixes annuels reels et le ratio couts variables / CA YTD
          </div>
          {breakEven !== null ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 14, marginBottom: 24 }}>
              <KpiCard label="CA reel YTD" value={money(data.totalRevenue)} sub={`${data.campaignCount} cargaisons`} color="var(--info-500)" />
              <KpiCard label="Charges fixes annualisees" value={money(totalAnnualFix)} sub="Exercice complet" color="var(--bad-400)" />
              <KpiCard label="Ratio couts variables / CA" value={pct2(varRatio !== null ? varRatio * 100 : null)} sub="Couts var. / CA" color="var(--bad-300)" />
              <KpiCard label="Taux de marge sur couts var." value={pct2(cmRatio !== null ? cmRatio * 100 : null)} sub="1 - ratio var." color="var(--info-500)" />
              <KpiCard label="Seuil de rentabilite"
                value={money(breakEven)}
                sub={data.totalRevenue > 0 ? (data.totalRevenue >= breakEven ? 'Seuil atteint YTD' : `Manque ${money(breakEven - data.totalRevenue)}`) : ''}
                color={data.totalRevenue >= breakEven ? 'var(--ok-500)' : 'var(--bad-500)'} />
            </div>
          ) : (
            <div style={{ background: 'var(--bg-soft)', border: '1px solid var(--border)', borderRadius: 10, padding: 24, color: 'var(--ink-400)', fontSize: 14 }}>
              Insuffisamment de donnees pour calculer le seuil de rentabilite. Renseignez les couts variables et les charges fixes reelles.
            </div>
          )}
          {breakEven !== null && totalAnnualFix > 0 && (
            <div style={{ background: 'var(--bg-soft)', border: '1px solid var(--border)', borderRadius: 10, padding: 16, fontSize: 13, color: 'var(--ink-600)' }}>
              <strong>Formule :</strong> Seuil = Charges fixes ({money(totalAnnualFix)}) / Taux de marge ({pct2(cmRatio !== null ? cmRatio * 100 : null)}) = <strong>{money(breakEven)}</strong>
            </div>
          )}
        </div>
      )}

      {view === 'scenarios' && (
        <div>
          <div style={{ fontSize: 13, color: 'var(--ink-500)', marginBottom: 20 }}>
            Projection de la marge brute selon differentes hypotheses de volume, a partir du CA et des couts YTD
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 16, marginBottom: 24 }}>
            {scenarios.map(sc => {
              const mColor = sc.margin === null ? 'var(--ink-400)' : sc.margin >= 20 ? 'var(--ok-600)' : sc.margin >= 0 ? 'var(--info-600)' : 'var(--bad-500)';
              return (
                <div key={sc.pctChange} style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 12, padding: 20, borderTop: sc.pctChange === 0 ? '3px solid var(--info-400)' : sc.pctChange === 10 ? '3px solid var(--ok-400)' : '3px solid var(--ok-500)' }}>
                  <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--ink-400)', marginBottom: 10 }}>
                    {sc.pctChange === 0 ? 'Volume actuel' : `+${sc.pctChange} % volume`}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                      <span style={{ color: 'var(--ink-500)' }}>CA projete</span>
                      <span style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{money(sc.rev)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                      <span style={{ color: 'var(--ink-500)' }}>Couts variables</span>
                      <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--bad-500)' }}>- {money(sc.varC)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                      <span style={{ color: 'var(--ink-500)' }}>Charges fixes</span>
                      <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--bad-400)' }}>- {money(totalAnnualFix)}</span>
                    </div>
                    <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8, display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                      <span style={{ fontWeight: 700 }}>Resultat net</span>
                      <span style={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: sc.net >= 0 ? 'var(--ok-600)' : 'var(--bad-500)' }}>{money(sc.net)}</span>
                    </div>
                    <div style={{ fontSize: 13, textAlign: 'right', color: mColor, fontWeight: 700 }}>
                      Marge brute : {pct2(sc.margin)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {baseRevenue === 0 && (
            <div style={{ background: 'var(--info-50)', border: '1px solid var(--info-200)', borderRadius: 8, padding: '10px 14px', fontSize: 13, color: 'var(--info-700)' }}>
              Aucun CA reel enregistre pour cet exercice. Les scenarios se baseront sur les montants budgetes une fois saisis.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Payroll Québec Tab (Phase 4) ─────────────────────────────
const QC_RATES_2025 = {
  rrq:   { rate: 0.0640, maxEarnings: 69700, basicExemption: 3500, label: 'RRQ (employeur)' },
  rqap:  { rate: 0.00692, maxEarnings: 94000, label: 'RQAP (employeur)' },
  ae:    { rate: 0.01848, maxEarnings: 63200, label: 'AE (employeur, ×1.4)' },
  fss:   { rate: 0.0270,  maxEarnings: null,  label: 'FSS (masse salariale < 1 M$)' },
  cnt:   { rate: 0.0007,  maxEarnings: 94000, label: 'Normes du travail (CNT)' },
  cnesst:{ rate: 0.015,   maxEarnings: null,  label: 'CNESST (taux moyen)' },
};

function calcQC(grossSalary, cnesstRate = 0.015) {
  const s = grossSalary;
  const rrqBase = Math.max(0, Math.min(s, QC_RATES_2025.rrq.maxEarnings) - QC_RATES_2025.rrq.basicExemption);
  const rrq     = rrqBase * QC_RATES_2025.rrq.rate;
  const rqap    = Math.min(s, QC_RATES_2025.rqap.maxEarnings) * QC_RATES_2025.rqap.rate;
  const ae      = Math.min(s, QC_RATES_2025.ae.maxEarnings) * QC_RATES_2025.ae.rate;
  const fss     = s * QC_RATES_2025.fss.rate;
  const cnt     = Math.min(s, QC_RATES_2025.cnt.maxEarnings) * QC_RATES_2025.cnt.rate;
  const cnesst  = s * cnesstRate;
  const total   = rrq + rqap + ae + fss + cnt + cnesst;
  return { rrq, rqap, ae, fss, cnt, cnesst, total, effective: s > 0 ? total / s * 100 : 0 };
}

function PayrollTab() {
  const [salary,     setSalary]     = useState('');
  const [cnesstRate, setCnesstRate] = useState('1.5');
  const [employees,  setEmployees]  = useState('1');

  const gross    = parseFloat(salary) || 0;
  const cRate    = (parseFloat(cnesstRate) || 1.5) / 100;
  const empCount = parseInt(employees) || 1;
  const calc     = gross > 0 ? calcQC(gross, cRate) : null;

  const fmt = v => new Intl.NumberFormat('fr-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);

  const rows = calc ? [
    { label: 'RRQ (Régime de rentes du Québec)', amount: calc.rrq, note: `${fmt(Math.max(0, Math.min(gross, 69700) - 3500))} × 6,40 %` },
    { label: 'RQAP (Assurance parentale Québec)', amount: calc.rqap, note: `${fmt(Math.min(gross, 94000))} × 0,692 %` },
    { label: 'AE (Assurance-emploi, ×1,4)', amount: calc.ae, note: `${fmt(Math.min(gross, 63200))} × 1,848 %` },
    { label: 'FSS (Fonds services de santé)', amount: calc.fss, note: `${fmt(gross)} × 2,70 %` },
    { label: 'CNT (Normes du travail)', amount: calc.cnt, note: `${fmt(Math.min(gross, 94000))} × 0,07 %` },
    { label: `CNESST (taux ${parseFloat(cnesstRate).toFixed(2)} %)`, amount: calc.cnesst, note: `${fmt(gross)} × ${cnesstRate} %` },
  ] : [];

  return (
    <div style={{ maxWidth: 680 }}>
      <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--ink-900)', marginBottom: 6 }}>Calculateur de charges — Québec 2025</div>
      <div style={{ fontSize: 13, color: 'var(--ink-400)', marginBottom: 24 }}>Cotisations patronales estimées selon les taux 2025</div>

      {/* Inputs */}
      <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 12, padding: 20, marginBottom: 24, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 16 }}>
        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--ink-500)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '.05em' }}>Salaire brut annuel (CAD)</label>
          <input type="number" value={salary} onChange={e => setSalary(e.target.value)} placeholder="ex. 55000"
            style={{ width: '100%', padding: '9px 12px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 14, fontWeight: 600, background: 'var(--white)', color: 'var(--ink-900)' }} />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--ink-500)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '.05em' }}>Taux CNESST (%)</label>
          <input type="number" step="0.01" value={cnesstRate} onChange={e => setCnesstRate(e.target.value)} placeholder="1.5"
            style={{ width: '100%', padding: '9px 12px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 14, background: 'var(--white)', color: 'var(--ink-900)' }} />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--ink-500)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '.05em' }}>Nombre d{"'"}employés</label>
          <input type="number" min="1" value={employees} onChange={e => setEmployees(e.target.value)}
            style={{ width: '100%', padding: '9px 12px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 14, background: 'var(--white)', color: 'var(--ink-900)' }} />
        </div>
      </div>

      {calc && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 12, marginBottom: 24 }}>
            <KpiCard label="Salaire brut" value={`${fmt(gross)} $`} color="var(--info-500)" />
            <KpiCard label="Charges patronales" value={`${fmt(calc.total)} $`} sub={`${fmt(calc.effective)} % du salaire`} color="var(--bad-400)" />
            <KpiCard label="Coût total employeur" value={`${fmt(gross + calc.total)} $`} sub="Salaire + charges" color="var(--ink-500)" />
            {empCount > 1 && <KpiCard label={`Charges × ${empCount} emp.`} value={`${fmt(calc.total * empCount)} $`} color="var(--bad-300)" />}
          </div>

          <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden', marginBottom: 16 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ padding: '8px 12px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--ink-400)', background: 'var(--bg-soft)', textAlign: 'left', borderBottom: '2px solid var(--border)' }}>Cotisation</th>
                  <th style={{ padding: '8px 12px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--ink-400)', background: 'var(--bg-soft)', textAlign: 'right', borderBottom: '2px solid var(--border)' }}>Calcul</th>
                  <th style={{ padding: '8px 12px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--ink-400)', background: 'var(--bg-soft)', textAlign: 'right', borderBottom: '2px solid var(--border)' }}>Montant</th>
                  {empCount > 1 && <th style={{ padding: '8px 12px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--ink-400)', background: 'var(--bg-soft)', textAlign: 'right', borderBottom: '2px solid var(--border)' }}>× {empCount}</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.label} style={{ background: 'var(--white)' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-soft)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'var(--white)'}>
                    <td style={{ padding: '8px 12px', fontSize: 13, borderBottom: '1px solid var(--border)' }}>{r.label}</td>
                    <td style={{ padding: '8px 12px', fontSize: 12, borderBottom: '1px solid var(--border)', textAlign: 'right', color: 'var(--ink-400)' }}>{r.note}</td>
                    <td style={{ padding: '8px 12px', fontSize: 13, borderBottom: '1px solid var(--border)', textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{fmt(r.amount)} $</td>
                    {empCount > 1 && <td style={{ padding: '8px 12px', fontSize: 13, borderBottom: '1px solid var(--border)', textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: 'var(--ink-500)' }}>{fmt(r.amount * empCount)} $</td>}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ background: 'var(--bg-soft)' }}>
                  <td colSpan={2} style={{ padding: '9px 12px', fontWeight: 800, fontSize: 13 }}>Total charges patronales</td>
                  <td style={{ padding: '9px 12px', fontWeight: 800, fontSize: 14, textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: 'var(--bad-500)' }}>{fmt(calc.total)} $</td>
                  {empCount > 1 && <td style={{ padding: '9px 12px', fontWeight: 800, fontSize: 14, textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: 'var(--bad-500)' }}>{fmt(calc.total * empCount)} $</td>}
                </tr>
              </tfoot>
            </table>
          </div>

          <div style={{ fontSize: 12, color: 'var(--ink-400)', lineHeight: 1.6 }}>
            Taux 2025 · RRQ max. 69 700 $ (exonération 3 500 $) · RQAP max. 94 000 $ · AE max. 63 200 $ · FSS taux simplifié masse salariale &lt; 1 M$ · CNESST variable selon secteur d{"'"}activité
          </div>
        </>
      )}

      {!calc && (
        <div style={{ background: 'var(--bg-soft)', border: '1px solid var(--border)', borderRadius: 10, padding: 32, textAlign: 'center', color: 'var(--ink-400)', fontSize: 14 }}>
          Saisissez un salaire brut annuel pour voir le calcul des charges
        </div>
      )}
    </div>
  );
}

// ─── Routes Tab — Rentabilité par ligne ──────────────────────
const MONTHS_FR_SHORT = ['juil.','août','sept.','oct.','nov.','déc.','janv.','févr.','mars','avr.','mai','juin'];

function RoutesTab({ activeFy }) {
  const { fmt: money } = useCurrency();
  const [data, setData]   = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const currentFY = activeFy ?? fiscalYearOf(new Date());

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetch('/api/finance/cost-breakdown?fy=' + currentFY)
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(setData)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [currentFY]);

  if (loading) return <PageLoading />;
  if (error) return <div style={{ padding: 32, color: 'var(--bad-500)' }}>Erreur : {error}</div>;
  if (!data) return null;

  const { byRoute, months, byPost, posts } = data;

  const marginColor = (pct) =>
    pct === null ? 'var(--ink-400)' : pct >= 20 ? 'var(--ok-600)' : pct >= 0 ? 'var(--info-600)' : 'var(--bad-500)';

  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--info-600)', marginBottom: 6 }}>
          Exercice {fiscalLabel(currentFY)}
        </div>
        <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--ink-900)' }}>Rentabilité par ligne</div>
        <div style={{ fontSize: 14, color: 'var(--ink-400)', marginTop: 4 }}>Marge brute par route, basée sur les coûts variables saisisis.</div>
      </div>

      {byRoute.length === 0 ? (
        <div style={{ padding: 32, textAlign: 'center', color: 'var(--ink-400)' }}>Aucune cargaison avec route dans cet exercice.</div>
      ) : (
        <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: 'var(--bg-soft)' }}>
                <th style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--ink-500)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '.05em' }}>Route</th>
                <th style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 600, color: 'var(--ink-500)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '.05em' }}>Cargaisons</th>
                <th style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 600, color: 'var(--ink-500)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '.05em' }}>CA</th>
                <th style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 600, color: 'var(--ink-500)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '.05em' }}>Coûts var.</th>
                <th style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 600, color: 'var(--ink-500)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '.05em' }}>Marge brute</th>
                <th style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 600, color: 'var(--ink-500)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '.05em' }}>Marge %</th>
                <th style={{ width: 32 }}></th>
              </tr>
            </thead>
            <tbody>
              {byRoute.map((r, i) => {
                const isOpen = expanded === r.routeId;
                const pctColor = marginColor(r.marginPct);
                return (
                  <>
                    <tr key={r.routeId} style={{ borderTop: i > 0 ? '1px solid var(--border)' : 'none', background: isOpen ? 'var(--info-50)' : 'transparent' }}>
                      <td style={{ padding: '12px 14px', fontWeight: 600, color: 'var(--ink-900)' }}>{r.route}</td>
                      <td style={{ padding: '12px 14px', textAlign: 'right', color: 'var(--ink-600)' }}>{r.campaignCount}</td>
                      <td style={{ padding: '12px 14px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{money(r.revenue)}</td>
                      <td style={{ padding: '12px 14px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: 'var(--bad-500)' }}>{money(r.variableCosts)}</td>
                      <td style={{ padding: '12px 14px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{money(r.grossMargin)}</td>
                      <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 700, color: pctColor }}>{r.marginPct !== null ? fmt2(r.marginPct) + ' %' : '—'}</td>
                      <td style={{ padding: '12px 8px' }}>
                        <button onClick={() => setExpanded(isOpen ? null : r.routeId)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ink-400)', fontSize: 12, padding: '2px 6px', borderRadius: 4 }}>
                          {isOpen ? '▲' : '▼'}
                        </button>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr key={r.routeId + '-detail'}>
                        <td colSpan={7} style={{ padding: '0 14px 14px 28px', background: 'var(--info-50)' }}>
                          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-500)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '.05em' }}>Détail par poste de coût</div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                            {posts.filter(p => r.costByPost[p.id] > 0).map(p => (
                              <div key={p.id} style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 12px', fontSize: 12 }}>
                                <span style={{ color: 'var(--ink-500)' }}>{p.name}: </span>
                                <span style={{ fontWeight: 700, color: 'var(--bad-500)' }}>{money(r.costByPost[p.id])}</span>
                              </div>
                            ))}
                            {posts.filter(p => r.costByPost[p.id] > 0).length === 0 && (
                              <div style={{ color: 'var(--ink-400)', fontSize: 12 }}>Aucun coût variable saisi pour cette route.</div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Transport Tab — Transport & Douane ───────────────────────
function TransportTab({ activeFy }) {
  const { fmt: money } = useCurrency();
  const [data, setData]   = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [view, setView]   = useState('by-post'); // 'by-post' | 'by-month'
  const currentFY = activeFy ?? fiscalYearOf(new Date());

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetch('/api/finance/cost-breakdown?fy=' + currentFY)
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(setData)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [currentFY]);

  if (loading) return <PageLoading />;
  if (error) return <div style={{ padding: 32, color: 'var(--bad-500)' }}>Erreur : {error}</div>;
  if (!data) return null;

  const { posts, byPost, totalByPost, totalByMonth, months } = data;

  const grandTotal = Object.values(totalByPost).reduce((s, v) => s + v, 0);

  const btnStyle = (active) => ({
    padding: '6px 14px', borderRadius: 6, border: '1px solid var(--border)', cursor: 'pointer', fontSize: 13,
    background: active ? 'var(--info-600)' : 'var(--white)', color: active ? '#fff' : 'var(--ink-700)', fontWeight: active ? 700 : 500,
  });

  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--info-600)', marginBottom: 6 }}>
          Exercice {fiscalLabel(currentFY)}
        </div>
        <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--ink-900)' }}>Transport & Douane</div>
        <div style={{ fontSize: 14, color: 'var(--ink-400)', marginTop: 4 }}>Répartition des coûts variables par poste.</div>
      </div>

      <div style={{ marginBottom: 18, display: 'flex', gap: 8 }}>
        <button style={btnStyle(view === 'by-post')}  onClick={() => setView('by-post')}>Par poste</button>
        <button style={btnStyle(view === 'by-month')} onClick={() => setView('by-month')}>Par mois</button>
      </div>

      {view === 'by-post' && (
        <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: 'var(--bg-soft)' }}>
                <th style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--ink-500)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '.05em' }}>Poste</th>
                <th style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 600, color: 'var(--ink-500)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '.05em' }}>Total YTD</th>
                <th style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 600, color: 'var(--ink-500)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '.05em' }}>% du total</th>
              </tr>
            </thead>
            <tbody>
              {posts.filter(p => (totalByPost[p.id] ?? 0) > 0).map((p, i) => {
                const amt = totalByPost[p.id] ?? 0;
                const pct = grandTotal > 0 ? (amt / grandTotal) * 100 : 0;
                return (
                  <tr key={p.id} style={{ borderTop: i > 0 ? '1px solid var(--border)' : 'none' }}>
                    <td style={{ padding: '12px 14px', color: 'var(--ink-800)' }}>
                      {p.name}
                      <div style={{ marginTop: 4, height: 4, borderRadius: 2, background: 'var(--border)', width: 120 }}>
                        <div style={{ height: '100%', borderRadius: 2, background: 'var(--bad-400)', width: pct + '%' }} />
                      </div>
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: 'var(--bad-500)' }}>{money(amt)}</td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', color: 'var(--ink-500)' }}>{fmt2(pct)} %</td>
                  </tr>
                );
              })}
              <tr style={{ borderTop: '2px solid var(--border)', background: 'var(--bg-soft)' }}>
                <td style={{ padding: '12px 14px', fontWeight: 700, color: 'var(--ink-900)' }}>Total</td>
                <td style={{ padding: '12px 14px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 700, color: 'var(--bad-600)' }}>{money(grandTotal)}</td>
                <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 700 }}>100 %</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {view === 'by-month' && (
        <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden', overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ background: 'var(--bg-soft)' }}>
                <th style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--ink-500)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '.05em', position: 'sticky', left: 0, background: 'var(--bg-soft)' }}>Poste</th>
                {months.map((m, i) => (
                  <th key={m} style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 600, color: 'var(--ink-500)', fontSize: 11, whiteSpace: 'nowrap' }}>{MONTHS_FR_SHORT[i]}</th>
                ))}
                <th style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: 'var(--ink-700)', fontSize: 11, textTransform: 'uppercase' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {posts.filter(p => (totalByPost[p.id] ?? 0) > 0).map((p, i) => (
                <tr key={p.id} style={{ borderTop: i > 0 ? '1px solid var(--border)' : 'none' }}>
                  <td style={{ padding: '10px 14px', color: 'var(--ink-800)', position: 'sticky', left: 0, background: 'var(--white)', whiteSpace: 'nowrap' }}>{p.name}</td>
                  {months.map(m => (
                    <td key={m} style={{ padding: '10px 8px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: (byPost[p.id]?.[m] ?? 0) > 0 ? 'var(--bad-500)' : 'var(--ink-300)' }}>
                      {(byPost[p.id]?.[m] ?? 0) > 0 ? money(byPost[p.id][m]) : '—'}
                    </td>
                  ))}
                  <td style={{ padding: '10px 14px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 700, color: 'var(--bad-500)' }}>{money(totalByPost[p.id] ?? 0)}</td>
                </tr>
              ))}
              <tr style={{ borderTop: '2px solid var(--border)', background: 'var(--bg-soft)' }}>
                <td style={{ padding: '10px 14px', fontWeight: 700, color: 'var(--ink-900)', position: 'sticky', left: 0, background: 'var(--bg-soft)' }}>Total</td>
                {months.map(m => (
                  <td key={m} style={{ padding: '10px 8px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 700, color: (totalByMonth[m] ?? 0) > 0 ? 'var(--bad-600)' : 'var(--ink-300)' }}>
                    {(totalByMonth[m] ?? 0) > 0 ? money(totalByMonth[m]) : '—'}
                  </td>
                ))}
                <td style={{ padding: '10px 14px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 800, color: 'var(--bad-600)' }}>{money(grandTotal)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Hypothèses Tab — Hypothèses / kg ────────────────────────
const HYP_FIELDS = [
  { key: 'transportPerKg',  label: 'Transport / kg',     unit: '$/kg',  help: 'Fret aérien ou terrestre par kilogramme' },
  { key: 'customsPct',      label: 'Douane (% valeur)',  unit: '%',     help: 'Taux de droits de douane sur la valeur déclarée' },
  { key: 'brokerPerKg',     label: 'Courtier / kg',      unit: '$/kg',  help: 'Honoraires du transitaire ou courtier en douane' },
  { key: 'storagePerKg',    label: 'Entreposage / kg',   unit: '$/kg',  help: 'Coûts de stockage par kilogramme' },
  { key: 'handlingPerKg',   label: 'Manutention / kg',   unit: '$/kg',  help: 'Chargement, déchargement, emballage' },
];

function HypTab({ activeFy }) {
  const { fmt: money } = useCurrency();
  const currentFY = activeFy ?? fiscalYearOf(new Date());
  const [fy, setFY]       = useState(currentFY);
  const [hyp, setHyp]     = useState(null);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const saveTimer = useRef(null);

  useEffect(() => {
    setLoading(true);
    fetch('/api/finance/hypotheses?fy=' + fy)
      .then(r => r.json())
      .then(d => { setHyp(d.hyp); setLoading(false); });
  }, [fy]);

  const update = (key, raw) => {
    const val = parseFloat(raw) || 0;
    setHyp(h => ({ ...h, [key]: val }));
    setSaved(false);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      setHyp(prev => {
        fetch('/api/finance/hypotheses?fy=' + fy, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(prev),
        }).then(() => setSaved(true));
        return prev;
      });
    }, 800);
  };

  if (loading || !hyp) return <PageLoading />;

  const weight = hyp.targetWeightKg || 1000;
  const revKg  = hyp.revenuePerKg || 0;
  const varCost = (
    hyp.transportPerKg * weight +
    (hyp.customsPct / 100) * (revKg * weight) +
    hyp.brokerPerKg * weight +
    hyp.storagePerKg * weight +
    hyp.handlingPerKg * weight
  );
  const revenue   = revKg * weight;
  const grossMargin = revenue - varCost;
  const marginPct   = revenue > 0 ? (grossMargin / revenue) * 100 : null;

  const inputStyle = { width: '100%', padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 14, background: 'var(--white)', color: 'var(--ink-900)' };

  return (
    <div>
      <div style={{ marginBottom: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--info-600)', marginBottom: 6 }}>
            Exercice {fiscalLabel(fy)}
          </div>
          <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--ink-900)' }}>Hypothèses / kg</div>
          <div style={{ fontSize: 14, color: 'var(--ink-400)', marginTop: 4 }}>Paramètres de coût par kilogramme pour les projections.</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {saved && <span style={{ fontSize: 12, color: 'var(--ok-600)' }}>✓ Sauvegardé</span>}
          <select value={fy} onChange={e => setFY(Number(e.target.value))} style={{ padding: '6px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 13, background: 'var(--white)' }}>
            {[currentFY, currentFY - 1, currentFY - 2].map(y => <option key={y} value={y}>{fiscalLabel(y)}</option>)}
          </select>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
        {/* Parameters */}
        <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 12, padding: 20 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-700)', marginBottom: 16 }}>Paramètres de coût</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {HYP_FIELDS.map(f => (
              <div key={f.key}>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-600)', display: 'block', marginBottom: 4 }}>
                  {f.label} <span style={{ fontWeight: 400, color: 'var(--ink-400)' }}>({f.unit})</span>
                </label>
                <input type="number" min="0" step="0.01" value={hyp[f.key] ?? 0}
                  onChange={e => update(f.key, e.target.value)} style={inputStyle} />
                <div style={{ fontSize: 11, color: 'var(--ink-400)', marginTop: 3 }}>{f.help}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Simulation */}
        <div>
          <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 12, padding: 20, marginBottom: 16 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-700)', marginBottom: 16 }}>Simulation par volume</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-600)', display: 'block', marginBottom: 4 }}>Poids cible (kg)</label>
                <input type="number" min="0" step="1" value={hyp.targetWeightKg ?? 1000}
                  onChange={e => update('targetWeightKg', e.target.value)} style={inputStyle} />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-600)', display: 'block', marginBottom: 4 }}>Revenu / kg ($/kg)</label>
                <input type="number" min="0" step="0.01" value={hyp.revenuePerKg ?? 0}
                  onChange={e => update('revenuePerKg', e.target.value)} style={inputStyle} />
              </div>
            </div>
          </div>
          <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 12, padding: 20 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-700)', marginBottom: 16 }}>Résultat estimé</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span style={{ color: 'var(--ink-500)' }}>Revenu estimé</span>
                <span style={{ fontWeight: 700 }}>{money(revenue)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span style={{ color: 'var(--ink-500)' }}>Coûts variables estimés</span>
                <span style={{ fontWeight: 700, color: 'var(--bad-500)' }}>{money(varCost)}</span>
              </div>
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                <span style={{ fontWeight: 700 }}>Marge brute estimée</span>
                <span style={{ fontWeight: 800, color: grossMargin >= 0 ? 'var(--ok-600)' : 'var(--bad-500)' }}>{money(grossMargin)}</span>
              </div>
              {marginPct !== null && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span style={{ color: 'var(--ink-500)' }}>Marge %</span>
                  <span style={{ fontWeight: 700, color: marginPct >= 20 ? 'var(--ok-600)' : marginPct >= 0 ? 'var(--info-600)' : 'var(--bad-500)' }}>{fmt2(marginPct)} %</span>
                </div>
              )}
              <div style={{ background: 'var(--bg-soft)', borderRadius: 8, padding: '10px 12px', fontSize: 12, color: 'var(--ink-500)', marginTop: 4 }}>
                Coût variable total / kg : <strong style={{ color: 'var(--ink-700)' }}>{weight > 0 ? fmt2(varCost / weight) : '—'} $/kg</strong>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Scénarios & Break-even Tab (Phase 6) ────────────────────
function ScenariosTab({ activeFy }) {
  const { fmt: money } = useCurrency();
  const currentFY = activeFy ?? fiscalYearOf(new Date());
  const [fy, setFy] = useState(currentFY);
  const [loading, setLoading] = useState(true);

  // Simulator inputs (seeded from actuals, fully editable)
  const [simRev,    setSimRev]    = useState('');
  const [simVarPct, setSimVarPct] = useState('');
  const [simFix,    setSimFix]    = useState('');

  // Named scenarios
  const [rows, setRows] = useState([
    { id: 1, label: 'Pessimiste', revenue: '' },
    { id: 2, label: 'Réaliste',   revenue: '' },
    { id: 3, label: 'Optimiste',  revenue: '' },
  ]);
  const [nextId, setNextId] = useState(4);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/finance/budget?fy=${fy}`)
      .then(r => r.json())
      .then(data => {
        const varPosts = data.posts.filter(p => p.type === 'variable');
        const fixPosts = data.posts.filter(p => p.type === 'fixed');
        const totalVar = varPosts.reduce((s, p) => s + (data.actualVariable[p.id] ?? 0), 0);
        const totalFix = fixPosts.reduce((s, p) => s + (data.annualFixed[p.id] ?? 0), 0);
        const rev = data.totalRevenue;

        setSimRev(rev > 0 ? String(Math.round(rev)) : '');
        setSimVarPct(rev > 0 && totalVar > 0 ? String(Math.round(totalVar / rev * 1000) / 10) : '');
        setSimFix(totalFix > 0 ? String(Math.round(totalFix)) : '');

        if (rev > 0) {
          setRows([
            { id: 1, label: 'Pessimiste (−20 %)', revenue: String(Math.round(rev * 0.8)) },
            { id: 2, label: 'Base (actuel)',        revenue: String(Math.round(rev)) },
            { id: 3, label: 'Optimiste (+20 %)',    revenue: String(Math.round(rev * 1.2)) },
          ]);
        }
      })
      .finally(() => setLoading(false));
  }, [fy]);

  const rev    = parseFloat(simRev)    || 0;
  const varPct = parseFloat(simVarPct) || 0;
  const fix    = parseFloat(simFix)    || 0;
  const cmRatio   = varPct < 100 ? (100 - varPct) / 100 : 0;
  const varCost   = rev * varPct / 100;
  const gross     = rev - varCost;
  const net       = gross - fix;
  const marginPct = rev > 0 ? gross / rev * 100 : null;
  const breakEven = cmRatio > 0 && fix > 0 ? fix / cmRatio : null;
  const progressPct = breakEven && breakEven > 0 ? Math.min(rev / breakEven * 100, 100) : 0;

  function addRow() {
    setRows(r => [...r, { id: nextId, label: `Scénario ${nextId}`, revenue: '' }]);
    setNextId(n => n + 1);
  }
  function removeRow(id) { setRows(r => r.filter(x => x.id !== id)); }
  function updateRow(id, field, val) { setRows(r => r.map(x => x.id === id ? { ...x, [field]: val } : x)); }

  const inp = { padding: '5px 8px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 13, background: 'var(--white)', color: 'var(--ink-900)', fontVariantNumeric: 'tabular-nums' };
  const th  = { padding: '8px 10px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', color: 'var(--ink-400)', background: 'var(--bg-soft)', textAlign: 'right', borderBottom: '2px solid var(--border)', whiteSpace: 'nowrap' };
  const thL = { ...th, textAlign: 'left' };
  const td  = { padding: '7px 10px', fontSize: 13, borderBottom: '1px solid var(--border)', textAlign: 'right', fontVariantNumeric: 'tabular-nums' };
  const tdL = { ...td, textAlign: 'left' };

  const availableYears = [currentFY, currentFY - 1, currentFY - 2];

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 24 }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--ink-900)' }}>Scénarios & Break-even</div>
          <div style={{ fontSize: 13, color: 'var(--ink-400)', marginTop: 4 }}>Simulateur interactif — ajustez les paramètres, les calculs se mettent à jour en direct</div>
        </div>
        <select value={fy} onChange={e => setFy(parseInt(e.target.value))}
          style={{ padding: '6px 10px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 13, background: 'var(--white)', color: 'var(--ink-900)' }}>
          {availableYears.map(y => <option key={y} value={y}>{y}–{y + 1}</option>)}
        </select>
      </div>

      {loading ? (
        <PageLoading />
      ) : (
        <>
          {/* ── Simulator inputs ── */}
          <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 12, padding: 20, marginBottom: 20 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-700)', marginBottom: 16 }}>Paramètres du simulateur</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 16 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-600)', display: 'block', marginBottom: 4 }}>CA annuel ($ CAD)</label>
                <input type="number" min="0" step="100" value={simRev} onChange={e => setSimRev(e.target.value)} placeholder="ex. 150000" style={{ ...inp, width: '100%' }} />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-600)', display: 'block', marginBottom: 4 }}>Coûts variables / CA (%)</label>
                <input type="number" min="0" max="100" step="0.1" value={simVarPct} onChange={e => setSimVarPct(e.target.value)} placeholder="ex. 60" style={{ ...inp, width: '100%' }} />
                <div style={{ fontSize: 11, color: 'var(--ink-400)', marginTop: 3 }}>Chargé depuis les réels YTD</div>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-600)', display: 'block', marginBottom: 4 }}>Charges fixes annuelles ($ CAD)</label>
                <input type="number" min="0" step="100" value={simFix} onChange={e => setSimFix(e.target.value)} placeholder="ex. 50000" style={{ ...inp, width: '100%' }} />
                <div style={{ fontSize: 11, color: 'var(--ink-400)', marginTop: 3 }}>Chargé depuis les charges fixes réelles</div>
              </div>
            </div>
          </div>

          {/* ── Break-even KPIs ── */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 14, marginBottom: 20 }}>
            <KpiCard label="CA simulé" value={money(rev)} sub={`Taux marge var. : ${fmt2(100 - varPct)} %`} color="var(--info-500)" />
            <KpiCard label="Coûts variables" value={money(varCost)} sub={`${fmt2(varPct)} % du CA`} color="var(--bad-400)" />
            <KpiCard label="Marge brute" value={money(gross)} sub={marginPct !== null ? fmt2(marginPct) + ' %' : '—'}
              color={gross >= 0 ? 'var(--ok-500)' : 'var(--bad-500)'} />
            <KpiCard label="Charges fixes" value={money(fix)} sub="Annualisées" color="var(--bad-300)" />
            <KpiCard label="Résultat net" value={money(net)} sub={net >= 0 ? 'Bénéfice' : 'Perte'}
              color={net >= 0 ? 'var(--ok-500)' : 'var(--bad-500)'} />
            <KpiCard label="Seuil de rentabilité"
              value={breakEven !== null ? money(breakEven) : '—'}
              sub={breakEven !== null && rev > 0 ? (rev >= breakEven ? '✓ Seuil atteint' : `Manque ${money(breakEven - rev)}`) : 'Données insuffisantes'}
              color={breakEven !== null && rev >= breakEven ? 'var(--ok-500)' : 'var(--bad-500)'} />
          </div>

          {/* ── Break-even progress bar ── */}
          {breakEven !== null && (
            <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 12, padding: '16px 20px', marginBottom: 20 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-700)', marginBottom: 12 }}>
                Progression vers le seuil de rentabilité
              </div>
              <div style={{ height: 20, background: 'var(--bg-soft)', borderRadius: 10, overflow: 'hidden', position: 'relative', marginBottom: 8 }}>
                <div style={{
                  height: '100%', width: `${progressPct}%`,
                  background: rev >= breakEven ? 'var(--ok-500)' : 'var(--info-500)',
                  borderRadius: 10, transition: 'width .3s',
                }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--ink-400)' }}>
                <span>0</span>
                <span style={{ fontWeight: 700, color: 'var(--ink-700)' }}>
                  {fmt2(progressPct)} % du seuil atteint · CA actuel {money(rev)} / seuil {money(breakEven)}
                </span>
                <span>{money(breakEven)}</span>
              </div>
              <div style={{ marginTop: 10, padding: '10px 14px', background: 'var(--bg-soft)', borderRadius: 8, fontSize: 12, color: 'var(--ink-600)' }}>
                <strong>Formule :</strong> Seuil = Charges fixes ({money(fix)}) ÷ Taux de marge sur coûts var. ({fmt2(cmRatio * 100)} %) = <strong>{money(breakEven)}</strong>
              </div>
            </div>
          )}

          {/* ── Named scenarios ── */}
          <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden', marginBottom: 12 }}>
            <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-700)' }}>Scénarios nommés</div>
              <button onClick={addRow} style={{ padding: '5px 12px', border: '1px solid var(--info-300)', borderRadius: 7, fontSize: 12, fontWeight: 600, cursor: 'pointer', background: 'var(--info-50)', color: 'var(--info-700)' }}>
                + Ajouter
              </button>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={thL}>Nom</th>
                  <th style={th}>CA projeté ($)</th>
                  <th style={th}>Coûts var.</th>
                  <th style={th}>Marge brute</th>
                  <th style={th}>Marge %</th>
                  <th style={th}>Résultat net</th>
                  <th style={{ ...th, width: 36 }}></th>
                </tr>
              </thead>
              <tbody>
                {rows.map(row => {
                  const rRev   = parseFloat(row.revenue) || 0;
                  const rVar   = rRev * varPct / 100;
                  const rGross = rRev - rVar;
                  const rNet   = rGross - fix;
                  const rMpct  = rRev > 0 ? rGross / rRev * 100 : null;
                  const mColor = rMpct === null ? 'var(--ink-400)' : rMpct >= 20 ? 'var(--ok-600)' : rMpct >= 0 ? 'var(--info-600)' : 'var(--bad-500)';
                  return (
                    <tr key={row.id} style={{ background: 'var(--white)' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-soft)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'var(--white)'}>
                      <td style={tdL}>
                        <input value={row.label} onChange={e => updateRow(row.id, 'label', e.target.value)}
                          style={{ ...inp, width: 160 }} />
                      </td>
                      <td style={td}>
                        <input type="number" min="0" step="100" value={row.revenue} onChange={e => updateRow(row.id, 'revenue', e.target.value)}
                          placeholder="—" style={{ ...inp, width: 110 }} />
                      </td>
                      <td style={{ ...td, color: 'var(--bad-500)' }}>{rRev > 0 ? money(rVar) : '—'}</td>
                      <td style={{ ...td, color: rRev > 0 ? (rGross >= 0 ? 'var(--ok-600)' : 'var(--bad-500)') : 'var(--ink-300)', fontWeight: rRev > 0 ? 700 : 400 }}>
                        {rRev > 0 ? money(rGross) : '—'}
                      </td>
                      <td style={{ ...td, color: mColor, fontWeight: rMpct !== null ? 700 : 400 }}>
                        {rMpct !== null ? fmt2(rMpct) + ' %' : '—'}
                      </td>
                      <td style={{ ...td, color: rRev > 0 ? (rNet >= 0 ? 'var(--ok-600)' : 'var(--bad-500)') : 'var(--ink-300)', fontWeight: rRev > 0 ? 700 : 400 }}>
                        {rRev > 0 ? money(rNet) : '—'}
                      </td>
                      <td style={{ ...td, textAlign: 'center', paddingLeft: 4, paddingRight: 4 }}>
                        <button onClick={() => removeRow(row.id)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ink-300)', fontSize: 15, padding: '0 2px', lineHeight: 1 }}
                          title="Supprimer">×</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {rows.length === 0 && (
              <div style={{ padding: 24, textAlign: 'center', color: 'var(--ink-400)', fontSize: 13 }}>
                Aucun scénario. Cliquez sur « + Ajouter » pour en créer.
              </div>
            )}
          </div>

          <div style={{ fontSize: 12, color: 'var(--ink-400)', marginTop: 8 }}>
            Les scénarios utilisent le même ratio coûts variables ({fmt2(varPct)} %) et les mêmes charges fixes ({money(fix)}) que le simulateur.
          </div>
        </>
      )}
    </div>
  );
}

// ─── Coming Soon Tab ─────────────────────────────────────────
function ComingSoonTab({ name }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 300, gap: 12, color: 'var(--ink-400)', textAlign: 'center' }}>
      <div style={{ width: 56, height: 56, borderRadius: 16, background: 'var(--bg-soft)', border: '1px solid var(--border)', display: 'grid', placeItems: 'center' }}>
        <I.Sparkle style={{ width: 26, height: 26, color: 'var(--ink-300)' }} />
      </div>
      <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--ink-700)' }}>{name}</div>
      <div style={{ fontSize: 14 }}>Cette section sera disponible prochainement.</div>
    </div>
  );
}

// ─── Main Finance Screen ──────────────────────────────────────
export default function FinanceScreen() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [activeFy, setActiveFy] = useState(fiscalYearOf(new Date()));

  useEffect(() => {
    fetch('/api/finance/fiscal-settings')
      .then(r => r.json())
      .then(d => { if (d.activeFy) setActiveFy(d.activeFy); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const handler = (e) => setActiveTab(e.detail);
    window.addEventListener('finance:nav', handler);
    return () => window.removeEventListener('finance:nav', handler);
  }, []);

  const renderTab = () => {
    switch (activeTab) {
      case 'dashboard': return <DashboardTab activeFy={activeFy} />;
      case 'cashflow':  return <CashflowTab activeFy={activeFy} />;
      case 'posts':     return <PostsTab />;
      case 'cargo':     return <CargoTab />;
      case 'margin':    return <MarginAnalysisTab activeFy={activeFy} />;
      case 'finance':   return <SnapshotsTab />;
      case 'budget':    return <BudgetTab />;
      case 'payroll':    return <PayrollTab />;
      case 'routes':     return <RoutesTab activeFy={activeFy} />;
      case 'transport':  return <TransportTab activeFy={activeFy} />;
      case 'hyp':        return <HypTab activeFy={activeFy} />;
      case 'scenarios':  return <ScenariosTab activeFy={activeFy} />;
      default:           return <ComingSoonTab name={NAV_ITEMS.find(n => n.id === activeTab)?.label ?? activeTab} />;
    }
  };

  return (
    <div style={{ display: 'flex', minHeight: 'calc(100vh - var(--topbar-h))', gap: 0 }}>
      {/* Left nav */}
      <aside style={{ width: 220, flexShrink: 0, background: 'var(--bg-soft)', border: '1px solid var(--border-soft)', borderRadius: 'var(--r-xl)', position: 'sticky', top: 'var(--topbar-h)', height: 'calc(100vh - var(--topbar-h))', overflowY: 'auto' }}>
        <div className="fin-nav">
          <div className="fin-nav__section">Finance</div>
          {NAV_ITEMS.map(item => {
            const isActive = activeTab === item.id;
            const isReady  = ['dashboard', 'cashflow', 'posts', 'cargo', 'margin', 'finance', 'budget', 'payroll', 'routes', 'transport', 'hyp', 'scenarios'].includes(item.id);
            const Ic = item.icon;
            return (
              <button key={item.id} onClick={() => setActiveTab(item.id)}
                className={'fin-nav__link' + (isActive ? ' is-active' : '')}
                style={!isReady && !isActive ? { opacity: 0.5 } : undefined}>
                <Ic />
                <span style={{ flex: 1 }}>{item.label}</span>
                {!isReady && <span style={{ fontSize: 9, fontWeight: 700, color: 'var(--ink-300)' }}>bientôt</span>}
              </button>
            );
          })}
        </div>
      </aside>

      {/* Content */}
      <main style={{ flex: 1, minWidth: 0, padding: '28px 30px', overflowY: 'auto' }}>
        {renderTab()}
      </main>
    </div>
  );
}
