const SYMBOLS: Record<string, string> = { TRY: '₺', USD: '$', EUR: '€', GBP: '£' };

/** "45,50 €" in Turkish, "€45.50" in English; whole amounts have no decimals. */
export function formatMoney(amount: number, currency: string, language: string): string {
  const tr = language === 'tr';
  const [whole, decimals] = (Number.isInteger(amount) ? String(amount) : amount.toFixed(2)).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, tr ? '.' : ',');
  const number = decimals ? `${grouped}${tr ? ',' : '.'}${decimals}` : grouped;
  const symbol = SYMBOLS[currency];
  return tr || !symbol ? `${number} ${symbol ?? currency}` : `${symbol}${number}`;
}
