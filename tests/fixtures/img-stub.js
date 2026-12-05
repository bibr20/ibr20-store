// Test image stub: deterministic SVG "product photo" for https://img.test/* (offline tests only)
module.exports = function svgFor(url){
  const n = (/p(\d+)/.exec(url)||[,0])[1]|0;
  const hues=['#c9a77f','#a67c52','#d8c3a5','#8b6a52','#b89270','#e3d3bf'];
  const c=hues[n%hues.length];
  const shapes=[
    `<rect x="70" y="120" width="260" height="22" rx="4" fill="#6b4a33"/><rect x="85" y="142" width="14" height="110" fill="#6b4a33"/><rect x="301" y="142" width="14" height="110" fill="#6b4a33"/><rect x="230" y="150" width="70" height="60" rx="4" fill="#7b573d"/>`,
    `<rect x="150" y="70" width="100" height="110" rx="10" fill="#6b4a33"/><rect x="135" y="175" width="130" height="22" rx="6" fill="#7b573d"/><rect x="145" y="197" width="12" height="70" fill="#6b4a33"/><rect x="243" y="197" width="12" height="70" fill="#6b4a33"/>`,
    `<ellipse cx="200" cy="140" rx="140" ry="28" fill="#6b4a33"/><rect x="190" y="150" width="20" height="110" fill="#6b4a33"/><rect x="140" y="255" width="120" height="12" rx="6" fill="#7b573d"/>`,
    `<rect x="60" y="150" width="280" height="20" rx="4" fill="#6b4a33"/><rect x="75" y="170" width="12" height="90" fill="#6b4a33"/><rect x="313" y="170" width="12" height="90" fill="#6b4a33"/><rect x="20" y="120" width="40" height="140" rx="6" fill="#7b573d"/><rect x="340" y="120" width="40" height="140" rx="6" fill="#7b573d"/>`,
    `<rect x="80" y="90" width="240" height="150" rx="14" fill="none" stroke="#6b4a33" stroke-width="12"/><line x1="80" y1="165" x2="320" y2="165" stroke="#7b573d" stroke-width="10"/><rect x="80" y="240" width="12" height="30" fill="#6b4a33"/><rect x="308" y="240" width="12" height="30" fill="#6b4a33"/>`,
    `<rect x="185" y="70" width="30" height="200" fill="#6b4a33"/><rect x="120" y="100" width="160" height="14" fill="#7b573d"/><rect x="130" y="170" width="140" height="14" fill="#7b573d"/><circle cx="160" cy="88" r="16" fill="#66745d"/><circle cx="240" cy="158" r="16" fill="#66745d"/>`];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="320" viewBox="0 0 400 320"><rect width="400" height="320" fill="${c}" opacity=".35"/><rect y="268" width="400" height="52" fill="#000" opacity=".04"/>${shapes[n%shapes.length]}</svg>`;
};
