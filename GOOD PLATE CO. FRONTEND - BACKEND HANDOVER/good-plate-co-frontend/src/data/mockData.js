// Complete Initial Mock Data for GPC Meal Subscription Platform

export const DEMO_USERS = {
  customer: {
    id: "usr-cust-001",
    email: "customer@thegoodplate.com",
    password: "customer123",
    role: "customer",
    name: "Priya Sharma",
    phone: "+91 98765 43210",
    avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80",
    joinedDate: "2026-10-15",
    addresses: [
      {
        id: "addr-1",
        label: "Home (Default)",
        line1: "Flat 402, Oakwood Heights, Green Glen Layout",
        line2: "Bellandur, Outer Ring Road",
        city: "Bengaluru",
        pincode: "560103",
        landmark: "Near Sobha Iris",
        instructions: "Please leave at security desk or ring bell once.",
        isDefault: true
      },
      {
        id: "addr-2",
        label: "Office",
        line1: "5th Floor, Tower B, Ecospace Tech Park",
        line2: "Marathahalli - Sarjapur Outer Ring Road",
        city: "Bengaluru",
        pincode: "560103",
        landmark: "Reception Desk",
        instructions: "Deliver to 5th floor reception desk before 12:45 PM.",
        isDefault: false
      }
    ],
    preferences: {
      dietary: "Strict Pure Vegetarian",
      proteinGoal: "High Protein (25g+ per meal)",
      spiceLevel: "Medium",
      allergies: ["No excessive peanuts", "Low onion-garlic preferred"],
      notes: "Please pack raita chilled and phulkas warm in separate paper wrap."
    },
    activeSubscription: {
      id: "sub-1001",
      planId: "monthly-ghar",
      planName: "Monthly Ghar (Best Value)",
      status: "Active", // Active, Paused, Expired
      startDate: "2026-11-01",
      endDate: "2026-11-30",
      totalDays: 26,
      daysRemaining: 14,
      mealsIncluded: ["lunch", "dinner"],
      dailySlots: ["Lunch (11:30 AM - 1:00 PM)", "Dinner (7:00 PM - 8:30 PM)"],
      pausedDates: ["2026-11-20", "2026-11-21"],
      pricePaid: 5499,
      paymentId: "PAY-TGPC-98214"
    }
  },

  kitchen: {
    id: "usr-kitch-001",
    email: "kitchen@thegoodplate.com",
    password: "kitchen123",
    role: "kitchen",
    name: "Chef Sanjeev Nair",
    title: "Executive Head Chef",
    facility: "Central Production Kitchen #01 (Whitefield)",
    shift: "Morning & Afternoon Shift (05:00 AM - 03:00 PM)",
    phone: "+91 98111 22334"
  },

  delivery: {
    id: "usr-del-001",
    email: "delivery@thegoodplate.com",
    password: "delivery123",
    role: "delivery",
    name: "Ramesh Kumar",
    vehicleNumber: "KA-01-EQ-4421 (Electric EV Two-Wheeler)",
    assignedZone: "Zone 4: Bellandur - HSR - Sarjapur Road",
    phone: "+91 97222 33445",
    rating: 4.9,
    completedToday: 18,
    pendingToday: 4
  },

  admin: {
    id: "usr-adm-001",
    email: "admin@thegoodplate.com",
    password: "admin123",
    role: "admin",
    name: "Yogita Patil",
    title: "Founder & Operations Director",
    company: "The Good Plate Club (GPC)",
    phone: "+91 98333 44556"
  }
};

// Initial Orders across Customer, Kitchen, Delivery and Admin
export const INITIAL_ORDERS = [
  {
    id: "ORD-2026-8801",
    customerId: "usr-cust-001",
    customerName: "Priya Sharma",
    customerPhone: "+91 98765 43210",
    customerAddress: "Flat 402, Oakwood Heights, Bellandur, Bengaluru",
    planId: "monthly-ghar",
    planName: "Monthly Ghar",
    mealSlot: "lunch",
    slotLabel: "Lunch (11:30 AM - 1:00 PM)",
    date: "2026-11-28", // Today
    dayNumber: 1,
    dishName: "Punjabi Chole with Soft Phulkas & Beet Raita",
    accompaniments: "3 Soft Phulkas, Beetroot Raita, Green Salad & Lemon wedge",
    kcal: 585,
    protein: 23,
    status: "Out for Delivery", // Received, Confirmed, Preparing, Packed, Out for Delivery, Delivered, Cancelled
    paymentStatus: "Paid",
    amount: 199,
    deliveryPartnerId: "usr-del-001",
    deliveryPartnerName: "Ramesh Kumar",
    deliveryPartnerPhone: "+91 97222 33445",
    estimatedDeliveryTime: "12:35 PM",
    deliveryInstructions: "Leave with security or ring flat 402 bell.",
    bagasseContainerId: "BAG-8801-A",
    createdAt: "2026-11-28T06:00:00Z"
  },
  {
    id: "ORD-2026-8802",
    customerId: "usr-cust-001",
    customerName: "Priya Sharma",
    customerPhone: "+91 98765 43210",
    customerAddress: "Flat 402, Oakwood Heights, Bellandur, Bengaluru",
    planId: "monthly-ghar",
    planName: "Monthly Ghar",
    mealSlot: "dinner",
    slotLabel: "Dinner (7:00 PM - 8:30 PM)",
    date: "2026-11-28", // Today
    dayNumber: 1,
    dishName: "Slow Simmered Dal Makhani with Mill'd Phulkas & Kachumber",
    accompaniments: "2 Soft Phulkas, Fresh Kachumber Salad",
    kcal: 510,
    protein: 20,
    status: "Confirmed",
    paymentStatus: "Paid",
    amount: 199,
    deliveryPartnerId: "usr-del-001",
    deliveryPartnerName: "Ramesh Kumar",
    deliveryPartnerPhone: "+91 97222 33445",
    estimatedDeliveryTime: "07:45 PM",
    deliveryInstructions: "Ring bell twice.",
    bagasseContainerId: "BAG-8802-B",
    createdAt: "2026-11-28T06:00:00Z"
  },
  {
    id: "ORD-2026-8803",
    customerId: "usr-cust-002",
    customerName: "Aditya Verma",
    customerPhone: "+91 99111 88223",
    customerAddress: "Villa 12, Adarsh Palm Retreat, Bellandur",
    planId: "weekly-fresh",
    planName: "Weekly Fresh",
    mealSlot: "lunch",
    slotLabel: "Lunch (11:30 AM - 1:00 PM)",
    date: "2026-11-28",
    dayNumber: 1,
    dishName: "Punjabi Chole with Soft Phulkas & Beet Raita",
    accompaniments: "3 Soft Phulkas, Beet Raita",
    kcal: 585,
    protein: 23,
    status: "Delivered",
    paymentStatus: "Paid",
    amount: 199,
    deliveryPartnerId: "usr-del-001",
    deliveryPartnerName: "Ramesh Kumar",
    deliveryPartnerPhone: "+91 97222 33445",
    deliveredAt: "12:15 PM",
    receiverName: "Aditya Verma (Self)",
    createdAt: "2026-11-28T06:00:00Z"
  },
  {
    id: "ORD-2026-8804",
    customerId: "usr-cust-003",
    customerName: "Sneha Mukherjee",
    customerPhone: "+91 98450 12345",
    customerAddress: "Flat 10B, SJR Spencer, Marathahalli",
    planId: "executive-wellness",
    planName: "Executive Wellness",
    mealSlot: "breakfast",
    slotLabel: "Breakfast (7:00 AM - 8:30 AM)",
    date: "2026-11-28",
    dayNumber: 1,
    dishName: "Ajwain Paneer Mini Parathas with Mint Curd",
    accompaniments: "Mint Curd, Pickle hint",
    kcal: 420,
    protein: 18,
    status: "Delivered",
    paymentStatus: "Paid",
    amount: 150,
    deliveryPartnerId: "usr-del-002",
    deliveryPartnerName: "Sunil Joshi",
    deliveredAt: "07:55 AM",
    receiverName: "Security Gate 1",
    createdAt: "2026-11-28T05:00:00Z"
  },
  {
    id: "ORD-2026-8805",
    customerId: "usr-cust-004",
    customerName: "Rahul Desai",
    customerPhone: "+91 97333 44556",
    customerAddress: "Sobha Dream Acres, Wing 8, Panathur",
    planId: "trial-dabba",
    planName: "Trial Dabba",
    mealSlot: "lunch",
    slotLabel: "Lunch (11:30 AM - 1:00 PM)",
    date: "2026-11-28",
    dayNumber: 1,
    dishName: "Punjabi Chole with Soft Phulkas & Beet Raita",
    accompaniments: "3 Soft Phulkas, Beet Raita",
    kcal: 585,
    protein: 23,
    status: "Packed",
    paymentStatus: "Paid",
    amount: 150,
    deliveryPartnerId: "usr-del-001",
    deliveryPartnerName: "Ramesh Kumar",
    createdAt: "2026-11-28T06:00:00Z"
  },
  {
    id: "ORD-2026-8806",
    customerId: "usr-cust-005",
    customerName: "Ananya Iyer",
    customerPhone: "+91 96222 11990",
    customerAddress: "Salarpuria Sattva Greenage, HSR Layout",
    planId: "monthly-ghar",
    planName: "Monthly Ghar",
    mealSlot: "lunch",
    slotLabel: "Lunch (11:30 AM - 1:00 PM)",
    date: "2026-11-28",
    dayNumber: 1,
    dishName: "Punjabi Chole with Soft Phulkas & Beet Raita",
    accompaniments: "3 Soft Phulkas, Beet Raita",
    kcal: 585,
    protein: 23,
    status: "Preparing",
    paymentStatus: "Paid",
    amount: 199,
    deliveryPartnerId: "usr-del-001",
    deliveryPartnerName: "Ramesh Kumar",
    createdAt: "2026-11-28T06:00:00Z"
  }
];

// Kitchen Production Batches for Today
export const INITIAL_KITCHEN_BATCHES = [
  {
    id: "BATCH-BF-01",
    category: "breakfast",
    dishName: "Ajwain Paneer Mini Parathas with Mint Curd",
    totalPortions: 48,
    preparedPortions: 48,
    packedPortions: 48,
    status: "Completed", // Planned, Preparing, Cooking, Portioned, Packed, Completed
    startTime: "05:30 AM",
    targetDispatch: "07:00 AM",
    station: "Griddle & Tandoor Station",
    leadCook: "Chef Dinesh",
    ingredientsRequired: [
      { name: "Mill'd Multigrain Atta", qty: "3.2 kg" },
      { name: "Fresh Malai Paneer", qty: "2.5 kg" },
      { name: "Fresh Curd for Dip", qty: "4.0 kg" },
      { name: "Cold-Pressed Mustard Oil", qty: "0.4 kg" }
    ]
  },
  {
    id: "BATCH-LN-01",
    category: "lunch",
    dishName: "Punjabi Chole Amritsari",
    totalPortions: 112,
    preparedPortions: 112,
    packedPortions: 94,
    status: "Packing in Progress",
    startTime: "08:30 AM",
    targetDispatch: "11:15 AM",
    station: "Curry Cauldrons #2 & #3",
    leadCook: "Chef Manoj",
    ingredientsRequired: [
      { name: "Kabuli Chickpeas (Soaked)", qty: "11.5 kg" },
      { name: "Tomato-Onion Bhuna Gravy", qty: "7.0 kg" },
      { name: "Amritsari Chole Spice Blend", qty: "0.8 kg" },
      { name: "Cold-Pressed Mustard Oil", qty: "1.2 kg" }
    ]
  },
  {
    id: "BATCH-LN-02",
    category: "lunch",
    dishName: "Soft Mill'd Phulkas (3 per portion)",
    totalPortions: 336, // 112 portions * 3
    preparedPortions: 336,
    packedPortions: 282,
    status: "Packing in Progress",
    startTime: "09:30 AM",
    targetDispatch: "11:15 AM",
    station: "Roti Line #1 & #2",
    leadCook: "Kailash & Team",
    ingredientsRequired: [
      { name: "Whole Multigrain Atta", qty: "9.5 kg" },
      { name: "Pure Ghee for brush", qty: "0.35 kg" }
    ]
  },
  {
    id: "BATCH-LN-03",
    category: "lunch",
    dishName: "Fresh Ruby Beetroot Raita",
    totalPortions: 112,
    preparedPortions: 112,
    packedPortions: 112,
    status: "Completed",
    startTime: "09:00 AM",
    targetDispatch: "11:15 AM",
    station: "Cold Pantry & Salad Station",
    leadCook: "Chef Geeta",
    ingredientsRequired: [
      { name: "Set Curd (Probiotic)", qty: "9.0 kg" },
      { name: "Steamed Grated Beetroot", qty: "3.5 kg" },
      { name: "Roasted Cumin & Rock Salt", qty: "0.3 kg" }
    ]
  },
  {
    id: "BATCH-SN-01",
    category: "snack",
    dishName: "Lemon Makhana Bhel + Fresh Guava",
    totalPortions: 38,
    preparedPortions: 38,
    packedPortions: 15,
    status: "Portioned",
    startTime: "12:00 PM",
    targetDispatch: "03:30 PM",
    station: "Pantry Line",
    leadCook: "Chef Dinesh",
    ingredientsRequired: [
      { name: "Dry Roasted Makhana", qty: "1.2 kg" },
      { name: "Fresh Pink Guava", qty: "3.5 kg" },
      { name: "Roasted Peanuts", qty: "0.4 kg" }
    ]
  },
  {
    id: "BATCH-DN-01",
    category: "dinner",
    dishName: "Slow Simmered Dal Makhani",
    totalPortions: 88,
    preparedPortions: 88,
    packedPortions: 0,
    status: "Cooking (Simmering)",
    startTime: "10:00 AM",
    targetDispatch: "06:30 PM",
    station: "Cauldron #1 (Low flame)",
    leadCook: "Chef Sanjeev Nair",
    ingredientsRequired: [
      { name: "Whole Urad & Jammu Rajma", qty: "7.2 kg" },
      { name: "Tomato Reduction", qty: "5.5 kg" },
      { name: "Fresh Curd for Light Body", qty: "3.5 kg" },
      { name: "White Butter & Ghee", qty: "0.7 kg" }
    ]
  }
];

// Kitchen Operational Checklist
export const INITIAL_KITCHEN_CHECKLIST = [
  { id: "chk-1", task: "Central kitchen sanitized, surfaces wiped with food-grade sanitizer", category: "Sanitation", time: "05:00 AM", done: true, checkedBy: "Dinesh" },
  { id: "chk-2", task: "Temperature log check: Walk-in refrigerator at 3.4°C, Deep freezer at -18.2°C", category: "Safety", time: "05:15 AM", done: true, checkedBy: "Chef Sanjeev" },
  { id: "chk-3", task: "Morning vegetable & milk intake inspection: 100% fresh, passed quality specs", category: "Receiving", time: "05:30 AM", done: true, checkedBy: "Manoj" },
  { id: "chk-4", task: "Breakfast batch production & portioning check (Ajwain Paneer Mini Parathas)", category: "Production", time: "06:45 AM", done: true, checkedBy: "Chef Sanjeev" },
  { id: "chk-5", task: "Lunch gravy tasting & seasoning check: Chole spice, salt, tang balance verified", category: "Quality Check", time: "10:15 AM", done: true, checkedBy: "Chef Sanjeev" },
  { id: "chk-6", task: "Phulka count & softness test (sample taken from early batch)", category: "Production", time: "10:45 AM", done: true, checkedBy: "Kailash" },
  { id: "chk-7", task: "Bagasse container heat sealing & tamper-evident label placement", category: "Packaging", time: "11:00 AM", done: false, checkedBy: "Pending" },
  { id: "chk-8", task: "Insulated delivery carrier dispatch handover to Fleet Manager", category: "Dispatch", time: "11:20 AM", done: false, checkedBy: "Pending" },
  { id: "chk-9", task: "Afternoon deep clean & sanitation of preparation slabs", category: "Sanitation", time: "02:30 PM", done: false, checkedBy: "Pending" },
  { id: "chk-10", task: "Dinner Dal Makhani 8-hour low simmer check & final seasoning", category: "Dinner Prep", time: "05:30 PM", done: false, checkedBy: "Pending" }
];

// Inventory & Raw Materials
export const INITIAL_INVENTORY = [
  { id: "inv-01", name: "Malai Paneer (Fresh Organic)", category: "Dairy", unit: "kg", openingStock: 25.0, purchases: 30.0, consumption: 28.5, closingStock: 26.5, minThreshold: 15.0, supplier: "Akshayakalpa Organic Farms", costPerUnit: 340, expiryDate: "2026-12-01", status: "Adequate" },
  { id: "inv-02", name: "Kabuli Chickpeas (A-Grade)", category: "Pulses", unit: "kg", openingStock: 80.0, purchases: 50.0, consumption: 16.5, closingStock: 113.5, minThreshold: 30.0, supplier: "Deccan Agritech Collective", costPerUnit: 145, expiryDate: "2027-04-15", status: "Adequate" },
  { id: "inv-03", name: "Whole Black Urad Dal", category: "Pulses", unit: "kg", openingStock: 45.0, purchases: 0.0, consumption: 8.5, closingStock: 36.5, minThreshold: 20.0, supplier: "Deccan Agritech Collective", costPerUnit: 135, expiryDate: "2027-03-20", status: "Adequate" },
  { id: "inv-04", name: "Organic Multigrain Atta (Mill'd)", category: "Grains", unit: "kg", openingStock: 120.0, purchases: 100.0, consumption: 25.0, closingStock: 195.0, minThreshold: 50.0, supplier: "Sahyadri Bio Millers", costPerUnit: 58, expiryDate: "2027-01-10", status: "Adequate" },
  { id: "inv-05", name: "Probiotic Set Curd", category: "Dairy", unit: "kg", openingStock: 40.0, purchases: 50.0, consumption: 42.0, closingStock: 48.0, minThreshold: 25.0, supplier: "Akshayakalpa Organic Farms", costPerUnit: 75, expiryDate: "2026-11-30", status: "Adequate" },
  { id: "inv-06", name: "Fresh Baby Spinach (Palak)", category: "Vegetables", unit: "kg", openingStock: 12.0, purchases: 25.0, consumption: 18.0, closingStock: 19.0, minThreshold: 10.0, supplier: "Hosur Hydroponic Valley", costPerUnit: 48, expiryDate: "2026-11-30", status: "Adequate" },
  { id: "inv-07", name: "Roasted Makhana (Phool)", category: "Dry Goods", unit: "kg", openingStock: 8.5, purchases: 0.0, consumption: 2.2, closingStock: 6.3, minThreshold: 8.0, supplier: "Mithila Makhana Producer Co", costPerUnit: 680, expiryDate: "2027-05-10", status: "Low Stock Alert" },
  { id: "inv-08", name: "Cold-Pressed Mustard Oil", category: "Oils", unit: "Litre", openingStock: 35.0, purchases: 20.0, consumption: 6.5, closingStock: 48.5, minThreshold: 15.0, supplier: "PureCold Press Oils", costPerUnit: 190, expiryDate: "2027-08-01", status: "Adequate" },
  { id: "inv-09", name: "Bagasse 3-Compartment Trays", category: "Packaging", unit: "pcs", openingStock: 650, purchases: 1000, consumption: 245, closingStock: 1405, minThreshold: 500, supplier: "EcoPack Bagasse Innovations", costPerUnit: 9.5, expiryDate: "N/A", status: "Adequate" },
  { id: "inv-10", name: "Unbleached Phulka Paper Wrap", category: "Packaging", unit: "meters", openingStock: 400, purchases: 500, consumption: 210, closingStock: 690, minThreshold: 200, supplier: "EcoPack Bagasse Innovations", costPerUnit: 2.2, expiryDate: "N/A", status: "Adequate" },
  { id: "inv-11", name: "Pink Guava (Fresh Cut Fruit)", category: "Fruits", unit: "kg", openingStock: 5.0, purchases: 15.0, consumption: 12.0, closingStock: 8.0, minThreshold: 10.0, supplier: "Devanahalli Fruit Growers", costPerUnit: 70, expiryDate: "2026-11-29", status: "Low Stock Alert" }
];

// Customer Service Requests & Tickets
export const INITIAL_REQUESTS = [
  {
    id: "REQ-2026-101",
    customerId: "usr-cust-001",
    customerName: "Priya Sharma",
    customerPhone: "+91 98765 43210",
    category: "Pause Request",
    subject: "Pause upcoming Friday dinner (out of station)",
    description: "I will be traveling to Mysore on Dec 01, kindly pause my dinner delivery for Day 04 and add credit to remaining validity.",
    dateRaised: "2026-11-27",
    priority: "Medium",
    status: "Resolved",
    adminNotes: "Paused on calendar. Added +1 compensatory validity day to subscription sub-1001.",
    resolvedBy: "Yogita Patil",
    resolvedAt: "2026-11-27T16:45:00Z"
  },
  {
    id: "REQ-2026-102",
    customerId: "usr-cust-002",
    customerName: "Aditya Verma",
    customerPhone: "+91 99111 88223",
    category: "Address Change",
    subject: "Change lunch drop to Ecospace Office for Mon-Wed",
    description: "Starting next Monday, please route my lunch box to Ecospace Tower B reception instead of home.",
    dateRaised: "2026-11-28",
    priority: "High",
    status: "In Progress",
    adminNotes: "Route coordinator Ramesh notified. Address profile mapped to Route #4.",
    resolvedBy: "Pending"
  },
  {
    id: "REQ-2026-103",
    customerId: "usr-cust-003",
    customerName: "Sneha Mukherjee",
    customerPhone: "+91 98450 12345",
    category: "Meal Modification",
    subject: "Allergy alert: Extra mild spice for curries",
    description: "Currently recovering from throat irritation; request kitchen to prepare low-chilli version for next 3 days.",
    dateRaised: "2026-11-28",
    priority: "High",
    status: "Under Review",
    adminNotes: "Kitchen tagged order #8804 with 'Mild Spice Tag'.",
    resolvedBy: "Chef Sanjeev"
  },
  {
    id: "REQ-2026-104",
    customerId: "usr-cust-005",
    customerName: "Ananya Iyer",
    customerPhone: "+91 96222 11990",
    category: "Subscription Upgrade",
    subject: "Upgrade from Weekly Fresh to Monthly Ghar",
    description: "Loving the food quality! Want to upgrade my plan to Monthly Ghar and avail the free Sunday detox bowl benefits.",
    dateRaised: "2026-11-26",
    priority: "Medium",
    status: "Resolved",
    adminNotes: "Applied upgrade differential pro-rata ₹3,800. Subscription renewed till Dec 25.",
    resolvedBy: "Yogita Patil"
  }
];

// Customer Ratings & Feedbacks
export const INITIAL_FEEDBACKS = [
  {
    id: "FDB-901",
    customerName: "Priya Sharma",
    dishName: "Punjabi Chole with Soft Phulkas & Beet Raita",
    foodRating: 5,
    tasteRating: 5,
    portionRating: 5,
    packagingRating: 5,
    deliveryRating: 5,
    comment: "The chole tasted genuinely like home food with zero oily heaviness! Phulkas were still warm and the bagasse box feels very premium.",
    date: "2026-11-27",
    verified: true
  },
  {
    id: "FDB-902",
    customerName: "Aditya Verma",
    dishName: "Beetroot Hung Curd Grilled Sandwich",
    foodRating: 5,
    tasteRating: 5,
    portionRating: 4,
    packagingRating: 5,
    deliveryRating: 5,
    comment: "Great breakfast idea. The Protein Chef bread was crisp and filling without leaving you sleepy during morning meetings.",
    date: "2026-11-26",
    verified: true
  },
  {
    id: "FDB-903",
    customerName: "Sneha Mukherjee",
    dishName: "Kashmiri Rajma Palak with Jeera Rice",
    foodRating: 5,
    tasteRating: 4,
    portionRating: 5,
    packagingRating: 5,
    deliveryRating: 5,
    comment: "The Kashmiri saunth aroma was heavenly. So relieved to finally find a meal delivery service that doesn't dump palm oil into everything.",
    date: "2026-11-25",
    verified: true
  },
  {
    id: "FDB-904",
    customerName: "Vikram Malhotra",
    dishName: "Sindhi Dal Pakwan Inspired Chana",
    foodRating: 4,
    tasteRating: 5,
    portionRating: 4,
    packagingRating: 4,
    deliveryRating: 4,
    comment: "Loved the pan-crisp khakra innovation! Healthy and hit the right Sunday comfort spot.",
    date: "2026-11-24",
    verified: true
  }
];

// Kitchen Wastage Records
export const INITIAL_WASTAGE_LOGS = [
  { id: "WST-01", date: "2026-11-27", category: "Raw Trimmings", item: "Bottle Gourd & Beet Skins", qtyKg: 2.4, reason: "Outer skin peeling & stem removal", cost: 95, recordedBy: "Manoj" },
  { id: "WST-02", date: "2026-11-27", category: "Overproduction", item: "Extra Steamed Phulkas (6 pcs)", qtyKg: 0.15, reason: "Last minute customer pause after cutoff", cost: 30, recordedBy: "Kailash" },
  { id: "WST-03", date: "2026-11-26", category: "Defective Packaging", item: "Bagasse 3-comp tray", qtyKg: 0.2, reason: "Heat seal calibration test defect", cost: 19, recordedBy: "Dinesh" },
  { id: "WST-04", date: "2026-11-25", category: "Cooking Variance", item: "Chole Gravy bottom scorch", qtyKg: 0.6, reason: "Initial high flame check", cost: 75, recordedBy: "Chef Sanjeev" }
];

// Admin Business Intelligence & Financials
export const INITIAL_FINANCE_STATS = {
  currency: "INR",
  todayRevenue: 28450,
  thisWeekRevenue: 184500,
  thisMonthRevenue: 742000,
  activeSubscribers: 142,
  newSubscribersThisMonth: 38,
  pausedSubscribers: 6,
  cancelledSubscribers: 2,
  totalDeliveriesCompletedToday: 124,
  pendingDeliveriesToday: 18,
  averageRating: 4.88,
  foodCostPct: 32.4, // Industry benchmark 30-35%
  packagingCostPct: 6.2,
  deliveryCostPct: 12.1,
  grossMarginPct: 49.3,
  netMarginPct: 22.8
};
