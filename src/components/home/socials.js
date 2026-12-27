/** Keeps only links that point to an actual profile, not just "https://instagram.com". */
export function realSocials(list) {
  return (Array.isArray(list) ? list : []).filter((s) => {
    try {
      return new URL(s.url).pathname.length > 1;
    } catch {
      return false;
    }
  });
}
