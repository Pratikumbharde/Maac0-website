import { Suspense, lazy } from 'react';
import { CardGridSkeleton, Section } from '../components/common';
import { EmptyNote, usePreview } from './shared';

/** Interactive page bodies (filters, search, pagination, forms) that a `module` section can place on a page. */
export const MODULES = {
  productDirectory: lazy(() => import('../pages/Products')),
  demoCenter: lazy(() => import('../pages/Demos')),
  solutionList: lazy(() => import('../pages/Solutions')),
  integrationDirectory: lazy(() => import('../pages/Integrations')),
  pricingTable: lazy(() => import('../pages/Pricing')),
  resourceLibrary: lazy(() => import('../pages/Resources')),
  caseStudyList: lazy(() => import('../pages/CaseStudies')),
  contactForm: lazy(() => import('../pages/Contact')),
};

export function ModuleSection({ data: d }) {
  const preview = usePreview();
  const M = MODULES[d.module];
  if (!M) return preview ? <Section><EmptyNote>Unknown module “{String(d.module || '')}”.</EmptyNote></Section> : null;
  return (
    <div className="module pb-4">
      <Suspense fallback={<CardGridSkeleton />}>
        <M />
      </Suspense>
    </div>
  );
}
