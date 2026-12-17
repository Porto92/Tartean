import {
  AdminCreateUserCommand,
  AdminSetUserPasswordCommand,
  CognitoIdentityProviderClient,
  InvalidPasswordException,
  UsernameExistsException,
} from "@aws-sdk/client-cognito-identity-provider";
import {
  IdentityAlreadyExistsError,
  InvalidPasswordError,
  type IdentityProvider,
  type NewIdentity,
} from "./identity-provider.js";

export class CognitoIdentityProvider implements IdentityProvider {
  constructor(
    private readonly userPoolId: string,
    private readonly client = new CognitoIdentityProviderClient({}),
  ) {}

  async createIdentity(identity: NewIdentity): Promise<{ userId: string }> {
    try {
      const res = await this.client.send(
        new AdminCreateUserCommand({
          UserPoolId: this.userPoolId,
          Username: identity.email,
          // Con contraseña propia (paciente que activa su cuenta) no se envía email de Cognito.
          MessageAction: identity.password ? "SUPPRESS" : undefined,
          UserAttributes: [
            { Name: "email", Value: identity.email },
            { Name: "email_verified", Value: "true" },
            ...(identity.name ? [{ Name: "name", Value: identity.name }] : []),
            { Name: "custom:tenantId", Value: identity.tenantId },
            { Name: "custom:role", Value: identity.role },
            { Name: "custom:profileId", Value: identity.profileId },
          ],
        }),
      );
      if (identity.password) {
        await this.client.send(
          new AdminSetUserPasswordCommand({
            UserPoolId: this.userPoolId,
            Username: identity.email,
            Password: identity.password,
            Permanent: true,
          }),
        );
      }
      const sub = res.User?.Attributes?.find((a) => a.Name === "sub")?.Value;
      if (!sub) throw new Error("Cognito no devolvió el identificador del usuario");
      return { userId: sub };
    } catch (err) {
      if (err instanceof UsernameExistsException) throw new IdentityAlreadyExistsError("Ya existe una cuenta con ese email");
      if (err instanceof InvalidPasswordException) throw new InvalidPasswordError(err.message);
      throw err;
    }
  }
}
