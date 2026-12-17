import { App } from "aws-cdk-lib";
import { TarteanStack } from "../lib/tartean-stack.js";

const app = new App();
const stage = app.node.tryGetContext("stage") ?? "dev";
if (stage !== "dev" && stage !== "prod") throw new Error(`stage desconocido: ${stage}`);

new TarteanStack(app, `Tartean-${stage}`, {
  stage,
  // Región de AWS en España. Datos de salud: siempre en la UE.
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: "eu-south-2" },
  monthlyBudgetEur: stage === "dev" ? 10 : 50,
  budgetEmail: process.env.TARTEAN_BUDGET_EMAIL,
});
