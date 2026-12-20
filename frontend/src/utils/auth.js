import { jwtDecode } from 'jwt-decode';

export const ROLES = {
  SALARIE: 'salarie',
  MANAGER: 'manager',
  RH: 'rh',
  SECURITE: 'securite',
  DIRECTION: 'direction',
};

export const LIBELLES_ROLES = {
  salarie: 'Salarié',
  manager: 'Manager',
  rh: 'Administrateur RH',
  securite: 'Responsable sécurité',
  direction: 'Direction',
};

const CLE = 'sirh-token';

export const getToken = () => localStorage.getItem(CLE);

export const setToken = (token) => localStorage.setItem(CLE, token);

// --- Utilisateur connecté (contenu du token), ou null si absent / expiré
export const getUser = () => {
  const token = getToken();
  if (!token) return null;
  try {
    const user = jwtDecode(token);
    if (user.exp && user.exp * 1000 < Date.now()) {
      localStorage.removeItem(CLE);
      return null;
    }
    return user;
  } catch (err) {
    localStorage.removeItem(CLE);
    return null;
  }
};

export const logout = () => {
  localStorage.removeItem(CLE);
  window.location.assign('/connexion');
};
