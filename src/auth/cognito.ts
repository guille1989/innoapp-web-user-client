import {
  CognitoIdentityProviderClient,
  InitiateAuthCommand,
} from "@aws-sdk/client-cognito-identity-provider";
import { NETWORK_ERROR_MESSAGE } from "../lib/errorMessages";
import type { Session } from "./session";
export { userFromIdToken } from "./session";
export type { Session, SessionUser } from "./session";

const REGION = import.meta.env.VITE_COGNITO_REGION;
const CLIENT_ID = import.meta.env.VITE_COGNITO_CLIENT_ID;

const client = new CognitoIdentityProviderClient({ region: REGION });

export async function login(email: string, password: string): Promise<Session> {
  const result = await client.send(
    new InitiateAuthCommand({
      AuthFlow: "USER_PASSWORD_AUTH",
      ClientId: CLIENT_ID,
      AuthParameters: { USERNAME: email, PASSWORD: password },
    }),
  );

  const auth = result.AuthenticationResult;
  if (!auth?.IdToken || !auth.AccessToken || !auth.RefreshToken || !auth.ExpiresIn) {
    throw new Error("Cognito no devolvió una sesión completa");
  }
  return {
    idToken: auth.IdToken,
    accessToken: auth.AccessToken,
    refreshToken: auth.RefreshToken,
    expiresAt: Date.now() + auth.ExpiresIn * 1000,
  };
}

export async function refreshSession(refreshToken: string): Promise<Session> {
  const result = await client.send(
    new InitiateAuthCommand({
      AuthFlow: "REFRESH_TOKEN_AUTH",
      ClientId: CLIENT_ID,
      AuthParameters: { REFRESH_TOKEN: refreshToken },
    }),
  );

  const auth = result.AuthenticationResult;
  if (!auth?.IdToken || !auth.AccessToken || !auth.ExpiresIn) {
    throw new Error("Cognito no devolvió una sesión completa al refrescar");
  }
  return {
    idToken: auth.IdToken,
    accessToken: auth.AccessToken,
    // REFRESH_TOKEN_AUTH no reemite un refresh token nuevo — Cognito
    // conserva el mismo hasta que expire (30 días por default).
    refreshToken,
    expiresAt: Date.now() + auth.ExpiresIn * 1000,
  };
}

const BLOCKED_ACCOUNT = "Esta cuenta está bloqueada.";
const TOO_MANY_ATTEMPTS = "Hiciste demasiados intentos. Espera unos minutos y vuelve a intentarlo.";
const AUTH_MESSAGES: Record<string, string> = {
  // Mismo mensaje para "no existe" y "contraseña incorrecta" — no hay
  // motivo para que alguien probando emails al azar pueda distinguirlos.
  NotAuthorizedException: "Email o contraseña incorrectos.",
  UserNotFoundException: "Email o contraseña incorrectos.",
  TooManyRequestsException: TOO_MANY_ATTEMPTS,
  TooManyFailedAttemptsException: TOO_MANY_ATTEMPTS,
  LimitExceededException: TOO_MANY_ATTEMPTS,
  UserNotConfirmedException: "Tu cuenta todavía no está confirmada. Avisa a quien administra tu cuenta.",
  PasswordResetRequiredException: "Tienes que restablecer tu contraseña. Avisa a quien administra tu cuenta.",
  InvalidParameterException: "Revisa el email y la contraseña e inténtalo de nuevo.",
};
const AUTH_FALLBACK = "No pudimos iniciar sesión. Inténtalo de nuevo en unos minutos.";

export function describeAuthError(err: unknown): string {
  // Sin conexión, el SDK deja pasar el TypeError del navegador ("Failed to fetch").
  if (err instanceof TypeError) return NETWORK_ERROR_MESSAGE;
  if (!(err instanceof Error)) return AUTH_FALLBACK;
  // El registro también pasa por aquí: los errores de nuestra API y los propios (name "Error") ya vienen en español.
  if (err.name === "Error") return err.message;
  // El trigger PreAuthentication antepone "PreAuthentication failed with error " a su texto.
  if (err.name === "UserLambdaValidationException" && err.message.includes(BLOCKED_ACCOUNT)) return BLOCKED_ACCOUNT;
  return AUTH_MESSAGES[err.name] ?? AUTH_FALLBACK;
}
