import {useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import gsap from 'gsap';
import {ScrollTrigger} from 'gsap/ScrollTrigger';
import categoryRegistry from '../catalogue-categories.json';
import {Garment} from './Garment';
import {GarmentPoster} from './brand-world/GarmentPoster';
import type {Audience, Brand, Product, Results} from './main';
import type {RackAsset, RackPiece} from './brand-world/rack-scene';
import './marketplace.css';

gsap.registerPlugin(ScrollTrigger);

const audiences = {men:'Men', women:'Women', unisex:'Unisex', all:'Everyone'} as const;
type Department = keyof typeof audiences;
type Batch = {key: string; products: Product[]; total: number; hasMore: boolean};
const previewCategories: Record<string, string> = {
  'bonkers-corner':'tee', 'jnorss':'tee', genrage:'hoodie', wtflex:'hoodie',
  everdion:'tee', hauntrex:'tee', sagacity:'sweatshirt',
};
const orderedCategories = [...categoryRegistry].sort((a,b) => {
  const order = ['tee','hoodie','sweatshirt','jacket','jeans','trousers','co_ord','shirt','sweater'];
  const index = (slug: string) => order.includes(slug) ? order.indexOf(slug) : order.length;
  return index(a.slug) - index(b.slug);
});
const money = (amount: number) => '₹' + (amount/100).toLocaleString('en-IN');
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Icon({name}: {name:'left'|'right'|'scroll'|'sun'|'moon'|'search'|'camera'|'external'|'star'}) {
  const paths = {
    left:'M19 12H5m6-6-6 6 6 6', right:'M5 12h14m-6-6 6 6-6 6',
    scroll:'M12 3v18m-4-14 4-4 4 4m-8 10 4 4 4-4',
    sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19m0-14-1.4 1.4M6.4 17.6 5 19m12-7a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z',
    moon:'M20.5 14a8.7 8.7 0 0 1-10.6-10.5A8.7 8.7 0 1 0 20.5 14Z',
    search:'M16.4 16.4 21 21m-2.6-9.7a7.1 7.1 0 1 1-14.2 0 7.1 7.1 0 0 1 14.2 0Z',
    camera:'M4 6h4l2-2h4l2 2h4l1 2v11H3V8l1-2Zm12 6.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
    external:'M7 17 17 7M7 7h10v10',
    star:'M12 1.5c.8 6 4.5 9.7 10.5 10.5-6 .8-9.7 4.5-10.5 10.5C11.2 16.5 7.5 12.8 1.5 12 7.5 11.2 11.2 7.5 12 1.5Z',
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill={name === 'star' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

function Rack({pieces, dark, enabled, active, onActive, loading, detail}: {
  pieces: RackPiece[]; dark: boolean; enabled: boolean; active: number;
  onActive: (index: number) => void; loading: boolean; detail: ReactNode;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<ReturnType<typeof import('./brand-world/rack-scene').mountRack> | null>(null);
  const position = useRef(0);
  const currentTheme = useRef(dark);
  useEffect(() => {currentTheme.current = dark; scene.current?.setTheme(dark);},[dark]);
  const [hasCanvas,setHasCanvas] = useState(false);
  const max = enabled ? Math.max(0,pieces.length-1) : 0;

  useEffect(() => {
    if (!host.current || !pieces.length) return;
    const element = host.current;
    let cancelled = false;
    setHasCanvas(false);
    import('./brand-world/rack-scene').then(({mountRack}) => {
      if (cancelled) return;
      scene.current = mountRack(element,pieces,() => position.current,setHasCanvas);
      scene.current.setTheme(currentTheme.current);
      setHasCanvas(true);
    }).catch(() => { if (!cancelled) setHasCanvas(false); });
    return () => {
      cancelled = true;
      scene.current?.dispose();
      scene.current = null;
    };
  },[pieces]);

  useLayoutEffect(() => {
    const scroller = viewport.current;
    const target = track.current;
    if (!scroller || !target) return;
    position.current = 0;
    scroller.scrollTo({top:0,behavior:'instant'});
    scene.current?.wake();
    if (!max) return;
    const motion = gsap.matchMedia();
    motion.add({reduced:'(prefers-reduced-motion: reduce)', full:'(prefers-reduced-motion: no-preference)'}, context => {
      const isReduced = context.conditions?.reduced;
      const motionState = {index:position.current};
      const scrub = gsap.quickTo(motionState,'index',{duration:.32,ease:'power2.out',onUpdate:() => {
        position.current = motionState.index;
        scene.current?.wake();
      }});
      const update = (progress: number) => {
        const exact = progress*max;
        const nearest = Math.round(exact);
        onActive(nearest);
        if (isReduced) {
          position.current = nearest;
          scene.current?.wake();
        } else scrub(exact);
      };
      const trigger = ScrollTrigger.create({
        trigger:target, scroller, start:0, end:() => Math.max(1,scroller.scrollHeight-scroller.clientHeight),
        onUpdate:self => update(self.progress), onRefresh:self => update(self.progress),
        snap:isReduced ? undefined : {snapTo:1/max,directional:false,inertia:false,duration:{min:.11,max:.23},delay:.10},
      });
      const resize = new ResizeObserver(() => trigger.refresh());
      resize.observe(scroller);
      return () => {resize.disconnect(); trigger.kill(); scrub.tween.kill();};
    });
    return () => motion.revert();
  },[pieces,max,onActive]);

  function go(index: number) {
    const scroller = viewport.current;
    if (!scroller || !max) return;
    scroller.scrollTo({top:Math.min(max,Math.max(0,index))*(scroller.scrollHeight-scroller.clientHeight)/max,
      behavior:reduceMotion() ? 'instant' : 'smooth'});
  }

  const visible = pieces[active] ?? pieces[0];
  return <div className="rack-composition">
    <div className="rack-stage">
      <div className="rack-stage-top"><span>{enabled ? 'On the rack' : 'The studio rack'}</span>
        {max > 0 && <span id="rack-instructions"><Icon name="scroll"/> Scroll the rack</span>}
      </div>
      <div ref={viewport} className="rack-viewport" role="region" aria-label="Garment rack"
        aria-describedby={max ? 'rack-instructions' : undefined} tabIndex={max ? 0 : undefined}
        onKeyDown={event => {
          const key = event.key;
          if (!max || !['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(key)) return;
          event.preventDefault();
          go(key === 'Home' ? 0 : key === 'End' ? max : active + (key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1));
        }}>
        <div ref={track} style={{paddingBottom:max*166}}>
          <div className="rack-frame">
            <div className="rack-world" ref={host} aria-hidden="true"/>
            {!hasCanvas && !loading && <div className="rack-poster" aria-hidden="true">
              <div/>
              {visible?.asset ? <GarmentPoster asset={visible.asset}/> : <Garment category={visible?.category} tone="#a88874"/>}
            </div>}
          </div>
        </div>
      </div>
      {loading && <div className="rack-loading" aria-hidden="true"/>}
      <div className="rack-stage-bottom">
        <span>{enabled && pieces.length ? (visible?.asset ? '' : 'Illustration · ') + 'Piece ' + (active+1) + ' of ' + pieces.length : ''}</span>
        {max > 0 && <div className="rack-arrow-pair">
          <button type="button" aria-label="Previous piece" disabled={active === 0} onClick={() => go(active-1)}><Icon name="left"/></button>
          <button type="button" aria-label="Next piece" disabled={active === max} onClick={() => go(active+1)}><Icon name="right"/></button>
        </div>}
      </div>
    </div>
    {detail}
  </div>;
}

export function RackMarketplace({brands, brandsError, dark, onSearch, onBrands, offer, visual, productActions}: {
  brands: Brand[]; brandsError: string; dark: boolean;
  onSearch: (audience: Audience | '') => void; onBrands: () => void;
  offer: (product: Product) => ReactNode; visual: (product: Product) => ReactNode; productActions: (product: Product) => ReactNode;
}) {
  const [department,setDepartment] = useState<Department | ''>('');
  const [category,setCategory] = useState('tee');
  const [brand,setBrand] = useState('');
  const [page,setPage] = useState(1);
  const [active,setActive] = useState(0);
  const [assets,setAssets] = useState<RackAsset[]>([]);
  const [batch,setBatch] = useState<Batch | null>(null);
  const [error,setError] = useState<{key:string;message:string} | null>(null);
  const [retry,setRetry] = useState(0);
  const updateDirection = useRef(1);
  const activeIndex = useRef(0);
  const details = useRef<HTMLDivElement>(null);
  const audience = department && department !== 'all' ? department : '';
  const key = JSON.stringify([department,category,brand,page,retry]);
  const products = batch?.key === key ? batch.products : undefined;
  const problem = error?.key === key ? error.message : '';
  const loading = !!department && !products && !problem;

  useEffect(() => {
    const controller = new AbortController();
    fetch('/brand-world/manifest.json',{signal:controller.signal}).then(response => response.ok ? response.json() : [])
      .then(data => {
        if (!controller.signal.aborted && Array.isArray(data)) setAssets(data.filter(asset =>
          typeof asset?.product_id === 'string' && typeof asset?.image_url === 'string' && asset.image_url.startsWith('/brand-world/')));
      }).catch(() => {});
    return () => controller.abort();
  },[]);

  useEffect(() => {
    if (!department) return;
    const controller = new AbortController();
    fetch('/api/v1/search',{
      method:'POST', signal:controller.signal, headers:{'Content-Type':'application/json'},
      body:JSON.stringify({query:'',page,filters:{audience:audience || undefined,category,brand,priceMode:'item'}}),
    }).then(async response => {
      if (!response.ok) throw new Error();
      const data: Results = await response.json();
      if (!controller.signal.aborted) setBatch({key,products:[...data.confirmed,...data.lastSeen,...data.unknownDelivery],total:data.total,hasMore:data.hasMore});
    }).catch(() => {
      if (!controller.signal.aborted) setError({key,message:'Couldn’t load this rack. Try again.'});
    });
    return () => controller.abort();
  },[key,department,category,brand,page,audience]);

  const previewPieces = useMemo<RackPiece[]>(() => assets.length
    ? assets.slice(0,5).map(asset => ({category:previewCategories[asset.brand_slug],asset}))
    : [
    {category:'tee',colour:'cream'},{category:'hoodie',colour:'red'},{category:'jacket',colour:'navy'},
    {category:'jeans',colour:'blue'},{category:'tee',colour:'olive'},
  ],[assets]);
  const pieces = useMemo<RackPiece[]>(() => products?.length ? products.map(product => ({
    category:categoryRegistry.some(item => item.slug === product.category) ? product.category
      : /\b(necklace|pendant)\b/i.test(product.title) ? 'pendant' : undefined,
    colour:product.selected_variant.colour,
    sleeveless:/\bsleeveless\b/i.test(product.title),
    asset:assets.find(asset => asset.product_id === product.id),
  })) : previewPieces,[products,assets,previewPieces]);

  const toolbar = useRef<HTMLDivElement>(null);
  function chooseDepartment(value: Department) {
    if (department === value) return;
    setDepartment(value);
    reset();
    if (!department) requestAnimationFrame(() => toolbar.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({preventScroll:true}));
  }

  function reset() {
    setPage(1);
    activeIndex.current = 0;
    setActive(0);
  }

  // The callback stays stable for ScrollTrigger. Direction only affects the next text entrance.
  const [onActive] = useState(() => (index: number) => {
    if (index === activeIndex.current) return;
    updateDirection.current = Math.sign(index-activeIndex.current);
    activeIndex.current = index;
    setActive(index);
  });

  const product = products?.[active] ?? products?.[0];
  const motionId = product?.id;
  useLayoutEffect(() => {
    if (!motionId || !details.current || reduceMotion()) return;
    const items = details.current.querySelectorAll('.rack-motion');
    const animation = gsap.fromTo(items,{opacity:.35,y:11*updateDirection.current,clipPath:'inset(0 0 13% 0)'},
      {opacity:1,y:0,clipPath:'inset(0 0 0% 0)',duration:.36,stagger:.034,ease:'expo.out',clearProps:'opacity,transform,clipPath'});
    return () => {animation.revert();};
  },[motionId]);

  const audienceButtons = (className: string) => <div className={className} role="group" aria-label="Shop by audience">
    {Object.entries(audiences).map(([value,label]) => <button key={value} type="button"
      aria-pressed={department === value} onClick={() => chooseDepartment(value as Department)}>{label}</button>)}
  </div>;

  return <main className="market-wrap marketplace-browse">
    <div className="market-heading">
      <div><h1>The Rack<span>.</span></h1><p>Browse independent streetwear, one piece at a time.</p></div>
      <button className="market-outline" type="button" onClick={() => onSearch(audience)}><Icon name="search"/> Text or photo search</button>
    </div>
    {department && <div className="rack-toolbar" ref={toolbar}>
      {audienceButtons('rack-audiences')}
      <div className="rack-filters">
        <label><span>Category</span><select value={category} onChange={event => {setCategory(event.target.value); reset();}}>
          <option value="">All categories</option>{orderedCategories.map(item => <option key={item.slug} value={item.slug}>{item.label}</option>)}
        </select></label>
        <label><span>Brand</span><select value={brand} onChange={event => {setBrand(event.target.value); reset();}}>
          <option value="">All brands</option>{brands.map(item => <option key={item.slug} value={item.slug}>{item.name}</option>)}
        </select></label>
      </div>
    </div>}
    <Rack pieces={pieces} dark={dark} active={active} onActive={onActive}
      enabled={!!department && !!products?.length} loading={loading} detail={<aside className="rack-detail" aria-label="Rack product details" aria-busy={loading}>
      {!department ? <div className="rack-welcome">
        <span className="rack-star"><Icon name="star"/></span>
        <h2>Who are you shopping for?</h2>
        {audienceButtons('rack-start-options')}
      </div> : loading ? <div className="rack-message" role="status"><h2>Loading the rack</h2><p>Finding pieces for your filters.</p></div>
      : problem ? <div className="rack-message" role="alert"><h2>{problem}</h2><button className="market-outline" onClick={() => setRetry(value => value+1)}>Try again</button></div>
      : product ? <>
        <div className="rack-detail-content" ref={details} aria-live="polite">
          <div className="rack-product-heading rack-motion"><span>{product.brand}</span><h2>{product.title}</h2></div>
          <div className="rack-product-visual rack-motion" key={product.id}>{visual(product)}</div>
          <div className="rack-offer rack-motion">
            <div><strong>{money(product.selected_variant.price_minor)}</strong><small>Item price</small></div>
            <p>{product.selected_variant.size ? 'Size ' + product.selected_variant.size : 'Size unknown'}<br/>{product.selected_variant.colour || 'Colour unknown'}</p>
          </div>
          <div className="rack-checked rack-motion">{offer(product)}</div>
        </div>
        <div className="rack-product-actions">{productActions(product)}</div>
      </> : <div className="rack-message"><h2>No pieces found</h2><p>Try a different category or brand.</p>
        <button className="market-outline" onClick={() => {setCategory('');setBrand('');reset();}}>Clear rack filters</button></div>}
    </aside>}/>
    {department && products?.length ? <div className="rack-pagination">
      <span>{batch?.total.toLocaleString('en-IN')} matching pieces</span>
      <div><button className="market-outline" disabled={page === 1} onClick={() => {setActive(0);activeIndex.current=0;setPage(value => value-1);}}><Icon name="left"/> Previous rack</button>
        <span>Page {page}</span>
        <button className="market-outline" disabled={!batch?.hasMore} onClick={() => {setActive(0);activeIndex.current=0;setPage(value => value+1);}}>Next rack <Icon name="right"/></button></div>
    </div> : null}
    <section className="rack-brands" aria-labelledby="rack-brands-title">
      <div><h2 id="rack-brands-title">Explore brands</h2><button type="button" className="rack-all-brands" onClick={onBrands}>Brand directory <Icon name="external"/></button></div>
      {brandsError && <p role="alert">{brandsError}</p>}
      <div className="rack-brand-list">{brands.map(item => <button type="button" key={item.slug} aria-pressed={brand === item.slug} onClick={() => {
        const next = brand === item.slug ? '' : item.slug;
        setBrand(next);
        reset();
        document.querySelector('.marketplace-browse')?.scrollIntoView({behavior:reduceMotion() ? 'instant' : 'smooth'});
      }}>{item.name}</button>)}</div>
    </section>
  </main>;
}
