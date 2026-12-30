// First-party acquisition on the parent-facing AMP overview and education-funds
// pages; no learning events. The build names the landing page in
// data-acquisition-source, only on those pages, and the AMP server checks it.
(() => {
  const script = document.querySelector("script[data-acquisition-endpoint]");
  if (!script || !script.dataset.acquisitionSource || script.dataset.acquisitionSource !== location.pathname) return;
  const query = new URLSearchParams(location.search);
  const ids = ["gclid", "gbraid", "wbraid", "fbclid"];
  const opaque = /^[A-Za-z0-9._~+=/-]{1,2048}$/;
  const pick = key => query.getAll(key).length === 1 && opaque.test(query.get(key)) ? query.get(key) : undefined;
  const google = Object.fromEntries(ids.slice(0, 3).map(key => [key, pick(key)]).filter(([,value]) => value));
  const fbclid = pick("fbclid");
  // Remove click IDs from the address/share URL, including when opted out.
  if (ids.some(key => query.has(key))) {
    for (const key of ids) query.delete(key);
    try { history.replaceState(history.state, "", location.pathname + (query.size ? `?${query}` : "") + location.hash); } catch {}
  }
  // The tab came from the children's games (from-games.ts): send nothing.
  if (globalThis.fromGames?.()) return;
  // Global Privacy Control is the binding opt-out. Do Not Track has no legal
  // force and is ignored, as in the AMP app and on the server (#2334).
  const optedOut = navigator.globalPrivacyControl === true;
  const clicks = [];
  if (Object.keys(google).length) clicks.push({provider:"google",identifiers:google});
  if (!optedOut && fbclid) {
    const identifiers = {fbclid};
    for (const [cookieName, field, pattern] of [["_fbc","fbc",/^fb\.[0-9]{1,3}\.[0-9]{13}\.[A-Za-z0-9._~+=/-]{1,2048}$/],["_fbp","fbp",/^fb\.[0-9]{1,3}\.[0-9]{13}\.[0-9]{1,160}$/]]) {
      const values = document.cookie.split(";").map(s=>s.trim()).filter(s=>s.startsWith(cookieName+"=")).map(s=>s.slice(cookieName.length+1));
      if (values.length === 1 && pattern.test(values[0])) identifiers[field] = values[0];
    }
    clicks.push({provider:"meta",identifiers});
  }
  if (!optedOut && !clicks.length) return;
  const labels = {};
  if (["ar-efa-launch", "az-esa-launch", "nh-efa-launch"].includes(query.get("utm_campaign"))) {
    labels.campaign = query.get("utm_campaign");
    labels.source = ["facebook","instagram","google","email","youtube"].includes(query.get("utm_source")) ? query.get("utm_source") : "direct";
    labels.medium = ["paid-social","cpc","email","organic-social"].includes(query.get("utm_medium")) ? query.get("utm_medium") : "none";
    const creative = query.get("utm_content");
    if (["az-esa-math","az-homeschool-math","shared-hook-ampd-portrait-v1","shared-hook-ampd-square-v1","shared-hook-next-portrait-v1","shared-hook-next-square-v1","az-hook-ampd-portrait-v1","az-hook-ampd-square-v1","az-hook-next-portrait-v1","az-hook-next-square-v1","efa-math","homeschool-math","efa-product-v1","efa-facebook-feed-v1","efa-facebook-vertical-v1","efa-instagram-vertical-v1", "hook-ampd-efa-v2", "hook-ampd-assessment-v2", "hook-next-efa-v2", "hook-next-assessment-v2", "hook-path-efa-v2", "hook-path-assessment-v2", "hook-ampd-up-efa-v2", "hook-ampd-up-assessment-v2", "hook-plug-efa-v2", "hook-plug-assessment-v2", "shared-map-cedar-wide-v2", "shared-map-marin-vertical-v2", "ar-map-cedar-vertical-v2", "ar-map-cedar-wide-v2", "az-map-marin-vertical-v2", "az-map-marin-wide-v2", "shared-premium-feed-v1", "ar-premium-feed-v1", "az-premium-feed-v1", "ar-premium-efa-v1", "ar-premium-homeschool-v1", "az-premium-esa-v1", "az-premium-homeschool-v1", "shared-map-marin-vertical-v5", "shared-map-marin-wide-v5", "ar-map-cedar-vertical-v5", "ar-map-cedar-wide-v5", "az-map-marin-vertical-v5", "az-map-marin-wide-v5", "shared-practice-marin-vertical-v1", "ar-practice-marin-vertical-v1", "az-practice-marin-vertical-v1", "shared-map-zoom-modus-vertical-v1", "ar-map-zoom-modus-vertical-v1", "az-map-zoom-modus-vertical-v1", "az-funded-better-math-portrait-v3", "az-funded-better-math-feed-v3", "az-funded-better-math-wide-v3", "ar-funded-whats-next-portrait-v3", "ar-funded-whats-next-feed-v3", "ar-funded-whats-next-wide-v3", "az-funded-catch-up-portrait-v3", "az-funded-catch-up-feed-v3", "az-funded-catch-up-wide-v3", "ar-funded-get-ahead-portrait-v3", "ar-funded-get-ahead-feed-v3", "ar-funded-get-ahead-wide-v3", "az-funded-less-planning-portrait-v3", "az-funded-less-planning-feed-v3", "az-funded-less-planning-wide-v3", "ar-funded-your-childs-math-portrait-v3", "ar-funded-your-childs-math-feed-v3", "ar-funded-your-childs-math-wide-v3", "az-funded-right-fit-portrait-v3", "az-funded-right-fit-feed-v3", "az-funded-right-fit-wide-v3", "ar-funded-screen-paper-portrait-v3", "ar-funded-screen-paper-feed-v3", "ar-funded-screen-paper-wide-v3", "az-funded-parent-relief-portrait-v3", "az-funded-parent-relief-feed-v3", "az-funded-parent-relief-wide-v3", "ar-funded-funded-choice-portrait-v3", "ar-funded-funded-choice-feed-v3", "ar-funded-funded-choice-wide-v3", "ar-funded-pmax-child-v1", "ar-funded-pmax-planning-v1", "az-funded-pmax-child-v1", "az-funded-pmax-planning-v1", "ar-awareness-whats-next-facebook-v1", "ar-awareness-whats-next-instagram-v1", "az-awareness-better-math-facebook-v1", "az-awareness-better-math-instagram-v1", "az-funded-better-math-portrait-v5", "az-funded-better-math-feed-v5", "az-funded-better-math-square-v5", "az-funded-better-math-wide-v5", "az-funded-better-math-responsive-v5", "az-funded-catch-up-portrait-v5", "az-funded-catch-up-feed-v5", "az-funded-catch-up-square-v5", "az-funded-catch-up-wide-v5", "az-funded-catch-up-responsive-v5", "az-funded-less-planning-portrait-v5", "az-funded-less-planning-feed-v5", "az-funded-less-planning-square-v5", "az-funded-less-planning-wide-v5", "az-funded-less-planning-responsive-v5", "az-funded-right-fit-portrait-v5", "az-funded-right-fit-feed-v5", "az-funded-right-fit-square-v5", "az-funded-right-fit-wide-v5", "az-funded-right-fit-responsive-v5", "az-funded-parent-relief-portrait-v5", "az-funded-parent-relief-feed-v5", "az-funded-parent-relief-square-v5", "az-funded-parent-relief-wide-v5", "az-funded-parent-relief-responsive-v5", "ar-funded-whats-next-portrait-v5", "ar-funded-whats-next-feed-v5", "ar-funded-whats-next-square-v5", "ar-funded-whats-next-wide-v5", "ar-funded-whats-next-responsive-v5", "ar-funded-get-ahead-portrait-v5", "ar-funded-get-ahead-feed-v5", "ar-funded-get-ahead-square-v5", "ar-funded-get-ahead-wide-v5", "ar-funded-get-ahead-responsive-v5", "ar-funded-your-childs-math-portrait-v5", "ar-funded-your-childs-math-feed-v5", "ar-funded-your-childs-math-square-v5", "ar-funded-your-childs-math-wide-v5", "ar-funded-your-childs-math-responsive-v5", "ar-funded-screen-paper-portrait-v5", "ar-funded-screen-paper-feed-v5", "ar-funded-screen-paper-square-v5", "ar-funded-screen-paper-wide-v5", "ar-funded-screen-paper-responsive-v5", "ar-funded-funded-choice-portrait-v5", "ar-funded-funded-choice-feed-v5", "ar-funded-funded-choice-square-v5", "ar-funded-funded-choice-wide-v5", "ar-funded-funded-choice-responsive-v5", "ar-product-adaptive-search-v1", "ar-product-planning-search-v1", "az-product-adaptive-search-v1", "az-product-planning-search-v1", "ar-product-in-action", "az-product-in-action", "ar-staircase-01-what-if-madeline", "ar-staircase-02-world-of-math", "ar-staircase-03-path-grows-paul", "ar-staircase-04-path-opens-madeline", "az-staircase-01-what-if-madeline", "az-staircase-02-world-of-math", "az-staircase-03-path-grows-paul", "az-staircase-04-path-opens-madeline", "nh-efa-adaptive-v1"].includes(creative)) labels.creative = creative;
  }
  try {
    void fetch(script.dataset.acquisitionEndpoint, {
      method:"POST", credentials:"include", referrerPolicy:"no-referrer", keepalive:true,
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify(optedOut ? {optOut:true} : {clicks,sourcePath:location.pathname,...(labels.campaign ? {labels} : {})}),
    }).catch(()=>{});
  } catch { /* Acquisition never blocks trying or buying the product. */ }
})();
