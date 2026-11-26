
/**
 * Fetches the current ETH to USD exchange rate from CoinGecko API.
 * Returns null when the rate can't be obtained: callers show it as unavailable
 * instead of substituting a made-up value.
 */
export const fetchExchangeRate = async (): Promise<number | null> => {
  try {
    const response = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd');
    if (!response.ok) return null;
    const data = await response.json();
    const rate = data?.ethereum?.usd;
    return typeof rate === 'number' && Number.isFinite(rate) && rate > 0 ? rate : null;
  } catch (error) {
    console.error('Error fetching exchange rate:', error);
    return null;
  }
};

/**
 * Calculate the reverse exchange rate (USDT to ETH)
 */
export const calculateReverseRate = (rate: number | null): number | null => {
  return rate !== null && rate > 0 ? 1 / rate : null;
};

/**
 * Calculate estimated result based on input amount, rate and direction.
 * Returns null when there is no amount or the rate is unavailable.
 */
export const calculateEstimatedResult = (
  amount: string,
  exchangeRate: number | null,
  reverseExchangeRate: number | null,
  direction: 'eth_to_usdt' | 'usdt_to_eth'
): number | null => {
  const rate = direction === 'eth_to_usdt' ? exchangeRate : reverseExchangeRate;
  if (rate === null) return null;
  if (amount && !isNaN(parseFloat(amount))) {
    return parseFloat(amount) * rate;
  }
  return null;
};
