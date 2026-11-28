const { PrismaClient } = await import('../app/generated/prisma/client.ts');
import 'dotenv/config';
import { $Enums } from '../app/generated/prisma/client.ts';
import { PrismaPg } from '@prisma/adapter-pg';
const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is not set');
}
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

async function main() {
  console.log('✅ Database connection: Prisma client instantiated');

  const models = [
    'user','ingredient','supplier','purchaseOrder','purchaseOrderItem','ingredientReceipt','ingredientReceiptItem','inventoryBatch','productionTask','productionIngredientUsage','wastage','mealPlan','recipe','order','addOn','orderAddOn','packagingItem','packagingInventory','packagingConsumption','packagingMovement','subscription','subscriptionChangeLog','payment','paymentDetail','invoice','tax','expense','loyaltyAccount','loyaltyTransaction','customerServiceTicket','ticketStatusHistory','referral','delivery','deliveryAttempt','marketingConsent','stockAlertThreshold','alertRule',
  ];
  for (const m of models) {
    const modelClient = (prisma as any)[m];
    if (!modelClient) {
      console.warn(`⚠️ ${m} model not found in Prisma client, skipping`);
      continue;
    }
    try {
      const res = await modelClient.findMany({ take: 1 });
      console.log(`✅ ${m} query OK, rows: ${res.length}`);
    } catch (e) {
      console.error(`❌ ${m} query error:`, String(e));
    }
  }

  const enums = ['WastageType','ExpenseCategory','PackagingMovementType','TicketType','TicketStatus','ChangeType','LoyaltyTransactionType'];
  for (const en of enums) {
    try {
      const enumObj = ( $Enums as any)[en];
      if (enumObj) console.log(`✅ Enum ${en} accessible`);
      else console.error(`❌ Enum ${en} not found`);
    } catch (e) {
      console.error(`❌ Enum ${en} access error:`, String(e));
    }
  }

  // Relation checks
  try {
    const po = await (prisma.purchaseOrder as any).findMany({ take: 1, include: { items: true } });
    console.log('✅ Relation purchaseOrder → items OK');
  } catch (e) {
    console.error('❌ Relation purchaseOrder → items error:', String(e));
  }
  try {
    const sub = await prisma.subscription.findMany({ take: 1, include: { deliveryAttempts: true } });
    console.log('✅ Relation subscription -> deliveryAttempts OK');
  } catch (e) {
    console.error('❌ Relation subscription -> deliveryAttempts error:', String(e));
  }

  // Additional relation checks
  try {
    const subPause = await prisma.subscriptionPause.findMany({ take: 1, include: { deliveryAttempts: true } });
    console.log('✅ Relation subscriptionPause → deliveryAttempts OK');
  } catch (e) {
    console.error('❌ Relation subscriptionPause → deliveryAttempts error:', String(e));
  }

  try {
    const ord = await prisma.order.findMany({ take: 1, include: { orderAddOns: true, packagingConsumptions: true } });
    console.log('✅ Relation order → orderAddOns & packagingConsumptions OK');
  } catch (e) {
    console.error('❌ Relation order → orderAddOns & packagingConsumptions error:', String(e));
  }

  try {
    const usr = await prisma.user.findMany({ take: 1, include: { marketingConsents: true, referralsSent: true, referralsReceived: true } });
    console.log('✅ Relation user → marketingConsents, referralsAsReferrer, referralsAsReferred OK');
  } catch (e) {
    console.error('❌ Relation user → marketingConsents, referralsAsReferrer, referralsAsReferred error:', String(e));
  }

  try {
    const ar = await prisma.alertRule.findMany({ take: 1, include: { stockAlertThresholds: true } });
    console.log('✅ Relation alertRule → stockAlertThresholds OK');
  } catch (e) {
    console.error('❌ Relation alertRule → stockAlertThresholds error:', String(e));
  }
  // New field checks
  const fieldChecks = [
    { model: 'wastage', fields: ['cost','inventoryBatchId','productionIngredientUsageId'] },
    { model: 'inventoryBatch', fields: ['remainingQuantity','unitCost','purchaseOrderItemId'] },
    { model: 'productionIngredientUsage', fields: ['expectedQuantity'] },
    { model: 'expense', fields: ['paymentId','status'] },
    { model: 'tax', fields: ['invoiceId'] },
    { model: 'subscription', fields: ['nextRenewalDate'] },
    { model: 'paymentDetail', fields: ['gatewayFee'] },
    { model: 'stockAlertThreshold', fields: ['alertRuleId'] },
  ];
  for (const { model, fields } of fieldChecks) {
    try {
      const rec = await (prisma as any)[model].findMany({ take: 1 });
      if (rec.length) {
        const missing = fields.filter(f => !(f in rec[0]));
        if (missing.length) console.error(`❌ ${model} missing fields: ${missing.join(', ')}`);
        else console.log(`✅ ${model} fields accessible`);
      } else {
        console.log(`✅ ${model} query succeeded (empty) – fields presumed accessible`);
      }
    } catch (e) {
      console.error(`❌ ${model} field check error:`, String(e));
    }
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e: any) => {
    console.error('Unexpected script error:', String(e));
    await prisma.$disconnect();
    process.exit(1);
  });
