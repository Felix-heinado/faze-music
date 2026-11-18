import Vue from 'vue';
import SvgIcon from '@/components/SvgIcon';

Vue.component('SvgIcon', SvgIcon);
const files = import.meta.glob('./*.svg', { query: '?raw', import: 'default', eager: true });
const sprite = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
sprite.setAttribute('aria-hidden', 'true');
sprite.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
Object.entries(files).forEach(([path, source]) => {
  const original = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;
  const symbol = document.createElementNS('http://www.w3.org/2000/svg', 'symbol');
  symbol.setAttribute('id', `icon-${path.split('/').pop().replace('.svg', '')}`);
  symbol.setAttribute('viewBox', original.getAttribute('viewBox') || '0 0 24 24');
  symbol.innerHTML = original.innerHTML;
  sprite.append(symbol);
});
document.body.append(sprite);
