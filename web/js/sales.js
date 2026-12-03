// Ventas, guardadas en la tabla stk_sales de Supabase. Registrar y anular se
// hacen con funciones de la base de datos (stk_sale_create / stk_sale_cancel)
// que descuentan o devuelven existencias en la misma transacción.
const Sales = (() => {
  const PAYMENT_METHODS = ['Efectivo', 'Tarjeta', 'Transferencia'];
  let cache = [];

  const normalize = (s) => ({
    ...s,
    total: Number(s.total),
    items: s.items.map((l) => ({ ...l, price: Number(l.price), subtotal: Number(l.subtotal) })),
  });

  const list = () => cache;

  async function load() {
    cache = (await rpc('stk_sales_list', { p_token: Auth.token() })).map(normalize);
    return cache;
  }

  async function create(_userId, { items, customer, paymentMethod }) {
    if (!items || items.length === 0) throw new Error('Agrega al menos un producto a la venta.');
    const sale = await rpc('stk_sale_create', {
      p_token: Auth.token(),
      p_items: items.map((i) => ({ product_id: i.productId, qty: Number(i.qty) })),
      p_customer: customer || '',
      p_payment: paymentMethod,
    });
    await Promise.all([load(), Products.load()]);
    return normalize(sale);
  }

  async function cancel(_userId, saleId) {
    await rpc('stk_sale_cancel', { p_token: Auth.token(), p_sale_id: saleId });
    await Promise.all([load(), Products.load()]);
  }

  const clear = () => { cache = []; };

  return { PAYMENT_METHODS, list, load, create, cancel, clear };
})();
