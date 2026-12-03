// Registro e inicio de sesión. El servidor guarda las contraseñas con bcrypt
// y entrega un token de sesión, que se guarda en este equipo para no tener
// que iniciar sesión cada vez.
const Auth = (() => {
  const TOKEN_KEY = 'stk_token';
  let user = null;

  const token = () => localStorage.getItem(TOKEN_KEY);

  async function init() {
    if (!token()) return null;
    try {
      user = await rpc('stk_me', { p_token: token() });
      if (!user) localStorage.removeItem(TOKEN_KEY);
    } catch {
      user = null;
    }
    return user;
  }

  function start(session) {
    localStorage.setItem(TOKEN_KEY, session.token);
    user = session.user;
    return user;
  }

  async function register({ fullName, username, password, confirm }) {
    if (password !== confirm) throw new Error('Las contraseñas no coinciden.');
    return start(await rpc('stk_register', { p_username: username, p_full_name: fullName, p_password: password }));
  }

  async function login({ username, password }) {
    return start(await rpc('stk_login', { p_username: username, p_password: password }));
  }

  async function logout() {
    const t = token();
    localStorage.removeItem(TOKEN_KEY);
    user = null;
    if (t) await rpc('stk_logout', { p_token: t }).catch(() => {});
  }

  function expire() {
    localStorage.removeItem(TOKEN_KEY);
    user = null;
  }

  const currentUser = () => user;

  return { init, register, login, logout, expire, currentUser, token };
})();
