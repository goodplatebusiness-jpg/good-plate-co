import React, { createContext, useContext, useState, useEffect } from 'react';
import { DEMO_USERS, INITIAL_ORDERS, INITIAL_KITCHEN_BATCHES, INITIAL_KITCHEN_CHECKLIST, INITIAL_INVENTORY, INITIAL_REQUESTS, INITIAL_FEEDBACKS, INITIAL_WASTAGE_LOGS, INITIAL_FINANCE_STATS } from '../data/mockData';
import { SUBSCRIPTION_PLANS, DEFAULT_CUTOFF_SETTINGS } from '../data/plansData';
import { VEG_30_DAY_MENU } from '../data/menuData';

const AppContext = createContext(null);

export const AppProvider = ({ children }) => {
  // 1. Current User / Auth State
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      // Support URL role query for direct preview and testing (e.g. ?role=kitchen)
      if (typeof window !== 'undefined' && window.location.search) {
        const params = new URLSearchParams(window.location.search);
        const queryRole = params.get('role');
        if (queryRole && DEMO_USERS[queryRole]) {
          localStorage.setItem('gpc_user', JSON.stringify(DEMO_USERS[queryRole]));
          return DEMO_USERS[queryRole];
        }
      }
      const saved = localStorage.getItem('gpc_user');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });

  // Registered users database (persisted to localStorage)
  const [registeredUsers, setRegisteredUsers] = useState(() => {
    try {
      const saved = localStorage.getItem('gpc_registered_users');
      return saved ? JSON.parse(saved) : DEMO_USERS;
    } catch (e) {
      return DEMO_USERS;
    }
  });

  // 2. Orders State
  const [orders, setOrders] = useState(() => {
    try {
      const saved = localStorage.getItem('gpc_orders');
      return saved ? JSON.parse(saved) : INITIAL_ORDERS;
    } catch (e) {
      return INITIAL_ORDERS;
    }
  });

  // 3. Customer Service Requests
  const [requests, setRequests] = useState(() => {
    try {
      const saved = localStorage.getItem('gpc_requests');
      return saved ? JSON.parse(saved) : INITIAL_REQUESTS;
    } catch (e) {
      return INITIAL_REQUESTS;
    }
  });

  // 4. Kitchen Production Batches
  const [kitchenBatches, setKitchenBatches] = useState(() => {
    try {
      const saved = localStorage.getItem('gpc_kitchen_batches');
      return saved ? JSON.parse(saved) : INITIAL_KITCHEN_BATCHES;
    } catch (e) {
      return INITIAL_KITCHEN_BATCHES;
    }
  });

  // 5. Kitchen Checklist
  const [checklist, setChecklist] = useState(() => {
    try {
      const saved = localStorage.getItem('gpc_checklist');
      return saved ? JSON.parse(saved) : INITIAL_KITCHEN_CHECKLIST;
    } catch (e) {
      return INITIAL_KITCHEN_CHECKLIST;
    }
  });

  // 6. Inventory
  const [inventory, setInventory] = useState(() => {
    try {
      const saved = localStorage.getItem('gpc_inventory');
      return saved ? JSON.parse(saved) : INITIAL_INVENTORY;
    } catch (e) {
      return INITIAL_INVENTORY;
    }
  });

  // 7. Wastage Logs
  const [wastageLogs, setWastageLogs] = useState(() => {
    try {
      const saved = localStorage.getItem('gpc_wastage');
      return saved ? JSON.parse(saved) : INITIAL_WASTAGE_LOGS;
    } catch (e) {
      return INITIAL_WASTAGE_LOGS;
    }
  });

  // 8. Feedbacks & Ratings
  const [feedbacks, setFeedbacks] = useState(() => {
    try {
      const saved = localStorage.getItem('gpc_feedbacks');
      return saved ? JSON.parse(saved) : INITIAL_FEEDBACKS;
    } catch (e) {
      return INITIAL_FEEDBACKS;
    }
  });

  // 9. Subscription Plans (Configurable)
  const [plans, setPlans] = useState(() => {
    try {
      const saved = localStorage.getItem('gpc_plans');
      return saved ? JSON.parse(saved) : SUBSCRIPTION_PLANS;
    } catch (e) {
      return SUBSCRIPTION_PLANS;
    }
  });

  // 10. Cut-off Policy
  const [cutoffSettings, setCutoffSettings] = useState(() => {
    try {
      const saved = localStorage.getItem('gpc_cutoffs');
      return saved ? JSON.parse(saved) : DEFAULT_CUTOFF_SETTINGS;
    } catch (e) {
      return DEFAULT_CUTOFF_SETTINGS;
    }
  });

  // 11. 30-Day Menu
  const [menu, setMenu] = useState(() => {
    try {
      const saved = localStorage.getItem('gpc_menu');
      return saved ? JSON.parse(saved) : VEG_30_DAY_MENU;
    } catch (e) {
      return VEG_30_DAY_MENU;
    }
  });

  // 12. Multi-Step Subscription Wizard Draft State
  const [subscriptionDraft, setSubscriptionDraft] = useState(() => {
    try {
      const saved = localStorage.getItem('gpc_subscription_draft');
      return saved ? JSON.parse(saved) : {
        planId: 'weekly-fresh',
        selectedSlots: ['lunch'],
        spiceLevel: 'Medium',
        allergyNotes: '',
        addressLabel: 'Home',
        addressLine: 'Flat 402, Oakwood Heights, Bellandur',
        city: 'Bengaluru',
        pincode: '560103',
        deliveryInstructions: 'Leave with building security or ring bell.',
        contactName: 'Priya Sharma',
        contactPhone: '+91 98765 43210',
        promoCode: 'FIRSTPLATE',
        promoApplied: true,
        promoDiscount: 150
      };
    } catch (e) {
      return {
        planId: 'weekly-fresh',
        selectedSlots: ['lunch'],
        spiceLevel: 'Medium',
        allergyNotes: '',
        addressLabel: 'Home',
        addressLine: 'Flat 402, Oakwood Heights, Bellandur',
        city: 'Bengaluru',
        pincode: '560103',
        deliveryInstructions: 'Leave with building security or ring bell.',
        contactName: 'Priya Sharma',
        contactPhone: '+91 98765 43210',
        promoCode: 'FIRSTPLATE',
        promoApplied: true,
        promoDiscount: 150
      };
    }
  });

  const updateSubscriptionDraft = (updates) => {
    setSubscriptionDraft(prev => {
      const next = { ...prev, ...updates };
      localStorage.setItem('gpc_subscription_draft', JSON.stringify(next));
      return next;
    });
  };

  // Persist key state changes
  useEffect(() => {
    if (currentUser) {
      localStorage.setItem('gpc_user', JSON.stringify(currentUser));
    } else {
      localStorage.removeItem('gpc_user');
    }
  }, [currentUser]);

  useEffect(() => {
    localStorage.setItem('gpc_registered_users', JSON.stringify(registeredUsers));
  }, [registeredUsers]);

  useEffect(() => {
    localStorage.setItem('gpc_orders', JSON.stringify(orders));
  }, [orders]);

  useEffect(() => {
    localStorage.setItem('gpc_requests', JSON.stringify(requests));
  }, [requests]);

  useEffect(() => {
    localStorage.setItem('gpc_kitchen_batches', JSON.stringify(kitchenBatches));
  }, [kitchenBatches]);

  useEffect(() => {
    localStorage.setItem('gpc_checklist', JSON.stringify(checklist));
  }, [checklist]);

  useEffect(() => {
    localStorage.setItem('gpc_inventory', JSON.stringify(inventory));
  }, [inventory]);

  useEffect(() => {
    localStorage.setItem('gpc_wastage', JSON.stringify(wastageLogs));
  }, [wastageLogs]);

  useEffect(() => {
    localStorage.setItem('gpc_feedbacks', JSON.stringify(feedbacks));
  }, [feedbacks]);

  useEffect(() => {
    localStorage.setItem('gpc_plans', JSON.stringify(plans));
  }, [plans]);

  // Auth Methods
  const login = (email, password) => {
    const cleanEmail = email.trim().toLowerCase();
    for (const [key, user] of Object.entries(registeredUsers)) {
      if (user.email.toLowerCase() === cleanEmail && user.password === password) {
        setCurrentUser(user);
        return { success: true, user };
      }
    }
    return { success: false, message: "Invalid email or password. Please use demo credentials or register." };
  };

  const register = ({ name, email, phone, password }) => {
    const cleanEmail = email.trim().toLowerCase();
    
    // Check if user already exists
    for (const [key, user] of Object.entries(registeredUsers)) {
      if (user.email.toLowerCase() === cleanEmail) {
        return { success: false, message: "An account with this email already exists. Please log in." };
      }
    }

    const newUser = {
      id: `usr-cust-${Date.now()}`,
      name: name.trim(),
      email: cleanEmail,
      phone: phone.trim() || "+91 98765 43210",
      password: password,
      role: 'customer',
      addresses: [
        { id: "addr-1", label: "Home (Default)", line1: "Flat 402, Oakwood Heights, Bellandur", city: "Bengaluru", pincode: "560103", isDefault: true }
      ],
      activeSubscription: null
    };

    const updated = { ...registeredUsers, [newUser.id]: newUser };
    setRegisteredUsers(updated);
    setCurrentUser(newUser);

    // Update draft contact info
    updateSubscriptionDraft({
      contactName: newUser.name,
      contactPhone: newUser.phone
    });

    return { success: true, user: newUser };
  };

  const quickLogin = (role) => {
    if (DEMO_USERS[role]) {
      setCurrentUser(DEMO_USERS[role]);
      return { success: true, user: DEMO_USERS[role] };
    }
    return { success: false, message: "Role not found." };
  };

  const logout = () => {
    setCurrentUser(null);
    localStorage.removeItem('gpc_user');
  };

  // Order Operations
  const addOrder = (orderData) => {
    const newId = `ORD-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const newOrder = {
      id: newId,
      customerId: currentUser?.id || "usr-cust-001",
      customerName: currentUser?.name || orderData.customerName || "Priya Sharma",
      customerPhone: currentUser?.phone || orderData.customerPhone || "+91 98765 43210",
      status: "Confirmed",
      paymentStatus: "Paid",
      deliveryPartnerId: "usr-del-001",
      deliveryPartnerName: "Ramesh Kumar",
      createdAt: new Date().toISOString(),
      ...orderData
    };
    setOrders(prev => [newOrder, ...prev]);

    // Also update customer's active subscription if applicable
    if (orderData.planId && currentUser) {
      const updatedUser = {
        ...currentUser,
        activeSubscription: {
          id: `sub-${Math.floor(1000 + Math.random() * 9000)}`,
          planId: orderData.planId,
          planName: orderData.planName,
          status: "Active",
          startDate: new Date().toISOString().split('T')[0],
          endDate: new Date(Date.now() + 30*24*60*60*1000).toISOString().split('T')[0],
          totalDays: orderData.durationDays || 30,
          daysRemaining: orderData.durationDays || 30,
          mealsIncluded: orderData.mealsIncluded || ["lunch"],
          dailySlots: orderData.dailySlots || ["Lunch (11:30 AM - 1:00 PM)"],
          pricePaid: orderData.amount,
          paymentId: `PAY-${Date.now()}`
        }
      };
      setCurrentUser(updatedUser);
    }

    return newOrder;
  };

  const updateOrderStatus = (orderId, newStatus, extraData = {}) => {
    setOrders(prev => prev.map(ord => {
      if (ord.id === orderId) {
        return {
          ...ord,
          status: newStatus,
          ...extraData,
          updatedAt: new Date().toISOString()
        };
      }
      return ord;
    }));
  };

  const cancelMealOrder = (orderId, reason = "Customer requested before cutoff") => {
    updateOrderStatus(orderId, "Cancelled", { cancellationReason: reason });
  };

  // Service Request Operations
  const createRequest = (requestData) => {
    const newReq = {
      id: `REQ-2026-${Math.floor(100 + Math.random() * 900)}`,
      customerId: currentUser?.id || "usr-cust-001",
      customerName: currentUser?.name || "Priya Sharma",
      customerPhone: currentUser?.phone || "+91 98765 43210",
      dateRaised: new Date().toISOString().split('T')[0],
      status: "Pending",
      adminNotes: "Received in operations queue.",
      resolvedBy: "Pending",
      ...requestData
    };
    setRequests(prev => [newReq, ...prev]);
    return newReq;
  };

  const updateRequestStatus = (requestId, newStatus, adminNotes = "") => {
    setRequests(prev => prev.map(req => {
      if (req.id === requestId) {
        return {
          ...req,
          status: newStatus,
          adminNotes: adminNotes || req.adminNotes,
          resolvedBy: currentUser?.name || "Admin",
          resolvedAt: new Date().toISOString()
        };
      }
      return req;
    }));
  };

  // Kitchen Operations
  const updateBatchStatus = (batchId, newStatus) => {
    setKitchenBatches(prev => prev.map(b => b.id === batchId ? { ...b, status: newStatus } : b));
  };

  const toggleChecklistItem = (itemId) => {
    setChecklist(prev => prev.map(item => {
      if (item.id === itemId) {
        const nextState = !item.done;
        return {
          ...item,
          done: nextState,
          checkedBy: nextState ? (currentUser?.name || "Staff") : "Pending"
        };
      }
      return item;
    }));
  };

  // Delivery Operations
  const submitProofOfDelivery = (orderId, receiverName, deliveryNote = "", photoUrl = null) => {
    updateOrderStatus(orderId, "Delivered", {
      deliveredAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      receiverName: receiverName || "Customer (Self)",
      deliveryNote,
      proofPhoto: photoUrl
    });
  };

  const recordFailedDelivery = (orderId, reason, note = "") => {
    updateOrderStatus(orderId, "Failed Delivery", {
      failedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      failedReason: reason,
      deliveryNote: note
    });
  };

  // Inventory Operations
  const adjustStock = (itemId, delta) => {
    setInventory(prev => prev.map(item => {
      if (item.id === itemId) {
        const newStock = Math.max(0, +(item.closingStock + delta).toFixed(2));
        return {
          ...item,
          closingStock: newStock,
          status: newStock <= item.minThreshold ? "Low Stock Alert" : "Adequate"
        };
      }
      return item;
    }));
  };

  // Feedback Operations
  const submitFeedback = (feedbackData) => {
    const newFeedback = {
      id: `FDB-${Math.floor(100 + Math.random() * 900)}`,
      customerName: currentUser?.name || "Priya Sharma",
      date: new Date().toISOString().split('T')[0],
      verified: true,
      ...feedbackData
    };
    setFeedbacks(prev => [newFeedback, ...prev]);
    return newFeedback;
  };

  // Admin Plan Config Operations
  const updatePlan = (planId, updatedFields) => {
    setPlans(prev => prev.map(p => p.id === planId ? { ...p, ...updatedFields } : p));
  };

  // Admin Menu Operations
  const updateMenuItem = (dayNumber, mealSlot, updatedData) => {
    setMenu(prev => prev.map(d => {
      if (d.day === dayNumber) {
        return {
          ...d,
          [mealSlot]: {
            ...d[mealSlot],
            ...updatedData
          }
        };
      }
      return d;
    }));
  };

  // Reset Demo Data
  const resetDemoData = () => {
    localStorage.clear();
    setCurrentUser(null);
    setRegisteredUsers(DEMO_USERS);
    setOrders(INITIAL_ORDERS);
    setRequests(INITIAL_REQUESTS);
    setKitchenBatches(INITIAL_KITCHEN_BATCHES);
    setChecklist(INITIAL_KITCHEN_CHECKLIST);
    setInventory(INITIAL_INVENTORY);
    setWastageLogs(INITIAL_WASTAGE_LOGS);
    setFeedbacks(INITIAL_FEEDBACKS);
    setPlans(SUBSCRIPTION_PLANS);
    setCutoffSettings(DEFAULT_CUTOFF_SETTINGS);
    setMenu(VEG_30_DAY_MENU);
  };

  return (
    <AppContext.Provider
      value={{
        currentUser,
        setCurrentUser,
        login,
        register,
        quickLogin,
        logout,
        subscriptionDraft,
        updateSubscriptionDraft,
        orders,
        addOrder,
        updateOrderStatus,
        cancelMealOrder,
        requests,
        createRequest,
        updateRequestStatus,
        kitchenBatches,
        updateBatchStatus,
        checklist,
        toggleChecklistItem,
        inventory,
        adjustStock,
        wastageLogs,
        setWastageLogs,
        feedbacks,
        submitFeedback,
        plans,
        updatePlan,
        cutoffSettings,
        setCutoffSettings,
        menu,
        updateMenuItem,
        financeStats: INITIAL_FINANCE_STATS,
        resetDemoData
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp must be used within an AppProvider");
  }
  return context;
};
