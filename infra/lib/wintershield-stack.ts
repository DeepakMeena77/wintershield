import * as fs from 'fs';
import * as path from 'path';
import * as cdk from 'aws-cdk-lib';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as apigwv2Integrations from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as sfn from 'aws-cdk-lib/aws-stepfunctions';
import * as sns from 'aws-cdk-lib/aws-sns';
import { Construct } from 'constructs';

export class WinterShieldStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // DynamoDB tables with conditional optimistic-locking keys
    const incidentsTable = new dynamodb.Table(this, 'IncidentsTable', {
      partitionKey: { name: 'incidentId', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: cdk.RemovalPolicy.DESTROY
    });
    incidentsTable.addGlobalSecondaryIndex({
      indexName: 'StatusSeverityIndex',
      partitionKey: { name: 'status', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'severityScore', type: dynamodb.AttributeType.NUMBER }
    });

    const sheltersTable = new dynamodb.Table(this, 'SheltersTable', {
      partitionKey: { name: 'shelterId', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: cdk.RemovalPolicy.DESTROY
    });

    const unitsTable = new dynamodb.Table(this, 'UnitsTable', {
      partitionKey: { name: 'unitId', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: cdk.RemovalPolicy.DESTROY
    });

    // S3 bucket for delivery proof photos/receipts
    const proofBucket = new s3.Bucket(this, 'ProofOfDeliveryBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true
    });

    // SNS topic for cold-wave & SLA timeout escalations
    const escalationTopic = new sns.Topic(this, 'WinterEscalationTopic', {
      displayName: 'WinterShield Emergency Escalations'
    });

    const commonEnv = {
      INCIDENTS_TABLE: incidentsTable.tableName,
      SHELTERS_TABLE: sheltersTable.tableName,
      UNITS_TABLE: unitsTable.tableName,
      PROOF_BUCKET: proofBucket.bucketName,
      ESCALATION_TOPIC_ARN: escalationTopic.topicArn
    };

    const mkLambda = (name: string, handler: string) =>
      new lambda.Function(this, name, {
        runtime: lambda.Runtime.NODEJS_22_X,
        code: lambda.Code.fromAsset(path.join(__dirname, '../../backend/dist')),
        handler,
        timeout: cdk.Duration.seconds(15),
        environment: commonEnv
      });

    const apiHandler = mkLambda('ApiHandlerLambda', 'handlers/awsLambda.apiHandler');
    const triageFn = mkLambda('TriageLambda', 'handlers/awsLambda.triageHandler');
    const reserveFn = mkLambda('ReserveInventoryLambda', 'handlers/awsLambda.reserveHandler');
    const assignFn = mkLambda('AssignUnitLambda', 'handlers/awsLambda.assignHandler');
    const verifySlaFn = mkLambda('VerifySlaLambda', 'handlers/awsLambda.verifySlaHandler');
    const escalateSnsFn = mkLambda('EscalateSnsLambda', 'handlers/awsLambda.escalateHandler');
    const fogSweepFn = mkLambda('ColdWaveFogSweepLambda', 'handlers/awsLambda.fogSweepHandler');

    for (const fn of [apiHandler, triageFn, reserveFn, assignFn, verifySlaFn, escalateSnsFn, fogSweepFn]) {
      incidentsTable.grantReadWriteData(fn);
      sheltersTable.grantReadWriteData(fn);
      unitsTable.grantReadWriteData(fn);
      proofBucket.grantReadWrite(fn);
      escalationTopic.grantPublish(fn);
    }

    // Step Functions ASL definition
    const rawAsl = fs.readFileSync(path.join(__dirname, '../statemachine.asl.json'), 'utf8');
    const definitionBody = sfn.DefinitionBody.fromString(
      rawAsl
        .replace('${TriageLambdaArn}', triageFn.functionArn)
        .replace('${ReserveInventoryLambdaArn}', reserveFn.functionArn)
        .replace('${AssignUnitLambdaArn}', assignFn.functionArn)
        .replace('${VerifySlaLambdaArn}', verifySlaFn.functionArn)
        .replace('${EscalateSnsLambdaArn}', escalateSnsFn.functionArn)
    );

    const dispatchStateMachine = new sfn.StateMachine(this, 'DispatchStateMachine', {
      definitionBody,
      timeout: cdk.Duration.minutes(10)
    });
    for (const fn of [triageFn, reserveFn, assignFn, verifySlaFn, escalateSnsFn]) {
      fn.grantInvoke(dispatchStateMachine);
    }
    dispatchStateMachine.grantStartExecution(apiHandler);

    // EventBridge scheduled rule for cold-wave & dense fog pre-staging sweep
    new events.Rule(this, 'ColdWaveSweepRule', {
      schedule: events.Schedule.rate(cdk.Duration.minutes(5)),
      targets: [new targets.LambdaFunction(fogSweepFn)]
    });

    // HTTP API Gateway
    const httpApi = new apigwv2.HttpApi(this, 'WinterShieldHttpApi', {
      corsPreflight: {
        allowOrigins: ['*'],
        allowMethods: [apigwv2.CorsHttpMethod.ANY],
        allowHeaders: ['Content-Type']
      }
    });
    httpApi.addRoutes({
      path: '/{proxy+}',
      methods: [apigwv2.HttpMethod.ANY],
      integration: new apigwv2Integrations.HttpLambdaIntegration('ApiIntegration', apiHandler)
    });

    new cdk.CfnOutput(this, 'HttpApiUrl', { value: httpApi.apiEndpoint });
    new cdk.CfnOutput(this, 'StateMachineArn', { value: dispatchStateMachine.stateMachineArn });
    new cdk.CfnOutput(this, 'EscalationTopicArn', { value: escalationTopic.topicArn });
  }
}
