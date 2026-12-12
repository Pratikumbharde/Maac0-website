import { Link } from 'react-router';
import { SmartLink } from '@/components/ui';
import { useSite } from '../context';

export default function Footer() {
  const { footer, settings, siteName, categories } = useSite();
  const c = settings.contact || {};
  // When footer navigation is not configured yet, fall back to category links + structural routes.
  const groups = footer.length
    ? footer
    : [
        { title: 'Products', links: categories.slice(0, 8).map((cat) => ({ label: cat.name, url: `/categories/${cat.slug}` })).concat([{ label: 'All products', url: '/products' }]) },
        {
          title: 'Explore',
          links: [
            { label: 'Solutions', url: '/solutions' },
            { label: 'Demos', url: '/demos' },
            { label: 'Integrations', url: '/integrations' },
            { label: 'Pricing', url: '/pricing' },
          ],
        },
        {
          title: 'Resources',
          links: [
            { label: 'Resources', url: '/resources' },
            { label: 'Case studies', url: '/case-studies' },
            { label: 'Contact', url: '/contact' },
          ],
        },
      ];

  return (
    <footer className="mt-16 bg-forest text-white">
      <div className="wrap grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
        <div className="max-w-xs">
          <Link to="/" aria-label={`${siteName} home`}>
            <img src={settings.logo || '/logo.svg'} alt={siteName} className="h-auto w-[110px] brightness-0 invert" width="110" height="33" />
          </Link>
          {settings.tagline && <p className="mt-3 text-[14px] text-[#e0efe9]">{settings.tagline}</p>}
          <address className="mt-4 space-y-1 text-[13px] not-italic text-[#e0efe9]">
            {c.email && (
              <a href={`mailto:${c.email}`} className="block hover:underline">
                {c.email}
              </a>
            )}
            {c.phone && (
              <a href={`tel:${c.phone.replace(/\s/g, '')}`} className="block hover:underline">
                {c.phone}
              </a>
            )}
            {c.address && <span className="block whitespace-pre-line">{c.address}</span>}
          </address>
        </div>
        {groups.slice(0, 4).map((g) => (
          <nav key={g.title} aria-label={g.title}>
            <h2 className="mb-3 text-[15px] font-semibold text-white">{g.title}</h2>
            <ul className="space-y-2">
              {g.links.map((l) => (
                <li key={l.label + l.url}>
                  <SmartLink to={l.url} className="text-[13px] text-[#e0efe9] hover:text-white hover:underline">
                    {l.label}
                  </SmartLink>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="bg-teal">
        <div className="wrap flex flex-wrap items-center justify-between gap-4 py-5 text-[13px] text-[#e1efed]">
          <span>
            © {new Date().getFullYear()} {settings.companyName || siteName}. All rights reserved.
          </span>
          {settings.social?.length > 0 && (
            <ul className="flex flex-wrap gap-4" aria-label="Social links">
              {settings.social.map((s) => (
                <li key={s.url}>
                  <SmartLink to={s.url} className="hover:text-white hover:underline">
                    {s.label}
                  </SmartLink>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </footer>
  );
}
