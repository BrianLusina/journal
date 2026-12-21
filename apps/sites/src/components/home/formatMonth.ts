/** `2024-03-01` as `Mar 2024`, in UTC so the month doesn't move with the server's time zone. */
export function formatMonth(date: string): string {
  return new Date(date).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}
