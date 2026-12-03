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

  // ---------- Vistas ----------
  function render() {
    user = Auth.currentUser();
    $('#auth-view').classList.toggle('hidden', Boolean(user));
    $('#app-view').classList.toggle('hidden', !user);
    if (user) {
      $('#user-name').textContent = user.fullName;
      renderProducts();
    }
  }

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
      const u = await Auth.login(Object.fromEntries(new FormData(form)));
      form.reset();
      render();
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
      const u = await Auth.register(Object.fromEntries(new FormData(form)));
      form.reset();
      render();
      toast(`Cuenta creada. ¡Hola, ${u.fullName}!`);
    } catch (err) {
      showError(form, err);
    }
  });

  $('#logout-btn').addEventListener('click', () => {
    Auth.logout();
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
    $('#stat-products').textContent = all.length;
    $('#stat-units').textContent = all.reduce((s, p) => s + p.stock, 0);
    $('#stat-value').textContent = money.format(all.reduce((s, p) => s + p.stock * p.price, 0));
    $('#stat-low').textContent = all.filter((p) => p.stock <= p.minStock).length;
  }

  $('#search').addEventListener('input', renderProducts);
  $('#filter-category').addEventListener('change', renderProducts);
  $('#seed-btn').addEventListener('click', () => {
    Products.seed(user.id);
    renderProducts();
    toast('Productos de ejemplo cargados');
  });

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

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    try {
      if (data.id) {
        Products.update(user.id, data.id, data);
        toast('Cambios guardados');
      } else {
        Products.create(user.id, data);
        toast('Producto registrado');
      }
      dialog.close();
      renderProducts();
    } catch (err) {
      showError(form, err);
    }
  });

  $('#product-rows').addEventListener('click', (e) => {
    const editId = e.target.dataset.edit;
    const deleteId = e.target.dataset.delete;
    if (editId) {
      openForm(Products.list(user.id).find((p) => p.id === editId));
    } else if (deleteId) {
      const p = Products.list(user.id).find((x) => x.id === deleteId);
      if (p && confirm(`¿Eliminar "${p.name}"?`)) {
        Products.remove(user.id, deleteId);
        renderProducts();
        toast('Producto eliminado');
      }
    }
  });

  render();
})();
