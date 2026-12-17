import { describe, expect, it } from "vitest";
import { App } from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { TarteanStack } from "../lib/tartean-stack.js";

function synth(stage: "dev" | "prod") {
  const app = new App();
  const stack = new TarteanStack(app, `Test-${stage}`, {
    stage,
    env: { account: "123456789012", region: "eu-south-2" },
    monthlyBudgetEur: 10,
    budgetEmail: "avisos@example.com",
  });
  return Template.fromStack(stack);
}

describe("TarteanStack", () => {
  const dev = synth("dev");
  const prod = synth("prod");

  it("crea la tabla con cifrado, PITR y Streams", () => {
    dev.hasResourceProperties("AWS::DynamoDB::Table", {
      SSESpecification: { SSEEnabled: true },
      PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: true },
      StreamSpecification: { StreamViewType: "NEW_AND_OLD_IMAGES" },
    });
  });

  it("el bucket de medios no es público y exige HTTPS", () => {
    dev.hasResourceProperties("AWS::S3::BucketPolicy", {
      PolicyDocument: { Statement: Match.arrayWith([Match.objectLike({ Effect: "Deny", Condition: { Bool: { "aws:SecureTransport": "false" } } })]) },
    });
    dev.hasResourceProperties("AWS::S3::Bucket", {
      PublicAccessBlockConfiguration: { BlockPublicAcls: true, BlockPublicPolicy: true, IgnorePublicAcls: true, RestrictPublicBuckets: true },
    });
  });

  it("producción exige doble factor y protege la tabla contra borrado", () => {
    prod.hasResourceProperties("AWS::Cognito::UserPool", { MfaConfiguration: "ON" });
    prod.hasResourceProperties("AWS::DynamoDB::Table", { DeletionProtectionEnabled: true });
  });

  it("la API de ejercicios va protegida con JWT", () => {
    dev.hasResourceProperties("AWS::ApiGatewayV2::Route", { RouteKey: "GET /exercises", AuthorizationType: "JWT" });
  });

  it("el cliente de la app no puede escribir tenant, perfil ni rol", () => {
    const client = dev.findResources("AWS::Cognito::UserPoolClient");
    const props = Object.values(client)[0]!.Properties;
    expect(props.WriteAttributes).toEqual(expect.arrayContaining(["email", "name"]));
    expect(props.WriteAttributes.some((a: string) => a.startsWith("custom:"))).toBe(false);
    expect(props.ReadAttributes).toEqual(expect.arrayContaining(["custom:tenantId", "custom:profileId", "custom:role"]));
  });

  it("tenant y perfil son inmutables en el user pool", () => {
    dev.hasResourceProperties("AWS::Cognito::UserPool", {
      Schema: Match.arrayWith([
        Match.objectLike({ Name: "tenantId", Mutable: false }),
        Match.objectLike({ Name: "profileId", Mutable: false }),
      ]),
    });
  });

  it("/me e invitar requieren JWT; aceptar invitación es pública", () => {
    dev.hasResourceProperties("AWS::ApiGatewayV2::Route", { RouteKey: "GET /me", AuthorizationType: "JWT" });
    dev.hasResourceProperties("AWS::ApiGatewayV2::Route", { RouteKey: "POST /invitations", AuthorizationType: "JWT" });
    dev.hasResourceProperties("AWS::ApiGatewayV2::Route", { RouteKey: "POST /invitations/accept", AuthorizationType: "NONE" });
  });

  it("la API tiene límite de peticiones", () => {
    dev.hasResourceProperties("AWS::ApiGatewayV2::Stage", {
      StageName: "$default",
      DefaultRouteSettings: { ThrottlingRateLimit: 20, ThrottlingBurstLimit: 40 },
    });
  });

  it("solo la función de aceptar invitaciones puede crear usuarios en Cognito", () => {
    const policies = dev.findResources("AWS::IAM::Policy");
    const withCreate = Object.entries(policies).filter(([, p]) =>
      JSON.stringify(p.Properties.PolicyDocument).includes("cognito-idp:AdminCreateUser"),
    );
    expect(withCreate).toHaveLength(1);
    expect(withCreate[0]![0]).toContain("InvitationsAcceptFn");
  });
  it.each(["POST /exercises", "GET /exercises/{id}", "PUT /exercises/{id}", "POST /exercises/{id}/archive", "POST /exercises/{id}/copy"])(
    "la ruta %s de la biblioteca lleva JWT",
    (routeKey) => {
      dev.hasResourceProperties("AWS::ApiGatewayV2::Route", { RouteKey: routeKey, AuthorizationType: "JWT" });
    },
  );

  it.each(["GET /patients", "POST /patients", "GET /patients/{id}", "PATCH /patients/{id}", "POST /patients/{id}/discharge", "POST /patients/{id}/invitations"])(
    "la ruta %s de pacientes lleva JWT",
    (routeKey) => {
      dev.hasResourceProperties("AWS::ApiGatewayV2::Route", { RouteKey: routeKey, AuthorizationType: "JWT" });
      prod.hasResourceProperties("AWS::ApiGatewayV2::Route", { RouteKey: routeKey, AuthorizationType: "JWT" });
    },
  );

  it("la función de pacientes solo admite pacientes ficticios en dev y prod", () => {
    for (const t of [dev, prod]) {
      const fns = Object.entries(t.findResources("AWS::Lambda::Function")).filter(([id]) => id.startsWith("PatientsFn"));
      expect(fns).toHaveLength(1);
      expect(fns[0]![1].Properties.Environment.Variables.TARTEAN_FICTITIOUS_ONLY).toBe("true");
    }
  });

  it("crea la alarma de presupuesto", () => {
    dev.resourceCountIs("AWS::Budgets::Budget", 1);
  });

  describe("vídeos de ejercicios", () => {
    it("el bucket aborta las subidas multiparte incompletas al día", () => {
      dev.hasResourceProperties("AWS::S3::Bucket", {
        LifecycleConfiguration: { Rules: Match.arrayWith([Match.objectLike({ Status: "Enabled", AbortIncompleteMultipartUpload: { DaysAfterInitiation: 1 } })]) },
      });
    });

    it("el bucket sigue sin ser público y solo permite PUT desde el origen de la app", () => {
      dev.hasResourceProperties("AWS::S3::Bucket", {
        PublicAccessBlockConfiguration: { BlockPublicAcls: true, BlockPublicPolicy: true, IgnorePublicAcls: true, RestrictPublicBuckets: true },
        CorsConfiguration: { CorsRules: [Match.objectLike({ AllowedOrigins: ["http://localhost:5173"], AllowedMethods: Match.arrayWith(["PUT"]) })] },
      });
      prod.hasResourceProperties("AWS::S3::Bucket", {
        CorsConfiguration: { CorsRules: [Match.objectLike({ AllowedOrigins: ["https://tartean.app"] })] },
      });
    });

    it("las rutas de vídeo exigen JWT", () => {
      for (const routeKey of ["POST /exercises/{id}/media/upload-url", "POST /exercises/{id}/media/confirm", "GET /exercises/{id}/media/{index}/url"]) {
        dev.hasResourceProperties("AWS::ApiGatewayV2::Route", { RouteKey: routeKey, AuthorizationType: "JWT" });
      }
    });

    it("la Lambda de vídeos solo puede leer y escribir objetos bajo tenants/ (sin borrar ni listar todo)", () => {
      const statements = Object.values(dev.findResources("AWS::IAM::Policy"))
        .flatMap((p) => p.Properties.PolicyDocument.Statement as { Action: string | string[]; Resource: unknown }[])
        .filter((st) => [st.Action].flat().some((a) => a.startsWith("s3:")));
      const actions = statements.flatMap((st) => [st.Action].flat());
      expect(actions.sort()).toEqual(["s3:GetObject", "s3:ListBucket", "s3:PutObject"]);
      const objectStmt = statements.find((st) => [st.Action].flat().includes("s3:PutObject"))!;
      expect(JSON.stringify(objectStmt.Resource)).toContain("/tenants/*");
    });

    it("ListBucket limitado al prefijo tenants/", () => {
      const statements = Object.values(dev.findResources("AWS::IAM::Policy"))
        .flatMap((p) => p.Properties.PolicyDocument.Statement as { Action: string | string[]; Condition?: unknown }[])
        .filter((st) => [st.Action].flat().includes("s3:ListBucket"));
      expect(statements).toHaveLength(1);
      expect(statements[0]!.Condition).toEqual({ StringLike: { "s3:prefix": ["tenants/*", "uploads-pending/tenants/*"] } });
    });

    it("la Lambda de vídeos puede escribir en la tabla para registrar el vídeo confirmado", () => {
      const policies = dev.findResources("AWS::IAM::Policy");
      const mediaPolicy = Object.entries(policies).find(([id]) => id.includes("ExerciseMediaFn"))!;
      expect(JSON.stringify(mediaPolicy[1].Properties.PolicyDocument)).toContain("dynamodb:UpdateItem");
    });

    it("las subidas pendientes se borran a las 24 h", () => {
      dev.hasResourceProperties("AWS::S3::Bucket", {
        LifecycleConfiguration: {
          Rules: Match.arrayWith([Match.objectLike({ Prefix: "uploads-pending/", ExpirationInDays: 1, Status: "Enabled" })]),
        },
      });
    });

    it("la Lambda recibe el nombre del bucket", () => {
      dev.hasResourceProperties("AWS::Lambda::Function", {
        Environment: { Variables: Match.objectLike({ TARTEAN_MEDIA_BUCKET: Match.anyValue() }) },
      });
    });
  });

  it.each([
    "GET /plan-templates",
    "POST /plan-templates",
    "POST /patients/{id}/plans",
    "GET /patients/{id}/plans/current",
    "PUT /patients/{id}/plans/{planId}",
    "GET /patients/{id}/plans/{planId}/versions",
  ])("la ruta de pautas %s lleva JWT", (routeKey) => {
    dev.hasResourceProperties("AWS::ApiGatewayV2::Route", { RouteKey: routeKey, AuthorizationType: "JWT" });
  });

  it.each(["GET /me/today", "POST /me/executions", "GET /patients/{id}/feedback"])("la ruta %s lleva JWT", (routeKey) => {
    dev.hasResourceProperties("AWS::ApiGatewayV2::Route", { RouteKey: routeKey, AuthorizationType: "JWT" });
  });
});
