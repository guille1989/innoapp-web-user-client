import assert from "node:assert/strict";
import test from "node:test";
import { describeAuthError } from "../src/auth/cognito.ts";
import { ApiError } from "../src/api/client.ts";
import { NETWORK_ERROR_MESSAGE } from "../src/lib/errorMessages.ts";

const named = (name, message = "English text from Cognito") => Object.assign(new Error(message), { name });

test("los errores de Cognito se traducen por nombre, sin texto en inglés", () => {
  for (const name of ["NotAuthorizedException", "UserNotFoundException"]) {
    assert.equal(describeAuthError(named(name)), "Email o contraseña incorrectos.");
  }
  for (const name of ["TooManyRequestsException", "TooManyFailedAttemptsException", "LimitExceededException"]) {
    assert.match(describeAuthError(named(name)), /demasiados intentos/, name);
  }
  for (const name of ["UserNotConfirmedException", "PasswordResetRequiredException", "InvalidParameterException", "InternalErrorException", "SyntaxError", "OtraException", "UserLambdaValidationException"]) {
    assert.doesNotMatch(describeAuthError(named(name)), /English|Exception/, name);
  }
});

test("la cuenta bloqueada se lee sin el prefijo del trigger", () => {
  const error = named("UserLambdaValidationException", "PreAuthentication failed with error Esta cuenta está bloqueada..");
  assert.equal(describeAuthError(error), "Esta cuenta está bloqueada.");
});

test("se conservan la falta de conexión y los mensajes de nuestra API", () => {
  assert.equal(describeAuthError(new TypeError("Failed to fetch")), NETWORK_ERROR_MESSAGE);
  assert.equal(describeAuthError(new ApiError("ese email ya está registrado", 409)), "ese email ya está registrado");
});
