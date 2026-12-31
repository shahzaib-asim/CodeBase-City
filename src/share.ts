/** The address of a city, optionally with one file selected. */
export function shareSearch(repo: string | null, file: string | null) {
  if (!repo) return '';
  const params = new URLSearchParams({ repo });
  if (file) params.set('file', file);
  return `?${params.toString().replaceAll('%2F', '/')}`;
}
