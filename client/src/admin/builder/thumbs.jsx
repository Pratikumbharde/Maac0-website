/* Small SVG wireframes (120×80) used by the "Add section" gallery and the page templates. */
const INK = '#2c3a31';
const MID = '#c3d0c6';
const FILL = '#e9f0ea';
const ACC = '#a9d33c';

const Bar = ({ x, y, w, c = MID, h = 3 }) => <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={c} />;
const Box = ({ x, y, w, h, f = FILL, s = MID }) => <rect x={x} y={y} width={w} height={h} rx="3" fill={f} stroke={s} />;
const Pic = ({ x, y, w, h }) => (
  <g>
    <Box x={x} y={y} w={w} h={h} />
    <circle cx={x + w * 0.28} cy={y + h * 0.32} r={Math.min(w, h) * 0.1} fill={MID} />
    <path d={`M${x} ${y + h} L${x + w * 0.38} ${y + h * 0.5} L${x + w * 0.62} ${y + h * 0.75} L${x + w * 0.78} ${y + h * 0.6} L${x + w} ${y + h} Z`} fill={MID} opacity="0.8" />
  </g>
);
const Btn = ({ x, y, w = 24, c = ACC }) => <rect x={x} y={y} width={w} height={8} rx={4} fill={c} />;
const Head = ({ y = 12, center }) => (center ? <Bar x="35" y={y} w="50" c={INK} h="5" /> : <Bar x="12" y={y} w="50" c={INK} h="5" />);
const cards3 = (inner) => [10, 44, 78].map((x) => <g key={x}>{inner(x)}</g>);

export const THUMBS = {
  hero: (
    <>
      <Bar x="10" y="20" w="22" c={ACC} h="3" />
      <Bar x="10" y="28" w="48" c={INK} h="6" />
      <Bar x="10" y="38" w="40" c={INK} h="6" />
      <Bar x="10" y="50" w="44" />
      <Btn x="10" y="60" />
      <Pic x={66} y={16} w={44} h={48} />
    </>
  ),
  heroSimple: (
    <>
      <Bar x="44" y="20" w="32" c={ACC} />
      <Bar x="24" y="30" w="72" c={INK} h="7" />
      <Bar x="30" y="44" w="60" />
      <Bar x="38" y="51" w="44" />
    </>
  ),
  richText: (
    <>
      <Head y={14} />
      {[28, 36, 44, 52, 60].map((y, i) => <Bar key={y} x="12" y={y} w={i === 4 ? 60 : 92 - (i % 2) * 6} />)}
    </>
  ),
  textImage: (
    <>
      <Bar x="10" y="18" w="44" c={INK} h="5" />
      <Bar x="10" y="30" w="48" />
      <Bar x="10" y="37" w="44" />
      {[47, 54].map((y) => <g key={y}><circle cx="12" cy={y + 1.5} r="2" fill={ACC} /><Bar x="17" y={y} w="34" /></g>)}
      <Pic x={66} y={14} w={44} h={52} />
    </>
  ),
  image: (
    <>
      <Pic x={16} y={10} w={88} h={50} />
      <Bar x="38" y="66" w="44" />
    </>
  ),
  banner: (
    <>
      <rect x="4" y="8" width="112" height="64" rx="4" fill="#5d6f63" />
      <path d="M4 72 L44 40 L70 58 L88 46 L116 70 L116 72 Z" fill="#8a9c8f" />
      <Bar x="30" y="26" w="60" c="#fff" h="6" />
      <Bar x="38" y="37" w="44" c="#dfe7e1" />
      <Btn x="48" y="46" />
    </>
  ),
  gallery: (
    <>
      <Head y={8} />
      {[[10, 20], [44, 20], [78, 20], [10, 48], [44, 48], [78, 48]].map(([x, y]) => <Pic key={`${x}${y}`} x={x} y={y} w={32} h={24} />)}
    </>
  ),
  cards: <>{cards3((x) => <><Box x={x} y={14} w={32} h={52} /><rect x={x} y={14} width="32" height="18" rx="3" fill={MID} /><Bar x={x + 4} y="38" w="22" c={INK} /><Bar x={x + 4} y="46" w="24" /><Bar x={x + 4} y="53" w="18" /></>)}</>,
  logos: (
    <>
      <Bar x="40" y="18" w="40" c={INK} h="4" />
      {[8, 30, 52, 74, 96].map((x) => <rect key={x} x={x} y="36" width="16" height="12" rx="2" fill={MID} />)}
    </>
  ),
  video: (
    <>
      <rect x="18" y="10" width="84" height="54" rx="4" fill={INK} />
      <circle cx="60" cy="37" r="10" fill="#fff" />
      <path d="M57 32 L65 37 L57 42 Z" fill={INK} />
      <Bar x="36" y="69" w="48" />
    </>
  ),
  featuresGrid: (
    <>
      <Head y={8} center />
      {[[12, 24], [46, 24], [80, 24], [12, 48], [46, 48], [80, 48]].map(([x, y]) => <g key={`${x}${y}`}><circle cx={x + 4} cy={y + 4} r="4" fill={ACC} /><Bar x={x} y={y + 11} w="24" c={INK} /><Bar x={x} y={y + 17} w="22" /></g>)}
    </>
  ),
  benefits: <>{[0, 1, 2].map((i) => <g key={i}><text x="12" y={26 + i * 18} fontSize="11" fontWeight="700" fill={ACC}>{`0${i + 1}`}</text><Bar x="30" y={18 + i * 18} w="44" c={INK} h="4" /><Bar x="30" y={25 + i * 18} w="76" /></g>)}</>,
  workflow: <>{[0, 1, 2].map((i) => <g key={i}><circle cx={22 + i * 38} cy="30" r="8" fill={ACC} /><text x={19.5 + i * 38} y="34" fontSize="10" fontWeight="700" fill={INK}>{i + 1}</text>{i < 2 && <Bar x={32 + i * 38} y="29" w="18" />}<Bar x={8 + i * 38} y="46" w="28" c={INK} /><Bar x={8 + i * 38} y="53" w="26" /></g>)}</>,
  stats: <>{[10, 46, 82].map((x) => <g key={x}><rect x={x} y="24" width="26" height="14" rx="2" fill={INK} /><Bar x={x} y="46" w="24" /><Bar x={x} y="52" w="16" /></g>)}</>,
  table: (
    <>
      <rect x="10" y="12" width="100" height="12" rx="2" fill={INK} />
      {[0, 1, 2, 3].map((i) => <g key={i}><rect x="10" y={26 + i * 11} width="100" height="10" fill={i % 2 ? '#fff' : FILL} /><Bar x="14" y={29.5 + i * 11} w="26" /><Bar x="48" y={29.5 + i * 11} w="22" /><Bar x="80" y={29.5 + i * 11} w="24" /></g>)}
    </>
  ),
  specs: <>{[0, 1, 2, 3].map((i) => <g key={i}><Bar x="12" y={16 + i * 14} w="30" c={INK} /><Bar x="54" y={16 + i * 14} w={50 - (i % 2) * 12} /><rect x="12" y={23 + i * 14} width="96" height="0.8" fill={MID} /></g>)}</>,
  quote: (
    <>
      <text x="14" y="34" fontSize="30" fontWeight="700" fill={ACC}>“</text>
      <Bar x="30" y="22" w="76" c={INK} h="5" />
      <Bar x="30" y="32" w="70" c={INK} h="5" />
      <circle cx="34" cy="56" r="6" fill={MID} />
      <Bar x="44" y="52" w="30" c={INK} />
      <Bar x="44" y="58" w="22" />
    </>
  ),
  faq: <>{[0, 1, 2].map((i) => <g key={i}><Box x={12} y={12 + i * 20} w={96} h={15} f="#fff" /><Bar x="18" y={18 + i * 20} w="56" c={INK} /><Bar x="98" y={18.5 + i * 20} w="5" c={ACC} h="2" /></g>)}</>,
  cta: (
    <>
      <rect x="8" y="16" width="104" height="48" rx="6" fill={INK} />
      <Bar x="20" y="28" w="54" c="#fff" h="5" />
      <Bar x="20" y="38" w="64" c="#8fa396" />
      <Btn x="20" y="48" w={28} />
      <Btn x="52" y="48" w={24} c="#fff" />
    </>
  ),
  leadForm: (
    <>
      <Bar x="12" y="10" w="44" c={INK} h="5" />
      {[0, 1, 2].map((i) => <g key={i}><Bar x="12" y={22 + i * 14} w="20" c={INK} h="2" /><Box x={12} y={26 + i * 14} w={96} h={7} f="#fff" /></g>)}
      <Btn x="12" y="66" w={30} />
    </>
  ),
  spacer: (
    <>
      <Bar x="12" y="14" w="96" h="5" c={FILL} />
      <rect x="12" y="39" width="96" height="1.5" fill={MID} />
      <path d="M60 24 v10 M56 30 l4 4 4-4 M60 56 v-10 M56 50 l4-4 4 4" stroke={INK} fill="none" strokeWidth="1.3" />
      <Bar x="12" y="62" w="96" h="5" c={FILL} />
    </>
  ),
  productGrid: <>{cards3((x) => <><Box x={x} y={14} w={32} h={52} f="#fff" /><rect x={x + 4} y="19" width="10" height="10" rx="2" fill={ACC} /><Bar x={x + 4} y="35" w="22" c={INK} /><Bar x={x + 4} y="42" w="24" /><Bar x={x + 4} y="57" w="12" c={ACC} /></>)}</>,
  productMarquee: (
    <>
      <Bar x="40" y="20" w="40" c={INK} h="3" />
      {[-6, 16, 38, 60, 82, 104].map((x) => <g key={x}><rect x={x} y="34" width="16" height="16" rx="4" fill={x % 44 ? MID : ACC} /></g>)}
      <path d="M50 60 h20 M66 57 l4 3 -4 3" stroke={INK} fill="none" strokeWidth="1.2" />
    </>
  ),
  categoryGrid: (
    <>
      {[[10, 12], [62, 12], [10, 42], [62, 42]].map(([x, y]) => <g key={`${x}${y}`}><Box x={x} y={y} w={48} h={26} f="#fff" /><circle cx={x + 9} cy={y + 9} r="4" fill={ACC} /><Bar x={x + 6} y={y + 17} w="26" c={INK} /><Bar x={x + 36} y={y + 17} w="6" /></g>)}
    </>
  ),
  solutionGrid: <>{cards3((x) => <><Box x={x} y={16} w={32} h={48} /><circle cx={x + 16} cy="30" r="7" fill={ACC} /><Bar x={x + 6} y="44" w="20" c={INK} /><Bar x={x + 6} y="51" w="18" /></>)}</>,
  demoGrid: <>{cards3((x) => <><rect x={x} y="16" width="32" height="24" rx="3" fill={INK} /><path d={`M${x + 13} ${24} l7 4 -7 4 Z`} fill="#fff" /><Bar x={x} y="46" w="26" c={INK} /><Bar x={x} y="53" w="22" /></>)}</>,
  integrationGrid: (
    <>
      {[[10, 14], [38, 14], [66, 14], [94, 14], [10, 44], [38, 44], [66, 44], [94, 44]].map(([x, y]) => <g key={`${x}${y}`}><Box x={x} y={y} w={18} h={22} f="#fff" /><rect x={x + 5} y={y + 4} width="8" height="8" rx="2" fill={MID} /><Bar x={x + 3} y={y + 15} w="12" h="2" c={INK} /></g>)}
    </>
  ),
  testimonialGrid: <>{cards3((x) => <><Box x={x} y={14} w={32} h={52} f="#fff" /><text x={x + 4} y="28" fontSize="14" fontWeight="700" fill={ACC}>“</text><Bar x={x + 4} y="32" w="24" /><Bar x={x + 4} y="38" w="22" /><circle cx={x + 8} cy="55" r="4" fill={MID} /><Bar x={x + 14} y="53" w="14" c={INK} /></>)}</>,
  caseStudyGrid: <>{cards3((x) => <><Box x={x} y={14} w={32} h={52} /><rect x={x} y="14" width="32" height="20" rx="3" fill={MID} /><Bar x={x + 4} y="40" w="10" c={ACC} /><Bar x={x + 4} y="47" w="24" c={INK} /><Bar x={x + 4} y="54" w="20" /></>)}</>,
  resourceGrid: <>{cards3((x) => <><Box x={x} y={14} w={32} h={52} f="#fff" /><rect x={x} y="14" width="32" height="18" rx="3" fill={FILL} /><Bar x={x + 4} y="38" w="12" c={ACC} h="2" /><Bar x={x + 4} y="44" w="24" c={INK} /><Bar x={x + 4} y="51" w="20" /></>)}</>,
  ecosystem: (
    <>
      <rect x="4" y="10" width="112" height="60" rx="5" fill={INK} />
      <Bar x="12" y="20" w="44" c="#fff" h="5" />
      <Bar x="12" y="30" w="40" c="#8fa396" />
      <text x="12" y="56" fontSize="16" fontWeight="700" fill={ACC}>24</text>
      {[[66, 20], [88, 20], [66, 42], [88, 42]].map(([x, y]) => <rect key={`${x}${y}`} x={x} y={y} width="18" height="18" rx="3" fill="#44574b" />)}
    </>
  ),
  showcase: (
    <>
      <rect x="8" y="10" width="104" height="60" rx="5" fill={FILL} />
      <rect x="14" y="18" width="10" height="10" rx="2" fill={ACC} />
      <Bar x="14" y="34" w="36" c={INK} h="5" />
      <Bar x="14" y="44" w="34" />
      <Btn x="14" y="54" />
      <rect x="58" y="18" width="48" height="44" rx="3" fill="#fff" stroke={MID} />
      <Bar x="62" y="24" w="30" c={MID} />
      <Bar x="62" y="32" w="40" c={MID} />
    </>
  ),
  interactiveDemo: (
    <>
      <rect x="14" y="10" width="92" height="58" rx="4" fill="#fff" stroke={MID} />
      <rect x="14" y="10" width="92" height="8" rx="4" fill={FILL} />
      <circle cx="70" cy="42" r="7" fill={ACC} opacity="0.5" />
      <circle cx="70" cy="42" r="3" fill={ACC} />
      <Box x={22} y={50} w={34} h={12} f="#fff" />
    </>
  ),
  integrations: <>{[[14, 22], [44, 22], [74, 22], [14, 46], [44, 46], [74, 46]].map(([x, y]) => <g key={`${x}${y}`}><Box x={x} y={y} w={26} h={18} f="#fff" /><rect x={x + 4} y={y + 5} width="8" height="8" rx="2" fill={MID} /></g>)}<Head y={8} /></>,
  pricing: <>{cards3((x) => <><Box x={x} y={12} w={32} h={56} f={x === 44 ? FILL : '#fff'} s={x === 44 ? ACC : MID} /><Bar x={x + 4} y="18" w="14" c={INK} /><rect x={x + 4} y="26" width="20" height="8" rx="2" fill={INK} />{[40, 46, 52].map((y) => <Bar key={y} x={x + 4} y={y} w="22" h="2" />)}<Btn x={x + 4} y="57" w={24} /></>)}</>,
  testimonials: <>{[0, 1].map((i) => <g key={i}><Box x={10 + i * 52} y={16} w={48} h={48} f="#fff" /><text x={14 + i * 52} y="32" fontSize="14" fontWeight="700" fill={ACC}>“</text><Bar x={14 + i * 52} y="36" w="38" /><Bar x={14 + i * 52} y="42" w="32" /><circle cx={19 + i * 52} cy="55" r="4" fill={MID} /></g>)}</>,
  module: (
    <>
      <Box x={8} y={10} w={104} h={10} f="#fff" />
      <Bar x="12" y="13.5" w="30" />
      <Box x={8} y={24} w={26} h={46} />
      {[28, 36, 44, 52].map((y) => <Bar key={y} x="12" y={y} w="16" h="2" />)}
      {[[38, 24], [64, 24], [90, 24], [38, 48], [64, 48], [90, 48]].map(([x, y]) => <Box key={`${x}${y}`} x={x} y={y} w={22} h={20} f="#fff" />)}
    </>
  ),
};

export function Thumb({ type, className }) {
  return (
    <svg viewBox="0 0 120 80" className={className} aria-hidden="true" focusable="false">
      <rect width="120" height="80" rx="6" fill="#f7faf6" />
      {THUMBS[type] || THUMBS.richText}
    </svg>
  );
}

/** Stack of thumbnails for a page template preview. */
export function StackThumb({ types, className }) {
  const h = 34;
  return (
    <svg viewBox={`0 0 120 ${types.length * h + 6}`} className={className} aria-hidden="true" focusable="false">
      <rect width="120" height={types.length * h + 6} rx="6" fill="#f7faf6" />
      {types.map((t, i) => (
        <svg key={i} x="3" y={3 + i * h} width="114" height={h - 2} viewBox="0 0 120 80" preserveAspectRatio="none">
          <rect width="120" height="80" rx="4" fill="#fff" />
          {THUMBS[t] || THUMBS.richText}
        </svg>
      ))}
    </svg>
  );
}
