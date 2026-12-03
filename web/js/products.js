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

  // Datos ficticios para la demostración (no repite códigos que ya existan).
  const SAMPLE = [
    // código, nombre, categoría, precio, existencias, stock mínimo, proveedor
    ['BEB-001', 'Agua purificada 600 ml', 'Bebidas', 0.50, 48, 12, 'Distribuidora Ficticia S.A.'],
    ['BEB-002', 'Jugo de naranja 1 L', 'Bebidas', 1.75, 4, 6, 'Distribuidora Ficticia S.A.'],
    ['BEB-003', 'Refresco de cola 2 L', 'Bebidas', 2.25, 30, 10, 'Bebidas del Norte'],
    ['BEB-004', 'Refresco de limón 600 ml', 'Bebidas', 0.85, 42, 12, 'Bebidas del Norte'],
    ['BEB-005', 'Té frío de durazno 500 ml', 'Bebidas', 1.10, 20, 8, 'Bebidas del Norte'],
    ['BEB-006', 'Bebida energizante 473 ml', 'Bebidas', 1.95, 5, 6, 'Distribuidora Ficticia S.A.'],
    ['BEB-007', 'Café molido 250 g', 'Bebidas', 3.50, 14, 5, 'Café de Altura Demo'],
    ['BEB-008', 'Agua mineral 1.5 L', 'Bebidas', 1.00, 25, 10, 'Distribuidora Ficticia S.A.'],
    ['ABA-010', 'Arroz blanco 1 lb', 'Abarrotes', 0.90, 60, 20, 'Granos del Valle'],
    ['ABA-011', 'Frijol rojo 1 lb', 'Abarrotes', 1.10, 35, 15, 'Granos del Valle'],
    ['ABA-012', 'Azúcar blanca 2 lb', 'Abarrotes', 1.60, 40, 15, 'Granos del Valle'],
    ['ABA-013', 'Aceite vegetal 1 L', 'Abarrotes', 3.25, 18, 8, 'Alimentos Demo'],
    ['ABA-014', 'Harina de maíz 1 kg', 'Abarrotes', 1.45, 26, 10, 'Alimentos Demo'],
    ['ABA-015', 'Pasta spaghetti 400 g', 'Abarrotes', 0.95, 33, 12, 'Alimentos Demo'],
    ['ABA-016', 'Sal refinada 1 kg', 'Abarrotes', 0.55, 22, 8, 'Alimentos Demo'],
    ['ABA-017', 'Atún en agua 140 g', 'Abarrotes', 1.35, 7, 10, 'Conservas Ejemplo'],
    ['ABA-018', 'Sardinas en salsa de tomate', 'Abarrotes', 1.05, 15, 8, 'Conservas Ejemplo'],
    ['ABA-019', 'Salsa de tomate 400 g', 'Abarrotes', 1.20, 19, 8, 'Conservas Ejemplo'],
    ['ABA-020', 'Huevos (cartón de 30)', 'Abarrotes', 5.75, 9, 4, 'Granja Ficticia'],
    ['ABA-021', 'Pan de caja blanco', 'Abarrotes', 2.10, 12, 6, 'Panadería Demo'],
    ['ABA-022', 'Consomé de pollo (cubos x8)', 'Abarrotes', 0.75, 28, 10, 'Alimentos Demo'],
    ['LAC-005', 'Leche entera 1 L', 'Lácteos', 1.25, 3, 10, 'Lácteos Demo'],
    ['LAC-006', 'Leche deslactosada 1 L', 'Lácteos', 1.40, 16, 8, 'Lácteos Demo'],
    ['LAC-007', 'Queso fresco 1 lb', 'Lácteos', 3.00, 6, 5, 'Lácteos Demo'],
    ['LAC-008', 'Crema ácida 500 ml', 'Lácteos', 2.15, 11, 5, 'Lácteos Demo'],
    ['LAC-009', 'Yogur de fresa 1 L', 'Lácteos', 2.50, 8, 5, 'Lácteos Demo'],
    ['LAC-010', 'Mantequilla 250 g', 'Lácteos', 2.35, 2, 4, 'Lácteos Demo'],
    ['LIM-020', 'Detergente en polvo 500 g', 'Limpieza', 2.40, 18, 5, 'Hogar Limpio'],
    ['LIM-021', 'Lejía (cloro) 1 L', 'Limpieza', 1.15, 24, 8, 'Hogar Limpio'],
    ['LIM-022', 'Jabón para platos 750 ml', 'Limpieza', 1.85, 13, 6, 'Hogar Limpio'],
    ['LIM-023', 'Desinfectante lavanda 1 L', 'Limpieza', 2.20, 10, 6, 'Hogar Limpio'],
    ['LIM-024', 'Papel higiénico (4 rollos)', 'Limpieza', 2.60, 21, 8, 'Papelera Ejemplo'],
    ['LIM-025', 'Bolsas para basura (10 u)', 'Limpieza', 1.50, 4, 6, 'Papelera Ejemplo'],
    ['LIM-026', 'Esponja de cocina (3 u)', 'Limpieza', 1.25, 17, 6, 'Hogar Limpio'],
    ['CUI-030', 'Jabón de tocador 110 g', 'Cuidado personal', 0.80, 36, 12, 'Cuidado Total Demo'],
    ['CUI-031', 'Shampoo 400 ml', 'Cuidado personal', 3.95, 9, 5, 'Cuidado Total Demo'],
    ['CUI-032', 'Pasta dental 100 ml', 'Cuidado personal', 1.70, 20, 8, 'Cuidado Total Demo'],
    ['CUI-033', 'Desodorante en barra', 'Cuidado personal', 2.85, 12, 5, 'Cuidado Total Demo'],
    ['CUI-034', 'Toallas húmedas (80 u)', 'Cuidado personal', 2.30, 3, 5, 'Cuidado Total Demo'],
    ['CUI-035', 'Cepillo dental', 'Cuidado personal', 1.20, 15, 6, 'Cuidado Total Demo'],
    ['SNK-007', 'Galletas de chocolate', 'Snacks', 0.60, 75, 24, 'Dulces Ejemplo'],
    ['SNK-008', 'Papas fritas 150 g', 'Snacks', 1.50, 28, 10, 'Dulces Ejemplo'],
    ['SNK-009', 'Maní salado 100 g', 'Snacks', 0.75, 31, 12, 'Dulces Ejemplo'],
    ['SNK-010', 'Chocolate en barra 45 g', 'Snacks', 0.90, 40, 15, 'Dulces Ejemplo'],
    ['SNK-011', 'Gomitas surtidas 100 g', 'Snacks', 0.65, 6, 10, 'Dulces Ejemplo'],
    ['SNK-012', 'Palomitas para microondas', 'Snacks', 1.10, 14, 6, 'Dulces Ejemplo'],
    ['OTR-040', 'Baterías AA (4 u)', 'Otros', 3.40, 10, 4, 'Ferretería Demo'],
    ['OTR-041', 'Encendedor', 'Otros', 0.50, 50, 15, 'Ferretería Demo'],
    ['OTR-042', 'Velas blancas (6 u)', 'Otros', 1.80, 8, 4, 'Ferretería Demo'],
    ['OTR-043', 'Fósforos (caja x10)', 'Otros', 0.90, 19, 6, 'Ferretería Demo'],
    ['OTR-044', 'Recarga telefónica $5', 'Otros', 5.00, 100, 20, 'Telefonía Ejemplo'],
  ];

  function seed(userId) {
    const items = list(userId);
    const codes = new Set(items.map((x) => x.code));
    const now = new Date().toISOString();
    let added = 0;
    for (const [code, name, category, price, stock, minStock, supplier] of SAMPLE) {
      if (codes.has(code)) continue;
      items.push({ id: crypto.randomUUID(), code, name, category, price, stock, minStock, supplier, description: '', createdAt: now, updatedAt: now });
      added++;
    }
    Storage.set(key(userId), items);
    return added;
  }

  return { CATEGORIES, list, create, update, remove, seed, adjustStock };
})();
