#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { WinterShieldStack } from '../lib/wintershield-stack';

const app = new cdk.App();
new WinterShieldStack(app, 'WinterShieldStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION ?? 'ap-south-1'
  }
});
