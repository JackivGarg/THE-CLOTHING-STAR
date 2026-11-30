import {useId} from 'react';
import {garmentFits,garmentLayout} from './garment-fits';

export function GarmentPoster({asset}: {asset: {brand_slug:string; image_url:string; title:string}}) {
  const id = useId();
  const fit = garmentFits[asset.brand_slug];
  if (!fit) return null;
  const {left, top, right, bottom} = garmentLayout(fit);
  const pad = (right - left) * .13;
  return <svg className="world-poster-garment" role="img" aria-label={asset.title}
    viewBox={`${left - pad} ${top - pad} ${right - left + pad * 2} ${bottom - top + pad * 2}`}>
    <defs><clipPath id={id}><polygon points={fit.outline.map(point => point.join(',')).join(' ')}/></clipPath></defs>
    <g transform={fit.angle ? `rotate(${-fit.angle * 180 / Math.PI} ${fit.collar.join(' ')})` : undefined}>
      <image href={asset.image_url} width={fit.size[0]} height={fit.size[1]} clipPath={`url(#${id})`}/>
    </g>
  </svg>;
}
