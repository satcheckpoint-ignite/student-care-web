// Supabase identifies Math test sets by the original prefix. Rename only for display.
export function displayTitle(title) {
  return title?.replace(/\b7\s*Days\s*11\s*Tests\b(?!\s+Pro Max\b)/gi, '7Days11Tests Pro Max');
}
