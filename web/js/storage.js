// Conexión a Supabase. Usuarios, productos y ventas se guardan en la nube,
// así que la misma cuenta y los mismos datos sirven en la web y en Electron.
// La app solo llama a funciones de la base de datos (stk_*), nunca a las tablas.
const db = (() => {
  const { SUPABASE_URL, SUPABASE_ANON_KEY } = window.STOCKTIENDA_CONFIG;
  return window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
})();

// Llama a una función stk_* y devuelve su resultado o lanza un error en español.
async function rpc(name, params) {
  let res;
  try {
    res = await db.rpc(name, params);
  } catch {
    throw new Error('Sin conexión con el servidor. Revisa tu internet.');
  }
  if (res.error) {
    const msg = res.error.message || '';
    if (/Failed to fetch|NetworkError|network/i.test(msg)) throw new Error('Sin conexión con el servidor. Revisa tu internet.');
    if (/sesión expiró/i.test(msg)) window.dispatchEvent(new Event('stk:session-expired'));
    throw new Error(msg || 'Ocurrió un error. Intenta de nuevo.');
  }
  return res.data;
}
