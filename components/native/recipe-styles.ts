// The site's own visual recipe, written by the design stage and owned by the
// site's engineer from then on. PageRenderer links it in every page's <head>.
// The page's geometry is the platform's layout kit (app/frame.css); the site's
// look is this recipe and the styles its engineer writes. Rules that fetch,
// execute or cover the page are not allowed in it.
export const recipeStyles: string = ":root{--background:#ECEDEF;--surface:#FFFFFF;--text:#17191C;--accent:#C22933;--on-accent:#FFFFFF;--secondary:#39464D;--line:#D3D6DA;--radius:14px;--radius-btn:8px;} body{background:var(--background);color:var(--text);font-family:'Instrument Sans',system-ui,sans-serif;} h1,h2,h3{font-family:'Onest',system-ui,sans-serif;font-weight:700;letter-spacing:-0.015em;} .ss-primary{background:var(--accent);color:var(--on-accent);border-radius:var(--radius-btn);} .ss-primary:not([aria-disabled='true']):hover{background:#A81F29;} .ss-primary:active{transform:translateY(2px);} .chip[aria-pressed='true']{background:var(--text);color:#fff;} .readout{font-size:14px;color:var(--secondary);}";
