// Controlador de la interfaz.
(() => {
  const $ = (sel) => document.querySelector(sel);
  const money = new Intl.NumberFormat('es-SV', { style: 'currency', currency: 'USD' });
  const dateFmt = new Intl.DateTimeFormat('es-SV', { dateStyle: 'short', timeStyle: 'short' });
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let user = null;

  // ---------- Plataforma (web o escritorio) ----------
  const isDesktop = Boolean(window.desktop && window.desktop.isDesktop);
  document.querySelectorAll('[data-platform]').forEach((el) => {
    el.textContent = isDesktop ? 'Versión de escritorio (Electron)' : 'Versión web';
    el.classList.add(isDesktop ? 'desktop' : 'web');
  });

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.remove('show'), 2500);
  }

  function showError(form, err) {
    form.querySelector('[data-error]').textContent = err ? err.message || String(err) : '';
  }

  // Desactiva el botón de envío mientras se espera al servidor.
  async function busy(form, fn) {
    const btn = form.querySelector('[type=submit]');
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Guardando…';
    try {
      return await fn();
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  }

  // ---------- Vistas ----------
  async function render() {
    user = Auth.currentUser();
    $('#loading-view').classList.add('hidden');
    $('#auth-view').classList.toggle('hidden', Boolean(user));
    $('#app-view').classList.toggle('hidden', !user);
    if (user) {
      $('#user-name').textContent = user.fullName;
      try {
        await Promise.all([Products.load(), Sales.load()]);
      } catch (err) {
        toast(err.message);
      }
      renderProducts();
      renderSales();
    }
  }

  // ---------- Navegación Inventario / Ventas ----------
  document.querySelectorAll('.nav-btn').forEach((btn) =>
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.view').forEach((v) => v.classList.toggle('hidden', v.id !== btn.dataset.view));
    })
  );

  // ---------- Autenticación ----------
  document.querySelectorAll('.tab').forEach((tab) =>
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t === tab));
      $('#login-form').classList.toggle('hidden', tab.dataset.tab !== 'login');
      $('#register-form').classList.toggle('hidden', tab.dataset.tab !== 'register');
    })
  );

  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    showError(form);
    try {
      const u = await busy(form, () => Auth.login(Object.fromEntries(new FormData(form))));
      form.reset();
      await render();
      toast(`Bienvenido, ${u.fullName}`);
    } catch (err) {
      showError(form, err);
    }
  });

  $('#register-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    showError(form);
    try {
      const u = await busy(form, async () => {
        const created = await Auth.register(Object.fromEntries(new FormData(form)));
        // Las cuentas nuevas empiezan con el inventario de ejemplo ya cargado.
        await Products.seed(created.id).catch(() => {});
        return created;
      });
      form.reset();
      await render();
      toast(`Cuenta creada. ¡Hola, ${u.fullName}!`);
    } catch (err) {
      showError(form, err);
    }
  });

  $('#logout-btn').addEventListener('click', async () => {
    await Auth.logout();
    Products.clear();
    Sales.clear();
    render();
  });

  // ---------- Inventario ----------
  const categorySelects = [$('#filter-category'), $('#product-form [name=category]')];
  Products.CATEGORIES.forEach((c) =>
    categorySelects.forEach((s) => s.insertAdjacentHTML('beforeend', `<option>${esc(c)}</option>`))
  );

  function renderProducts() {
    const all = Products.list(user.id);
    const q = $('#search').value.trim().toLowerCase();
    const cat = $('#filter-category').value;
    const rows = all
      .filter((p) => !cat || p.category === cat)
      .filter((p) => !q || [p.name, p.code, p.supplier].some((v) => v.toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));

    $('#product-rows').innerHTML = rows
      .map((p) => {
        const low = p.stock <= p.minStock;
        return `<tr>
          <td><code>${esc(p.code)}</code></td>
          <td><strong>${esc(p.name)}</strong>${p.supplier ? `<small>${esc(p.supplier)}</small>` : ''}</td>
          <td>${esc(p.category)}</td>
          <td class="num">${money.format(p.price)}</td>
          <td class="num"><span class="pill ${low ? 'low' : 'ok'}">${p.stock}</span></td>
          <td><small>${dateFmt.format(new Date(p.updatedAt))}</small></td>
          <td class="row-actions">
            <button class="btn small" data-edit="${p.id}">Editar</button>
            <button class="btn small danger" data-delete="${p.id}">Eliminar</button>
          </td>
        </tr>`;
      })
      .join('');

    $('#empty').classList.toggle('hidden', all.length > 0);
    $('#product-count').textContent = all.length
      ? (rows.length === all.length ? `${all.length} productos` : `Mostrando ${rows.length} de ${all.length} productos`)
      : '';
    $('#stat-products').textContent = all.length;
    $('#stat-units').textContent = all.reduce((s, p) => s + p.stock, 0);
    $('#stat-value').textContent = money.format(all.reduce((s, p) => s + p.stock * p.price, 0));
    $('#stat-low').textContent = all.filter((p) => p.stock <= p.minStock).length;
  }

  $('#search').addEventListener('input', renderProducts);
  $('#filter-category').addEventListener('change', renderProducts);
  async function loadSamples() {
    toast('Cargando productos de ejemplo…');
    try {
      const added = await Products.seed(user.id);
      renderProducts();
      toast(added ? `Se agregaron ${added} productos de ejemplo` : 'Ya tienes todos los productos de ejemplo');
    } catch (err) {
      toast(err.message);
    }
  }
  $('#seed-btn').addEventListener('click', loadSamples);
  $('#seed-top-btn').addEventListener('click', loadSamples);

  // ---------- Formulario crear / editar ----------
  const dialog = $('#product-dialog');
  const form = $('#product-form');

  function openForm(product) {
    form.reset();
    showError(form);
    $('#dialog-title').textContent = product ? 'Editar producto' : 'Nuevo producto';
    form.elements.id.value = product ? product.id : '';
    if (product) {
      ['code', 'name', 'category', 'price', 'stock', 'minStock', 'supplier', 'description'].forEach((f) => {
        form.elements[f].value = product[f];
      });
    }
    dialog.showModal();
    form.elements.code.focus();
  }

  $('#new-btn').addEventListener('click', () => openForm(null));
  $('#cancel-btn').addEventListener('click', () => dialog.close());

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    showError(form);
    const data = Object.fromEntries(new FormData(form));
    try {
      if (data.id) {
        await busy(form, () => Products.update(user.id, data.id, data));
        toast('Cambios guardados');
      } else {
        await busy(form, () => Products.create(user.id, data));
        toast('Producto registrado');
      }
      dialog.close();
      renderProducts();
    } catch (err) {
      showError(form, err);
    }
  });

  $('#product-rows').addEventListener('click', async (e) => {
    const editId = e.target.dataset.edit;
    const deleteId = e.target.dataset.delete;
    if (editId) {
      openForm(Products.list(user.id).find((p) => p.id === editId));
    } else if (deleteId) {
      const p = Products.list(user.id).find((x) => x.id === deleteId);
      if (p && confirm(`¿Eliminar "${p.name}"?`)) {
        try {
          await Products.remove(user.id, deleteId);
          renderProducts();
          toast('Producto eliminado');
        } catch (err) {
          toast(err.message);
        }
      }
    }
  });

  // ---------- Ventas ----------
  Sales.PAYMENT_METHODS.forEach((m) => $('#sale-payment').insertAdjacentHTML('beforeend', `<option>${esc(m)}</option>`));

  const isToday = (iso) => new Date(iso).toDateString() === new Date().toDateString();

  function renderSales() {
    const all = Sales.list(user.id);
    const done = all.filter((s) => s.status === 'completada');
    const today = done.filter((s) => isToday(s.createdAt));

    $('#stat-sales-today').textContent = today.length;
    $('#stat-income-today').textContent = money.format(today.reduce((t, s) => t + s.total, 0));
    $('#stat-income-total').textContent = money.format(done.reduce((t, s) => t + s.total, 0));
    const units = {};
    done.forEach((s) => s.items.forEach((l) => (units[l.name] = (units[l.name] || 0) + l.qty)));
    const top = Object.entries(units).sort((a, b) => b[1] - a[1])[0];
    $('#stat-top').textContent = top ? `${top[0]} (${top[1]})` : '—';

    const q = $('#sales-search').value.trim().toLowerCase();
    const status = $('#sales-filter-status').value;
    const rows = all
      .filter((s) => !status || s.status === status)
      .filter((s) => !q || String(s.number) === q.replace('#', '') || s.customer.toLowerCase().includes(q) ||
        s.items.some((l) => l.name.toLowerCase().includes(q)))
      .sort((a, b) => b.number - a.number);

    $('#sale-rows').innerHTML = rows
      .map((s) => `<tr class="${s.status === 'anulada' ? 'cancelled' : ''}">
          <td><code>#${s.number}</code></td>
          <td><small>${dateFmt.format(new Date(s.createdAt))}</small></td>
          <td>${esc(s.customer)}</td>
          <td>${s.items.map((l) => `${l.qty}× ${esc(l.name)}`).join('<br>')}</td>
          <td>${esc(s.paymentMethod)}</td>
          <td class="num"><strong>${money.format(s.total)}</strong></td>
          <td><span class="pill ${s.status === 'anulada' ? 'low' : 'ok'}">${s.status === 'anulada' ? 'Anulada' : 'Completada'}</span></td>
          <td class="row-actions">${s.status === 'completada' ? `<button class="btn small danger" data-cancel-sale="${s.id}">Anular</button>` : ''}</td>
        </tr>`)
      .join('');
    $('#sales-empty').classList.toggle('hidden', all.length > 0);
  }

  $('#sales-search').addEventListener('input', renderSales);
  $('#sales-filter-status').addEventListener('change', renderSales);

  $('#sale-rows').addEventListener('click', async (e) => {
    const id = e.target.dataset.cancelSale;
    if (!id) return;
    const s = Sales.list(user.id).find((x) => x.id === id);
    if (s && confirm(`¿Anular la venta #${s.number}? Las existencias se devolverán al inventario.`)) {
      try {
        await Sales.cancel(user.id, id);
        renderSales();
        renderProducts();
        toast(`Venta #${s.number} anulada`);
      } catch (err) {
        alert(err.message);
      }
    }
  });

  // ---------- Formulario de nueva venta ----------
  const saleDialog = $('#sale-dialog');
  const saleForm = $('#sale-form');
  let cart = []; // [{ productId, qty }]

  function fillProductSelect() {
    const products = Products.list(user.id).sort((a, b) => a.name.localeCompare(b.name, 'es'));
    $('#sale-product').innerHTML = products.length
      ? products.map((p) => `<option value="${p.id}" ${p.stock === 0 ? 'disabled' : ''}>${esc(p.name)} — ${money.format(p.price)} (quedan ${p.stock})</option>`).join('')
      : '<option value="">No hay productos en el inventario</option>';
  }

  function renderCart() {
    const products = Products.list(user.id);
    let total = 0;
    $('#cart-rows').innerHTML = cart
      .map((c, i) => {
        const p = products.find((x) => x.id === c.productId);
        const sub = p.price * c.qty;
        total += sub;
        return `<tr>
          <td>${esc(p.name)}</td>
          <td class="num">${money.format(p.price)}</td>
          <td class="num">${c.qty}</td>
          <td class="num">${money.format(sub)}</td>
          <td class="row-actions"><button type="button" class="btn small danger" data-remove-line="${i}">Quitar</button></td>
        </tr>`;
      })
      .join('');
    $('#cart-empty').classList.toggle('hidden', cart.length > 0);
    $('#cart-total').textContent = money.format(total);
  }

  $('#new-sale-btn').addEventListener('click', () => {
    cart = [];
    $('#sale-customer').value = '';
    $('#sale-payment').value = Sales.PAYMENT_METHODS[0];
    $('#sale-qty').value = 1;
    showError(saleForm);
    fillProductSelect();
    renderCart();
    saleDialog.showModal();
  });

  $('#sale-add-btn').addEventListener('click', () => {
    showError(saleForm);
    const productId = $('#sale-product').value;
    const qty = Number($('#sale-qty').value);
    const p = Products.list(user.id).find((x) => x.id === productId);
    if (!p) return showError(saleForm, new Error('Elige un producto.'));
    if (!Number.isInteger(qty) || qty <= 0) return showError(saleForm, new Error('La cantidad debe ser un entero mayor que 0.'));
    const line = cart.find((c) => c.productId === productId);
    const inCart = line ? line.qty : 0;
    if (inCart + qty > p.stock) {
      return showError(saleForm, new Error(`Solo quedan ${p.stock} unidades de "${p.name}".`));
    }
    if (line) line.qty += qty;
    else cart.push({ productId, qty });
    $('#sale-qty').value = 1;
    renderCart();
  });

  $('#cart-rows').addEventListener('click', (e) => {
    const i = e.target.dataset.removeLine;
    if (i === undefined) return;
    cart.splice(Number(i), 1);
    renderCart();
  });

  $('#sale-cancel-btn').addEventListener('click', () => saleDialog.close());

  saleForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showError(saleForm);
    try {
      const sale = await busy(saleForm, () => Sales.create(user.id, {
        items: cart,
        customer: $('#sale-customer').value,
        paymentMethod: $('#sale-payment').value,
      }));
      saleDialog.close();
      renderSales();
      renderProducts();
      toast(`Venta #${sale.number} registrada: ${money.format(sale.total)}`);
    } catch (err) {
      showError(saleForm, err);
    }
  });

  // Si el servidor dice que la sesión expiró, vuelve a la pantalla de inicio.
  window.addEventListener('stk:session-expired', () => {
    Auth.expire();
    Products.clear();
    Sales.clear();
    render();
  });

  Auth.init().then(render, () => render());
})();
