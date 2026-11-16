/** API interfaces for authentication. */

/** Response from login endpoint */
export interface AuthResponse {
  token: string;
  refresh_token: string;
}
