import {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import categoryRegistry from '../catalogue-categories.json';
import './style.css';
import './discovery.css';
import {Garment} from './Garment';
import {Icon, RackMarketplace} from './RackMarketplace';

type Variant = {id?: string; size: string | null; colour: string | null; price_minor: number; available?: boolean | null; source_options?: Record<string, string>; observed_at?: string | null; offer_state?: 'ready' | 'last_seen' | 'review_pending' | 'unavailable' | 'preorder' | 'unknown'};
export type Audience = 'men' | 'women' | 'unisex';
export type Product = {id: string; brand: string; title: string; category?: string; source_url?: string | null; image_url?: string | null; observed_at?: string | null; selected_variant: Variant; synthetic?: boolean; audience?: Audience | null; audiences?: Audience[]; match_reason?: string};
export type Results = {mode: string; searchKind?: 'photo'; filters: Record<string, string | number | boolean | string[]>; confirmed: Product[]; unknownDelivery: Product[]; lastSeen: Product[]; coverage: string; total: number; page: number; hasMore: boolean; corrections?: {from: string; to: string}[]};
export type Brand = {slug: string; name: string; product_count?: number};
type Style = Pick<Product, 'id' | 'title' | 'category' | 'image_url' | 'source_url' | 'observed_at'> & {
  last_stock: 'some_available' | 'unavailable' | 'unknown';
};
type BrandCatalogue = {styles: Style[]; total: number; hasMore: boolean};
type SearchForm = {
  query: string; queryMode: 'requirements' | 'title'; audience: Audience | ''; category: string; brand: string; size: string;
  colour: string; budget: string; priceMode: 'delivered' | 'item'; sort: 'recommended' | 'price-asc' | 'price-desc'; photo: File | null;
};
const initial: SearchForm = {query:'', queryMode:'requirements', audience:'', category:'', brand:'', size:'', colour:'', budget:'', priceMode:'delivered', sort:'recommended', photo:null};
const audiences = {men:'Men', women:'Women', unisex:'Unisex'} as const;
const categories: Record<string, string> = Object.fromEntries(
  categoryRegistry.map(category => [category.slug, category.label])
);
const colours = ['Black','White','Blue','Red','Green','Brown','Pink','Beige','Grey','Navy','Cream','Olive','Purple','Yellow','Orange','Maroon','Indigo','Charcoal'];
const money = (minor: number) => '₹' + (minor / 100).toLocaleString('en-IN');
const motion = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
const sameChoice = (left: Product, right: Product) =>
  left.id === right.id && left.selected_variant.id === right.selected_variant.id;

function readPhoto(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const bytes = typeof reader.result === 'string' ? reader.result.split(',')[1] : undefined;
      if (bytes) resolve(bytes);
      else reject(new Error('The photo could not be read.'));
    };
    reader.onerror = () => reject(new Error('The photo could not be read.'));
    reader.readAsDataURL(file);
  });
}

function OfferCheck({product}: {product: Product}) {
  const variant = product.selected_variant;
  const observed = variant.observed_at ?? product.observed_at;
  const time = observed ? new Date(observed) : null;
  const status = variant.offer_state === 'unknown' ? 'Fulfilment unverified'
    : variant.offer_state === 'review_pending' ? 'Newer check pending review'
    : variant.offer_state === 'preorder' ? 'Preorder'
    : variant.offer_state === 'unavailable' ? 'Recorded unavailable' : null;
  return <p className="checked-time">{time && Number.isFinite(time.valueOf()) ?
    <>Last checked <time dateTime={time.toISOString()}>{time.toLocaleString('en-IN', {
      day:'numeric', month:'short', year:'numeric', hour:'numeric', minute:'2-digit', timeZone:'Asia/Kolkata', timeZoneName:'short',
    })}</time></> : 'Stock date unavailable'}{status && <> · {status}</>}</p>;
}

function Arrow() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.5"/></svg>;
}

function ProductVisual({product}: {product: Pick<Product, 'title' | 'category' | 'image_url'>}) {
  const [failed, setFailed] = useState(false);
  return product.image_url && !failed
    ? <img className="product-photo" src={product.image_url} alt={product.title} onError={() => setFailed(true)} loading="lazy"/>
    : <><Garment category={product.category ?? 'tee'} tone="#9da595"/><span>Illustration · photo unavailable</span></>;
}

function AllStyles({brand, onSearch}: {brand: Brand; onSearch: () => void}) {
  const [page, setPage] = useState(1);
  const [catalogue, setCatalogue] = useState<BrandCatalogue | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/v1/brands/' + encodeURIComponent(brand.slug) + '/catalogue?page=' + page, {signal:controller.signal})
      .then(async response => {
        if (!response.ok) throw new Error('Catalogue unavailable');
        const data: BrandCatalogue = await response.json();
        if (!controller.signal.aborted) setCatalogue(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('Couldn’t load this catalogue page.');
      });
    return () => controller.abort();
  }, [brand.slug, page]);

  function changePage(next: number) {
    setCatalogue(null);
    setError('');
    setPage(next);
    document.getElementById('brand-styles-title')?.focus();
  }

  return <section className="brand-styles" aria-labelledby="brand-styles-title" aria-busy={!catalogue && !error}>
    <div className="section-heading">
      <div><h2 id="brand-styles-title" tabIndex={-1}>{brand.name} · All catalogued styles</h2>
        {catalogue && <p>{catalogue.total.toLocaleString('en-IN')} styles · Includes styles without saved stock</p>}</div>
      <button className="finder-clear" onClick={onSearch}>Shop this brand <Arrow/></button>
    </div>
    {error ? <p role="alert">{error}</p> : !catalogue ? <p role="status">Loading styles…</p> : null}
    {catalogue?.styles.length ? <div className="product-grid">{catalogue.styles.map(style => <article className="product" key={style.id}>
      <div className="product-art"><ProductVisual product={style}/></div>
      <h3>{style.title}</h3>
      <p className="variant-info">{style.last_stock === 'unavailable' ? 'Unavailable in saved records'
        : style.last_stock === 'some_available' ? 'Sizes were available in saved records' : 'Stock status unknown'}</p>
      {style.observed_at && <p className="checked-time">Listing last seen {new Date(style.observed_at).toLocaleDateString('en-IN', {day:'numeric', month:'short', year:'numeric', timeZone:'Asia/Kolkata'})}</p>}
      {style.source_url && <a className="merchant-link" href={style.source_url} target="_blank" rel="noopener noreferrer">View at brand <Arrow/></a>}
    </article>)}</div> : null}
    {catalogue?.total === 0 && <p>There are no catalogued styles for this brand.</p>}
    {(page > 1 || catalogue?.hasMore) && <nav className="results-footer" aria-label="Catalogue pages">
      <button className="finder-clear" disabled={page === 1} onClick={() => changePage(page - 1)}>Previous</button>
      <span>Page {page}</span>
      <button className="finder-clear" disabled={!catalogue?.hasMore} onClick={() => changePage(page + 1)}>Next</button>
    </nav>}
  </section>;
}

function ProductCard({product, added, full, toggle, saved, toggleSaved}: {product: Product; added: boolean; full: boolean; toggle: () => void; saved: boolean; toggleSaved: () => void}) {
  const variant = product.selected_variant;
  const extraOptions = Object.entries(variant.source_options ?? {}).filter(([name]) => !/^(size|colou?r)$/i.test(name));
  return <article className="product">
    <div className="product-art"><ProductVisual key={product.image_url} product={product}/></div>
    <div className="product-meta"><span>{product.brand}</span>{product.audience && <span>{audiences[product.audience]}</span>}{product.audiences?.length && <span>{product.audiences.map(value => audiences[value]).join(' / ')}</span>}{product.synthetic && <span>Example</span>}</div>
    <h3>{product.title}</h3>
    {product.match_reason && <p>{product.match_reason}</p>}
    <p className="product-price">{money(variant.price_minor)} <small>item price</small></p>
    <p className="variant-info">{variant.size ? 'Size ' + variant.size : 'Size unknown'} · {variant.colour || 'Colour unknown'}</p>
    {extraOptions.length > 0 && <p className="variant-info">{extraOptions.map(([name,value]) => name + ': ' + value).join(' · ')}</p>}
    <OfferCheck product={product}/>
    <div className="result-actions">
      {product.source_url && !product.synthetic && <a className="merchant-link" href={product.source_url} target="_blank" rel="noopener noreferrer">View at brand <Arrow/></a>}
      <button className="card-compare" type="button" aria-pressed={saved} onClick={toggleSaved}>{saved ? 'Saved ✓' : 'Save'}</button>
      <button className="card-compare" type="button" disabled={full && !added} aria-pressed={added} aria-label={'Compare ' + product.title} onClick={toggle}>{added ? 'Added ✓' : '+ Compare'}</button>
    </div>
  </article>;
}

function App() {
  const [view, setView] = useState<'browse' | 'search' | 'brands'>('browse');
  const [searchMethod, setSearchMethod] = useState<'text' | 'photo'>('text');
  const [dark, setDark] = useState(() => {
    try {
      const saved = localStorage.getItem('star-theme');
      if (saved === 'dark' || saved === 'light') return saved === 'dark';
    } catch {}
    return matchMedia('(prefers-color-scheme: dark)').matches;
  });
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try {localStorage.setItem('star-theme', dark ? 'dark' : 'light');} catch {}
  },[dark]);
  const [form, setForm] = useState<SearchForm>(initial);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [brandsError, setBrandsError] = useState('');
  const [catalogueBrand, setCatalogueBrand] = useState<Brand | null>(null);
  const [result, setResult] = useState<Results | null>(null);
  const [submitted, setSubmitted] = useState<SearchForm | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState('');
  const [photoAvailable, setPhotoAvailable] = useState<boolean | null>(null);
  const [compare, setCompare] = useState<Product[]>([]);
  const [savedProducts, setSavedProducts] = useState<Product[]>(() => {
    try {
      const value: unknown = JSON.parse(localStorage.getItem('star-saved-products') || '[]');
      if (!Array.isArray(value)) return [];
      return value.filter((item): item is Product => item && typeof item === 'object' &&
        typeof item.id === 'string' && typeof item.title === 'string' &&
        item.selected_variant && typeof item.selected_variant.id === 'string' &&
        Number.isSafeInteger(item.selected_variant.price_minor) &&
        (item.source_url == null || (typeof item.source_url === 'string' && /^https:\/\//.test(item.source_url))));
    } catch { return []; }
  });
  const [following, setFollowing] = useState<string[]>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem('star-brands') || '[]');
      return Array.isArray(saved) ? saved.filter(value => typeof value === 'string') : [];
    } catch { return []; }
  });
  const request = useRef<AbortController | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!form.photo) {
      setPhotoPreview(null);
      return;
    }
    const url = URL.createObjectURL(form.photo);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  },[form.photo]);
  const update = <K extends keyof SearchForm>(key: K, value: SearchForm[K]) => {
    setForm(current => ({...current, [key]:value}));
    setError('');
  };

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/v1/status', {signal:controller.signal}).then(async response => {
      if (response.ok) setPhotoAvailable((await response.json()).photo_search === true);
    }).catch(() => {});
    fetch('/api/v1/brands', {signal:controller.signal}).then(async response => {
      if (!response.ok) throw Error('Brand list unavailable');
      const data = await response.json();
      setBrands(data.brands ?? []);
      setMode(data.mode ?? '');
    }).catch(() => {
      if (!controller.signal.aborted) setBrandsError('Brand list is unavailable right now. You can still search across the catalogue.');
    });
    return () => { controller.abort(); request.current?.abort(); };
  }, []);

  function navigate(target: 'browse' | 'search' | 'brands', section?: string) {
    setView(target);
    requestAnimationFrame(() => {
      if (section) document.getElementById(section)?.scrollIntoView({behavior:'instant', block:'start'});
      else window.scrollTo({top:0, behavior:'instant'});
    });
  }

  async function run(values: SearchForm, page = 1) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    if (page === 1) {
      setForm(values);
      setResult(null);
      setSubmitted(null);
    }
    setView('search');
    setSearchMethod(values.photo ? 'photo' : 'text');
    setLoading(true);
    setError('');
    try {
      const photo = values.photo ? await readPhoto(values.photo) : undefined;
      if (controller.signal.aborted) return;
      const response = await fetch(values.photo ? '/api/v1/search/photo' : '/api/v1/search', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        signal:controller.signal,
        body:JSON.stringify({
          query:values.query.trim(), queryMode:values.queryMode, page, sort:values.sort, photo,
          favouriteBrands:brands.filter(brand => following.includes(brand.slug)).map(brand => brand.name),
          filters:{
            brand:values.brand || undefined, category:values.category || undefined, audience:values.audience || undefined,
            size:values.size.trim() || undefined, colour:values.colour || undefined,
            budget:values.budget ? Math.round(Number(values.budget) * 100) : undefined,
            priceMode:values.priceMode,
          },
        }),
      });
      if (!response.headers.get('content-type')?.includes('application/json')) throw Error('The catalogue connection is unavailable. Try again in a moment.');
      const data: Results & {error?: string} = await response.json();
      if (!response.ok) throw Error(data.error || 'Search is temporarily unavailable. Try again.');
      if (controller.signal.aborted) return;
      setResult(previous => page > 1 && previous
        ? {...data, confirmed:[...previous.confirmed,...data.confirmed], unknownDelivery:[...previous.unknownDelivery,...data.unknownDelivery], lastSeen:[...previous.lastSeen,...data.lastSeen]}
        : data);
      setSubmitted(values);
      if (page === 1) requestAnimationFrame(() => {
        const heading = document.getElementById('results-title');
        heading?.focus({preventScroll:true});
        heading?.scrollIntoView({behavior:'instant', block:'start'});
      });
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Search is unavailable.');
    } finally {
      if (request.current === controller && !controller.signal.aborted) setLoading(false);
    }
  }

  function browseBrand(slug: string) {
    setSearchMethod('text');
    navigate('search','find-your-fit');
    void run({...initial, audience:form.audience, brand:slug});
  }

  function toggleFollow(slug: string) {
    request.current?.abort();
    setLoading(false);
    setResult(null);
    setSubmitted(null);
    const next = following.includes(slug) ? following.filter(value => value !== slug) : [...following,slug];
    setFollowing(next);
    try { localStorage.setItem('star-brands', JSON.stringify(next)); } catch {}
  }

  function toggleSaved(product: Product) {
    if (!product.selected_variant.id) return;
    setSavedProducts(current => {
      const exists = current.some(item => sameChoice(item, product));
      const next = exists
        ? current.filter(item => !sameChoice(item, product))
        : [...current, product];
      try { localStorage.setItem('star-saved-products', JSON.stringify(next)); } catch {}
      return next;
    });
  }

  function toggleCompare(product: Product) {
    setCompare(current => current.some(item => sameChoice(item, product))
      ? current.filter(item => !sameChoice(item, product))
      : current.length < 3 ? [...current, product] : current);
  }

  const shown = (result?.confirmed.length ?? 0) + (result?.unknownDelivery.length ?? 0) + (result?.lastSeen.length ?? 0);
  const pendingEdits = submitted && Object.keys(initial).some(key => form[key as keyof SearchForm] !== submitted[key as keyof SearchForm]);
  const chips = result ? Object.entries(result.filters).flatMap(([key,value]) => {
    if (value == null || key === 'priceMode' || key === 'budgetExclusive' || (key === 'colour' && result.filters.colours)) return [];
    if (key === 'budget') return [(result.filters.budgetExclusive ? 'Under ' : 'Up to ') + money(Number(value)) + (result.filters.priceMode === 'item' ? ' item price' : ' delivered')];
    if (key === 'size') return ['Size ' + value];
    if (key === 'category') return [categories[String(value)] ?? String(value)];
    if (key === 'colours' && Array.isArray(value)) return [value.join(' or ')];
    if (key === 'materials' && Array.isArray(value)) return value;
    if (key === 'excludedMaterials' && Array.isArray(value)) return value.map(material => 'Without ' + material);
    if (key === 'sku') return ['SKU ' + value];
    if (key === 'audience') return [value === 'unisex' ? 'Unisex' : (audiences[value as Audience] ?? value) + ' + unisex'];
    if (key === 'title') return ['Name: ' + value];
    if (key === 'printTheme') return [String(value) + ' print'];
    if (key === 'theme' && result.filters.printTheme === value) return [];
    return [String(value)];
  }) : [];

  function cards(products: Product[]) {
    return <div className="product-grid">{products.map(product => <ProductCard key={product.id} product={product}
      added={compare.some(item => sameChoice(item, product))} full={compare.length >= 3} toggle={() => toggleCompare(product)}
      saved={savedProducts.some(item => sameChoice(item, product))}
      toggleSaved={() => toggleSaved(product)}/>)}</div>;
  }

  function switchSearch(next: 'text' | 'photo') {
    if (next === searchMethod) return;
    request.current?.abort();
    setLoading(false);
    setResult(null);
    setSubmitted(null);
    setSearchMethod(next);
    setForm(current => ({...current, photo:null, queryMode:'requirements'}));
    setError('');
  }

  return <>
    <header className="site-header">
      <a className="wordmark" href="/" onClick={event => {event.preventDefault();navigate('browse');}}><Icon name="star"/><span>THE CLOTHING<br/><b>STAR</b></span></a>
      <nav aria-label="Main navigation">
        <button aria-current={view === 'browse' ? 'page' : undefined} onClick={() => navigate('browse')}>The Rack</button>
        <button aria-current={view === 'search' ? 'page' : undefined} onClick={() => navigate('search')}>Search</button>
        <button aria-current={view === 'brands' ? 'page' : undefined} onClick={() => navigate('brands')}>Brands</button>
      </nav>
      <button type="button" className="theme-switch" aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'} onClick={() => setDark(value => !value)}><Icon name={dark ? 'sun' : 'moon'}/></button>
    </header>
    {view === 'browse' ? <RackMarketplace brands={brands} brandsError={brandsError} dark={dark}
      onSearch={audience => {update('audience',audience); navigate('search');}} onBrands={() => navigate('brands')}
      offer={product => <OfferCheck product={product}/>} visual={product => <ProductVisual key={product.image_url} product={product}/>}
      productActions={product => {
        const saved = savedProducts.some(item => sameChoice(item,product));
        const compared = compare.some(item => sameChoice(item,product));
        return <>
          {product.source_url && !product.synthetic && <a className="rack-merchant" href={product.source_url} target="_blank" rel="noopener noreferrer">View at brand <Icon name="external"/></a>}
          <button type="button" className="market-outline" disabled={!product.selected_variant.id} aria-pressed={saved} onClick={() => toggleSaved(product)}>{saved ? 'Saved' : 'Save'}</button>
          <button type="button" className="market-outline" disabled={compare.length >= 3 && !compared} aria-pressed={compared} onClick={() => toggleCompare(product)}>{compared ? 'Added' : 'Compare'}</button>
        </>;
      }}/>
    : view === 'search' ? <main className="marketplace-search">
      <section className="search-section" id="find-your-fit" aria-labelledby="find-title">
        <div className="search-intro">
          <h1 id="find-title">Find your fit<span>.</span></h1>
          <p>Search across the catalogue, then narrow by size, colour and budget.</p>
          <div className="search-method" role="group" aria-label="Search method">
            <button type="button" aria-pressed={searchMethod === 'text'} onClick={() => switchSearch('text')}><Icon name="search"/> Text</button>
            <button type="button" aria-pressed={searchMethod === 'photo'} onClick={() => switchSearch('photo')}><Icon name="camera"/> Photo</button>
          </div>
        </div>
        <form className="finder-form" onSubmit={event => {event.preventDefault(); if (searchMethod === 'text' || form.photo) void run(form);}}>
          <fieldset className="audience-choice"><legend>Who are you shopping for?</legend>
            {(['','men','women','unisex'] as const).map(value => <label key={value}>
              <input type="radio" name="audience" value={value} checked={form.audience === value} onChange={() => update('audience', value)}/>
              <span>{value ? audiences[value] : 'Anyone'}</span>
            </label>)}
            <p>{form.audience === 'unisex' ? 'Shows items the brand labels unisex.' : form.audience
              ? 'Includes items labelled unisex. Items without a clear label are excluded.'
              : 'Browse all items, or specify men, women or unisex in your request.'}</p>
          </fieldset>
          {searchMethod === 'text' && <fieldset className="search-mode"><legend>Search by</legend>
            <label><input type="radio" name="query-mode" checked={form.queryMode === 'requirements'} onChange={() => update('queryMode','requirements')}/> What I want</label>
            <label><input type="radio" name="query-mode" checked={form.queryMode === 'title'} onChange={() => update('queryMode','title')}/> Product name</label>
          </fieldset>}
          {searchMethod === 'photo' && <div className="finder-photo">
            <label className="finder-photo-picker">
              <Icon name="camera"/>
              <span>{form.photo ? 'Change photo' : 'Add a clothing photo'}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" disabled={loading || photoAvailable === false}
                aria-describedby="photo-help" onChange={event => {
                  const photo = event.currentTarget.files?.[0];
                  event.currentTarget.value = '';
                  if (!photo) return;
                  if (photo.size > 4 * 1024 * 1024) {
                    setError('Choose a photo up to 4 MB.');
                    return;
                  }
                  if (!['image/jpeg','image/png','image/webp'].includes(photo.type)) {
                    setError('Choose a JPEG, PNG or WebP image.');
                    return;
                  }
                  update('photo', photo);
                }}/>
            </label>
            {form.photo && <div className="finder-photo-selection">
              {photoPreview && <img src={photoPreview} alt="Selected search photo"/>}
              <span>{form.photo.name}</span>
              <button type="button" className="finder-clear" onClick={() => update('photo',null)}>Remove</button>
            </div>}
            <p id="photo-help" className="finder-help">{photoAvailable === false
              ? 'Photo search is unavailable for this catalogue.'
              : 'JPEG, PNG or WebP up to 4 MB. The server discards your photo after the search.'}</p>
          </div>}
          <label htmlFor="find">{searchMethod === 'photo' ? 'Add details (optional)' : form.queryMode === 'title' ? 'Product name' : 'What are you looking for?'}</label>
          <input className="finder-input" id="find" value={form.query} onChange={event => update('query',event.target.value)}
            maxLength={300} placeholder={form.queryMode === 'title' ? 'Tomato Girl' : 'Hoodie under ₹1,500, size M'}/>
          <div className="search-filters">
            <label>Category<select value={form.category} onChange={event => update('category',event.target.value)}>
              <option value="">From search or any</option>{Object.entries(categories).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
            </select></label>
            <label>Brand<select value={form.brand} onChange={event => update('brand',event.target.value)}>
              <option value="">All brands</option>{brands.map(brand => <option key={brand.slug} value={brand.slug}>{brand.name}</option>)}
            </select></label>
            <label>Size<input list="catalogue-sizes" value={form.size} maxLength={24} placeholder="e.g. M or 32" onChange={event => update('size',event.target.value)}/></label>
            <datalist id="catalogue-sizes">{['XS','S','M','L','XL','2XL','3XL','28','30','32','34','36','38'].map(size => <option key={size} value={size}/>)}</datalist>
            <label>Colour<select value={form.colour} onChange={event => update('colour',event.target.value)}>
              <option value="">From search or any</option>{colours.map(colour => <option key={colour} value={colour.toLowerCase()}>{colour}</option>)}
            </select></label>
            <label>Max budget (₹)<input type="number" min="1" max="1000000" step="1" value={form.budget} placeholder="From search or any" onChange={event => update('budget',event.target.value)}/></label>
            <label>Budget covers<select value={form.priceMode} onChange={event => update('priceMode',event.target.value as SearchForm['priceMode'])}>
              <option value="delivered">Item + delivery</option><option value="item">Item price only</option>
            </select></label>
          </div>
          <p className="finder-help">Filters you set here take priority over details typed in the search.</p>
          {brandsError && <p className="finder-help">{brandsError}</p>}
          {error && !result && <p role="alert" className="error-message">{error}</p>}
          <div className="finder-actions">
            <button className="finder-submit" disabled={loading || (searchMethod === 'photo' && (!form.photo || photoAvailable === false))}>{loading && !result ? 'Searching…' : form.photo ? 'Find similar clothes' : 'Search catalogue'} <Arrow/></button>
            <button type="button" className="finder-clear" onClick={() => {
              request.current?.abort(); setLoading(false); setForm(initial); setError(''); setResult(null); setSubmitted(null);
            }}>Clear search</button>
          </div>
          {searchMethod === 'text' && <div className="search-examples">{['Hoodie under 1500 size M','Jeans size 32','Black T-shirt'].map(query =>
            <button type="button" key={query} disabled={loading} onClick={() => void run({...initial,audience:form.audience,query})}>{query}</button>)}</div>}
        </form>
      </section>
      {(result || loading) && <section id="results" className="results-section" aria-busy={loading} aria-labelledby="results-title">
        <div className="section-heading">
          <div><h2 id="results-title" tabIndex={-1}>{result ? result.total.toLocaleString('en-IN') + (result.total === 1 ? ' match' : ' matches') : 'Searching the catalogue'}</h2>
            {result && <p>{result.coverage}{result.total > 0 && ' Product photos may show another colour.'}</p>}</div>
          {result && submitted && <div className="results-tools"><button type="button" className="finder-clear" onClick={() => navigate('search','find-your-fit')}>Edit search ↑</button><label className="budget-control">Sort by
            <select value={submitted.sort} disabled={loading || !!pendingEdits} onChange={event => void run({...submitted, sort:event.target.value as SearchForm['sort']})}>
              <option value="recommended">{result.searchKind === 'photo' ? 'Closest match' : 'Recommended'}</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option>
            </select>
          </label></div>}
        </div>
        {!!result?.corrections?.length && <p>Showing results for {result.corrections.map(correction => correction.to).join(', ')}.</p>}
        {chips.length > 0 && <div className="filter-chips" aria-label="Applied filters">{chips.map((chip,index) => <span key={chip+index}>{chip}</span>)}</div>}
        {result && submitted?.sort === 'recommended' && result.total > 0 && <details className="ranking-note">
          <summary>Why these items first?</summary>
          <p>{result.searchKind === 'photo'
            ? 'Photo search compares your image with garment types and colours recorded in the catalogue.'
            : 'Search uses product names, descriptions and catalogue evidence. Direct matches appear before related designs within each availability group. Followed brands can move higher among equally relevant matches.'}</p>
        </details>}
        {pendingEdits && <p className="source-notice">You’ve changed the filters. Search again to update these results.</p>}
        {result?.confirmed.length ? cards(result.confirmed) : null}
        {result?.lastSeen.length ? <div className="delivery-group"><h3>Last seen at the brand</h3><p>Price and availability need checking. Delivery costs may also apply.</p>{cards(result.lastSeen)}</div> : null}
        {result?.unknownDelivery.length ? <div className="delivery-group"><h3>Delivery cost unknown</h3>
          <p>These item prices are within your budget. Check shipping with the brand before deciding.</p>
          {cards(result.unknownDelivery)}
        </div> : null}
        {loading && <p className="loading-state" role="status">{result ? 'Loading more matches…' : 'Finding matching items…'}</p>}
        {!loading && result?.total === 0 && <div className="empty-state"><h3>No matches for this combination.</h3>
          <p>{result.filters.audience ? 'Audience filters use brand labels. Try Anyone to include items without an audience label, or adjust size, colour or budget.' : 'Try another size or colour, remove a filter, or change your budget.'}</p>
          <button type="button" className="finder-clear" onClick={() => navigate('search','find-your-fit')}>Edit search ↑</button>
        </div>}
        {error && result && <p role="alert" className="error-message">{error}</p>}
        {!!shown && result && <div className="results-footer">
          <span>Showing {shown} of {result.total.toLocaleString('en-IN')}</span>
          {result.hasMore && submitted && <button className="finder-clear" disabled={loading || !!pendingEdits} onClick={() => void run(submitted,result.page+1)}>Show 5 more</button>}
        </div>}
      </section>}
    </main> : <main className="brand-page">
      <div className="brand-title"><h1>Brands<span>.</span></h1><p>Browse each catalogue and follow the labels you want to see more often.</p></div>
      {brandsError && <p role="alert">{brandsError}</p>}
      <div className="brand-grid">{brands.map(brand => <article id={'brand-'+brand.slug} className={catalogueBrand?.slug === brand.slug ? 'brand-tile selected' : 'brand-tile'} key={brand.slug}>
        <div><h2>{brand.name}</h2><button className="follow-button" aria-pressed={following.includes(brand.slug)} onClick={() => toggleFollow(brand.slug)}>{following.includes(brand.slug) ? 'Following' : 'Follow'}</button></div>
        <p>{brand.product_count != null ? brand.product_count.toLocaleString('en-IN') + ' collected products' : 'Explore this label'}</p>
        <button className="text-link" onClick={() => {
          setCatalogueBrand(brand);
          requestAnimationFrame(() => {
            const title = document.getElementById('brand-styles-title');
            title?.focus({preventScroll:true});
            title?.scrollIntoView({behavior:motion(), block:'start'});
          });
        }}>All catalogued styles <Arrow/></button>
      </article>)}</div>
      {catalogueBrand && <AllStyles key={catalogueBrand.slug} brand={catalogueBrand} onSearch={() => browseBrand(catalogueBrand.slug)}/>}
    </main>}
    {savedProducts.length > 0 && <details className="comparison" aria-label="Saved products">
      <summary>Saved products <span>{savedProducts.length}</span></summary>
      <div className="comparison-heading"><h2>Your saved choices</h2></div>
      <p className="checked-time">Saved prices and availability can change. Check the brand before buying.</p>
      <div className="comparison-items">{savedProducts.map(product => <article key={product.id + ':' + product.selected_variant.id}>
        <button className="remove-item" onClick={() => toggleSaved(product)} aria-label={'Remove saved '+product.title}>×</button>
        <span>{product.brand}</span><h3>{product.title}</h3><b>{money(product.selected_variant.price_minor)}</b>
        <p>{product.selected_variant.size || 'Size unknown'} · {product.selected_variant.colour || 'Colour unknown'}</p>
        {product.selected_variant.source_options && <p>{Object.entries(product.selected_variant.source_options).map(([name,value]) => name + ': ' + value).join(' · ')}</p>}
        {product.source_url && !product.synthetic && <a href={product.source_url} target="_blank" rel="noopener noreferrer">View at brand <Arrow/></a>}
      </article>)}</div>
    </details>}
    {compare.length > 0 && <details className="comparison" aria-label="Product comparison">
      <summary>Compare selected items <span>{compare.length}/3</span></summary>
      <div className="comparison-heading"><h2>Compare your picks</h2><button onClick={() => setCompare([])}>Clear all</button></div>
      <div className="comparison-items">{compare.map(product => <article key={product.id + ':' + product.selected_variant.id}>
        <button className="remove-item" onClick={() => toggleCompare(product)} aria-label={'Remove '+product.title}>×</button>
        <span>{product.brand}</span><h3>{product.title}</h3><b>{money(product.selected_variant.price_minor)}</b>
        <p>{product.selected_variant.size || 'Size unknown'} · {product.selected_variant.colour || 'Colour unknown'}</p>
        {product.selected_variant.source_options && <p>{Object.entries(product.selected_variant.source_options).map(([name,value]) => name + ': ' + value).join(' · ')}</p>}
        <OfferCheck product={product}/>
        <small>Delivery / returns: check brand</small>
        {product.source_url && <a href={product.source_url} target="_blank" rel="noopener noreferrer">View at brand <Arrow/></a>}
      </article>)}</div>
    </details>}
    <footer id="about"><a className="wordmark" href="/" onClick={event => {event.preventDefault();navigate('browse');}}><Icon name="star"/> THE CLOTHING <b>STAR</b></a>
      <small>{mode.includes('preview') ? 'Local catalogue preview · recorded observations' : mode === 'demo' ? 'Fictional demonstration' : 'Independent streetwear discovery'}</small>
    </footer>
  </>;
}
createRoot(document.getElementById('root')!).render(<App/>);
