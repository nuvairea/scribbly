export function formatStamp(timestamp: number): string {
  const d = new Date(timestamp);
  const now = new Date();
  const weekday = d.toLocaleDateString('en-US', { weekday: 'short' });
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const sameYear = d.getFullYear() === now.getFullYear();
  const sameMonth = sameYear && d.getMonth() === now.getMonth();

  let day = `${weekday} ${d.getDate()}`;
  if (!sameMonth) day += ` ${d.toLocaleDateString('en-US', { month: 'short' })}`;
  if (!sameYear) day += ` ${d.getFullYear()}`;

  return `${day} · ${time}`;
}
