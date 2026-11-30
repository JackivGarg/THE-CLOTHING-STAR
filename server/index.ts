import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { demo } from './demo';
import { buildSearchIndex, hasMultipleChoices, PAGE_SIZE, parseQuery, search, unsupportedQuery, type Filters, type Product } from './search';
import { interpretQuery } from './shopper-query';
import { applyReviewedCatalogue, type ReviewSnapshot } from './catalogue-reviews';
import { publishedMarketplace } from './published-marketplace';
import { loadPhotoSearch, PhotoSearchError } from './photo-search';
const app=express();
const photoPath = '/api/v1/search/photo';
const isPhotoPath = (path: string) => path.toLowerCase().replace(/\/$/, '') === photoPath;
const photoJson = express.json({limit:'6mb'});
const textJson = express.json({limit:'8kb'});
const previewPath=process.env.CATALOGUE_PREVIEW_PATH || 'data/catalogue/local-preview.json';
const preview=process.env.NODE_ENV!=='production' && process.env.CATALOGUE_LOCAL_PREVIEW!=='false' && fs.existsSync(previewPath)?JSON.parse(fs.readFileSync(previewPath,'utf8')) as {created_at:string;products:Product[]}:null;
const serverKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const mode=preview?'local-preview':process.env.SUPABASE_URL&&(process.env.SUPABASE_PUBLISHABLE_KEY || serverKey)?'catalogue':'demo';
if(preview)app.use((req,res,next)=>{const origin=req.get('origin');if(origin){try{if(!['localhost','127.0.0.1','[::1]'].includes(new URL(origin).hostname)){res.status(403).json({error:'Private preview is available from this computer only.'});return;}}catch{res.status(403).end();return;}}next();});
const supabaseKey=process.env.SUPABASE_PUBLISHABLE_KEY;
const supabase=process.env.SUPABASE_URL&&supabaseKey?createClient(process.env.SUPABASE_URL,supabaseKey,{auth:{persistSession:false}}):null;
const loadPublishedMarketplace = !preview && process.env.SUPABASE_URL && serverKey
  ? publishedMarketplace(createClient(process.env.SUPABASE_URL, serverKey, {auth:{persistSession:false}})) : null;
const reviewPath = process.env.CATALOGUE_REVIEW_PATH ?? 'data/marketplace-reviews.json';
const reviews = preview && fs.existsSync(reviewPath) ? JSON.parse(fs.readFileSync(reviewPath, 'utf8')) as ReviewSnapshot : null;
const reviewedPreview = preview && reviews ? applyReviewedCatalogue(preview.products, reviews) : null;
const localProducts = reviewedPreview?.products ?? preview?.products ?? demo;
const localIndex = buildSearchIndex(localProducts);
const encodePhoto = preview || loadPublishedMarketplace || !supabase
  ? loadPhotoSearch(process.env.PHOTO_SEARCH_MODELS || 'data/photo-search') : null;
app.use((req, res, next) => (isPhotoPath(req.path) ? photoJson : textJson)(req, res, next));
app.get('/api/v1/status',(_req,res)=>res.json({mode,cache:loadPublishedMarketplace?'30-second published snapshot':'disabled',product_count:preview?localProducts.length:null,source:preview?'Verified local collection snapshots with optional reviewed offers.':'Published Supabase catalogue',snapshot_created_at:preview?.created_at??null,
 reviewed_catalogue:reviewedPreview ? {...reviewedPreview.counts, exported_at:reviews?.exported_at} : null,
 hosted_reviewed_search:!!loadPublishedMarketplace, photo_search:!!encodePhoto}));
app.get('/api/v1/brands',async(_req,res)=>{
 try {
  if (preview || loadPublishedMarketplace) {
    const products = loadPublishedMarketplace ? (await loadPublishedMarketplace()).products : localProducts;
    const groups = new Map<string,{slug:string; name:string; product_count:number}>();
    for (const product of products) {
      const slug = product.brand_slug ?? product.brand.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const group = groups.get(slug) ?? {slug, name:product.brand, product_count:0};
      group.product_count++;
      groups.set(slug, group);
    }
    res.json({mode, brands:[...groups.values()].sort((a,b) => a.name.localeCompare(b.name))});
    return;
  }
  if(!supabase){const names=[...new Set(demo.map(p=>p.brand))];res.json({mode:'demo',brands:names.map(name=>({name,slug:name.toLowerCase().replace(/[^a-z0-9]+/g,'-')}))});return;}
  const {data,error}=await supabase.from('brands').select('slug,name').order('name');if(error)throw error;
  res.json({mode:'catalogue',brands:data??[]});
 }catch{res.status(503).json({error:'Brands are temporarily unavailable.'});}
});
app.get('/api/v1/brands/:slug/catalogue', async (req, res) => {
 const page = Number(req.query.page ?? 1);
 if (!Number.isSafeInteger(page) || page < 1 || page > 2000) {
   res.status(400).json({error:'Choose a valid catalogue page.'});
   return;
 }
 const offset = (page - 1) * PAGE_SIZE;
 try {
   let rows: Product[];
   let total: number;
   if (loadPublishedMarketplace) {
     const {products} = await loadPublishedMarketplace();
     const catalogue = products.filter(product => product.brand_slug === req.params.slug);
     total = catalogue.length;
     rows = catalogue.slice(offset, offset + PAGE_SIZE);
   } else if (supabase && !preview) {
     const {data: brand, error: brandError} = await supabase.from('brands').select('name')
       .eq('slug', req.params.slug).eq('active', true).maybeSingle();
     if (brandError) throw brandError;
     if (!brand) {
       res.status(404).json({error:'This brand has no published catalogue.'});
       return;
     }
     const {data, count, error} = await supabase.from('public_catalogue')
       .select('id,brand,title,category,source_url,image_url,observed_at,variants,synthetic', {count:'exact'})
       .eq('brand', brand.name).order('id').range(offset, offset + PAGE_SIZE - 1);
     if (error) throw error;
     rows = data as Product[];
     total = count ?? 0;
   } else {
     const catalogue = localProducts.filter(product =>
       (product.brand_slug ?? product.brand.toLowerCase().replace(/[^a-z0-9]+/g, '-')) === req.params.slug);
     total = catalogue.length;
     rows = catalogue.sort((a, b) => a.id.localeCompare(b.id)).slice(offset, offset + PAGE_SIZE);
   }
   const styles = rows.map(({id, brand, title, category, source_url, image_url, observed_at, variants}) => ({
     id, brand, title, category, source_url, image_url, observed_at,
     last_stock: variants.some(variant => variant.available === true) ? 'some_available'
       : variants.length > 0 && variants.every(variant => variant.available === false) ? 'unavailable' : 'unknown',
   }));
   res.json({styles, total, page, hasMore: offset + styles.length < total && styles.length > 0});
 } catch {
   res.status(503).json({error:'This brand’s catalogue is temporarily unavailable.'});
 }
});
app.post(['/api/v1/search', photoPath],async(req,res)=>{
 const byPhoto = isPhotoPath(req.path);
 if (byPhoto && !encodePhoto) {
   res.status(503).json({error:'Photo search is unavailable right now. Try searching by text.'});
   return;
 }
 const query = req.body?.query ?? (byPhoto ? '' : undefined);
 if (typeof query !== 'string' || query.length > 300) {
   res.status(400).json({error:'Enter a query of up to 300 characters.'}); return;
 }
 const titleSearch = req.body?.queryMode === 'title';
  const sku = !titleSearch ? /^sku\s*[: ]\s*([a-z0-9][a-z0-9._/-]{0,79})$/i.exec(query.trim())?.[1] : undefined;
  const interpretation = titleSearch || sku ? null : interpretQuery(query);
  if (interpretation) {
    if (/\b(?:no|not|without|exclude|except|or)\b/i.test(interpretation.remaining) || hasMultipleChoices(interpretation.remaining)) {
     res.status(422).json({error:'Search for one combination at a time. Choose one category, colour, size and budget.'}); return;
   }
    const unsupported = unsupportedQuery(interpretation.remaining);
   if (unsupported.length) {
     res.status(422).json({error:`I couldn’t verify these requirements: ${[...new Set(unsupported)].join(', ')}. Edit the request or use Product name if these words are part of the item’s name.`}); return;
   }
 }
  const filters: Filters = titleSearch ? {title: query.trim() || undefined, priceMode:'delivered'}
    : sku ? {sku, priceMode:'delivered'} : {...parseQuery(interpretation!.remaining), ...interpretation!.options};
  const corrections = interpretation?.corrections ?? [];
 const requested = req.body?.filters || {};
 const page = Number.isSafeInteger(req.body?.page) && req.body.page >= 1 && req.body.page <= 2000 ? req.body.page : 1;
 const favouriteBrands = Array.isArray(req.body?.favouriteBrands) ? req.body.favouriteBrands.filter((value: unknown): value is string => typeof value === 'string' && value.length <= 80).slice(0, 40) : [];
 const sort = req.body?.sort === 'price-desc' || req.body?.sort === 'price-asc' ? req.body.sort : 'recommended';
 if (requested.audience === 'men' || requested.audience === 'women' || requested.audience === 'unisex') {
   filters.audience = requested.audience;
 }
 for(const key of ['category','colour','size','theme','fit'] as const) if(typeof requested[key]==='string'&&requested[key].length<=40) filters[key]=requested[key]||undefined;
 if (typeof requested.colour === 'string' && requested.colour.length <= 40) delete filters.colours;
 if(typeof requested.brand==='string'&&requested.brand.length<=80){
  if(preview || loadPublishedMarketplace){filters.brand=requested.brand;}
  else if(supabase){const {data,error}=await supabase.from('brands').select('name').eq('slug',requested.brand).maybeSingle();if(error){res.status(503).json({error:'Brands are temporarily unavailable.'});return;} if(!data){res.json({mode:'catalogue',filters,...search([],filters,page,sort),coverage:'No published products for this brand.'});return;} filters.brand=data.name;}
  else filters.brand=demo.find(p=>p.brand.toLowerCase().replace(/[^a-z0-9]+/g,'-')===requested.brand)?.brand??requested.brand;
 }
 if(requested.priceMode==='item'||requested.priceMode==='delivered') filters.priceMode=requested.priceMode;
 if(requested.budget===null || (Number.isSafeInteger(requested.budget)&&requested.budget>0&&requested.budget<=100000000)) {
   filters.budget=requested.budget ?? undefined;
   delete filters.budgetExclusive;
 }
 if (filters.budget !== undefined && (!Number.isSafeInteger(filters.budget) || filters.budget <= 0 || filters.budget > 100000000)) {
   res.status(422).json({error:'Choose a budget between ₹1 and ₹10,00,000.'}); return;
 }
 try {
  const request = new AbortController();
  if (byPhoto) res.once('close', () => request.abort());
  const photoScore = byPhoto ? await encodePhoto!(req.body?.photo, request.signal) : undefined;
  const photoDetails = byPhoto ? {searchKind:'photo'} : {};
  if (loadPublishedMarketplace) {
    const {products, index} = await loadPublishedMarketplace();
    res.json({mode:'catalogue', filters, corrections, ...photoDetails, ...search(products, filters, page, sort, favouriteBrands, index, photoScore),
      coverage:'Published catalogue. Check the brand for current details.'});
    return;
  }
  if(supabase&&!preview){
   if (filters.colours || filters.materials || filters.excludedMaterials || filters.sku) {
     res.status(422).json({error:'This requirement needs catalogue fields that are still in private review.'});
     return;
   }
   if (filters.budget === 1 && filters.budgetExclusive) {
     res.json({mode, filters, corrections, ...search([], filters, page, sort)});
     return;
   }
   const {data,error} = await supabase.rpc('search_catalogue', {
    p_brand:filters.brand ?? null, p_category:filters.category ?? null,
    p_audience:filters.audience ?? null, p_size:filters.size ?? null,
    p_colour:filters.colour ?? null, p_budget:filters.budget === undefined ? null : filters.budget - Number(!!filters.budgetExclusive),
    p_fit:filters.fit ?? null, p_theme:filters.theme ?? null,
    p_print_theme:filters.printTheme ?? null, p_title:filters.title ?? null,
    p_design:filters.design ?? [], p_sort:sort, p_page:page, p_favourites:favouriteBrands,
   });
   if(error) throw error;
   res.json({mode, filters, corrections, ...data, coverage:'Published catalogue. Check the brand for current details.'});
   return;
  }
  res.json({mode,filters,corrections,...photoDetails,...search(localProducts,filters,page,sort,favouriteBrands,localIndex,photoScore),coverage:preview?'Prices and stock are from the dated catalogue snapshots. Check the brand for current details.':'Fictional examples only. No live products.'});
 }catch(error){
   if (res.destroyed) return;
   if (error instanceof PhotoSearchError) {
     res.status(error.status).json({error:error.message});
     return;
   }
   res.status(503).json({error:'Catalogue is temporarily unavailable. Please try again.'});
 }
});
const handlePhotoBodyError: express.ErrorRequestHandler = (error, req, res, next) => {
  if (!isPhotoPath(req.path)) return next(error);
  const tooLarge = error.type === 'entity.too.large';
  res.status(tooLarge ? 413 : 400).json({error:tooLarge ? 'Choose a photo up to 4 MB.' : 'The photo could not be read.'});
};
app.use(handlePhotoBodyError);
app.listen(Number(process.env.PORT||3001),'127.0.0.1',()=>console.log('Local API listening on 127.0.0.1'));
