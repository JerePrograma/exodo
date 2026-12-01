import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import {
  ArrowDown, ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronRight,
  CircleAlert, ClipboardCheck, Copy, FileText, GraduationCap, LayoutGrid,
  LockKeyhole, MapPin, Megaphone, Search, Shirt, Trophy, Upload, Wallet,
} from 'lucide-react';
import type {
  AdminData, AdminPayment, AdminStudent, FamilyData, Group, Installment,
  PaymentStatus, PublicData, Settings, SourceCell,
} from './types';

const moneyFormatter = new Intl.NumberFormat('es-AR', {
  style: 'currency', currency: 'ARS', minimumFractionDigits: 0, maximumFractionDigits: 2,
});
const gridAmountFormatter = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
const dateFormatter = new Intl.DateTimeFormat('es-AR', {
  day: 'numeric', month: 'short', year: 'numeric',
});

const formatMoney = (value: number) => moneyFormatter.format(value);
const formatDate = (value: string) => value ? dateFormatter.format(new Date(value + 'T12:00:00')) : '—';
const encode = encodeURIComponent;

const installmentLabels: Record<Installment['status'], string> = {
  upcoming: 'Próxima',
  due: 'Pendiente',
  overdue: 'Vencida',
  partial: 'Pago parcial',
  paid: 'Pagada',
  review: 'En revisión',
  verify: 'A verificar',
};
const paymentLabels: Record<PaymentStatus, string> = {
  pending: 'En revisión',
  confirmed: 'Confirmado',
  rejected: 'No aprobado',
};

async function api<T>(path: string, options: { token?: string; body?: object } = {}): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' });
  if (options.token) headers.set('Authorization', 'Bearer ' + options.token);
  if (options.body) headers.set('Content-Type', 'application/json');
  const response = await fetch(path, { headers, method: options.body ? 'POST' : 'GET', body: JSON.stringify(options.body) });
  if (!response.ok) {
    const details = await response.json().catch(() => null);
    throw new Error(details?.error || details?.message || 'No se pudo completar la solicitud.');
  }
  return response.json();
}

const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Ocurrió un error.';

async function getPrivateFile(path: string, token: string): Promise<Blob> {
  const response = await fetch(path, { headers: { Authorization: 'Bearer ' + token } });
  if (!response.ok) throw new Error('No se pudo abrir el archivo.');
  return response.blob();
}

function useRequest<T>(path: string, token?: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setData(undefined);
    setError('');
    api<T>(path, { token })
      .then(result => { if (active) setData(result); })
      .catch(failure => { if (active) setError(errorMessage(failure)); });
    return () => { active = false; };
  }, [path, token]);
  return { data, setData, error, setError };
}

function Badge({ status, children }: { status: string; children: ReactNode }) {
  const color = {
    upcoming: 'neutral', due: 'due', overdue: 'late', partial: 'due', paid: 'paid',
    review: 'review', verify: 'neutral', pending: 'review', confirmed: 'paid',
    rejected: 'late', active: 'neutral', crossed: 'neutral', cash: 'paid',
  }[status] || 'neutral';
  return <span className={'badge pill badge-' + color} data-status={status}>{children}</span>;
}

function Notice({ children, type = 'info' }: { children: ReactNode; type?: 'info' | 'error' | 'success' }) {
  const Icon = type === 'success' ? Check : CircleAlert;
  return (
    <div className={'notice notice-' + type} role={type === 'error' ? 'alert' : 'status'}>
      <Icon size={17} aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

function EmptyState({ children }: { children: ReactNode }) {
  return <p className="empty-state">{children}</p>;
}

function Header({ mode }: { mode: 'public' | 'family' | 'admin' }) {
  return (
    <header className="app-header site-header">
      <nav className="site-nav nav container" aria-label="Navegación principal">
        <a className="brand" href="/" aria-label="Éxodo, inicio">
          <span className="brand-mark" aria-hidden="true">É</span>
          <span className="brand-name">ÉXODO<small>Indumentaria textil</small></span>
        </a>
        <div className="nav-links">
          {mode === 'public' ? <>
            <a className="nav-link nav-products" href="#indumentaria">Indumentaria</a>
            <a className="nav-link nav-courses" href="#cursos">Cursos</a>
            <a className="nav-link button button-secondary" href="#mi-cuenta">Mi cuenta <ArrowUpRight size={15} aria-hidden="true" /></a>
          </> : <>
            <a className="nav-link nav-products" href="/#cursos">Cursos</a>
            <span className="nav-link portal-label"><LockKeyhole size={15} aria-hidden="true" /> {mode === 'family' ? 'Cuenta familiar' : 'Panel Éxodo'}</span>
          </>}
        </div>
      </nav>
    </header>
  );
}

function Footer({ mode }: { mode: 'public' | 'family' | 'admin' }) {
  return (
    <footer className="app-footer">
      <div className="container footer-content">
        <span><strong>ÉXODO</strong> · Indumentaria textil</span>
        {mode === 'public' && <small>Atención de lunes a viernes · 9 a 12 y 15 a 18 h</small>}
        {mode === 'public' ? <a href="/admin">Acceso de Éxodo <ArrowUpRight size={14} aria-hidden="true" /></a> : <a href="/">Volver al inicio <ArrowUpRight size={14} aria-hidden="true" /></a>}
      </div>
    </footer>
  );
}

const categoryDetails = {
  Publicidad: { icon: Megaphone, copy: 'Indumentaria para marcas y equipos de trabajo.' },
  Deportes: { icon: Trophy, copy: 'Prendas para clubes y equipos deportivos.' },
  'Uniformes Escolares': { icon: Shirt, copy: 'Uniformes para la comunidad escolar.' },
  Egresados: { icon: GraduationCap, copy: 'Camperas y chombas para cada promoción.' },
};

function FamilyAccess() {
  const [code, setCode] = useState('');
  function enter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (code.trim()) location.assign('/familia/' + encode(code.trim()));
  }
  return (
    <section className="section access-section" id="mi-cuenta" aria-labelledby="account-title">
      <div className="container access-layout">
        <div>
          <h2 id="account-title" className="section-heading">Entrá a tu cuenta</h2>
          <p className="section-intro">Usá el enlace personal o ingresá el código privado que te compartió Éxodo.</p>
        </div>
        <form className="access-form" onSubmit={enter}>
          <label className="form-field field" htmlFor="family-code">Código privado
            <input id="family-code" autoCapitalize="off" autoComplete="off" spellCheck={false} value={code} maxLength={150} onChange={event => setCode(event.target.value)} required />
          </label>
          <button className="button button-primary" type="submit">Consultar mis cuotas <ArrowRight size={16} aria-hidden="true" /></button>
        </form>
      </div>
    </section>
  );
}

function GroupCard({ group }: { group: Group }) {
  return (
    <article className="group-card">
      <div className="group-icon category-icon"><GraduationCap aria-hidden="true" /></div>
      <div>
        <h3>{group.school}</h3>
        <p className="group-meta"><MapPin size={14} aria-hidden="true" /> {group.locality} <span aria-hidden="true">·</span> {group.course}</p>
        <p>{group.product}</p>
      </div>
      <a className="button button-secondary" href="#mi-cuenta">Acceder a mi cuenta <ChevronRight size={17} aria-hidden="true" /></a>
    </article>
  );
}

function PublicPage() {
  const { data, error } = useRequest<PublicData>('/api/public');
  const [search, setSearch] = useState('');
  const query = normalize(search);
  const group = data?.group;
  const groupText = group ? normalize(['Escuela', group.school, group.course, group.locality].join(' ')) : '';
  const groupMatches = group && query.split(/\s+/).every(word => groupText.includes(word));

  return (
    <>
      <Header mode="public" />
      <main className="page-content public-page">
        <section className="hero" aria-labelledby="home-title">
          <div className="container hero-layout">
            <div className="hero-copy">
              <p className="eyebrow">Indumentaria textil</p>
              <h1 id="home-title">Tu promoción, <span>tu identidad.</span></h1>
              <p>Camperas y chombas para egresados. Encontrá tu curso y consultá tus cuotas desde el celular.</p>
              <div className="hero-actions">
                <a className="button button-primary" href="#cursos">Buscar mi curso <ArrowDown size={18} aria-hidden="true" /></a>
                <a className="button button-quiet" href="#indumentaria">Ver indumentaria <ArrowUpRight size={17} aria-hidden="true" /></a>
              </div>
            </div>
            <div className="hero-visual hero-aside" aria-hidden="true">
              <div className="hero-emblem">É</div>
              <div className="hero-ticket">
                <span className="hero-ticket-icon"><Shirt size={21} /></span>
                <div><strong>Campera + chomba</strong><small>Egresados</small></div>
              </div>
            </div>
          </div>
        </section>
        <section className="section categories-section" id="indumentaria" aria-labelledby="products-title">
          <div className="container">
            <h2 id="products-title" className="section-heading">Nuestra indumentaria</h2>
            {error && <Notice type="error">{error}</Notice>}
            {!data && !error && <EmptyState>Cargando indumentaria…</EmptyState>}
            <div className="category-grid">
              {data?.categories.map(category => {
                const detail = categoryDetails[category as keyof typeof categoryDetails];
                const Icon = detail?.icon || Shirt;
                return (
                  <article className="category-card" key={category}>
                    <span className="category-icon"><Icon size={23} aria-hidden="true" /></span>
                    <h3>{category}</h3>
                    {detail && <p>{detail.copy}</p>}
                  </article>
                );
              })}
            </div>
          </div>
        </section>
        <section className="section directory-section" id="cursos" aria-labelledby="directory-title">
          <div className="container">
            <h2 id="directory-title" className="section-heading">Encontrá tu curso</h2>
            <p className="section-intro">Buscá por escuela, localidad o división.</p>
            <div className="filter-bar">
              <label className="form-field field search-field">
                <span className="sr-only">Buscar escuela, localidad o curso</span>
                <Search size={18} aria-hidden="true" />
                <input type="search" placeholder="Escuela, localidad o curso" value={search} onChange={event => setSearch(event.target.value)} />
              </label>
            </div>
            {groupMatches && <div className="group-grid"><GroupCard group={group} /></div>}
            {group && !groupMatches && <EmptyState>No encontramos cursos para esa búsqueda.</EmptyState>}
            {!data && !error && <EmptyState>Cargando cursos…</EmptyState>}
          </div>
        </section>
        <FamilyAccess />
      </main>
      <Footer mode="public" />
    </>
  );
}

function normalize(value: string) {
  return value.toLocaleLowerCase('es-AR').normalize('NFD').replace(/\p{Diacritic}/gu, '').trim();
}

function dateToday() {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Argentina/Buenos_Aires', day: 'numeric', month: 'numeric', year: 'numeric',
  }).format(new Date());
}

function paymentDate(asOf: string) {
  const today = dateToday();
  return today > asOf ? asOf : today;
}

function readReceipt(file: File): Promise<{ name: string; type: string; data: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el comprobante.'));
    reader.onload = () => resolve({ name: file.name, type: file.type, data: String(reader.result).split(',')[1] });
    reader.readAsDataURL(file);
  });
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }
  return <div className="copy-action">
    <button className="button button-quiet" onClick={copy} type="button">
      {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
      {copied ? 'Copiado' : label}
    </button>
    {failed && <span className="status-detail" role="status">No se pudo copiar.</span>}
    {copied && <span className="sr-only" role="status">Copiado al portapapeles</span>}
  </div>;
}

function SummaryCard({ label, value, detail }: { label: string; value: ReactNode; detail?: string }) {
  return <div className="summary-card"><span>{label}</span><strong>{value}</strong>{detail && <small>{detail}</small>}</div>;
}

function FamilyPaymentForm({ code, installment, asOf, onResult, onCancel }: {
  code: string; installment: Installment; asOf: string; onResult: (data: FamilyData) => void; onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const file = form.get('receipt');
    if (!(file instanceof File) || !['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.type)) {
      setError('Elegí un comprobante en JPG, PNG, WEBP o PDF.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('El comprobante supera el máximo de 4 MB.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const receipt = await readReceipt(file);
      const data = await api<FamilyData>('/api/family/' + encode(code) + '/payments', {
        body: {
          index: installment.index,
          amount: Number(form.get('amount')),
          date: String(form.get('date')),
          reference: String(form.get('reference')).trim(),
          receipt,
        },
      });
      onResult(data);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="payment-form stack" onSubmit={submit}>
      <div className="form-heading">
        <h3>Informar pago de {installment.label}</h3>
        <button className="button button-quiet" type="button" onClick={onCancel}>Cancelar</button>
      </div>
      <p className="status-detail">Éxodo revisa el comprobante. El saldo cambia cuando confirma la transferencia.</p>
      {error && <Notice type="error">{error}</Notice>}
      <div className="form-grid">
        <label className="form-field field">Importe transferido (ARS)
          <input required name="amount" type="number" step="0.01" min="0.01" defaultValue={installment.balance} />
        </label>
        <label className="form-field field">Fecha de transferencia
          <input required name="date" type="date" max={asOf} defaultValue={paymentDate(asOf)} />
        </label>
        <label className="form-field field">Número de operación
          <input required name="reference" type="text" maxLength={100} />
        </label>
        <label className="form-field field">Comprobante
          <input required name="receipt" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" aria-describedby="receipt-help" />
          <small id="receipt-help">JPG, PNG, WEBP o PDF, hasta 4 MB.</small>
        </label>
      </div>
      <button type="submit" className="button button-primary" disabled={busy}>
        <Upload size={17} aria-hidden="true" /> {busy ? 'Enviando…' : 'Enviar comprobante'}
      </button>
    </form>
  );
}

function FamilyPage({ code }: { code: string }) {
  const { data, setData, error } = useRequest<FamilyData>('/api/family/' + encode(code));
  const [selected, setSelected] = useState<number>();
  const [sent, setSent] = useState(false);
  const selectedInstallment = data?.installments.find(installment => installment.index === selected);
  const total = data?.installments.reduce((sum, installment) => sum + installment.balance, 0) || 0;
  const paid = data?.installments.filter(installment => installment.status === 'paid').length || 0;
  const pending = data?.payments.filter(payment => payment.status === 'pending').length || 0;
  const planPaid = data ? isPlanPaid(data.student.status, data.installments) : false;
  const hasUnverifiedBalance = data?.installments.some(hasUnknownBalance);

  function showPayment(index: number) {
    setSelected(index);
    setSent(false);
    requestAnimationFrame(() => document.getElementById('family-payment-form')?.focus());
  }

  return (
    <>
      <Header mode="family" />
      <main className="page-content portal-shell family-shell container" data-plan-status={planPaid ? 'paid' : undefined}>
        <div className="portal-heading">
          <p className="eyebrow">Cuenta familiar</p>
          <h1>Mis cuotas</h1>
          {data && <p className="section-intro">{data.student.name} · {data.group.school} · {data.group.course}</p>}
          {planPaid && <Badge status="paid">Cuenta saldada</Badge>}
          {data?.student.status === 'active' && total > 0 && <a className="button button-secondary family-transfer-link" href="#transfer-title">Ver alias para transferir</a>}
        </div>
        {error && <div className="stack"><Notice type="error">{error}</Notice><a className="button button-secondary" href="/#mi-cuenta">Usar otro código</a></div>}
        {!data && !error && <EmptyState>Cargando tu cuenta…</EmptyState>}
        {data?.student.status === 'cash' && (
          <section className="panel stack" aria-labelledby="cash-title" data-plan-status="paid">
            <div>
              <h2 id="cash-title">Pago contado</h2>
              <p className="section-intro">El pedido quedó pagado en una sola vez.</p>
            </div>
            <div className="summary-grid">
              <SummaryCard label="Pago contado" value={formatMoney(data.group.cashPrice)} />
              <SummaryCard label="Saldo del pedido" value={formatMoney(0)} />
            </div>
          </section>
        )}
        {data?.student.status === 'active' && (
          <div className="portal-layout">
            {!planPaid && <aside className="portal-sidebar stack" aria-labelledby="transfer-title">
              <section className="panel transfer-panel">
                <span className="category-icon"><Wallet size={21} aria-hidden="true" /></span>
                <h2 id="transfer-title">Datos para transferir</h2>
                <p>Transferí el importe de la cuota elegida y cargá el comprobante.</p>
                <span className="transfer-label">Alias</span>
                <strong className="transfer-alias">{data.transfer.alias}</strong>
                <CopyButton value={data.transfer.alias} label="Copiar alias" />
                <p className="status-detail">Titulares indicados por Éxodo: {data.transfer.holders.join(' o ')}.</p>
              </section>
            </aside>}
            <div className="portal-main stack">
              <div className="summary-grid">
                <SummaryCard label="Saldo del plan" value={formatMoney(total)} detail={hasUnverifiedBalance ? 'Sin contar cuotas a verificar' : 'Incluye las cuotas próximas'} />
                <SummaryCard label="Cuotas pagadas" value={paid + ' / ' + data.installments.length} />
                <SummaryCard label="Pagos en revisión" value={pending} />
              </div>
              <section className="panel stack" aria-labelledby="installments-title">
                <h2 id="installments-title">Detalle de cuotas</h2>
                {sent && <Notice type="success">Comprobante recibido. Éxodo lo revisará antes de aplicar el pago.</Notice>}
                <div className="installments-list">
                  {data.installments.map(installment => (
                    <article className="installment-card" key={installment.index} data-installment-status={installment.status} data-tone={installmentTone(installment, data.asOf)}>
                      <div className="installment-heading">
                        <h3>{installment.label}</h3>
                        <Badge status={installment.status}>{installmentLabels[installment.status]}</Badge>
                      </div>
                      <p className="status-detail"><CalendarDays size={15} aria-hidden="true" /> Vence el {formatDate(installment.due)}</p>
                      <dl className="installment-amounts">
                        <div><dt>Cuota</dt><dd>{hasUnknownBalance(installment) ? '—' : formatMoney(installment.base)}</dd></div>
                        <div><dt>Recargo</dt><dd>{hasUnknownBalance(installment) ? '—' : formatMoney(installment.interest)}</dd></div>
                        {installment.confirmed > 0 && <div><dt>Confirmado</dt><dd>{formatMoney(installment.confirmed)}</dd></div>}
                        <div><dt>Saldo</dt><dd className="amount">{hasUnknownBalance(installment) ? '—' : formatMoney(installment.balance)}</dd></div>
                      </dl>
                      {isOverdue(installment, data.asOf) && installment.status !== 'overdue' && <p className="status-detail">Saldo vencido</p>}
                      {installment.status === 'verify' && <p className="status-detail">Éxodo debe verificar este saldo.</p>}
                      {installment.balance > 0 && installment.status !== 'verify' && (
                        <button className="button button-secondary" type="button" aria-expanded={selected === installment.index} aria-controls="family-payment-form" onClick={() => showPayment(installment.index)}>
                          Informar pago <ChevronRight size={16} aria-hidden="true" />
                        </button>
                      )}
                    </article>
                  ))}
                </div>
                <div id="family-payment-form" tabIndex={-1}>
                  {selectedInstallment && (
                    <FamilyPaymentForm key={selectedInstallment.index} code={code} installment={selectedInstallment} asOf={data.asOf} onCancel={() => setSelected(undefined)}
                      onResult={result => { setData(result); setSelected(undefined); setSent(true); }} />
                  )}
                </div>
              </section>
              <section className="panel stack" aria-labelledby="family-history-title">
                <h2 id="family-history-title">Pagos informados</h2>
                {data.payments.length === 0 && <EmptyState>Todavía no hay comprobantes enviados desde el portal.</EmptyState>}
                {data.payments.length > 0 && (
                  <ul className="payment-history">
                    {data.payments.map(payment => <li key={payment.id}>
                      <span>{data.installments.find(installment => installment.index === payment.index)?.label} <small>{formatDate(payment.date)} · {payment.reference}</small></span>
                      <strong>{formatMoney(payment.amount)}</strong>
                      <Badge status={payment.status}>{paymentLabels[payment.status]}</Badge>
                    </li>)}
                  </ul>
                )}
              </section>
            </div>
          </div>
        )}
      </main>
      <Footer mode="family" />
    </>
  );
}

const adminTokenKey = 'exodo-admin-token';

function getAdminToken() {
  const fromUrl = location.hash.slice(1).trim();
  if (fromUrl) {
    sessionStorage.setItem(adminTokenKey, fromUrl);
    history.replaceState(null, '', location.pathname + location.search);
    return fromUrl;
  }
  return sessionStorage.getItem(adminTokenKey) || '';
}

function AdminLogin({ error, onEnter }: { error?: string; onEnter: (token: string) => void }) {
  const [token, setToken] = useState('');
  return (
    <section className="panel admin-login stack">
      <h2>Acceso de administración</h2>
      <p>Ingresá la clave privada para abrir el panel de Éxodo.</p>
      {error && <Notice type="error">{error}</Notice>}
      <form className="stack" onSubmit={event => { event.preventDefault(); if (token.trim()) onEnter(token.trim()); }}>
        <label className="form-field field">Clave privada
          <input type="password" autoComplete="current-password" value={token} onChange={event => setToken(event.target.value)} required />
        </label>
        <button type="submit" className="button button-primary">Ingresar al panel <ArrowRight size={17} aria-hidden="true" /></button>
      </form>
    </section>
  );
}

function AdminSettings({ settings, token, onResult }: { settings: Settings; token: string; onResult: (result: AdminData) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      const result = await api<AdminData>('/api/admin/settings', {
        token,
        body: {
          baseAmount: Number(form.get('baseAmount')),
          interestAmount: Number(form.get('interestAmount')),
          frequency: String(form.get('frequency')),
          dueDates: settings.dueDates.map((_, index) => String(form.get('due-' + index))),
          asOf: String(form.get('asOf')),
        },
      });
      onResult(result);
      setSaved(true);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel stack" aria-labelledby="settings-title">
    <div>
      <h2 id="settings-title">Reglas y vencimientos</h2>
      <p className="section-intro">Los cambios recalculan la referencia de cobro del curso. Las fotos y sus transcripciones siguen disponibles en Fuentes.</p>
    </div>
    {error && <Notice type="error">{error}</Notice>}
    {saved && <Notice type="success">Configuración guardada.</Notice>}
    <form className="settings-form stack" onSubmit={save}>
      <div className="form-grid">
        <label className="form-field field">Valor de cuota (ARS)
          <input required name="baseAmount" type="number" step="0.01" min="0.01" defaultValue={settings.baseAmount} />
        </label>
        <label className="form-field field">Interés fijo por período (ARS)
          <input required name="interestAmount" type="number" step="0.01" min="0" defaultValue={settings.interestAmount} />
        </label>
        <label className="form-field field">Frecuencia del interés
          <select required name="frequency" defaultValue={settings.frequency}>
            <option value="once">Una vez al vencer</option>
            <option value="daily">Diaria</option>
            <option value="weekly">Semanal</option>
            <option value="monthly">Mensual</option>
          </select>
        </label>
        <label className="form-field field">Fecha de corte
          <input required name="asOf" type="date" defaultValue={settings.asOf} />
        </label>
      </div>
      <fieldset className="settings-dates">
        <legend>Vencimientos de las cuotas</legend>
        <div className="form-grid">
          {settings.dueDates.map((date, index) => <label className="form-field field" key={index}>Cuota {index + 1}
            <input required name={'due-' + index} type="date" defaultValue={date} />
          </label>)}
        </div>
      </fieldset>
      <div className="form-actions">
        <button className="button button-primary" disabled={busy} type="submit">{busy ? 'Guardando…' : 'Guardar configuración'}</button>
      </div>
    </form>
  </section>;
}

type StudentFilter = 'all' | 'overdue' | 'verify' | 'review' | 'crossed' | 'cash';
const adminStudentLabels = { active: 'Vigente', crossed: 'Tachado', cash: 'Pago contado' };

function studentMatches(student: AdminStudent, query: string, status: StudentFilter, asOf: string) {
  const matchesName = normalize(student.name + ' ' + student.id).includes(query);
  if (!matchesName || status === 'all') return matchesName;
  if (status === 'crossed' || status === 'cash') return student.status === status;
  if (status === 'overdue') return student.installments.some(installment => isOverdue(installment, asOf));
  return student.installments.some(installment => installment.status === status);
}

function isOverdue(installment: Installment, asOf: string) {
  return installment.due < asOf && installment.balance > 0 && installment.status !== 'verify';
}

function isPlanPaid(status: AdminStudent['status'], installments: Installment[]) {
  return status === 'cash' || (status === 'active' && installments.length > 0 && installments.every(installment => installment.status === 'paid'));
}

function installmentTone(installment: Installment, asOf: string) {
  if (installment.status === 'paid') return 'paid';
  if (installment.status === 'verify') return 'neutral';
  return isOverdue(installment, asOf) ? 'late' : 'open';
}

function hasUnknownBalance(installment: Installment) {
  return installment.status === 'verify' && installment.confirmed === 0 && installment.balance === 0;
}

function displayCellAmount(installment: Installment) {
  if (hasUnknownBalance(installment)) return '?';
  return gridAmountFormatter.format(installment.status === 'paid' ? installment.confirmed : installment.balance);
}

function AdminDirectPayment({ student, token, asOf, initialInstallmentIndex, onResult, onCancel }: {
  student: AdminStudent;
  token: string;
  asOf: string;
  initialInstallmentIndex?: number;
  onResult: (result: AdminData) => void;
  onCancel: () => void;
}) {
  const possible = student.installments.filter(installment => installment.balance > 0 || installment.status === 'verify');
  const first = possible[0];
  const [selectedIndex, setSelectedIndex] = useState(initialInstallmentIndex ?? first?.index);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const selected = possible.find(installment => installment.index === selectedIndex) || first;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const result = await api<AdminData>('/api/admin/students/' + student.id + '/payments', {
        token,
        body: {
          index: selected.index,
          amount: Number(form.get('amount')),
          date: String(form.get('date')),
          reference: String(form.get('reference')).trim(),
        },
      });
      onResult(result);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel direct-payment stack">
    <div className="form-heading">
      <h3>Registrar pago</h3>
      <button className="button button-quiet" type="button" onClick={onCancel}>Cancelar</button>
    </div>
    <p className="section-intro">Registrá únicamente un ingreso ya confirmado por Éxodo.</p>
    {error && <Notice type="error">{error}</Notice>}
    {!selected ? <EmptyState>Esta ficha no tiene cuotas disponibles para registrar.</EmptyState> : (
      <form className="stack" onSubmit={submit}>
        <div className="form-grid">
          <label className="form-field field">Cuota
            <select value={selected.index} onChange={event => setSelectedIndex(Number(event.target.value))} required>
              {possible.map(installment => <option key={installment.index} value={installment.index}>{installment.label} · {hasUnknownBalance(installment) ? 'A verificar' : formatMoney(installment.balance)}</option>)}
            </select>
          </label>
          <label className="form-field field">Importe confirmado (ARS)
            <input key={selected.index} name="amount" type="number" min="0.01" step="0.01" defaultValue={selected.balance || undefined} required />
          </label>
          <label className="form-field field">Fecha de pago
            <input name="date" type="date" max={asOf} defaultValue={paymentDate(asOf)} required />
          </label>
          <label className="form-field field">Referencia de la operación
            <input name="reference" type="text" maxLength={100} required />
          </label>
        </div>
        <button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Registrando…' : 'Confirmar ingreso'}</button>
      </form>
    )}
  </section>;
}

function AdminGrid({ data, token, onResult }: { data: AdminData; token: string; onResult: (result: AdminData) => void }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StudentFilter>('all');
  const [studentId, setStudentId] = useState<number>();
  const [payment, setPayment] = useState<{ installmentIndex?: number }>();
  const [saved, setSaved] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const students = data.students.filter(student => studentMatches(student, normalize(search), filter, data.settings.asOf));
  const labels = data.students.find(student => student.installments.length)?.installments || [];
  const selected = data.students.find(student => student.id === studentId);
  const canRegister = selected?.installments.some(installment => installment.balance > 0 || installment.status === 'verify');

  useEffect(() => {
    if (studentId !== undefined && dialog.current && !dialog.current.open) dialog.current.showModal();
    if (payment) document.getElementById('admin-payment-form')?.focus();
  }, [studentId, payment]);

  function openStudent(student: AdminStudent, installmentIndex?: number) {
    setSaved(false);
    setStudentId(student.id);
    setPayment(installmentIndex === undefined ? undefined : { installmentIndex });
  }

  return <section className="panel stack" aria-labelledby="grid-title">
    <div className="section-header">
      <div>
        <h2 id="grid-title">Alumnos y cuotas</h2>
        <p className="section-intro">{data.group.school} · {data.group.locality} · {data.group.course}</p>
      </div>
      <div className="grid-count">{students.length} de {data.students.length} alumnos</div>
    </div>
    {saved && <Notice type="success">Pago registrado. El saldo se actualizó.</Notice>}
    <div className="admin-toolbar toolbar filter-bar">
      <label className="form-field field search-field">
        <span className="sr-only">Buscar alumno o número de fila</span>
        <Search size={18} aria-hidden="true" />
        <input type="search" placeholder="Buscar por nombre o número" value={search} onChange={event => setSearch(event.target.value)} />
      </label>
      <label className="form-field field">Estado
        <select value={filter} onChange={event => setFilter(event.target.value as StudentFilter)}>
          <option value="all">Todos</option>
          <option value="overdue">Cuotas vencidas</option>
          <option value="verify">Importes a verificar</option>
          <option value="review">Comprobante en revisión</option>
          <option value="crossed">Filas tachadas</option>
          <option value="cash">Pago contado</option>
        </select>
      </label>
    </div>
    {students.length === 0 ? <EmptyState>No hay alumnos para ese filtro.</EmptyState> : <>
      <ul className="grid-legend" aria-label="Referencias de la planilla">
        <li><span className="grid-swatch" data-tone="paid" aria-hidden="true" /> Pagada</li>
        <li><span className="grid-swatch" data-tone="late" aria-hidden="true" /> Vencida</li>
        <li><span className="grid-swatch" data-tone="open" aria-hidden="true" /> Por vencer</li>
        <li><span aria-hidden="true">?</span> A verificar</li>
        <li><span aria-hidden="true">•</span> En revisión</li>
      </ul>
      <div className="table-wrap" tabIndex={0} role="region" aria-label="Planilla de alumnos y cuotas. Importes en pesos.">
        <table className="accounting-table data-table grid-table">
          <caption className="sr-only">Detalle de cuotas de {data.group.course}, en pesos argentinos.</caption>
          <thead>
            <tr>
              <th scope="col">Alumno</th>
              {labels.map(({ index, label }) => <th scope="col" key={index}><abbr title={label}>{label.slice(0, 3).toUpperCase()}</abbr></th>)}
            </tr>
          </thead>
          <tbody>
            {students.map(student => {
              const paid = isPlanPaid(student.status, student.installments);
              const name = <><span className="row-number">{student.id}</span> <span>{student.name}</span></>;
              return <tr key={student.id} data-student-status={student.status} data-plan-status={paid ? 'paid' : undefined}>
                <th scope="row" className="owner-cell">
                  {student.status === 'crossed' ? <span>{name}<span className="sr-only">, tachado</span></span> :
                    <button className="student-row-button" type="button" aria-haspopup="dialog"
                      aria-controls="student-actions" aria-expanded={studentId === student.id && payment?.installmentIndex === undefined} onClick={() => openStudent(student)}>
                      {name}{paid && <span className="sr-only">, cuenta saldada</span>}
                    </button>}
                </th>
                {labels.map(({ index }) => {
                  const installment = student.installments[index];
                  const cash = student.status === 'cash' && index === 0;
                  const shown = student.status === 'active' ? installment : undefined;
                  const tone = shown ? installmentTone(shown, data.settings.asOf) : cash ? 'paid' : 'neutral';
                  const status = shown ? installmentLabels[shown.status] : cash ? 'Pago contado' : undefined;
                  const amount = shown ? displayCellAmount(shown) : cash ? gridAmountFormatter.format(data.group.cashPrice) : '—';
                  const payable = shown && shown.balance > 0 && shown.status !== 'verify';
                  const cellContent = <>
                    <span className="cell-money">{amount}</span>
                    {shown?.status === 'review' && <span className="cell-marker" aria-hidden="true">•</span>}
                  </>;
                  return <td key={index} className="installment-cell" data-tone={tone} data-payable={payable || undefined} title={status}>
                    {status && <span className="sr-only">{status}: </span>}
                    {payable ? <button className="installment-pay-button" type="button" aria-haspopup="dialog"
                      aria-controls="student-actions" aria-expanded={studentId === student.id && payment?.installmentIndex === index}
                      aria-label={'Registrar pago de ' + student.name + ', ' + shown.label + ', saldo ' + formatMoney(shown.balance)}
                      onClick={() => openStudent(student, index)}>{cellContent}</button> : cellContent}
                  </td>;
                })}
              </tr>;
            })}
          </tbody>
        </table>
      </div>
    </>}
    <dialog ref={dialog} id="student-actions" className="student-actions-panel" aria-labelledby="student-actions-title"
      onClose={() => { setStudentId(undefined); setPayment(undefined); }}>
      {selected && <>
        <div className="form-heading">
          <h2 id="student-actions-title">{selected.name}</h2>
          <button className="button button-quiet" type="button" onClick={() => dialog.current?.close()}>Cerrar</button>
        </div>
        {!payment && <>
          <p className="student-balance">Saldo del plan <strong>{formatMoney(selected.balance)}</strong>
            {selected.installments.some(hasUnknownBalance) && <small>Sin contar cuotas a verificar</small>}
          </p>
          {selected.nameUncertain && <p className="status-detail">Nombre a verificar</p>}
          <div className="grid-actions">
            {selected.code && <a className="button button-quiet" href={'/familia/' + encode(selected.code)} target="_blank" rel="noreferrer">Abrir ficha <ArrowUpRight size={14} aria-hidden="true" /></a>}
            {selected.code && <CopyButton value={location.origin + '/familia/' + encode(selected.code)} label="Copiar enlace" />}
            {canRegister && <button className="button button-primary" type="button" onClick={() => setPayment({})}>Registrar pago</button>}
          </div>
        </>}
        {payment && <div id="admin-payment-form" tabIndex={-1}>
          <AdminDirectPayment key={selected.id} student={selected} token={token} asOf={data.settings.asOf}
            initialInstallmentIndex={payment.installmentIndex}
            onCancel={() => {
              if (payment.installmentIndex === undefined) setPayment(undefined);
              else dialog.current?.close();
            }} onResult={result => {
              onResult(result);
              setSaved(true);
              dialog.current?.close();
            }} />
        </div>}
      </>}
    </dialog>
  </section>;
}

function PaymentReceipt({ payment, token }: { payment: AdminPayment; token: string }) {
  const [receipt, setReceipt] = useState<{ url: string; type: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => () => { if (receipt) URL.revokeObjectURL(receipt.url); }, [receipt]);

  async function load() {
    setBusy(true);
    setError('');
    try {
      const blob = await getPrivateFile('/api/admin/payments/' + encode(payment.id) + '/receipt', token);
      setReceipt({ url: URL.createObjectURL(blob), type: blob.type });
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return <div className="receipt-wrap">
    {error && <Notice type="error">{error}</Notice>}
    {!receipt ? <button className="button button-secondary" type="button" disabled={busy} onClick={load}>
      <FileText size={16} aria-hidden="true" /> {busy ? 'Cargando…' : 'Ver comprobante'}
    </button> : <>
      {receipt.type.startsWith('image/') && <img className="receipt-preview" src={receipt.url} alt="Comprobante adjunto a este pago" />}
      <a className="button button-secondary" href={receipt.url} target="_blank" rel="noreferrer">Abrir comprobante <ArrowUpRight size={15} aria-hidden="true" /></a>
    </>}
  </div>;
}

function AdminReviews({ data, token, onResult }: { data: AdminData; token: string; onResult: (result: AdminData) => void }) {
  const [busyId, setBusyId] = useState<string>();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');
  const payments = data.payments.filter(payment => filter === 'all' || payment.status === 'pending');

  async function review(payment: AdminPayment, action: 'confirm' | 'reject') {
    setBusyId(payment.id);
    setError('');
    setMessage('');
    try {
      const result = await api<AdminData>('/api/admin/payments/' + encode(payment.id), { token, body: { action } });
      onResult(result);
      setMessage(action === 'confirm' ? 'Pago confirmado y aplicado al saldo.' : 'Comprobante no aprobado.');
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusyId(undefined);
    }
  }

  return <section className="panel stack" aria-labelledby="review-title">
    <div className="section-header">
      <div>
        <h2 id="review-title">Comprobantes</h2>
        <p className="section-intro">Cotejá cada transferencia con el ingreso en la cuenta de Éxodo antes de confirmarla.</p>
      </div>
      <label className="form-field field">Mostrar
        <select value={filter} onChange={event => setFilter(event.target.value as 'pending' | 'all')}>
          <option value="pending">En revisión</option>
          <option value="all">Todos los pagos</option>
        </select>
      </label>
    </div>
    {error && <Notice type="error">{error}</Notice>}
    {message && <Notice type="success">{message}</Notice>}
    {payments.length === 0 && <EmptyState>{filter === 'pending' ? 'No hay comprobantes pendientes de revisión.' : 'Todavía no hay pagos registrados.'}</EmptyState>}
    <div className="review-list">
      {payments.map(payment => <article className="review-card" key={payment.id}>
        <div className="review-heading">
          <div><h3>{payment.studentName}</h3><p className="status-detail">Cuota {payment.index + 1} · {formatDate(payment.date)}</p></div>
          <Badge status={payment.status}>{paymentLabels[payment.status]}</Badge>
        </div>
        <dl className="review-details">
          <div><dt>Importe informado</dt><dd className="amount">{formatMoney(payment.amount)}</dd></div>
          <div><dt>Número de operación</dt><dd>{payment.reference}</dd></div>
        </dl>
        {payment.hasReceipt && <PaymentReceipt payment={payment} token={token} />}
        {payment.status === 'pending' && <div className="review-actions">
          <button className="button button-primary" type="button" disabled={busyId !== undefined} onClick={() => review(payment, 'confirm')}>
            <ClipboardCheck size={16} aria-hidden="true" /> {busyId === payment.id ? 'Procesando…' : 'Confirmar ingreso'}
          </button>
          <button className="button button-secondary" type="button" disabled={busyId !== undefined} onClick={() => review(payment, 'reject')}>No aprobar</button>
        </div>}
      </article>)}
    </div>
  </section>;
}

const sourceLabels: Record<SourceCell['kind'], string> = {
  paid: 'Resaltado',
  overdue: 'En rojo',
  cash: 'Contado',
  note: 'Anotación',
  uncertain: 'A verificar',
};
const sourceMonths = ['SEP', 'OCT', 'NOV', 'DIC', 'ENE'];

function SourceValue({ cell, changed }: { cell: SourceCell | null | undefined; changed: boolean }) {
  return <td className="source-cell" data-source={cell?.kind}>
    {cell ? <>
      {cell.amount !== undefined && <strong>{formatMoney(cell.amount)}</strong>}
      <span>{cell.text}</span>
      <span className="status-detail">{sourceLabels[cell.kind]}{cell.uncertain ? ' · Lectura incierta' : ''}</span>
    </> : '—'}
    {changed && <span className="status-detail">Distinta en la otra foto</span>}
  </td>;
}

const originalSources = [
  { number: 3, label: 'Planilla 1' },
  { number: 4, label: 'Planilla 2' },
  { number: 1, label: 'Chat 1' },
  { number: 2, label: 'Chat 2' },
  { number: 5, label: 'Chat 3' },
  { number: 6, label: 'Flyer' },
];

function SourceAttachments({ token }: { token: string }) {
  const [preview, setPreview] = useState<{ url: string; label: string; number: number }>();
  const [loading, setLoading] = useState<number>();
  const [error, setError] = useState('');

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);

  async function openSource(number: number, label: string) {
    setLoading(number);
    setError('');
    try {
      const file = await getPrivateFile('/api/admin/sources/' + number, token);
      setPreview({ url: URL.createObjectURL(file), label, number });
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setLoading(undefined);
    }
  }

  return <details className="source-notes">
    <summary>Archivos originales</summary>
    <div className="source-switch" role="group" aria-label="Abrir archivo original">
      {originalSources.map(({ number, label }) => <button key={number} className="button button-secondary" type="button" disabled={loading !== undefined} onClick={() => openSource(number, label)}>
        <FileText size={15} aria-hidden="true" /> {loading === number ? 'Cargando…' : label}
      </button>)}
    </div>
    {error && <Notice type="error">{error}</Notice>}
    {preview && <div className="source-preview stack">
      <div className="source-switch">
        <a className="button button-secondary" href={preview.url} download={'exodo-adjunto-' + preview.number + '.png'}>Descargar {preview.label} <ArrowDown size={15} aria-hidden="true" /></a>
        <button className="button button-quiet" type="button" onClick={() => setPreview(undefined)}>Cerrar vista previa</button>
      </div>
      <img className="receipt-preview" src={preview.url} alt={'Original: ' + preview.label} />
    </div>}
  </details>;
}

function AdminSources({ data, token }: { data: AdminData; token: string }) {
  const [source, setSource] = useState(0);
  const [search, setSearch] = useState('');
  const students = data.students.filter(student => normalize(student.name + ' ' + student.id).includes(normalize(search)));
  return <section className="panel stack" aria-labelledby="source-title">
    <div>
      <h2 id="source-title">Fuentes de la planilla</h2>
      <p className="section-intro">Transcripción de las dos fotos recibidas. Cada foto conserva sus importes, tachados y anotaciones.</p>
    </div>
    <div className="source-meta">
      <strong>{data.group.school} · {data.group.course} · {data.group.locality}</strong>
      <span>{data.group.product} · Contado indicado {formatMoney(data.group.cashPrice)} · {data.group.installmentCount} cuotas</span>
      {data.group.phone && <span>Teléfono anotado en la planilla: {data.group.phone}</span>}
    </div>
    <SourceAttachments token={token} />
    <details className="source-notes">
      <summary>Observaciones de transcripción</summary>
      <ul>{data.notes.map(note => <li key={note}>{note}</li>)}</ul>
    </details>
    <div className="source-switch" role="group" aria-label="Elegir foto de la planilla">
      {data.sources.map((title, index) => <button type="button" className={'button ' + (source === index ? 'button-primary' : 'button-secondary')} aria-pressed={source === index} key={title} onClick={() => setSource(index)}>
        <FileText size={16} aria-hidden="true" />{title}
      </button>)}
    </div>
    <label className="form-field field search-field">
      <span className="sr-only">Buscar en la foto transcripta</span>
      <Search size={17} aria-hidden="true" />
      <input placeholder="Buscar en la foto" type="search" value={search} onChange={event => setSearch(event.target.value)} />
    </label>
    {students.length === 0 ? <EmptyState>No hay filas para esa búsqueda.</EmptyState> : <div className="table-wrap" tabIndex={0} role="region" aria-label={'Transcripción ' + data.sources[source]}>
      <table className="accounting-table data-table source-table">
        <caption className="sr-only">{data.sources[source]}</caption>
        <thead><tr>
          <th scope="col">Fila y nombre</th>
          {sourceMonths.map(month => <th key={month} scope="col">{month}</th>)}
          <th scope="col">Marcas y observaciones</th>
        </tr></thead>
        <tbody>
          {students.map(student => <tr key={student.id} data-student-status={student.status}>
            <th scope="row" className="owner-cell">
              <strong><span className="row-number">{student.id}</span> {student.name}</strong>
              {student.nameUncertain && <span className="status-detail">Nombre a verificar</span>}
            </th>
            {sourceMonths.map((month, index) => {
              const cell = student.snapshots[source]?.[index];
              const other = student.snapshots[1 - source]?.[index];
              const changed = cell?.kind !== other?.kind || cell?.amount !== other?.amount || cell?.text !== other?.text;
              return <SourceValue key={month} cell={cell} changed={changed} />;
            })}
            <td className="source-cell">
              {student.status !== 'active' && <Badge status={student.status}>{adminStudentLabels[student.status]}</Badge>}
              {student.marks && <span>{student.marks}</span>}
              {student.notes && <span>{student.notes}</span>}
              {student.status === 'active' && !student.marks && !student.notes && '—'}
            </td>
          </tr>)}
        </tbody>
      </table>
    </div>}
  </section>;
}

type AdminTab = 'grid' | 'reviews' | 'settings' | 'sources';

function AdminWorkspace({ token, onEnter, onExit }: {
  token: string; onEnter: (value: string) => void; onExit: () => void;
}) {
  const { data, setData, error } = useRequest<AdminData>('/api/admin', token);
  const [tab, setTab] = useState<AdminTab>('grid');
  const active = data?.students.filter(student => student.status !== 'crossed') || [];
  const pending = data?.payments.filter(payment => payment.status === 'pending').length || 0;
  const due = data ? active.filter(student => student.installments.some(installment => isOverdue(installment, data.settings.asOf))).length : 0;
  const tabs: { id: AdminTab; label: string }[] = [
    { id: 'grid', label: 'Cuotas' },
    { id: 'reviews', label: 'Comprobantes' + (pending ? ' (' + pending + ')' : '') },
    { id: 'settings', label: 'Configuración' },
    { id: 'sources', label: 'Fuentes' },
  ];
  if (error) return <AdminLogin onEnter={onEnter} error={error} />;
  if (!data) return <EmptyState>Cargando panel…</EmptyState>;

  return <div className="stack">
    <div className="admin-overview">
      <div className="summary-grid">
        <SummaryCard label="Alumnos en el plan" value={active.length} detail={data.group.course} />
        <SummaryCard label="Con cuotas vencidas" value={due} />
        <SummaryCard label="Comprobantes pendientes" value={pending} />
      </div>
    </div>
    <div className="admin-nav">
      <nav className="tabs" aria-label="Secciones del panel">
        {tabs.map(item => <button className="tab" type="button" key={item.id} aria-pressed={tab === item.id} onClick={() => setTab(item.id)}>
          {item.id === 'grid' && <LayoutGrid size={15} aria-hidden="true" />}{item.label}
        </button>)}
      </nav>
      <button className="button button-quiet" type="button" onClick={onExit}>Cerrar sesión</button>
    </div>
    {tab === 'grid' && <AdminGrid data={data} token={token} onResult={setData} />}
    {tab === 'reviews' && <AdminReviews data={data} token={token} onResult={setData} />}
    {tab === 'settings' && <AdminSettings settings={data.settings} token={token} onResult={setData} />}
    {tab === 'sources' && <AdminSources data={data} token={token} />}
  </div>;
}

function AdminPage() {
  const [token, setToken] = useState(getAdminToken);
  function authenticate(value: string) {
    sessionStorage.setItem(adminTokenKey, value);
    setToken(value);
  }

  function signOut() {
    sessionStorage.removeItem(adminTokenKey);
    setToken('');
  }

  return (
    <>
      <Header mode="admin" />
      <main className="page-content portal-shell admin-shell container">
        <div className="portal-heading">
          <p className="eyebrow">Administración Éxodo</p>
          <h1>Control de cuotas</h1>
        </div>
        {token ? <AdminWorkspace key={token} token={token} onEnter={authenticate} onExit={signOut} /> : <AdminLogin onEnter={authenticate} />}
      </main>
      <Footer mode="admin" />
    </>
  );
}

export default function App() {
  const pathname = location.pathname.replace(/\/$/, '');
  const familyMatch = pathname.match(/^\/familia\/([^/]+)$/);
  let code = '';
  if (familyMatch) {
    try { code = decodeURIComponent(familyMatch[1]); } catch { code = familyMatch[1]; }
  }
  return <div className="app-shell">
    {pathname === '/admin' ? <AdminPage /> : code ? <FamilyPage code={code} /> : <PublicPage />}
  </div>;
}
