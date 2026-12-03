// Ventas. Al registrar una venta se descuentan las existencias del inventario;
// al anularla se devuelven. Cada venta guarda una copia del nombre y precio de
// cada producto, para que el historial no cambie si luego se edita el producto.
const Sales = (() => {
  const PAYMENT_METHODS = ['Efectivo', 'Tarjeta', 'Transferencia'];
  const key = (userId) => `stk_sales_${userId}`;

  const list = (userId) => Storage.get(key(userId), []);

  function create(userId, { items, customer, paymentMethod }) {
    if (!items || items.length === 0) throw new Error('Agrega al menos un producto a la venta.');
    const products = Products.list(userId);

    const lines = items.map(({ productId, qty }) => {
      const p = products.find((x) => x.id === productId);
      qty = Number(qty);
      if (!p) throw new Error('Uno de los productos ya no existe.');
      if (!Number.isInteger(qty) || qty <= 0) throw new Error('Las cantidades deben ser enteros mayores que 0.');
      return { productId, code: p.code, name: p.name, price: p.price, qty, subtotal: round(p.price * qty) };
    });

    // Descuenta existencias (lanza error y no cambia nada si no alcanza).
    Products.adjustStock(userId, lines.map((l) => ({ id: l.productId, delta: -l.qty })));

    const all = list(userId);
    const sale = {
      id: crypto.randomUUID(),
      number: all.reduce((m, s) => Math.max(m, s.number), 0) + 1,
      customer: String(customer || '').trim() || 'Cliente general',
      paymentMethod: PAYMENT_METHODS.includes(paymentMethod) ? paymentMethod : 'Efectivo',
      items: lines,
      total: round(lines.reduce((s, l) => s + l.subtotal, 0)),
      status: 'completada',
      createdAt: new Date().toISOString(),
    };
    all.push(sale);
    Storage.set(key(userId), all);
    return sale;
  }

  function cancel(userId, saleId) {
    const all = list(userId);
    const sale = all.find((s) => s.id === saleId);
    if (!sale || sale.status === 'anulada') return;
    // Devuelve al inventario solo los productos que todavía existen.
    const existing = new Set(Products.list(userId).map((p) => p.id));
    Products.adjustStock(
      userId,
      sale.items.filter((l) => existing.has(l.productId)).map((l) => ({ id: l.productId, delta: l.qty }))
    );
    sale.status = 'anulada';
    sale.cancelledAt = new Date().toISOString();
    Storage.set(key(userId), all);
  }

  function round(n) {
    return Math.round(n * 100) / 100;
  }

  return { PAYMENT_METHODS, list, create, cancel };
})();
