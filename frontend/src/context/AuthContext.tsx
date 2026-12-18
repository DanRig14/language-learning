import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  AuthApiError,
  getCurrentUser,
  loginUser,
  registerUser,
  type LoginPayload,
  type RegisterPayload,
  type User,
} from "../api/auth";

const TOKEN_STORAGE_KEY = "learning_app_token";
const USER_CACHE_KEY = "learning_app_user_cache";

export function notifyUnauthorized(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("tulumi:unauthorized"));
  }
}

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (payload: LoginPayload) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function readCachedUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_CACHE_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const handleUnauthorized = () => {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(USER_CACHE_KEY);
      setUser(null);
    };
    window.addEventListener("tulumi:unauthorized", handleUnauthorized);
    return () => {
      window.removeEventListener("tulumi:unauthorized", handleUnauthorized);
    };
  }, []);

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) {
      setIsLoading(false);
      return;
    }

    getCurrentUser(token)
      .then((currentUser) => {
        localStorage.setItem(USER_CACHE_KEY, JSON.stringify(currentUser));
        setUser(currentUser);
      })
      .catch((err) => {
        // Only wipe the stored token when the server explicitly rejects it (401/403).
        // Never wipe a valid session due to a transient Render cold-start or network hiccup!
        if (err instanceof AuthApiError && (err.status === 401 || err.status === 403)) {
          localStorage.removeItem(TOKEN_STORAGE_KEY);
          localStorage.removeItem(USER_CACHE_KEY);
          setUser(null);
        } else {
          const cached = readCachedUser();
          if (cached) {
            setUser(cached);
          } else {
            localStorage.removeItem(TOKEN_STORAGE_KEY);
            setUser(null);
          }
        }
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, []);

  async function login(payload: LoginPayload): Promise<void> {
    const result = await loginUser(payload);
    localStorage.setItem(TOKEN_STORAGE_KEY, result.access_token);
    localStorage.setItem(USER_CACHE_KEY, JSON.stringify(result.user));
    setUser(result.user);
  }

  async function register(payload: RegisterPayload): Promise<void> {
    const result = await registerUser(payload);
    localStorage.setItem(TOKEN_STORAGE_KEY, result.access_token);
    localStorage.setItem(USER_CACHE_KEY, JSON.stringify(result.user));
    setUser(result.user);
  }

  function logout(): void {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_CACHE_KEY);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, isLoading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
