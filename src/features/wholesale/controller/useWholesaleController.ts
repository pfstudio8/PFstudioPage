import { useState } from 'react';
import {
  buildWholesaleQuoteUrl,
  calculateWholesaleQuote,
  QUICK_QUANTITIES,
  WHOLESALE_PERKS,
  WHOLESALE_PRODUCTS,
} from '../model/wholesale.model';

export function useWholesaleController() {
  const [selectedId, setSelectedId] = useState<string>('taza');
  const [qty, setQty] = useState<number>(30);

  const quote = calculateWholesaleQuote(selectedId, qty);
  const whatsappUrl = buildWholesaleQuoteUrl(quote);

  return {
    selectedId,
    qty,
    quote,
    whatsappUrl,
    products: WHOLESALE_PRODUCTS,
    quickQuantities: QUICK_QUANTITIES,
    perks: WHOLESALE_PERKS,
    setSelectedId,
    setQty,
  };
}
