export const normalizeSite = (site: string) => {
  try { return new URL(site).origin.toLowerCase(); } catch { return site.trim().replace(/\/+$/, '').toLowerCase(); }
};
export const siteHost = (site: string) => {
  try { return new URL(site).host; } catch { return site.replace(/^https?:\/\//, '').replace(/\/+$/, ''); }
};
