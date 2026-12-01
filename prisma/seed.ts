import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  MealCategoryType,
  PermissionAction,
  PrismaClient,
  RoleName,
} from "../app/generated/prisma/client.ts";
import { VEGETARIAN_MENU_30_DAY } from "./data/vegetarian-menu-30-day.ts";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

interface RoleSeed {
  name: RoleName;
  description: string;
}

interface PermissionSeed {
  action: PermissionAction;
  resource: string;
  description: string;
}

const ROLES: readonly RoleSeed[] = [
  {
    name: RoleName.CUSTOMER,
    description:
      "Self-registered subscriber managing own profile, addresses, allergies, subscriptions, orders, and payment history.",
  },
  {
    name: RoleName.ADMIN,
    description:
      "Authorized business administrator with full system, staff, menu, financial, and reporting management.",
  },
  {
    name: RoleName.KITCHEN,
    description:
      "Kitchen staff viewing daily production, BOM ingredient quantities, allergy notes, and updating preparation/packing statuses.",
  },
  {
    name: RoleName.DELIVERY,
    description:
      "Delivery partner viewing assigned delivery batches/stops and recording delivery status, proof, or failure reasons.",
  },
  {
    name: RoleName.MANAGER,
    description:
      "Operational manager supervising daily menus, kitchen, inventory, delivery batches, and operational reports.",
  },
  {
    name: RoleName.CUSTOMER_SUPPORT,
    description:
      "Customer support specialist handling complaints, tickets, subscription assistance, and initiating refund requests.",
  },
];

const PERMISSIONS: readonly PermissionSeed[] = [
  { action: PermissionAction.READ, resource: "auth.self", description: "View own authenticated session and profile summary" },
  { action: PermissionAction.UPDATE, resource: "auth.self", description: "Update own password and manage own sessions" },

  { action: PermissionAction.READ, resource: "customer.profile", description: "View customer profile details" },
  { action: PermissionAction.UPDATE, resource: "customer.profile", description: "Update customer profile details" },
  { action: PermissionAction.MANAGE, resource: "customer.profile", description: "Full management of customer profiles" },

  { action: PermissionAction.CREATE, resource: "customer.addresses", description: "Create delivery addresses" },
  { action: PermissionAction.READ, resource: "customer.addresses", description: "View delivery addresses" },
  { action: PermissionAction.UPDATE, resource: "customer.addresses", description: "Update delivery addresses" },
  { action: PermissionAction.DELETE, resource: "customer.addresses", description: "Delete delivery addresses" },
  { action: PermissionAction.MANAGE, resource: "customer.addresses", description: "Full management of delivery addresses" },

  { action: PermissionAction.CREATE, resource: "customer.dietary_allergies", description: "Add customer allergies and dietary preferences" },
  { action: PermissionAction.READ, resource: "customer.dietary_allergies", description: "View allergies and dietary preferences" },
  { action: PermissionAction.UPDATE, resource: "customer.dietary_allergies", description: "Update allergies and dietary preferences" },
  { action: PermissionAction.DELETE, resource: "customer.dietary_allergies", description: "Remove allergies and dietary preferences" },
  { action: PermissionAction.MANAGE, resource: "customer.dietary_allergies", description: "Full management of allergies and dietary preferences" },

  { action: PermissionAction.READ, resource: "customer.requirements", description: "View anonymous and registered customer nutrition questionnaire submissions." },
  { action: PermissionAction.MANAGE, resource: "customer.requirements", description: "Administrative management permission for customer nutrition questionnaire submissions." },

  { action: PermissionAction.READ, resource: "catalog.plans_menu", description: "Browse meal plans, 30-day vegetarian menu, and meal info" },
  { action: PermissionAction.UPDATE, resource: "catalog.plans_menu", description: "Update operational meal plan and menu availability" },
  { action: PermissionAction.MANAGE, resource: "catalog.plans_menu", description: "Full management of meal plans, meals, and 30-day menu" },

  { action: PermissionAction.CREATE, resource: "subscriptions", description: "Create meal subscriptions" },
  { action: PermissionAction.READ, resource: "subscriptions", description: "View subscriptions, pauses, and meal selections" },
  { action: PermissionAction.UPDATE, resource: "subscriptions", description: "Update, pause, resume, or customize subscriptions" },
  { action: PermissionAction.MANAGE, resource: "subscriptions", description: "Full management of subscriptions" },

  { action: PermissionAction.READ, resource: "orders", description: "View orders and line items" },
  { action: PermissionAction.UPDATE, resource: "orders", description: "Update order preparation/fulfillment status" },
  { action: PermissionAction.MANAGE, resource: "orders", description: "Full management of orders" },

  { action: PermissionAction.CREATE, resource: "checkout.session", description: "Initiate checkout and payment intent via backend" },
  { action: PermissionAction.MANAGE, resource: "checkout.session", description: "Full management of checkout sessions" },

  { action: PermissionAction.READ, resource: "payments.history", description: "View payment history (read-only)" },
  { action: PermissionAction.MANAGE, resource: "payments.history", description: "Full management of payments" },

  { action: PermissionAction.READ, resource: "invoices", description: "View and download invoices" },
  { action: PermissionAction.MANAGE, resource: "invoices", description: "Full management of invoices" },

  { action: PermissionAction.CREATE, resource: "refunds.request", description: "Initiate a refund request for review" },
  { action: PermissionAction.READ, resource: "refunds.request", description: "View refund requests" },
  { action: PermissionAction.MANAGE, resource: "refunds.request", description: "Full management of refund requests" },

  { action: PermissionAction.MANAGE, resource: "refunds.confirm", description: "Approve, confirm, and settle refunds" },

  { action: PermissionAction.CREATE, resource: "kitchen.production", description: "Create kitchen production batches and tasks" },
  { action: PermissionAction.READ, resource: "kitchen.production", description: "View daily kitchen production batches and tasks" },
  { action: PermissionAction.UPDATE, resource: "kitchen.production", description: "Update preparation, packing, and production status" },
  { action: PermissionAction.MANAGE, resource: "kitchen.production", description: "Full management of kitchen production" },

  { action: PermissionAction.CREATE, resource: "kitchen.bom_ingredients", description: "Record ingredient usage and kitchen wastage" },
  { action: PermissionAction.READ, resource: "kitchen.bom_ingredients", description: "View recipe BOM and daily ingredient requirements" },
  { action: PermissionAction.UPDATE, resource: "kitchen.bom_ingredients", description: "Update recipe BOM and ingredient usage records" },
  { action: PermissionAction.MANAGE, resource: "kitchen.bom_ingredients", description: "Full management of recipes, BOM, and ingredient usage" },

  { action: PermissionAction.CREATE, resource: "inventory.procurement", description: "Create purchase orders, receipts, and stock adjustments" },
  { action: PermissionAction.READ, resource: "inventory.procurement", description: "View inventory levels and procurement records" },
  { action: PermissionAction.UPDATE, resource: "inventory.procurement", description: "Update inventory and procurement records" },
  { action: PermissionAction.MANAGE, resource: "inventory.procurement", description: "Full management of inventory, suppliers, and procurement" },

  { action: PermissionAction.CREATE, resource: "delivery.batches", description: "Create scheduled delivery batches" },
  { action: PermissionAction.READ, resource: "delivery.batches", description: "View scheduled delivery batches and windows" },
  { action: PermissionAction.UPDATE, resource: "delivery.batches", description: "Assign or update delivery batch status" },
  { action: PermissionAction.MANAGE, resource: "delivery.batches", description: "Full management of scheduled delivery batches" },

  { action: PermissionAction.CREATE, resource: "delivery.stops_proof", description: "Submit delivery proof and failure reports" },
  { action: PermissionAction.READ, resource: "delivery.stops_proof", description: "View delivery status, stops, and proof" },
  { action: PermissionAction.UPDATE, resource: "delivery.stops_proof", description: "Update assigned delivery stop completion/failure status" },
  { action: PermissionAction.MANAGE, resource: "delivery.stops_proof", description: "Full management of delivery stops, proofs, and failures" },

  { action: PermissionAction.CREATE, resource: "support.tickets_feedback", description: "Submit complaints, tickets, and meal feedback" },
  { action: PermissionAction.READ, resource: "support.tickets_feedback", description: "View customer tickets and feedback" },
  { action: PermissionAction.UPDATE, resource: "support.tickets_feedback", description: "Respond to and resolve customer support tickets" },
  { action: PermissionAction.MANAGE, resource: "support.tickets_feedback", description: "Full management of support tickets and feedback" },

  { action: PermissionAction.READ, resource: "notifications.whatsapp", description: "View WhatsApp notification logs" },
  { action: PermissionAction.MANAGE, resource: "notifications.whatsapp", description: "Manage WhatsApp templates and notification dispatch" },

  { action: PermissionAction.READ, resource: "reports.operations", description: "View role-scoped operational performance reports" },
  { action: PermissionAction.MANAGE, resource: "reports.operations", description: "Full management of operational reports" },

  { action: PermissionAction.MANAGE, resource: "reports.finance", description: "Access and export financial, tax, expense, and revenue reports" },

  { action: PermissionAction.READ, resource: "users.staff_roles", description: "View operational staff directory" },
  { action: PermissionAction.MANAGE, resource: "users.staff_roles", description: "Provision staff/delivery accounts and manage roles/statuses" },

  { action: PermissionAction.MANAGE, resource: "system.settings_audit", description: "Manage system configuration, coupons, taxes, and audit logs" },
];

type PermKey = `${PermissionAction}:${string}`;

function permKey(action: PermissionAction, resource: string): PermKey {
  return `${action}:${resource}`;
}

const ROLE_PERMISSION_MAP: Record<RoleName, readonly PermKey[]> = {
  [RoleName.CUSTOMER]: [
    "READ:auth.self",
    "UPDATE:auth.self",
    "READ:customer.profile",
    "UPDATE:customer.profile",
    "CREATE:customer.addresses",
    "READ:customer.addresses",
    "UPDATE:customer.addresses",
    "DELETE:customer.addresses",
    "CREATE:customer.dietary_allergies",
    "READ:customer.dietary_allergies",
    "UPDATE:customer.dietary_allergies",
    "DELETE:customer.dietary_allergies",
    "READ:catalog.plans_menu",
    "CREATE:subscriptions",
    "READ:subscriptions",
    "UPDATE:subscriptions",
    "READ:orders",
    "CREATE:checkout.session",
    "READ:payments.history",
    "READ:invoices",
    "READ:delivery.stops_proof",
    "CREATE:support.tickets_feedback",
    "READ:support.tickets_feedback",
    "READ:notifications.whatsapp",
  ],
  [RoleName.KITCHEN]: [
    "READ:auth.self",
    "UPDATE:auth.self",
    "READ:customer.dietary_allergies",
    "READ:catalog.plans_menu",
    "READ:subscriptions",
    "READ:orders",
    "UPDATE:orders",
    "READ:kitchen.production",
    "UPDATE:kitchen.production",
    "CREATE:kitchen.bom_ingredients",
    "READ:kitchen.bom_ingredients",
    "UPDATE:kitchen.bom_ingredients",
    "READ:inventory.procurement",
    "READ:delivery.batches",
    "READ:reports.operations",
  ],
  [RoleName.DELIVERY]: [
    "READ:auth.self",
    "UPDATE:auth.self",
    "READ:customer.addresses",
    "READ:catalog.plans_menu",
    "READ:orders",
    "READ:kitchen.production",
    "READ:delivery.batches",
    "UPDATE:delivery.batches",
    "CREATE:delivery.stops_proof",
    "READ:delivery.stops_proof",
    "UPDATE:delivery.stops_proof",
    "READ:reports.operations",
  ],
  [RoleName.MANAGER]: [
    "READ:auth.self",
    "UPDATE:auth.self",
    "READ:customer.profile",
    "READ:customer.addresses",
    "READ:customer.dietary_allergies",
    "READ:catalog.plans_menu",
    "UPDATE:catalog.plans_menu",
    "READ:subscriptions",
    "UPDATE:subscriptions",
    "READ:orders",
    "UPDATE:orders",
    "READ:payments.history",
    "READ:invoices",
    "READ:refunds.request",
    "CREATE:kitchen.production",
    "READ:kitchen.production",
    "UPDATE:kitchen.production",
    "READ:kitchen.bom_ingredients",
    "UPDATE:kitchen.bom_ingredients",
    "CREATE:inventory.procurement",
    "READ:inventory.procurement",
    "UPDATE:inventory.procurement",
    "CREATE:delivery.batches",
    "READ:delivery.batches",
    "UPDATE:delivery.batches",
    "READ:delivery.stops_proof",
    "UPDATE:delivery.stops_proof",
    "READ:support.tickets_feedback",
    "READ:notifications.whatsapp",
    "READ:reports.operations",
    "READ:users.staff_roles",
  ],
  [RoleName.CUSTOMER_SUPPORT]: [
    "READ:auth.self",
    "UPDATE:auth.self",
    "READ:customer.profile",
    "UPDATE:customer.profile",
    "READ:customer.addresses",
    "UPDATE:customer.addresses",
    "READ:customer.dietary_allergies",
    "UPDATE:customer.dietary_allergies",
    "READ:catalog.plans_menu",
    "READ:subscriptions",
    "UPDATE:subscriptions",
    "READ:orders",
    "READ:payments.history",
    "READ:invoices",
    "CREATE:refunds.request",
    "READ:refunds.request",
    "READ:delivery.batches",
    "READ:delivery.stops_proof",
    "READ:support.tickets_feedback",
    "UPDATE:support.tickets_feedback",
    "READ:notifications.whatsapp",
    "READ:reports.operations",
  ],
  [RoleName.ADMIN]: [
    "READ:auth.self",
    "UPDATE:auth.self",
    "MANAGE:customer.profile",
    "MANAGE:customer.addresses",
    "MANAGE:customer.dietary_allergies",
    "MANAGE:customer.requirements",
    "MANAGE:catalog.plans_menu",
    "MANAGE:subscriptions",
    "MANAGE:orders",
    "MANAGE:checkout.session",
    "MANAGE:payments.history",
    "MANAGE:invoices",
    "MANAGE:refunds.request",
    "MANAGE:refunds.confirm",
    "MANAGE:kitchen.production",
    "MANAGE:kitchen.bom_ingredients",
    "MANAGE:inventory.procurement",
    "MANAGE:delivery.batches",
    "MANAGE:delivery.stops_proof",
    "MANAGE:support.tickets_feedback",
    "MANAGE:notifications.whatsapp",
    "MANAGE:reports.operations",
    "MANAGE:reports.finance",
    "MANAGE:users.staff_roles",
    "MANAGE:system.settings_audit",
  ],
};

async function main() {
  const roleIdByName = new Map<RoleName, string>();
  for (const role of ROLES) {
    const record = await prisma.role.upsert({
      where: { name: role.name },
      update: { description: role.description },
      create: { name: role.name, description: role.description },
    });
    roleIdByName.set(role.name, record.id);
  }

  const permissionIdByKey = new Map<PermKey, string>();
  for (const perm of PERMISSIONS) {
    const record = await prisma.permission.upsert({
      where: {
        action_resource: {
          action: perm.action,
          resource: perm.resource,
        },
      },
      update: { description: perm.description },
      create: {
        action: perm.action,
        resource: perm.resource,
        description: perm.description,
      },
    });
    permissionIdByKey.set(permKey(perm.action, perm.resource), record.id);
  }

  let mappingCount = 0;
  for (const role of ROLES) {
    const roleId = roleIdByName.get(role.name);
    if (!roleId) {
      throw new Error(`Missing role ID for ${role.name}`);
    }
    const keys = ROLE_PERMISSION_MAP[role.name];
    for (const key of keys) {
      const permissionId = permissionIdByKey.get(key);
      if (!permissionId) {
        throw new Error(`Unknown permission key ${key} mapped to ${role.name}`);
      }
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: { roleId, permissionId },
        },
        update: {},
        create: { roleId, permissionId },
      });
      mappingCount++;
    }
  }

  // --- Seed Meal Categories (Vegetarian + Meal Slots) ---
  const categoryDefinitions = [
    {
      name: "VEGETARIAN",
      description: "Pure vegetarian meals prepared in Maushuu's vegetarian kitchen.",
    },
    {
      name: "BREAKFAST",
      description: "Daily morning breakfast dishes from the standard 30-day vegetarian menu.",
    },
    {
      name: "LUNCH",
      description: "Daily afternoon lunch dishes from the standard 30-day vegetarian menu.",
    },
    {
      name: "SNACK",
      description: "Daily evening snack dishes from the standard 30-day vegetarian menu.",
    },
    {
      name: "DINNER",
      description: "Daily dinner dishes from the standard 30-day vegetarian menu.",
    },
  ] as const;

  const categoryIdByName = new Map<string, string>();
  for (const cat of categoryDefinitions) {
    const record = await prisma.mealCategory.upsert({
      where: { name: cat.name },
      update: { description: cat.description },
      create: { name: cat.name, description: cat.description },
    });
    categoryIdByName.set(cat.name, record.id);
  }

  // --- Seed Master Allergen List ---
  const masterAllergens = [
    "Peanuts",
    "Dairy",
    "Soy",
    "Gluten",
    "Tree Nuts",
    "Sesame",
    "Mustard",
    "Mushrooms",
    "Legumes",
  ] as const;

  for (const allergenName of masterAllergens) {
    await prisma.allergen.upsert({
      where: { name: allergenName },
      update: {},
      create: { name: allergenName },
    });
  }

  // --- Seed 30-Day Standard Vegetarian Menu Meals ---
  const vegCategoryId = categoryIdByName.get("VEGETARIAN");
  if (!vegCategoryId) {
    throw new Error("Missing VEGETARIAN meal category");
  }

  const seededMealIds: string[] = [];
  for (const item of VEGETARIAN_MENU_30_DAY) {
    const description = `Day ${item.day} (${item.weekday}) ${item.slot} | Ingredients: ${item.ingredients} | Est. fibre: ${item.fibre}g | Note: ${item.kitchenNote}`;
    const meal = await prisma.meal.upsert({
      where: { name: item.name },
      update: {
        description,
        category: MealCategoryType.VEGETARIAN,
        calories: item.calories,
        protein: item.protein,
        isActive: true,
      },
      create: {
        name: item.name,
        description,
        category: MealCategoryType.VEGETARIAN,
        calories: item.calories,
        protein: item.protein,
        isActive: true,
      },
    });
    seededMealIds.push(meal.id);

    await prisma.mealCategoryMap.upsert({
      where: {
        mealId_categoryId: {
          mealId: meal.id,
          categoryId: vegCategoryId,
        },
      },
      update: {},
      create: {
        mealId: meal.id,
        categoryId: vegCategoryId,
      },
    });

    const slotCategoryId = categoryIdByName.get(item.slot);
    if (slotCategoryId) {
      await prisma.mealCategoryMap.upsert({
        where: {
          mealId_categoryId: {
            mealId: meal.id,
            categoryId: slotCategoryId,
          },
        },
        update: {},
        create: {
          mealId: meal.id,
          categoryId: slotCategoryId,
        },
      });
    }
  }

  // --- Seed Standard Vegetarian Subscription Plans ---
  const vegetarianPlans = [
    {
      name: "7-Day Vegetarian Trial Plan",
      description:
        "7-day trial featuring Maushuu's standard rotating vegetarian menu (Breakfast, Lunch, Snack, and Dinner).",
      price: "2100.00",
      durationDays: 7,
    },
    {
      name: "15-Day Vegetarian Meal Plan",
      description:
        "15-day subscription featuring Maushuu's standard rotating vegetarian menu (Breakfast, Lunch, Snack, and Dinner).",
      price: "4200.00",
      durationDays: 15,
    },
    {
      name: "30-Day Standard Vegetarian Plan",
      description:
        "Full 30-day cycle of Maushuu's standard vegetarian menu across Breakfast, Lunch, Snack, and Dinner.",
      price: "7800.00",
      durationDays: 30,
    },
  ] as const;

  let planMealCount = 0;
  for (const planDef of vegetarianPlans) {
    const plan = await prisma.mealPlan.upsert({
      where: { name: planDef.name },
      update: {
        description: planDef.description,
        category: MealCategoryType.VEGETARIAN,
        price: planDef.price,
        durationDays: planDef.durationDays,
        isActive: true,
      },
      create: {
        name: planDef.name,
        description: planDef.description,
        category: MealCategoryType.VEGETARIAN,
        price: planDef.price,
        durationDays: planDef.durationDays,
        isActive: true,
      },
    });

    for (const mealId of seededMealIds) {
      await prisma.planMeal.upsert({
        where: {
          planId_mealId: {
            planId: plan.id,
            mealId,
          },
        },
        update: { isAvailable: true },
        create: {
          planId: plan.id,
          mealId,
          isAvailable: true,
        },
      });
      planMealCount++;
    }
  }

  console.log(
    JSON.stringify({
      seededRoles: roleIdByName.size,
      seededPermissions: permissionIdByKey.size,
      seededRolePermissions: mappingCount,
      seededMealCategories: categoryIdByName.size,
      seededAllergens: masterAllergens.length,
      seededVegetarianMeals: seededMealIds.length,
      seededVegetarianPlans: vegetarianPlans.length,
      seededPlanMealLinks: planMealCount,
    })
  );
}

main()
  .catch((err: unknown) => {
    console.error("Seed failed:", err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
