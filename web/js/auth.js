// Registro e inicio de sesión. Las contraseñas no se guardan en texto plano:
// se guarda un hash SHA-256 de (sal aleatoria + contraseña).
const Auth = (() => {
  const USERS_KEY = 'stk_users';
  const SESSION_KEY = 'stk_session';

  const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

  async function hash(password, salt) {
    const data = new TextEncoder().encode(salt + ':' + password);
    return toHex(await crypto.subtle.digest('SHA-256', data));
  }

  const users = () => Storage.get(USERS_KEY, []);
  const normalize = (u) => u.trim().toLowerCase();

  async function register({ fullName, username, password, confirm }) {
    username = normalize(username);
    fullName = fullName.trim();
    if (!fullName) throw new Error('Escribe tu nombre.');
    if (!/^[a-z0-9_.]{3,30}$/.test(username)) throw new Error('Usuario inválido: 3 a 30 letras, números, punto o guion bajo.');
    if (password.length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres.');
    if (password !== confirm) throw new Error('Las contraseñas no coinciden.');
    const list = users();
    if (list.some((u) => u.username === username)) throw new Error('Ese usuario ya existe.');

    const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
    const user = {
      id: crypto.randomUUID(),
      username,
      fullName,
      salt,
      passwordHash: await hash(password, salt),
      createdAt: new Date().toISOString(),
    };
    list.push(user);
    Storage.set(USERS_KEY, list);
    startSession(user);
    return publicUser(user);
  }

  async function login({ username, password }) {
    const user = users().find((u) => u.username === normalize(username));
    if (!user || (await hash(password, user.salt)) !== user.passwordHash) {
      throw new Error('Usuario o contraseña incorrectos.');
    }
    startSession(user);
    return publicUser(user);
  }

  function startSession(user) {
    Storage.set(SESSION_KEY, { userId: user.id, startedAt: new Date().toISOString() });
  }

  function currentUser() {
    const session = Storage.get(SESSION_KEY, null);
    if (!session) return null;
    const user = users().find((u) => u.id === session.userId);
    return user ? publicUser(user) : null;
  }

  function logout() {
    Storage.remove(SESSION_KEY);
  }

  const publicUser = ({ id, username, fullName }) => ({ id, username, fullName });

  return { register, login, logout, currentUser };
})();
