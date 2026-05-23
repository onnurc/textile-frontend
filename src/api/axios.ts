import axios from 'axios';

const PUBLIC_PATHS = ['/api/auth/login', '/register', '/api/user/resetPassword', '/api/user/changePassword'];

// In-memory fallback for environments where localStorage is unavailable (e.g. Safari private mode).
// AuthContext calls setInMemoryToken on every login/logout so this stays in sync.
let _inMemoryToken: string | null = null;
export function setInMemoryToken(token: string | null) {
  _inMemoryToken = token;
}

function getToken(): string | null {
  try {
    return localStorage.getItem('token') ?? _inMemoryToken;
  } catch {
    return _inMemoryToken;
  }
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? '',
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = getToken();
  const url = config.url ?? '';
  const isPublic = PUBLIC_PATHS.some((p) => url.includes(p));
  
  console.log('Request:', url, 'token:', token ? 'VAR' : 'YOK', 'isPublic:', isPublic);


  if (token && !isPublic) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url: string = error.config?.url ?? '';
    const status: number = error.response?.status;
    const isPublic = PUBLIC_PATHS.some((p) => url.includes(p));

    console.warn(`[API Error] ${status} → ${url}`);

    if (status === 401 && !isPublic) {
      const token = getToken();
      if (!token) {
        setInMemoryToken(null);
        try {
          localStorage.removeItem('token');
          localStorage.removeItem('user');
        } catch { /* ignore Safari private mode errors */ }
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
