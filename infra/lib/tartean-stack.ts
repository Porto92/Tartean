import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from "aws-cdk-lib";
import type { Construct } from "constructs";
import { AttributeType, BillingMode, StreamViewType, Table, TableEncryption } from "aws-cdk-lib/aws-dynamodb";
import { Architecture, Runtime } from "aws-cdk-lib/aws-lambda";
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs";
import { CorsHttpMethod, HttpApi, HttpMethod, HttpStage } from "aws-cdk-lib/aws-apigatewayv2";
import { HttpJwtAuthorizer } from "aws-cdk-lib/aws-apigatewayv2-authorizers";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import { AccountRecovery, ClientAttributes, Mfa, StringAttribute, UserPool } from "aws-cdk-lib/aws-cognito";
import { PolicyStatement } from "aws-cdk-lib/aws-iam";
import { BlockPublicAccess, Bucket, BucketEncryption, HttpMethods } from "aws-cdk-lib/aws-s3";
import { CfnBudget } from "aws-cdk-lib/aws-budgets";
import { RetentionDays } from "aws-cdk-lib/aws-logs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const handlers = join(here, "../../services/api/src/handlers");

export interface TarteanStackProps extends StackProps {
  stage: "dev" | "prod";
  monthlyBudgetEur: number;
  budgetEmail?: string;
}

export class TarteanStack extends Stack {
  constructor(scope: Construct, id: string, props: TarteanStackProps) {
    super(scope, id, props);
    const isProd = props.stage === "prod";

    // Tabla única. Cifrada, con recuperación a un punto en el tiempo y Streams
    // (para replicar a Aurora o a S3 si algún día hace falta, sin parar el servicio).
    const table = new Table(this, "Table", {
      tableName: `tartean-${props.stage}`,
      partitionKey: { name: "PK", type: AttributeType.STRING },
      sortKey: { name: "SK", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      encryption: TableEncryption.AWS_MANAGED,
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      stream: StreamViewType.NEW_AND_OLD_IMAGES,
      deletionProtection: isProd,
      removalPolicy: isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });
    table.addGlobalSecondaryIndex({
      indexName: "GSI1",
      partitionKey: { name: "GSI1PK", type: AttributeType.STRING },
      sortKey: { name: "GSI1SK", type: AttributeType.STRING },
    });

    // Vídeos y adjuntos: privados, cifrados, solo accesibles con URL firmada.
    const media = new Bucket(this, "Media", {
      encryption: BucketEncryption.S3_MANAGED,
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      versioned: isProd,
      removalPolicy: isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      autoDeleteObjects: !isProd,
      // Las subidas multiparte que no se completan ocupan espacio sin verse: se abortan al día.
      lifecycleRules: [
        { id: "abortar-subidas-incompletas", abortIncompleteMultipartUploadAfter: Duration.days(1) },
        // Vídeos subidos pero nunca confirmados (y las copias pendientes ya confirmadas): fuera a las 24 h.
        { id: "borrar-subidas-pendientes", prefix: "uploads-pending/", expiration: Duration.days(1) },
      ],
      // El navegador sube el vídeo directamente con la URL firmada (PUT).
      cors: [
        {
          allowedOrigins: isProd ? ["https://tartean.app"] : ["http://localhost:5173"],
          allowedMethods: [HttpMethods.PUT, HttpMethods.GET, HttpMethods.HEAD],
          allowedHeaders: ["content-type", "content-length"],
          exposedHeaders: ["ETag"],
          maxAge: 3000,
        },
      ],
    });

    // Usuarios. El tenant y el rol viajan en el token y la API los lee de ahí.
    const users = new UserPool(this, "Users", {
      userPoolName: `tartean-${props.stage}`,
      selfSignUpEnabled: false,
      signInAliases: { email: true },
      mfa: isProd ? Mfa.REQUIRED : Mfa.OPTIONAL,
      mfaSecondFactor: { otp: true, sms: false },
      // Misma política que valida la API (packages/domain/src/auth.ts → Password).
      passwordPolicy: { minLength: 12, requireLowercase: true, requireUppercase: true, requireDigits: true, requireSymbols: false },
      accountRecovery: AccountRecovery.EMAIL_ONLY,
      customAttributes: {
        tenantId: new StringAttribute({ mutable: false }),
        profileId: new StringAttribute({ mutable: false }),
        role: new StringAttribute({ mutable: true }),
      },
      removalPolicy: isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });
    // Los clientes solo pueden escribir atributos estándar: tenant, perfil y rol los pone el servidor.
    const clientWritable = new ClientAttributes().withStandardAttributes({ email: true, fullname: true });
    const clientReadable = new ClientAttributes()
      .withStandardAttributes({ email: true, emailVerified: true, fullname: true })
      .withCustomAttributes("tenantId", "profileId", "role");
    const webClient = users.addClient("WebClient", {
      readAttributes: clientReadable,
      writeAttributes: clientWritable,
      preventUserExistenceErrors: true,
      authFlows: { userSrp: true },
      accessTokenValidity: Duration.hours(1),
      idTokenValidity: Duration.hours(1),
      refreshTokenValidity: Duration.days(30),
    });

    const fn = (name: string, entry: string, handler = "handler") => {
      const f = new NodejsFunction(this, name, {
        entry: join(handlers, entry),
        handler,
        runtime: Runtime.NODEJS_20_X,
        architecture: Architecture.ARM_64,
        memorySize: 256,
        timeout: Duration.seconds(10),
        logRetention: isProd ? RetentionDays.ONE_YEAR : RetentionDays.ONE_WEEK,
        environment: { TARTEAN_TABLE: table.tableName, NODE_OPTIONS: "--enable-source-maps" },
        bundling: { sourceMap: true, minify: true },
      });
      return f;
    };

    const health = fn("HealthFn", "health.ts");
    const exercises = fn("ExercisesFn", "exercises.ts");
    table.grantReadWriteData(exercises);
    // Vídeos de ejercicios: permisos mínimos sobre el bucket, solo bajo tenants/*.
    const exerciseMedia = fn("ExerciseMediaFn", "exercise-media.ts");
    // Lee ejercicios y pautas, y escribe al confirmar un vídeo (addMedia).
    table.grantReadWriteData(exerciseMedia);
    exerciseMedia.addEnvironment("TARTEAN_MEDIA_BUCKET", media.bucketName);
    exerciseMedia.addToRolePolicy(
      new PolicyStatement({
        actions: ["s3:PutObject", "s3:GetObject"],
        resources: [media.arnForObjects("tenants/*"), media.arnForObjects("uploads-pending/tenants/*")],
      }),
    );
    // Sin s3:ListBucket, HeadObject devuelve 403 en vez de 404 cuando el objeto no existe.
    exerciseMedia.addToRolePolicy(
      new PolicyStatement({
        actions: ["s3:ListBucket"],
        resources: [media.bucketArn],
        conditions: { StringLike: { "s3:prefix": ["tenants/*", "uploads-pending/tenants/*"] } },
      }),
    );
    const me = fn("MeFn", "me.ts");
    // Lee perfil y tenant; escribe solo para reparar la activación del paciente.
    table.grantReadWriteData(me);
    // Pacientes: crea invitaciones (necesita el user pool para firmar la identidad del servicio, pero no crea usuarios).
    const patients = fn("PatientsFn", "patients.ts");
    table.grantReadWriteData(patients);
    patients.addEnvironment("TARTEAN_USER_POOL_ID", users.userPoolId);
    // Mientras el MVP sea solo con datos ficticios, la API rechaza pacientes sin fictitious: true.
    patients.addEnvironment("TARTEAN_FICTITIOUS_ONLY", "true");
    const invitationsCreate = fn("InvitationsCreateFn", "invitations.ts", "create");
    const invitationsAccept = fn("InvitationsAcceptFn", "invitations.ts", "accept");
    for (const f of [invitationsCreate, invitationsAccept]) {
      table.grantReadWriteData(f);
      f.addEnvironment("TARTEAN_USER_POOL_ID", users.userPoolId);
    }
    // Solo la activación de invitaciones crea usuarios en Cognito.
    invitationsAccept.addToRolePolicy(
      new PolicyStatement({
        actions: ["cognito-idp:AdminCreateUser", "cognito-idp:AdminSetUserPassword"],
        resources: [users.userPoolArn],
      }),
    );

    const api = new HttpApi(this, "Api", {
      apiName: `tartean-${props.stage}`,
      createDefaultStage: false,
      corsPreflight: {
        allowOrigins: isProd ? ["https://tartean.app"] : ["http://localhost:5173"],
        allowMethods: [CorsHttpMethod.GET, CorsHttpMethod.POST, CorsHttpMethod.PUT, CorsHttpMethod.DELETE, CorsHttpMethod.PATCH],
        allowHeaders: ["authorization", "content-type"],
      },
    });
    // Límite de peticiones en toda la API (frena fuerza bruta contra la ruta pública de invitaciones).
    new HttpStage(this, "DefaultStage", {
      httpApi: api,
      stageName: "$default",
      autoDeploy: true,
      throttle: { rateLimit: 20, burstLimit: 40 },
    });
    const jwt = new HttpJwtAuthorizer("Jwt", users.userPoolProviderUrl, {
      jwtAudience: [webClient.userPoolClientId],
    });

    api.addRoutes({ path: "/me", methods: [HttpMethod.GET], integration: new HttpLambdaIntegration("MeInt", me), authorizer: jwt });
    api.addRoutes({
      path: "/invitations",
      methods: [HttpMethod.POST],
      integration: new HttpLambdaIntegration("InvitationsCreateInt", invitationsCreate),
      authorizer: jwt,
    });
    // Pública: el paciente todavía no tiene cuenta.
    api.addRoutes({
      path: "/invitations/accept",
      methods: [HttpMethod.POST],
      integration: new HttpLambdaIntegration("InvitationsAcceptInt", invitationsAccept),
    });

    api.addRoutes({ path: "/health", methods: [HttpMethod.GET], integration: new HttpLambdaIntegration("HealthInt", health) });
    api.addRoutes({
      path: "/exercises",
      methods: [HttpMethod.GET, HttpMethod.POST],
      integration: new HttpLambdaIntegration("ExercisesInt", exercises),
      authorizer: jwt,
    });
    // Mismo handler: enruta por routeKey. Todas con JWT.
    const exercisesInt = new HttpLambdaIntegration("ExercisesByIdInt", exercises);
    for (const [path, methods] of [
      ["/exercises/{id}", [HttpMethod.GET, HttpMethod.PUT]],
      ["/exercises/{id}/archive", [HttpMethod.POST]],
      ["/exercises/{id}/copy", [HttpMethod.POST]],
    ] as const) {
      api.addRoutes({ path, methods: [...methods], integration: exercisesInt, authorizer: jwt });
    }

    // Vídeos: otra Lambda (con acceso a S3) y todas las rutas con JWT.
    const mediaInt = new HttpLambdaIntegration("ExerciseMediaInt", exerciseMedia);
    for (const [path, method] of [
      ["/exercises/{id}/media/upload-url", HttpMethod.POST],
      ["/exercises/{id}/media/confirm", HttpMethod.POST],
      ["/exercises/{id}/media/{index}/url", HttpMethod.GET],
    ] as const) {
      api.addRoutes({ path, methods: [method], integration: mediaInt, authorizer: jwt });
    }

    // Plan de hoy, registro de ejercicios y feedback.
    const executions = fn("ExecutionsFn", "executions.ts");
    table.grantReadWriteData(executions);
    const executionsInt = new HttpLambdaIntegration("ExecutionsInt", executions);
    for (const [path, methods] of [
      ["/me/today", [HttpMethod.GET]],
      ["/me/executions", [HttpMethod.POST]],
      ["/patients/{id}/feedback", [HttpMethod.GET]],
    ] as const) {
      api.addRoutes({ path, methods: [...methods], integration: executionsInt, authorizer: jwt });
    }

    // Pautas y plantillas de pauta.
    const plans = fn("PlansFn", "plans.ts");
    table.grantReadWriteData(plans);
    const plansInt = new HttpLambdaIntegration("PlansInt", plans);
    for (const [path, methods] of [
      ["/plan-templates", [HttpMethod.GET, HttpMethod.POST]],
      ["/patients/{id}/plans", [HttpMethod.POST]],
      ["/patients/{id}/plans/current", [HttpMethod.GET]],
      ["/patients/{id}/plans/{planId}", [HttpMethod.PUT]],
      ["/patients/{id}/plans/{planId}/versions", [HttpMethod.GET]],
    ] as const) {
      api.addRoutes({ path, methods: [...methods], integration: plansInt, authorizer: jwt });
    }

    // Pacientes: mismo handler, enruta por routeKey. Todas con JWT.
    const patientsInt = new HttpLambdaIntegration("PatientsInt", patients);
    for (const [path, methods] of [
      ["/patients", [HttpMethod.GET, HttpMethod.POST]],
      ["/patients/{id}", [HttpMethod.GET, HttpMethod.PATCH]],
      ["/patients/{id}/discharge", [HttpMethod.POST]],
      ["/patients/{id}/invitations", [HttpMethod.POST]],
    ] as const) {
      api.addRoutes({ path, methods: [...methods], integration: patientsInt, authorizer: jwt });
    }

    // Alarma de gasto: avisa al 80 % del presupuesto mensual.
    if (props.budgetEmail) {
      new CfnBudget(this, "Budget", {
        budget: {
          budgetName: `tartean-${props.stage}`,
          budgetType: "COST",
          timeUnit: "MONTHLY",
          budgetLimit: { amount: props.monthlyBudgetEur, unit: "EUR" },
        },
        notificationsWithSubscribers: [
          {
            notification: { notificationType: "ACTUAL", comparisonOperator: "GREATER_THAN", threshold: 80 },
            subscribers: [{ subscriptionType: "EMAIL", address: props.budgetEmail }],
          },
        ],
      });
    }

    new CfnOutput(this, "ApiUrl", { value: api.apiEndpoint });
    new CfnOutput(this, "UserPoolId", { value: users.userPoolId });
    new CfnOutput(this, "UserPoolClientId", { value: webClient.userPoolClientId });
    new CfnOutput(this, "TableName", { value: table.tableName });
    new CfnOutput(this, "MediaBucket", { value: media.bucketName });
  }
}
