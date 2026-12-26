/** Game yang sedang dikembangkan di laptop, di port mana pun. */
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/;

export const allowed = (origin: string, sites: readonly string[]): boolean => sites.includes(origin) || LOCAL.test(origin);
