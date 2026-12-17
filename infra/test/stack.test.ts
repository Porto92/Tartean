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

  it.each(["POST /exercises", "GET /exercises/{id}", "PUT /exercises/{id}", "POST /exercises/{id}/archive", "POST /exercises/{id}/copy"])(
    "la ruta %s de la biblioteca lleva JWT",
    (routeKey) => {
      dev.hasResourceProperties("AWS::ApiGatewayV2::Route", { RouteKey: routeKey, AuthorizationType: "JWT" });
    },
  );

  it("crea la alarma de presupuesto", () => {
    dev.resourceCountIs("AWS::Budgets::Budget", 1);
  });
});
