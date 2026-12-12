'use client';
import { useState, useEffect, useMemo } from 'react';
import I from '../components/Icons.jsx';
import { Avatar, Skel } from '../components/Shell.jsx';
import { useAdminT } from '../lib/useAdminT.js';
import { useCurrency } from '../lib/useCurrency.js';

// ── Helpers ─────────────────────────────────────────────────────────────────

function fmtDate(d) {
  if (!d) return '--';
  return new Date(d).toLocaleDateString('fr-CA', { year: 'numeric', month: 'short', day: 'numeric' });
}

function fmtDaysAgo(d) {
  if (!d) return 'Jamais';
  const days = Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
  if (days === 0) return "Aujourd'hui";
  if (days === 1) return 'Hier';
  return `il y a ${days} j`;
}

function downloadCsv(filename, rows, headers) {
  const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const lines = [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))];
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

// ── Sub-components ───────────────────────────────────────────────────────────

function KpiCard({ label, en, value, unit, sub, icon: Icon, iconVariant = 'brand', accent }) {
  const cls = 'kpi' + (accent ? ' kpi--' + accent : '');
  return (
    <div className={cls} style={{ gap: 4 }}>
      {Icon && (
        <div className={'kpi__icon kpi__icon--' + iconVariant}>
          <Icon style={{ width: 18, height: 18 }} />
        </div>
      )}
      <div className="kpi__label">
        {label}
        {en && <span style={{ color: 'var(--ink-300)', fontWeight: 400, marginLeft: 4 }}>/ {en}</span>}
      </div>
      <div className="kpi__value">
        {value}
        {unit && <span style={{ fontSize: 12, color: 'var(--ink-400)', marginLeft: 4 }}>{unit}</span>}
      </div>
      {sub && <div style={{ fontSize: 11, color: 'var(--ink-400)' }}>{sub}</div>}
    </div>
  );
}

function BarChart({ data, color = 'var(--brand-400)', height = 80 }) {
  const max = Math.max(...data.map(d => d.count), 1);
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height, paddingTop: 4 }}>
      {data.map((d, i) => (
        <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
          <div style={{ fontSize: 10, color: 'var(--ink-400)', fontVariantNumeric: 'tabular-nums' }}>
            {d.count > 0 ? d.count : ''}
          </div>
          <div
            title={d.label + ' : ' + d.count}
            style={{
              width: '100%',
              height: Math.max(3, (d.count / max) * (height - 20)),
              background: color,
              borderRadius: '4px 4px 0 0',
              opacity: 0.85,
              transition: 'height .3s var(--ease-out)',
            }}
          />
          <div style={{ fontSize: 10, color: 'var(--ink-500)', textAlign: 'center', lineHeight: 1.2 }}>
            {d.label}
          </div>
        </div>
      ))}
    </div>
  );
}

function DonutChart({ slices, size = 100 }) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  if (total === 0) return null;
  const r = 36, cx = 50, cy = 50, strokeW = 14;
  const circ = 2 * Math.PI * r;
  let offset = 0;
  const paths = slices.map((s, i) => {
    const pct = s.value / total;
    const dash = pct * circ;
    const path = (
      <circle
        key={i}
        cx={cx} cy={cy} r={r}
        fill="none"
        stroke={s.color}
        strokeWidth={strokeW}
        strokeDasharray={`${dash} ${circ - dash}`}
        strokeDashoffset={-offset}
        style={{ transform: 'rotate(-90deg)', transformOrigin: '50% 50%' }}
      />
    );
    offset += dash;
    return path;
  });
  return (
    <svg viewBox="0 0 100 100" style={{ width: size, height: size, flexShrink: 0 }}>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--ink-100)" strokeWidth={strokeW} />
      {paths}
    </svg>
  );
}

function SectionCard({ title, titleEn, sub, actions, children }) {
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', marginBottom: 16 }}>
      <div style={{
        padding: '14px 18px',
        display: 'flex', alignItems: 'center', gap: 12,
        borderBottom: '1px solid var(--border-soft)',
      }}>
        <div style={{ flex: 1 }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink-900)' }}>{title}</span>
          {titleEn && <span style={{ fontSize: 12, color: 'var(--ink-400)', marginLeft: 6 }}>{titleEn}</span>}
          {sub && <div style={{ fontSize: 11.5, color: 'var(--ink-400)', marginTop: 2 }}>{sub}</div>}
        </div>
        {actions}
      </div>
      <div style={{ padding: '14px 18px' }}>{children}</div>
    </div>
  );
}

function Badge({ type }) {
  const map = {
    standard:   { label: 'Standard',   bg: 'var(--ink-100)',   color: 'var(--ink-600)' },
    commercial: { label: 'Commercial', bg: 'var(--info-100)',  color: 'var(--info-600)' },
    partenaire: { label: 'Partenaire', bg: 'var(--ok-100)',    color: 'var(--ok-700)' },
  };
  const s = map[type] ?? map.standard;
  return (
    <span style={{
      fontSize: 10, fontWeight: 700, padding: '2px 6px',
      borderRadius: 'var(--r-pill)', background: s.bg, color: s.color,
      textTransform: 'uppercase', letterSpacing: '.03em',
    }}>{s.label}</span>
  );
}

// ── Compose modal ────────────────────────────────────────────────────────────

function ComposeModal({ clients, onClose }) {
  const [msg, setMsg] = useState('');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);

  async function send() {
    setSending(true);
    try {
      const r = await fetch('/api/admin/clients/bulk-notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientIds: clients.map(c => c.id), message: msg }),
      });
      const d = await r.json();
      setResult(d);
    } catch {
      setResult({ error: 'Erreur reseau' });
    }
    setSending(false);
  }

  const phones = clients.filter(c => c.phone).length;
  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 300, padding: 20,
    }} onClick={onClose}>
      <div style={{
        background: 'var(--bg-canvas)', borderRadius: 'var(--r-xl)',
        padding: 24, maxWidth: 480, width: '100%', boxShadow: 'var(--sh-xl)',
      }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Relance en masse</div>
            <div style={{ fontSize: 12, color: 'var(--ink-400)' }}>
              {clients.length} client(s) · {phones} avec numero
            </div>
          </div>
          <button className="btn btn--ghost" onClick={onClose} style={{ padding: '4px 8px' }}>
            <I.Cross style={{ width: 16, height: 16 }} />
          </button>
        </div>
        {result ? (
          <div>
            {result.error
              ? <div style={{ color: 'var(--bad-500)', fontSize: 13 }}>{result.error}</div>
              : (
                <div style={{ fontSize: 13, lineHeight: 1.6 }}>
                  <div style={{ color: 'var(--ok-600)', fontWeight: 600, marginBottom: 4 }}>Envoye avec succes</div>
                  <div>Envoyes : {result.sent ?? 0}</div>
                  <div>Ignores (sans tel) : {result.skipped ?? 0}</div>
                  {result.failed > 0 && <div style={{ color: 'var(--bad-500)' }}>Echecs : {result.failed}</div>}
                </div>
              )
            }
            <button className="btn btn--primary" style={{ marginTop: 16 }} onClick={onClose}>Fermer</button>
          </div>
        ) : (
          <>
            <textarea
              value={msg}
              onChange={e => setMsg(e.target.value)}
              placeholder="Bonjour {prenom}, nous avons une nouvelle cargaison en partance..."
              rows={4}
              style={{
                width: '100%', padding: '10px 12px',
                border: '1px solid var(--border)', borderRadius: 'var(--r-md)',
                fontSize: 13, lineHeight: 1.5, resize: 'vertical',
                background: 'var(--bg-soft)',
              }}
            />
            <div style={{ fontSize: 11, color: 'var(--ink-400)', marginTop: 4 }}>
              Utilisez {'{prenom}'} pour personnaliser. Envoi via WhatsApp.
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 16, justifyContent: 'flex-end' }}>
              <button className="btn btn--ghost" onClick={onClose}>Annuler</button>
              <button
                className="btn btn--primary"
                onClick={send}
                disabled={!msg.trim() || sending || phones === 0}
              >
                {sending ? 'Envoi...' : `Envoyer (${phones})`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ── Segment table ────────────────────────────────────────────────────────────

function SegmentTable({ clients, showUnpaid, onDelete }) {
  const [search, setSearch] = useState('');
  const [compose, setCompose] = useState(false);
  const [delConfirm, setDelConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    if (!q) return clients;
    return clients.filter(c =>
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      (c.phone ?? '').includes(q) ||
      (c.city ?? '').toLowerCase().includes(q)
    );
  }, [clients, search]);

  function exportCsv() {
    const headers = ['Nom', 'Email', 'Tel', 'Ville', 'Type', 'Inscrit le', 'Derniere exp.', 'Derniere connexion', 'Nb exps', 'Revenu CAD'];
    const rows = filtered.map(c => [
      c.name, c.email, c.phone ?? '', c.city ?? '',
      c.clientType, fmtDate(c.createdAt), fmtDate(c.lastShippedAt), fmtDate(c.lastLoginAt),
      c.parcelsCount, c.totalRevenueCad,
    ]);
    downloadCsv('segment-clients.csv', rows, headers);
  }

  async function confirmDelete(client) {
    setDelConfirm(client);
  }

  async function doDelete() {
    if (!delConfirm) return;
    setDeleting(true);
    await fetch('/api/clients/' + delConfirm.id, { method: 'DELETE' }).catch(() => {});
    setDeleting(false);
    setDelConfirm(null);
    onDelete(delConfirm.id);
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 160, position: 'relative' }}>
          <I.Search style={{ width: 14, height: 14, color: 'var(--ink-300)', position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Filtrer..."
            style={{
              width: '100%', padding: '7px 10px 7px 30px',
              border: '1px solid var(--border)', borderRadius: 'var(--r-sm)',
              fontSize: 13, background: 'var(--bg-soft)',
            }}
          />
        </div>
        <button className="btn btn--ghost" onClick={exportCsv} title="Export CSV">
          <I.Download style={{ width: 15, height: 15 }} />
          <span>CSV</span>
        </button>
        {clients.some(c => c.phone) && (
          <button className="btn btn--ghost" onClick={() => setCompose(true)}>
            <I.Whatsapp style={{ width: 15, height: 15 }} />
            <span>Relance</span>
          </button>
        )}
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table className="table" style={{ minWidth: 580 }}>
          <thead>
            <tr>
              <th>Client</th>
              <th>Type</th>
              <th>Inscrit</th>
              <th>Derni. exp.</th>
              <th>Derni. connex.</th>
              <th style={{ textAlign: 'right' }}>Exps</th>
              <th style={{ textAlign: 'right' }}>Revenu</th>
              {showUnpaid && <th style={{ textAlign: 'right' }}>Impaye</th>}
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr><td colSpan={showUnpaid ? 9 : 8} style={{ textAlign: 'center', color: 'var(--ink-300)', padding: 24 }}>Aucun client</td></tr>
            )}
            {filtered.map(c => (
              <tr key={c.id}>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Avatar name={c.name} size={28} />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{c.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--ink-400)' }}>{c.email}</div>
                      {c.phone && <div style={{ fontSize: 11, color: 'var(--ink-400)' }}>{c.phone}</div>}
                    </div>
                  </div>
                </td>
                <td><Badge type={c.clientType} /></td>
                <td style={{ fontSize: 12, color: 'var(--ink-500)' }}>{fmtDate(c.createdAt)}</td>
                <td style={{ fontSize: 12, color: 'var(--ink-500)' }}>
                  {c.lastShippedAt ? fmtDaysAgo(c.lastShippedAt) : <span style={{ color: 'var(--ink-300)' }}>--</span>}
                </td>
                <td style={{ fontSize: 12, color: 'var(--ink-500)' }}>
                  {c.lastLoginAt ? fmtDaysAgo(c.lastLoginAt) : <span style={{ color: 'var(--ink-300)' }}>--</span>}
                </td>
                <td style={{ textAlign: 'right', fontWeight: 600 }}>{c.parcelsCount}</td>
                <td style={{ textAlign: 'right', fontSize: 13 }}>
                  {c.totalRevenueCad > 0 ? c.totalRevenueCad + ' CAD' : <span style={{ color: 'var(--ink-300)' }}>--</span>}
                </td>
                {showUnpaid && (
                  <td style={{ textAlign: 'right', color: 'var(--bad-500)', fontWeight: 700 }}>
                    {c.unpaidTotal > 0 ? c.unpaidTotal + ' CAD' : '--'}
                  </td>
                )}
                <td>
                  <button
                    className="btn btn--ghost"
                    style={{ padding: '3px 7px', color: 'var(--bad-500)' }}
                    title="Supprimer"
                    onClick={() => confirmDelete(c)}
                  >
                    <I.Trash style={{ width: 14, height: 14 }} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {filtered.length < clients.length && (
        <div style={{ fontSize: 12, color: 'var(--ink-400)', marginTop: 8 }}>
          {filtered.length} resultat(s) sur {clients.length}
        </div>
      )}

      {compose && <ComposeModal clients={filtered} onClose={() => setCompose(false)} />}

      {delConfirm && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 300, padding: 20,
        }} onClick={() => setDelConfirm(null)}>
          <div style={{
            background: 'var(--bg-canvas)', borderRadius: 'var(--r-xl)',
            padding: 24, maxWidth: 380, width: '100%', boxShadow: 'var(--sh-xl)',
          }} onClick={e => e.stopPropagation()}>
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8 }}>Supprimer ce client ?</div>
            <div style={{ fontSize: 13, color: 'var(--ink-600)', marginBottom: 16 }}>
              <strong>{delConfirm.name}</strong> ({delConfirm.email}) sera supprime definitivement.
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="btn btn--ghost" onClick={() => setDelConfirm(null)}>Annuler</button>
              <button className="btn btn--danger" onClick={doDelete} disabled={deleting}>
                {deleting ? 'Suppression...' : 'Supprimer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main screen ──────────────────────────────────────────────────────────────

export default function ClientInsights() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeSegment, setActiveSegment] = useState('never_shipped');
  const [deletedIds, setDeletedIds] = useState(new Set());
  const { fmt } = useCurrency();

  useEffect(() => {
    setLoading(true);
    fetch('/api/admin/clients/insights')
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  function handleDelete(id) {
    setDeletedIds(prev => new Set([...prev, id]));
  }

  function refresh() {
    setLoading(true);
    setDeletedIds(new Set());
    fetch('/api/admin/clients/insights')
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }

  const seg = data?.segments?.find(s => s.id === activeSegment);
  const segClients = useMemo(() => {
    if (!seg) return [];
    return seg.clients.filter(c => !deletedIds.has(c.id));
  }, [seg, deletedIds]);

  const { overview, products, frequency } = data ?? {};

  return (
    <div style={{ padding: '24px 28px', maxWidth: 1200 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
        <div style={{ flex: 1 }}>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Analyse clients</h1>
          <div style={{ fontSize: 13, color: 'var(--ink-400)', marginTop: 2 }}>
            Segments, categories et comportements pour decider
          </div>
        </div>
        <button className="btn btn--ghost" onClick={refresh} disabled={loading}>
          <I.Refresh style={{ width: 15, height: 15 }} />
          <span>Rafraichir</span>
        </button>
      </div>

      {/* ── Section 1 : Vue d'ensemble ───────────────────────────────────── */}
      {loading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(160px,1fr))', gap: 12, marginBottom: 20 }}>
          {Array.from({ length: 6 }).map((_, i) => <Skel key={i} h={90} />)}
        </div>
      ) : overview ? (
        <div style={{ marginBottom: 24 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(160px,1fr))', gap: 12, marginBottom: 16 }}>
            <KpiCard label="Total clients" en="Total" value={overview.totalClients.toLocaleString('fr')} icon={I.Users} iconVariant="brand" accent="brand" />
            <KpiCard label="Actifs (90 j)" en="Active 90d" value={overview.activeClast90d.toLocaleString('fr')} sub={'/' + overview.totalClients} icon={I.Activity} iconVariant="ok" />
            <KpiCard label="Jamais expédié" en="Never shipped" value={overview.neverShipped.toLocaleString('fr')} sub={overview.conversionRate + '% convertis'} icon={I.Box} iconVariant="info" />
            <KpiCard label="Nouveaux ce mois" en="New this month" value={overview.newThisMonth.toLocaleString('fr')} sub={'dont ' + overview.newThisWeek + ' cette sem.'} icon={I.UserPlus} iconVariant="ok" />
            <KpiCard label="Revenu total" en="Total revenue" value={overview.totalRevenueCad.toLocaleString('fr')} unit="CAD" icon={I.Coins} iconVariant="brand" />
            <KpiCard label="Conversion" en="Conversion" value={overview.conversionRate} unit="%" sub="inscription -> exp." icon={I.Activity} iconVariant="info" />
          </div>

          {/* Client type breakdown */}
          <SectionCard title="Repartition par type" titleEn="Client types">
            <div style={{ display: 'flex', gap: 24, alignItems: 'center', flexWrap: 'wrap' }}>
              <DonutChart
                size={110}
                slices={[
                  { value: overview.byType.standard,   color: 'var(--ink-300)' },
                  { value: overview.byType.commercial,  color: 'var(--info-500)' },
                  { value: overview.byType.partenaire,  color: 'var(--ok-500)' },
                ]}
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {[
                  { label: 'Standard',   count: overview.byType.standard,   color: 'var(--ink-300)' },
                  { label: 'Commercial', count: overview.byType.commercial,  color: 'var(--info-500)' },
                  { label: 'Partenaire', count: overview.byType.partenaire,  color: 'var(--ok-500)' },
                ].map(item => (
                  <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ width: 10, height: 10, borderRadius: '50%', background: item.color, flexShrink: 0 }} />
                    <span style={{ fontSize: 13, color: 'var(--ink-700)', minWidth: 90 }}>{item.label}</span>
                    <span style={{ fontWeight: 700, fontSize: 14 }}>{item.count.toLocaleString('fr')}</span>
                    <span style={{ fontSize: 12, color: 'var(--ink-400)' }}>
                      ({overview.totalClients > 0 ? Math.round(item.count / overview.totalClients * 100) : 0}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </SectionCard>
        </div>
      ) : null}

      {/* ── Section 2 : Segments ─────────────────────────────────────────── */}
      {!loading && data?.segments && (
        <SectionCard title="Segments d'action" titleEn="Action segments">
          {/* Segment tabs */}
          <div style={{ display: 'flex', gap: 6, marginBottom: 16, flexWrap: 'wrap' }}>
            {data.segments.map(s => {
              const active = s.id === activeSegment;
              const liveCount = s.id === activeSegment
                ? segClients.length
                : s.clients.filter(c => !deletedIds.has(c.id)).length;
              return (
                <button
                  key={s.id}
                  onClick={() => setActiveSegment(s.id)}
                  style={{
                    padding: '5px 12px', borderRadius: 'var(--r-pill)',
                    border: active ? '2px solid ' + s.color : '1.5px solid var(--border)',
                    background: active ? s.color + '18' : 'transparent',
                    color: active ? s.color : 'var(--ink-500)',
                    fontWeight: active ? 700 : 500,
                    fontSize: 12.5, cursor: 'pointer',
                    display: 'flex', alignItems: 'center', gap: 5,
                    transition: 'all var(--t-fast)',
                  }}
                >
                  {s.label}
                  <span style={{
                    background: active ? s.color : 'var(--ink-150)',
                    color: active ? '#fff' : 'var(--ink-500)',
                    borderRadius: 'var(--r-pill)', fontSize: 11,
                    padding: '0 5px', lineHeight: '17px', fontWeight: 700,
                  }}>{liveCount}</span>
                </button>
              );
            })}
          </div>

          {seg && (
            <SegmentTable
              clients={segClients}
              showUnpaid={activeSegment === 'unpaid'}
              onDelete={handleDelete}
            />
          )}
        </SectionCard>
      )}
      {loading && <div style={{ marginBottom: 24 }}><Skel h={300} /></div>}

      {/* ── Section 3 : Produits & categories ───────────────────────────── */}
      {!loading && products && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
          <SectionCard title="Categories de produits" titleEn="Product types">
            <table className="table">
              <thead>
                <tr>
                  <th>Categorie</th>
                  <th style={{ textAlign: 'right' }}>Colis</th>
                  <th style={{ textAlign: 'right' }}>Poids (kg)</th>
                  <th style={{ textAlign: 'right' }}>Revenu</th>
                </tr>
              </thead>
              <tbody>
                {products.byType.map(p => (
                  <tr key={p.type}>
                    <td style={{ fontWeight: 600, fontSize: 12.5 }}>{p.label}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{p.count.toLocaleString('fr')}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{p.weightKg.toLocaleString('fr')}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontSize: 12 }}>
                      {p.revenueCad > 0 ? p.revenueCad.toLocaleString('fr') + ' CAD' : '--'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </SectionCard>

          <SectionCard title="Top routes" titleEn="Top routes">
            <table className="table">
              <thead>
                <tr>
                  <th>Route</th>
                  <th style={{ textAlign: 'right' }}>Colis</th>
                  <th style={{ textAlign: 'right' }}>Poids (kg)</th>
                  <th style={{ textAlign: 'right' }}>Revenu</th>
                </tr>
              </thead>
              <tbody>
                {products.byRoute.map(r => (
                  <tr key={r.routeId}>
                    <td style={{ fontSize: 12.5, fontWeight: 600 }}>{r.origin} → {r.destination}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{r.count.toLocaleString('fr')}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{r.weightKg.toLocaleString('fr')}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontSize: 12 }}>
                      {r.revenueCad > 0 ? r.revenueCad.toLocaleString('fr') + ' CAD' : '--'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </SectionCard>

          <SectionCard title="Expeditions par mois (12 mois)" titleEn="Monthly shipments">
            {products.monthly.counts.length > 0 && (
              <BarChart
                data={products.monthly.labels.map((l, i) => ({ label: l, count: products.monthly.counts[i] }))}
                color="var(--brand-400)"
                height={100}
              />
            )}
          </SectionCard>

          <SectionCard title="Mode de livraison" titleEn="Delivery mode">
            {(() => {
              const pickup = products.delivery['pickup'] ?? 0;
              const home   = products.delivery['home']   ?? 0;
              const total  = pickup + home || 1;
              return (
                <div style={{ display: 'flex', gap: 24, alignItems: 'center' }}>
                  <DonutChart
                    size={90}
                    slices={[
                      { value: pickup, color: 'var(--brand-400)' },
                      { value: home,   color: 'var(--ok-500)' },
                    ]}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {[
                      { label: 'Retrait entrepot', count: pickup, color: 'var(--brand-400)' },
                      { label: 'Livraison domicile', count: home, color: 'var(--ok-500)' },
                    ].map(item => (
                      <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ width: 10, height: 10, borderRadius: '50%', background: item.color, flexShrink: 0 }} />
                        <span style={{ fontSize: 12.5, color: 'var(--ink-700)' }}>{item.label}</span>
                        <span style={{ fontWeight: 700 }}>{item.count.toLocaleString('fr')}</span>
                        <span style={{ fontSize: 11, color: 'var(--ink-400)' }}>({Math.round(item.count / total * 100)}%)</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </SectionCard>
        </div>
      )}

      {/* ── Section 4 : Frequence & fidelite ────────────────────────────── */}
      {!loading && frequency && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
          <SectionCard title="Distribution des clients par volume" titleEn="Shipment frequency">
            <BarChart
              data={frequency.distribution.map(d => ({ label: d.label, count: d.count }))}
              color="var(--info-500)"
              height={110}
            />
          </SectionCard>

          <SectionCard title="Indicateurs de comportement" titleEn="Behaviour KPIs">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <div style={{ fontSize: 11, color: 'var(--ink-400)', textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: 2 }}>
                  Delai moyen inscription → 1ère expedition
                </div>
                <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--brand-500)' }}>
                  {frequency.avgDaysToFirst != null ? frequency.avgDaysToFirst + ' j' : '--'}
                </div>
              </div>
              <div style={{ borderTop: '1px solid var(--border-soft)', paddingTop: 14 }}>
                <div style={{ fontSize: 11, color: 'var(--ink-400)', textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: 8 }}>
                  Revenu moyen par client
                </div>
                {Object.entries(frequency.avgRevByType).map(([type, avg]) => (
                  <div key={type} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '3px 0' }}>
                    <span style={{ color: 'var(--ink-600)', textTransform: 'capitalize' }}>{type}</span>
                    <span style={{ fontWeight: 700 }}>{Number(avg).toLocaleString('fr')} CAD</span>
                  </div>
                ))}
              </div>
            </div>
          </SectionCard>
        </div>
      )}
    </div>
  );
}
