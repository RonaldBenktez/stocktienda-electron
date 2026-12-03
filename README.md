# StockTienda — Inventario de tienda (web + escritorio)

Laboratorio 3. Aplicación para llevar el inventario de una tienda pequeña. Tiene una **versión web** publicada en línea y una **versión de escritorio** hecha con **Electron**. Las dos usan la misma interfaz (carpeta `web/`).

**Versión web:** https://ronaldbenktez.github.io/stocktienda-electron/

## Funciones

- **Registro de usuarios e inicio de sesión** con usuario y contraseña. La misma cuenta sirve en la web y en la app de escritorio. Las contraseñas se guardan en el servidor con bcrypt y cada sesión usa un token aleatorio.
- **Formulario de productos** para crear y editar registros con estos campos: código (SKU), nombre, categoría, precio, existencias, stock mínimo, proveedor y descripción.
- **Persistencia en la nube:** productos y ventas se guardan en una base de datos PostgreSQL de Supabase. Los datos son los mismos en la web y en Electron, y se conservan al cerrar la aplicación. Cada usuario ve solo sus datos: la app no puede leer las tablas directamente, solo llamar a funciones de la base de datos que validan la sesión.
- **Ventas:** registro de ventas con varios productos, cliente y método de pago. Cada venta descuenta las existencias del inventario y no deja vender más de lo que hay. Historial con búsqueda, ingresos del día, producto más vendido y opción de anular una venta (devuelve las existencias).
- Búsqueda, filtro por categoría, aviso de stock bajo y resumen del valor del inventario.
- Botón "Cargar ejemplos", que agrega unos 50 productos ficticios en todas las categorías para la demostración.


## Requisitos

- [Node.js](https://nodejs.org/) 18 o superior
- Git

## Base de datos (Supabase)

La app del repositorio ya está conectada a un proyecto de Supabase, así que no hace falta configurar nada para probarla.

Para usar tu propia base de datos:
1. Crea un proyecto en [supabase.com](https://supabase.com).
2. En **SQL Editor**, pega y ejecuta [`supabase/schema.sql`](supabase/schema.sql). Crea las tablas `stk_users`, `stk_sessions`, `stk_products` y `stk_sales`, y las funciones `stk_*` que usa la app.
3. Copia la **Project URL** y la clave **publishable** (o anon) en [`web/js/config.js`](web/js/config.js).

## Cómo ejecutar

```bash
git clone https://github.com/RonaldBenktez/stocktienda-electron.git
cd stocktienda-electron
npm install
```

### Versión de escritorio (Electron)

```bash
npm start
```

Se abre la ventana de StockTienda. En la parte superior aparece la etiqueta "Versión de escritorio (Electron)".

> Si `npm start` dice que Electron no está instalado correctamente, ejecuta `node node_modules/electron/install.js` (algunas versiones de npm bloquean el script que descarga Electron) y vuelve a intentar.

### Versión web en local

```bash
npm run web
```

Abre http://localhost:5173. También puedes usar la versión publicada (enlace arriba).

### Generar el ejecutable para Windows (opcional)

```bash
npm run dist
```

El archivo `.exe` portable queda en la carpeta `dist/`.

## Estructura

```
web/                 Interfaz compartida (se publica como versión web)
  index.html
  css/styles.css
  js/config.js       URL y anon key de Supabase
  js/storage.js      Cliente de Supabase
  js/auth.js         Registro, inicio y cierre de sesión
  js/products.js     Crear, editar y eliminar productos; validaciones
  js/sales.js        Registrar y anular ventas; descuenta existencias
  vendor/supabase.js Librería supabase-js
supabase/schema.sql  Tablas y funciones de la base de datos
  js/app.js          Controlador de la interfaz
electron/
  main.js            Proceso principal: crea la ventana y carga web/index.html
  preload.js         Expone a la interfaz que corre en escritorio
.github/workflows/pages.yml   Publica web/ en GitHub Pages en cada push a main
```

## Publicación de la versión web

Cada push a `main` ejecuta el workflow `Publicar versión web`, que sube la carpeta `web/` a GitHub Pages.
