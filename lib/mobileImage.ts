// Preserve non-TMDB URLs and images already smaller than the requested size.
export function mobileImage(url: string, size: 'w342' | 'w500') {
  return url.replace(/^https:\/\/image\.tmdb\.org\/t\/p\/(original|w500|w780|w1280)\//, `https://image.tmdb.org/t/p/${size}/`);
}
