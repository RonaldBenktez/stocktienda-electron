// Registros del inventario. Cada usuario tiene su propia lista de productos.
const Products = (() => {
  const CATEGORIES = ['Bebidas', 'Abarrotes', 'Lácteos', 'Limpieza', 'Cuidado personal', 'Snacks', 'Otros'];
  const key = (userId) => `stk_products_${userId}`;

  const list = (userId) => Storage.get(key(userId), []);

  function validate(data, userId) {
    const p = {
      code: String(data.code || '').trim().toUpperCase(),
      name: String(data.name || '').trim(),
      category: CATEGORIES.includes(data.category) ? data.category : 'Otros',
      price: Number(data.price),
      stock: Number(data.stock),
      minStock: Number(data.minStock),
      supplier: String(data.supplier || '').trim(),
      description: String(data.description || '').trim(),
    };
    if (!p.code) throw new Error('El código es obligatorio.');
    if (!p.name) throw new Error('El nombre es obligatorio.');
    if (!Number.isFinite(p.price) || p.price < 0) throw new Error('El precio debe ser 0 o mayor.');
    if (!Number.isInteger(p.stock) || p.stock < 0) throw new Error('Las existencias deben ser un número entero, 0 o mayor.');
    if (!Number.isInteger(p.minStock) || p.minStock < 0) throw new Error('El stock mínimo debe ser un número entero, 0 o mayor.');
    const duplicate = list(userId).some((x) => x.code === p.code && x.id !== data.id);
    if (duplicate) throw new Error(`Ya existe un producto con el código ${p.code}.`);
    return p;
  }

  function create(userId, data) {
    const items = list(userId);
    const now = new Date().toISOString();
    const product = { id: crypto.randomUUID(), ...validate(data, userId), createdAt: now, updatedAt: now };
    items.push(product);
    Storage.set(key(userId), items);
    return product;
  }

  function update(userId, id, data) {
    const items = list(userId);
    const i = items.findIndex((x) => x.id === id);
    if (i === -1) throw new Error('El producto ya no existe.');
    items[i] = { ...items[i], ...validate({ ...data, id }, userId), updatedAt: new Date().toISOString() };
    Storage.set(key(userId), items);
    return items[i];
  }

  // Suma o resta existencias de varios productos a la vez (usado por las ventas).
  // changes: [{ id, delta }]. Si algún producto quedaría negativo, no cambia nada.
  function adjustStock(userId, changes) {
    const items = list(userId);
    for (const { id, delta } of changes) {
      const p = items.find((x) => x.id === id);
      if (!p) throw new Error('Uno de los productos ya no existe.');
      if (p.stock + delta < 0) throw new Error(`No hay suficientes existencias de "${p.name}" (quedan ${p.stock}).`);
      p.stock += delta;
      p.updatedAt = new Date().toISOString();
    }
    Storage.set(key(userId), items);
  }

  function remove(userId, id) {
    Storage.set(key(userId), list(userId).filter((x) => x.id !== id));
  }

  // Datos ficticios para la demostración.
  function seed(userId) {
    [
      { code: 'BEB-001', name: 'Agua purificada 600 ml', category: 'Bebidas', price: 0.5, stock: 48, minStock: 12, supplier: 'Distribuidora Ficticia S.A.' },
      { code: 'BEB-002', name: 'Jugo de naranja 1 L', category: 'Bebidas', price: 1.75, stock: 4, minStock: 6, supplier: 'Distribuidora Ficticia S.A.' },
      { code: 'ABA-010', name: 'Arroz blanco 1 lb', category: 'Abarrotes', price: 0.9, stock: 60, minStock: 20, supplier: 'Granos del Valle' },
      { code: 'ABA-011', name: 'Frijol rojo 1 lb', category: 'Abarrotes', price: 1.1, stock: 35, minStock: 15, supplier: 'Granos del Valle' },
      { code: 'LAC-005', name: 'Leche entera 1 L', category: 'Lácteos', price: 1.25, stock: 3, minStock: 10, supplier: 'Lácteos Demo' },
      { code: 'LIM-020', name: 'Detergente en polvo 500 g', category: 'Limpieza', price: 2.4, stock: 18, minStock: 5, supplier: 'Hogar Limpio' },
      { code: 'SNK-007', name: 'Galletas de chocolate', category: 'Snacks', price: 0.6, stock: 75, minStock: 24, supplier: 'Dulces Ejemplo' },
    ].forEach((p) => {
      if (!list(userId).some((x) => x.code === p.code)) create(userId, { ...p, description: '' });
    });
  }

  return { CATEGORIES, list, create, update, remove, seed, adjustStock };
})();
