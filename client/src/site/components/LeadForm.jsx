import { useEffect, useId, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { api, ApiError } from '@/lib/api';
import { ENQUIRY_TYPES } from '@/lib/format';
import { Button, Field, cx } from '@/components/ui';
import { useSite } from '../context';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^[+()\d\s-]*$/;

function validate(v) {
  const e = {};
  if (!v.name.trim() || v.name.trim().length < 2) e.name = 'Please enter your name';
  if (!EMAIL.test(v.email.trim())) e.email = 'Please enter a valid work email';
  if (v.phone && !PHONE.test(v.phone)) e.phone = 'Use digits, spaces, +, - and brackets only';
  if (v.message.length > 5000) e.message = 'Message is too long (max 5000 characters)';
  if (!v.consent) e.consent = 'Please accept the privacy notice';
  return e;
}

/** Consent wording with its "privacy policy/notice" phrase linked to /privacy (or a trailing link when absent). */
function ConsentText({ text }) {
  const parts = text.split(/(privacy (?:policy|notice))/i);
  const link = (label, key) => (
    <Link key={key} to="/privacy" className="text-moss underline">
      {label}
    </Link>
  );
  if (parts.length === 1) return <>{text} {link('Privacy notice', 'p')}</>;
  return parts.map((part, i) => (i % 2 ? link(part, i) : part));
}

/**
 * Reusable enquiry form. Product can be preselected by id (productId) or by slug (productSlug).
 */
export default function LeadForm({ defaultType = 'general', productId, productSlug, lockType, compact, submitLabel, className, onSuccess }) {
  const { megaProducts, settings, t } = useSite();
  const { pathname, search } = useLocation();
  const uid = useId();
  const [values, setValues] = useState({
    name: '',
    email: '',
    phone: '',
    company: '',
    designation: '',
    enquiryType: ENQUIRY_TYPES[defaultType] ? defaultType : 'general',
    product: productId || productSlug || '',
    message: '',
    consent: false,
    website: '',
  });
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState({ state: 'idle', message: '' });

  useEffect(() => {
    if (ENQUIRY_TYPES[defaultType]) setValues((v) => ({ ...v, enquiryType: defaultType }));
  }, [defaultType]);
  useEffect(() => {
    if (productId || productSlug) setValues((v) => ({ ...v, product: productId || productSlug }));
  }, [productId, productSlug]);

  const set = (k) => (e) => {
    const val = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setValues((v) => ({ ...v, [k]: val }));
    if (errors[k]) setErrors((er) => ({ ...er, [k]: undefined }));
  };

  /** Product select values may be ids or slugs; resolve a slug to its id. */
  async function resolveProductId(val) {
    if (!val) return undefined;
    if (/^[a-f0-9]{24}$/i.test(val)) return val;
    const known = megaProducts.find((p) => p.slug === val);
    if (known?._id) return known._id;
    try {
      const d = await api.get(`/public/products/${encodeURIComponent(val)}`);
      return d?.product?._id;
    } catch {
      return undefined;
    }
  }

  async function onSubmit(e) {
    e.preventDefault();
    const errs = validate(values);
    setErrors(errs);
    if (Object.keys(errs).length) {
      setStatus({ state: 'error', message: 'Please correct the highlighted fields.' });
      return;
    }
    setStatus({ state: 'loading', message: '' });
    try {
      const params = new URLSearchParams(search);
      const utm = {};
      for (const k of ['source', 'medium', 'campaign']) if (params.get(`utm_${k}`)) utm[k] = params.get(`utm_${k}`).slice(0, 100);
      const product = await resolveProductId(values.product);
      await api.post('/public/leads', {
        name: values.name.trim(),
        email: values.email.trim(),
        phone: values.phone.trim(),
        company: values.company.trim(),
        designation: values.designation.trim(),
        enquiryType: values.enquiryType,
        message: values.message,
        consent: values.consent,
        website: values.website,
        sourcePage: pathname,
        ...(product && { product }),
        ...(Object.keys(utm).length && { utm }),
      });
      setStatus({ state: 'success', message: '' });
      onSuccess?.();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fieldErrors);
        setStatus({
          state: 'error',
          message: err.status === 429 ? 'Too many submissions. Please try again in a few minutes.' : err.message || 'Submission failed.',
        });
      } else setStatus({ state: 'error', message: 'Network error. Please check your connection and try again.' });
    }
  }

  if (status.state === 'success') {
    return (
      <div role="status" className={cx('card flex flex-col items-start gap-3 p-7', className)}>
        <span className="grid h-12 w-12 place-items-center rounded-full bg-lime text-xl text-on-lime" aria-hidden="true">
          ✓
        </span>
        <h3 className="text-xl font-semibold">{t('formSuccessTitle')}</h3>
        <p className="text-muted">{t('formSuccessBody')}</p>
        <p className="text-[14px] text-muted">
          We will reply to <strong className="text-ink">{values.email}</strong>
          {settings.contact?.email ? ` from ${settings.contact.salesEmail || settings.contact.email}` : ''}. You do not need to submit again.
        </p>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setValues((v) => ({ ...v, message: '', consent: false }));
            setStatus({ state: 'idle', message: '' });
          }}
        >
          Send another enquiry
        </Button>
      </div>
    );
  }

  const grid = compact ? 'grid gap-3 sm:grid-cols-2' : 'grid gap-4 sm:grid-cols-2';
  return (
    <form noValidate onSubmit={onSubmit} className={cx('card p-6 md:p-7', className)} aria-describedby={`${uid}-status`}>
      <div className={grid}>
        <Field label={`${t('formName')} *`} error={errors.name}>
          <input className="input" autoComplete="name" value={values.name} onChange={set('name')} aria-invalid={!!errors.name} required />
        </Field>
        <Field label={`${t('formEmail')} *`} error={errors.email}>
          <input className="input" type="email" autoComplete="email" value={values.email} onChange={set('email')} aria-invalid={!!errors.email} required />
        </Field>
        <Field label={t('formPhone')} error={errors.phone}>
          <input className="input" type="tel" autoComplete="tel" value={values.phone} onChange={set('phone')} aria-invalid={!!errors.phone} />
        </Field>
        <Field label={t('formCompany')} error={errors.company}>
          <input className="input" autoComplete="organization" value={values.company} onChange={set('company')} />
        </Field>
        {!compact && (
          <Field label={t('formDesignation')} error={errors.designation}>
            <input className="input" autoComplete="organization-title" value={values.designation} onChange={set('designation')} />
          </Field>
        )}
        {!lockType && (
          <Field label={t('formEnquiryType')} error={errors.enquiryType}>
            <select className="input" value={values.enquiryType} onChange={set('enquiryType')}>
              {Object.entries(ENQUIRY_TYPES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
        )}
        {!productId && (
          <Field label={t('formProduct')} error={errors.product}>
            <select className="input" value={values.product} onChange={set('product')}>
              <option value="">Not sure yet / general</option>
              {megaProducts.map((p) => (
                <option key={p.slug} value={p._id || p.slug}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label={t('formMessage')} error={errors.message} className="sm:col-span-2">
          <textarea className="input min-h-[110px]" rows={compact ? 3 : 5} value={values.message} onChange={set('message')} maxLength={5000} />
        </Field>
      </div>

      {/* Honeypot: hidden from people, tempting to bots. */}
      <label className="sr-only-input" aria-hidden="true">
        Website
        <input tabIndex={-1} autoComplete="off" value={values.website} onChange={set('website')} />
      </label>

      <label className="mt-4 flex items-start gap-2.5 text-[13px]">
        <input type="checkbox" className="mt-1 h-4 w-4 accent-[#78952a]" checked={values.consent} onChange={set('consent')} aria-invalid={!!errors.consent} />
        <span className="text-muted">
          {settings.privacyNotice ? (
            <>
              {settings.privacyNotice}{' '}
              <Link to="/privacy" className="text-moss underline">
                privacy notice
              </Link>
              .
            </>
          ) : (
            <ConsentText text={t('formConsent')} />
          )}
        </span>
      </label>
      {errors.consent && (
        <small role="alert" className="mt-1 block text-[#b42318]">
          {errors.consent}
        </small>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button type="submit" variant="dark" loading={status.state === 'loading'}>
          {submitLabel || (values.enquiryType === 'demo' ? t('requestDemo') : t('formSubmit'))}
        </Button>
        <span id={`${uid}-status`} role="status" className={cx('text-[13px]', status.state === 'error' ? 'text-[#b42318]' : 'text-muted')}>
          {status.message}
        </span>
      </div>
    </form>
  );
}
