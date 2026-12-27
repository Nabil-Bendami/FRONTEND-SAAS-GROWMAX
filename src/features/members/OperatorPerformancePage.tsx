import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { Activity, ArrowLeft, CalendarDays, CheckCircle2, Clock3, Download, Gauge, PackageCheck, RefreshCw, Users } from 'lucide-react';
import { PageHeader } from '../../components/ui';
import {
  downloadOperatorPerformancePdf,
  fetchOperatorPerformance,
  type PerformanceFilters,
  type PerformancePeriod,
} from '../../lib/operatorPerformanceApi';
import { useWorkspace } from '../../lib/workspace';

const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

function duration(minutes: number): string {
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}`;
}

export function OperatorPerformancePage() {
  const { t, i18n } = useTranslation();
  const { base, storeId, store } = useWorkspace();
  const [searchParams] = useSearchParams();
  const [period, setPeriod] = useState<PerformancePeriod>('month');
  const [date, setDate] = useState(today);
  const [memberId, setMemberId] = useState(() => searchParams.get('member') || '');
  const [projectId, setProjectId] = useState(storeId || '');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const filters: PerformanceFilters = { period, date, memberId: memberId || undefined, projectId: projectId || undefined };
  const report = useQuery({
    queryKey: ['operator-performance', filters],
    queryFn: () => fetchOperatorPerformance(filters),
  });
  const maxSeries = useMemo(() => Math.max(1, ...(report.data?.series.map((item) => item.handled_orders) || [1])), [report.data]);
  const formatter = useMemo(() => new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }), [i18n.language]);

  const exportPdf = async () => {
    setExporting(true);
    setExportError('');
    try { await downloadOperatorPerformancePdf(filters); }
    catch (error) { setExportError(error instanceof Error ? error.message : t('seller.operatorPerformance.exportError')); }
    finally { setExporting(false); }
  };

  return (
    <div className="operator-performance-page">
      <Link className="members-back" to={`${base}/members`}><ArrowLeft size={17} />{t('seller.operatorPerformance.back')}</Link>
      <PageHeader
        eyebrow={store?.name || t('seller.operatorPerformance.ownerSpace')}
        title={t('seller.operatorPerformance.title')}
        description={t('seller.operatorPerformance.description')}
        action={<button className="button primary" type="button" onClick={exportPdf} disabled={exporting || !report.data}><Download size={18} />{exporting ? t('seller.operatorPerformance.exporting') : t('seller.operatorPerformance.exportPdf')}</button>}
      />

      <section className="card performance-filters" aria-label={t('seller.operatorPerformance.filters')}>
        <div className="performance-period" role="group" aria-label={t('seller.operatorPerformance.period')}>
          {(['day', 'month', 'year'] as PerformancePeriod[]).map((value) => (
            <button type="button" key={value} className={period === value ? 'active' : ''} onClick={() => setPeriod(value)}>{t(`seller.operatorPerformance.${value}`)}</button>
          ))}
        </div>
        <label><span>{t('seller.operatorPerformance.referenceDate')}</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
        <label><span>{t('seller.operatorPerformance.operator')}</span><select value={memberId} onChange={(event) => setMemberId(event.target.value)}><option value="">{t('seller.operatorPerformance.allOperators')}</option>{report.data?.operators.map((operator) => <option value={operator.id} key={operator.id}>{operator.name}</option>)}</select></label>
        {!storeId && <label><span>{t('seller.operatorPerformance.store')}</span><select value={projectId} onChange={(event) => setProjectId(event.target.value)}><option value="">{t('seller.operatorPerformance.allStores')}</option>{report.data?.projects.map((project) => <option value={project.id} key={project.id}>{project.name}</option>)}</select></label>}
      </section>

      {report.isLoading && <div className="card performance-state" role="status"><RefreshCw className="spin" />{t('seller.operatorPerformance.loading')}</div>}
      {report.error && <div className="members-error" role="alert">{report.error.message}<button className="button secondary" type="button" onClick={() => report.refetch()}>{t('seller.operatorPerformance.retry')}</button></div>}
      {exportError && <p className="members-error" role="alert">{exportError}</p>}

      {report.data && <>
        <section className="performance-kpis" aria-label={t('seller.operatorPerformance.summary')}>
          {[
            { Icon: Activity, label: t('seller.operatorPerformance.actions'), value: report.data.totals.actions },
            { Icon: PackageCheck, label: t('seller.operatorPerformance.handled'), value: report.data.totals.handled_orders },
            { Icon: CheckCircle2, label: t('seller.operatorPerformance.confirmed'), value: report.data.totals.confirmed_orders },
            { Icon: Gauge, label: t('seller.operatorPerformance.confirmationRate'), value: `${report.data.totals.confirmation_rate}%` },
            { Icon: Clock3, label: t('seller.operatorPerformance.connectedTime'), value: duration(report.data.totals.worked_minutes) },
            { Icon: CalendarDays, label: t('seller.operatorPerformance.averageDay'), value: report.data.totals.average_per_worked_day },
          ].map(({ Icon, label, value }) => <article className="card performance-kpi" key={label}><span><Icon size={19} /></span><div><small>{label}</small><strong>{value}</strong></div></article>)}
        </section>

        <section className="performance-grid">
          <article className="card performance-chart">
            <div className="performance-section-title"><div><h2>{t('seller.operatorPerformance.evolution')}</h2><p>{t('seller.operatorPerformance.evolutionHelp')}</p></div></div>
            <div className="performance-bars">
              {report.data.series.map((item) => <div className="performance-bar-row" key={item.label}><span>{item.label}</span><div><i style={{ width: `${Math.max(item.handled_orders ? 4 : 0, (item.handled_orders / maxSeries) * 100)}%` }} /></div><strong>{item.handled_orders}</strong></div>)}
            </div>
          </article>
          <article className="card performance-method">
            <Gauge size={28} />
            <h2>{t('seller.operatorPerformance.howCalculated')}</h2>
            <p>{t('seller.operatorPerformance.formula')}</p>
            <p>{t('seller.operatorPerformance.timeHelp')}</p>
          </article>
        </section>

        <div className="performance-section-title"><div><h2>{t('seller.operatorPerformance.ranking')}</h2><p>{t('seller.operatorPerformance.rankingHelp')}</p></div><span>{report.data.members.length} {t('seller.operatorPerformance.operators')}</span></div>
        {report.data.members.length ? <div className="performance-members">
          {report.data.members.map((member, index) => <article className="card performance-member" key={member.id}>
            <div className="performance-member-head"><span className="performance-rank">#{index + 1}</span><div><h3>{member.name}</h3><small>{member.email}</small></div><strong>{member.confirmation_rate}%</strong></div>
            <div className="performance-progress" aria-label={`${member.confirmation_rate}%`}><i style={{ width: `${Math.min(100, member.confirmation_rate)}%` }} /></div>
            <dl><div><dt>{t('seller.operatorPerformance.handled')}</dt><dd>{member.handled_orders}</dd></div><div><dt>{t('seller.operatorPerformance.confirmed')}</dt><dd>{member.confirmed_orders}</dd></div><div><dt>{t('seller.operatorPerformance.actions')}</dt><dd>{member.actions}</dd></div><div><dt>{t('seller.operatorPerformance.connectedTime')}</dt><dd>{duration(member.worked_minutes)}</dd></div><div><dt>{t('seller.operatorPerformance.workedDays')}</dt><dd>{member.worked_days}</dd></div><div><dt>{t('seller.operatorPerformance.averageDay')}</dt><dd>{member.average_per_worked_day}</dd></div></dl>
            {Object.keys(member.outcomes).length > 0 && <div className="performance-outcomes">{Object.entries(member.outcomes).slice(0, 5).map(([name, count]) => <span className="badge" key={name}>{name}: {count}</span>)}</div>}
          </article>)}
        </div> : <div className="card performance-empty"><Users size={30} /><h2>{t('seller.operatorPerformance.noActivity')}</h2><p>{t('seller.operatorPerformance.noActivityHelp')}</p></div>}

        <section className="card performance-timeline">
          <div className="performance-section-title"><div><h2>{t('seller.operatorPerformance.history')}</h2><p>{t('seller.operatorPerformance.historyHelp')}</p></div></div>
          {report.data.timeline.length ? <div className="performance-timeline-list">{report.data.timeline.map((entry) => <article key={entry.id}><i style={{ backgroundColor: entry.status_color || 'var(--primary)' }} /><div><strong>{entry.operator_name}</strong><span>{entry.status_label} · {entry.reference}</span><small>{entry.project_name || '—'} · {formatter.format(new Date(entry.created_at))}{entry.comment ? ` · ${entry.comment}` : ''}</small></div></article>)}</div> : <p className="subtle">{t('seller.operatorPerformance.noHistory')}</p>}
        </section>
      </>}
    </div>
  );
}
