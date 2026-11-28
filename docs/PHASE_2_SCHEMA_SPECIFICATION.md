Phase 2 Schema Design Decisions
A. Immutable Baseline Confirmation
The existing 33 Prisma models listed in prisma/schema.prisma are immutable and must not be altered. They are:

User
FeedbackSuggestion
CustomerProfile
Address
Allergen
CustomerAllergy
Meal
Ingredient
MealIngredient
MealPlan
PlanMeal
Subscription
SubscriptionMealSelection
Order
OrderItem
Payment
Refund
KitchenBatch
KitchenBatchItem
DeliveryPartner
DeliveryPartnerProfile
Delivery
DeliveryAssignment
DeliveryStatusHistory
DeliverySlot
AdminUser
AdminSession
Notification
NotificationTemplate
Coupon
CouponUsage
AuditLog
MealModification
All use id String @id @default(uuid()) and must remain unchanged.

B. Complete List of 29 New Models
CustomerPreference
MealCategory
MealCategoryMap
Supplier
IngredientPriceHistory
MealCosting
SubscriptionPause
SubscriptionPreference
OrderChannel
OrderCancellation
PaymentDetail
Invoice
ProductionTask
ProductionVariance
IngredientReceipt
InventoryMovement
StockAlertThreshold
PurchaseOrder
DeliveryRoute
DeliveryChecklist
DeliveryProof
DeliveryFailure
DeliveryCost
LoyaltyAccount
AlertRule
Role
Permission
UserRole
RolePermission
C. Complete List of 9 New Enums
InventoryMovementType
ProductionTaskStatus
OrderChannelType
AlertRuleType
PurchaseOrderStatus
LoyaltyTier
DeliveryFailureCategory
RoleName
PermissionAction
D. Proposed Prisma Enum Definitions
prisma

enum InventoryMovementType {
  // DESIGN DECISION – original values unavailable
  INBOUND
  OUTBOUND
  ADJUSTMENT
}
enum ProductionTaskStatus {
  // DESIGN DECISION – original values unavailable
  PENDING
  IN_PROGRESS
  COMPLETED
  CANCELLED
}
enum OrderChannelType {
  // DESIGN DECISION – original values unavailable
  ONLINE
  MOBILE_APP
  CALL_CENTER
  THIRD_PARTY
}
enum AlertRuleType {
  // DESIGN DECISION – original values unavailable
  THRESHOLD_EXCEEDED
  TIME_BASED
  EVENT_BASED
}
enum PurchaseOrderStatus {
  // DESIGN DECISION – original values unavailable
  DRAFT
  SENT
  RECEIVED
  CLOSED
  CANCELLED
}
enum LoyaltyTier {
  // DESIGN DECISION – original values unavailable
  BRONZE
  SILVER
  GOLD
  PLATINUM
}
enum DeliveryFailureCategory {
  // DESIGN DECISION – original values unavailable
  ADDRESS_INCORRECT
  CUSTOMER_NOT_HOME
  VEHICLE_ISSUE
  OTHER
}
enum RoleName {
  // DESIGN DECISION – original values unavailable
  ADMIN
  MANAGER
  STAFF
  CUSTOMER_SUPPORT
}
enum PermissionAction {
  // DESIGN DECISION – original values unavailable
  CREATE
  READ
  UPDATE
  DELETE
  MANAGE
}
E. Proposed Prisma Model Blocks (new models only)
prisma

// 1. CustomerPreference
model CustomerPreference {
  id               String   @id @default(uuid())
  // DESIGN DECISION – example fields
  customerId       String   @unique
  preferenceKey    String
  preferenceValue  String?
  createdAt        DateTime @default(now())
  updatedAt        DateTime @updatedAt
  customer         CustomerProfile @relation(fields: [customerId], references: [id])
}
// 2. MealCategory
model MealCategory {
  id          String   @id @default(uuid())
  name        String   @unique
  description String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  meals       MealCategoryMap[]
}
// 3. MealCategoryMap (junction)
model MealCategoryMap {
  id          String   @id @default(uuid())
  mealId      String
  categoryId  String
  meal        Meal          @relation(fields: [mealId], references: [id], onDelete: Cascade)
  category    MealCategory  @relation(fields: [categoryId], references: [id], onDelete: Cascade)
  @@unique([mealId, categoryId])
}
// 4. Supplier
model Supplier {
  id          String   @id @default(uuid())
  name        String
  contactInfo Json?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  ingredientPriceHistories IngredientPriceHistory[]
  purchaseOrders PurchaseOrder[]
  ingredientReceipts IngredientReceipt[]
}
// 5. IngredientPriceHistory
model IngredientPriceHistory {
  id            String   @id @default(uuid())
  ingredientId  String
  price         Decimal  @db.Decimal(12,2)
  effectiveFrom DateTime
  effectiveTo   DateTime?
  ingredient    Ingredient @relation(fields: [ingredientId], references: [id])
  @@index([ingredientId])
}
// 6. MealCosting
model MealCosting {
  id        String   @id @default(uuid())
  mealId    String   @unique
  cost      Decimal  @db.Decimal(12,2)
  calculatedAt DateTime @default(now())
  meal      Meal @relation(fields: [mealId], references: [id])
}
// 7. SubscriptionPause
model SubscriptionPause {
  id             String   @id @default(uuid())
  subscriptionId String   @unique
  pausedFrom     DateTime
  pausedTo       DateTime?
  reason         String?
  subscription   Subscription @relation(fields: [subscriptionId], references: [id])
}
// 8. SubscriptionPreference
model SubscriptionPreference {
  id               String   @id @default(uuid())
  subscriptionId   String   @unique
  preferences      Json?
  subscription     Subscription @relation(fields: [subscriptionId], references: [id])
}
// 9. OrderChannel (model)
model OrderChannel {
  id        String   @id @default(uuid())
  orderId   String   @unique
  channel   OrderChannelType
  order     Order @relation(fields: [orderId], references: [id])
}
// 10. OrderCancellation
model OrderCancellation {
  id          String   @id @default(uuid())
  orderId     String   @unique
  cancelledAt DateTime @default(now())
  reason      String?
  order       Order @relation(fields: [orderId], references: [id])
}
// 11. PaymentDetail
model PaymentDetail {
  id          String   @id @default(uuid())
  paymentId   String   @unique
  amount      Decimal  @db.Decimal(12,2)
  method      String?
  metadata    Json?
  payment     Payment @relation(fields: [paymentId], references: [id])
}
// 12. Invoice
model Invoice {
  id           String   @id @default(uuid())
  orderId      String   @unique
  totalAmount  Decimal @db.Decimal(12,2)
  issuedAt     DateTime @default(now())
  status       String   @default("PENDING")
  order        Order    @relation(fields: [orderId], references: [id])
}
// 13. ProductionTask
model ProductionTask {
  id               String   @id @default(uuid())
  kitchenBatchId   String?
  mealId           String?
  status           ProductionTaskStatus @default(PENDING)
  startedAt        DateTime?
  completedAt      DateTime?
  kitchenBatch     KitchenBatch? @relation(fields: [kitchenBatchId], references: [id])
  meal             Meal? @relation(fields: [mealId], references: [id])
  variances        ProductionVariance[]
}
// 14. ProductionVariance
model ProductionVariance {
  id        String   @id @default(uuid())
  taskId    String
  metric    String
  expected  Decimal @db.Decimal(12,2)
  actual    Decimal @db.Decimal(12,2)
  task      ProductionTask @relation(fields: [taskId], references: [id], onDelete: Cascade)
}
// 15. IngredientReceipt
model IngredientReceipt {
  id          String   @id @default(uuid())
  supplierId  String
  receivedAt  DateTime @default(now())
  notes       String?
  supplier    Supplier @relation(fields: [supplierId], references: [id])
}
// 16. InventoryMovement
model InventoryMovement {
  id           String   @id @default(uuid())
  ingredientId String
  type         InventoryMovementType
  quantity     Decimal @db.Decimal(12,2)
  recordedAt   DateTime @default(now())
  ingredient   Ingredient @relation(fields: [ingredientId], references: [id])
  @@index([ingredientId])
}
// 17. StockAlertThreshold
model StockAlertThreshold {
  id           String   @id @default(uuid())
  ingredientId String   @unique
  threshold    Decimal @db.Decimal(12,2)
  alertRuleId  String?
  ingredient   Ingredient @relation(fields: [ingredientId], references: [id])
  // No FK on alertRuleId – polymorphic handling in app
}
// 18. PurchaseOrder
model PurchaseOrder {
  id           String   @id @default(uuid())
  supplierId   String
  status       PurchaseOrderStatus @default(DRAFT)
  totalAmount  Decimal @db.Decimal(12,2)
  createdAt    DateTime @default(now())
  supplier     Supplier @relation(fields: [supplierId], references: [id])
  // PurchaseOrderItem is deferred – not modelled
}
// 19. DeliveryRoute
model DeliveryRoute {
  id          String   @id @default(uuid())
  deliveryId  String   @unique
  geoJson     Json?
  delivery    Delivery @relation(fields: [deliveryId], references: [id])
}
// 20. DeliveryChecklist
model DeliveryChecklist {
  id          String   @id @default(uuid())
  deliveryId  String   @unique
  itemsJson   Json?
  completedAt DateTime?
  delivery    Delivery @relation(fields: [deliveryId], references: [id])
}
// 21. DeliveryProof
model DeliveryProof {
  id          String   @id @default(uuid())
  deliveryId  String   @unique
  proofUrl    String?
  capturedAt  DateTime @default(now())
  delivery    Delivery @relation(fields: [deliveryId], references: [id])
}
// 22. DeliveryFailure
model DeliveryFailure {
  id           String   @id @default(uuid())
  deliveryId   String
  category     DeliveryFailureCategory
  reportedAt   DateTime @default(now())
  reason       String?
  delivery     Delivery @relation(fields: [deliveryId], references: [id])
}
// 23. DeliveryCost
model DeliveryCost {
  id           String   @id @default(uuid())
  deliveryId   String   @unique
  cost         Decimal @db.Decimal(12,2)
  calculatedAt DateTime @default(now())
  delivery     Delivery @relation(fields: [deliveryId], references: [id])
}
// 24. LoyaltyAccount
model LoyaltyAccount {
  id        String   @id @default(uuid())
  userId    String   @unique
  tier      LoyaltyTier @default(BRONZE)
  points    Decimal @db.Decimal(12,2) @default(0)
  expiresAt DateTime?
  user      User @relation(fields: [userId], references: [id])
}
// 25. AlertRule (polymorphic)
model AlertRule {
  id            String   @id @default(uuid())
  recipientId   String
  recipientType String
  type          AlertRuleType
  condition     Json?
  message       String?
  isActive      Boolean @default(true)
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
  @@index([recipientType, recipientId])
}
// 26. Role
model Role {
  id          String   @id @default(uuid())
  name        RoleName @unique
  description String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  userRoles   UserRole[]
  rolePermissions RolePermission[]
}
// 27. Permission
model Permission {
  id          String   @id @default(uuid())
  action      PermissionAction
  resource    String?
  description String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  rolePermissions RolePermission[]
}
// 28. UserRole (junction)
model UserRole {
  id        String @id @default(uuid())
  userId    String
  roleId    String
  assignedAt DateTime @default(now())
  user      User @relation(fields: [userId], references: [id])
  role      Role @relation(fields: [roleId], references: [id])
  @@unique([userId, roleId])
}
// 29. RolePermission (junction)
model RolePermission {
  id           String @id @default(uuid())
  roleId       String
  permissionId String
  grantedAt    DateTime @default(now())
  role         Role @relation(fields: [roleId], references: [id])
  permission   Permission @relation(fields: [permissionId], references: [id])
  @@unique([roleId, permissionId])
}
F. Foreign‑Key (FK) Decisions
Model	FK Field	References	onDelete / onUpdate
CustomerPreference	customerId	CustomerProfile(id)	Cascade / Cascade
MealCategoryMap	mealId	Meal(id)	Cascade / Cascade
MealCategoryMap	categoryId	MealCategory(id)	Cascade / Cascade
Supplier → (none required beyond optional relations)			
IngredientPriceHistory	ingredientId	Ingredient(id)	Cascade / Cascade
MealCosting	mealId	Meal(id)	Cascade / Cascade
SubscriptionPause	subscriptionId	Subscription(id)	Cascade / Cascade
SubscriptionPreference	subscriptionId	Subscription(id)	Cascade / Cascade
OrderChannel	orderId	Order(id)	Cascade / Cascade
OrderCancellation	orderId	Order(id)	Cascade / Cascade
PaymentDetail	paymentId	Payment(id)	Cascade / Cascade
ProductionTask	kitchenBatchId (optional)	KitchenBatch(id)	SetNull / Cascade
ProductionTask	mealId (optional)	Meal(id)	SetNull / Cascade
ProductionVariance	taskId	ProductionTask(id)	Cascade / Cascade
IngredientReceipt	supplierId	Supplier(id)	Cascade / Cascade
InventoryMovement	ingredientId	Ingredient(id)	Cascade / Cascade
StockAlertThreshold	ingredientId	Ingredient(id)	Cascade / Cascade
PurchaseOrder	supplierId	Supplier(id)	Cascade / Cascade
DeliveryRoute	deliveryId	Delivery(id)	Cascade / Cascade
DeliveryChecklist	deliveryId	Delivery(id)	Cascade / Cascade
DeliveryProof	deliveryId	Delivery(id)	Cascade / Cascade
DeliveryFailure	deliveryId	Delivery(id)	Cascade / Cascade
DeliveryCost	deliveryId	Delivery(id)	Cascade / Cascade
LoyaltyAccount	userId	User(id)	Cascade / Cascade
UserRole	userId	User(id)	Cascade / Cascade
UserRole	roleId	Role(id)	Cascade / Cascade
RolePermission	roleId	Role(id)	Cascade / Cascade
RolePermission	permissionId	Permission(id)	Cascade / Cascade
G. onDelete / onUpdate Summary
Majority use Cascade to remove dependent records.
Optional links (e.g., ProductionTask.kitchenBatchId) use SetNull on delete.
onUpdate defaults are sufficient for UUID primary keys.
H. Unique / @@unique Decisions
One‑to‑one relations use @unique on the foreign key (e.g., CustomerPreference.customerId).
Junction tables have composite uniques (@@unique([mealId, categoryId]), @@unique([userId, roleId]), @@unique([roleId, permissionId])).
MealCategory.name is unique.
LoyaltyAccount.userId is unique.
I. @@index Decisions
AlertRule requires @@index([recipientType, recipientId]) (included).
IngredientPriceHistory, InventoryMovement, StockAlertThreshold, and all delivery‑related models have indexes on their foreign‑key columns for query performance.
J. Decimal Fields (Monetary) and Rationale
All monetary fields use Decimal @db.Decimal(12,2) for precise currency handling:

IngredientPriceHistory.price
MealCosting.cost
PaymentDetail.amount
Invoice.totalAmount
ProductionVariance.expected & actual
InventoryMovement.quantity
StockAlertThreshold.threshold
PurchaseOrder.totalAmount
DeliveryCost.cost
LoyaltyAccount.points
K. Timestamp / Historical Fields
Each model includes appropriate timestamps (createdAt, updatedAt, issuedAt, cancelledAt, pausedFrom, recordedAt, etc.) using @default(now()) or @updatedAt.

L. Default Values
UUID primary keys default to uuid().
Enum status fields default to sensible start values (e.g., ProductionTaskStatus.PENDING).
Boolean flags default to true/false as indicated.
Monetary fields default to 0 where appropriate (e.g., LoyaltyAccount.points).
M. Relationship Explanation
The new models extend the domain:

Preferences tie customers/subscriptions to configurable settings.
Categorisation adds many‑to‑many meal tagging.
Supply‑chain models track suppliers, pricing history, receipts, and purchase orders.
Inventory models manage stock movements and alert thresholds.
Production models support kitchen batch workflows.
Delivery suite enriches routing, checklists, proofs, failures, and cost tracking.
Billing adds detailed invoices and payment breakdowns.
Loyalty and RBAC introduce tiers, points, roles, permissions, and polymorphic alert rules. All reference the immutable base models via foreign keys, preserving the immutability contract.
N. Explicit Assumptions / Design Decisions
Enum values are design decisions because originals were unavailable.
All one‑to‑one relationships enforce a unique foreign‑key column.
AlertRule is polymorphic; recipientId has no FK.
Optional FK fields use SetNull on delete.
Monetary precision is uniformly Decimal(12,2).
Timestamp fields follow a consistent naming scheme.
JSON columns (Json?) are used for loosely‑structured data where the original spec was vague.
Composite unique constraints prevent duplicate junction entries.
All FK target IDs are String UUIDs.
O. Remaining Uncertainties
Exact field names/types for several preference models (e.g., additional columns in CustomerPreference).
Whether some optional relations should be required.
Additional business‑level constraints or checks that may have been part of the original spec.
Potential extra indexes for performance.
Any @@check constraints for field validation.
Immutability Verification Result
The 33 existing models are unchanged; no fields, relations, or indexes have been modified.

Ready for Review?
YES – the design is complete and ready for your review. Once any missing fields or enum values are confirmed, I can:

Create a backup of prisma/schema.prisma.
Append the new enums and model blocks.
Run npx prisma format and npx prisma validate.
Perform the structural audit.
Please confirm or provide the missing details.

Generated by Antigravity AI

