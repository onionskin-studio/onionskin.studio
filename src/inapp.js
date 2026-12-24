// Apps like LinkedIn open links in a browser of their own, where Google won't sign anyone in and an emailed sign-in link never comes back.
// outside(path): a link that opens one of our pages in the phone's own browser instead, or null if that's where we are already.
// iPhones: every real browser says "Safari/", an app's built-in one doesn't. It works from LinkedIn; X and TikTok block it, so whoever uses this needs a fallback.
export function outside(path) {
  const ua = navigator.userAgent, u = new URL(path, location.origin), rest = u.host + u.pathname + u.search;
  if (/iP(hone|ad|od)/.test(ua) && !/Safari\//.test(ua) && !navigator.standalone) return "x-safari-https://" + rest;
  if (/Android.*; wv\)/.test(ua)) return `intent://${rest}#Intent;scheme=https;S.browser_fallback_url=${encodeURIComponent(u.href)};end`;
  return null;
}
