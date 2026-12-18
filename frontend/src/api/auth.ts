import { API_BASE as API_BASE_URL } from "./base";

export interface User {
  id: string;
  email: string;
  username: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface RegisterPayload {
  email: string;
  username: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export class AuthApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "AuthApiError";
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const maxAttempts = method === "GET" ? 3 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          ...options.headers,
        },
      });
    } catch {
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, attempt * 700));
        continue;
      }
      throw new AuthApiError(
        "Unable to reach the Tulumi server right now. Please try again in a moment.",
        0
      );
    }

    if (
      method === "GET" &&
      (response.status === 502 || response.status === 503 || response.status === 504) &&
      attempt < maxAttempts
    ) {
      await new Promise((r) => setTimeout(r, attempt * 700));
      continue;
    }

    if (!response.ok) {
      let message = "Something went wrong. Please try again.";
      try {
        const errorData = (await response.json()) as { detail?: unknown };
        if (typeof errorData.detail === "string") {
          message = errorData.detail;
        } else if (Array.isArray(errorData.detail) && errorData.detail[0]?.msg) {
          message = String(errorData.detail[0].msg);
        }
      } catch {
        // Fall back to default error message when response body is not JSON.
      }
      throw new AuthApiError(message, response.status);
    }

    return (await response.json()) as T;
  }

  throw new AuthApiError("Unable to reach the Tulumi server right now.", 0);
}

export function registerUser(payload: RegisterPayload): Promise<AuthResponse> {
  return request<AuthResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function loginUser(payload: LoginPayload): Promise<AuthResponse> {
  return request<AuthResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getCurrentUser(token: string): Promise<User> {
  return request<User>("/auth/me", {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}
