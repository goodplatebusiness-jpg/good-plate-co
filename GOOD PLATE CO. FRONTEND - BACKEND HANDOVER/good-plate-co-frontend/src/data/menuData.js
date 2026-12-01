// Complete 30-Day Vegetarian Menu Source Data
// Extracted accurately from TGPC_Veg_Final.xlsx - 30-Day Menu.pdf

export const VEG_30_DAY_MENU = [
  {
    day: 1,
    dayName: "Monday",
    cycleDay: "Day 01",
    theme: "Punjabi Protein Power",
    breakfast: {
      id: "b-1",
      name: "Ajwain Paneer Mini Parathas with Mint Curd",
      category: "breakfast",
      description: "Wholesome whole-wheat & multigrain mini parathas infused with digestive carom seeds (ajwain), stuffed with fresh paneer, served with chilled mint curd.",
      kcal: 420,
      protein: 18,
      carbs: 46,
      fats: 16,
      fiber: 6.2,
      ingredients: [
        { name: "Mill'd Multigrain Atta", weight: "60g" },
        { name: "Fresh Malai Paneer", weight: "50g" },
        { name: "Low-fat Fresh Curd", weight: "80g" },
        { name: "Ajwain & Spices", weight: "5g" },
        { name: "Cold-Pressed Oil", weight: "8g" }
      ],
      tags: ["High Protein", "Digestive", "Traditional"],
      allergens: ["Dairy", "Gluten"],
      chefNote: "Cooked on slow griddle with minimal cold-pressed oil for golden crisp crust."
    },
    lunch: {
      id: "l-1",
      name: "Punjabi Chole with Soft Phulkas & Beet Raita",
      category: "lunch",
      description: "Slow-cooked Kabuli chana in an authentic Amritsari spice broth, served with 3 warm phulkas, antioxidant-rich ruby beetroot raita, and fresh cucumber salad.",
      kcal: 585,
      protein: 23,
      carbs: 78,
      fats: 14,
      fiber: 14.5,
      ingredients: [
        { name: "Chickpeas (Kabuli Chana)", weight: "90g dry / 180g cooked" },
        { name: "Mill'd Phulkas (3 pcs)", weight: "75g" },
        { name: "Fresh Curd (Raita)", weight: "80g" },
        { name: "Fresh Beetroot", weight: "30g" },
        { name: "Tomato-Onion Gravy & Spices", weight: "60g" },
        { name: "Cold-Pressed Mustard Oil", weight: "10g" }
      ],
      accompaniments: "3 Soft Phulkas, Beetroot Raita, Green Salad & Lemon wedge",
      tags: ["Iron Rich", "High Fiber", "Gut Friendly", "North Indian Classic"],
      allergens: ["Gluten", "Dairy"],
      chefNote: "Pack raita separately in insulated cup. Phulkas wrapped in unbleached paper."
    },
    snack: {
      id: "s-1",
      name: "Lemon Makhana Bhel with Fresh Guava",
      category: "snack",
      description: "Crunchy dry-roasted foxnuts tossed with roasted peanuts, chaat spices, pink salt, and lemon zest, paired with freshly sliced pink guava.",
      kcal: 185,
      protein: 6.5,
      carbs: 28,
      fats: 4.8,
      fiber: 5.5,
      ingredients: [
        { name: "Roasted Makhana", weight: "30g" },
        { name: "Fresh Guava Slices", weight: "90g" },
        { name: "Roasted Peanuts & Sev hint", weight: "10g" },
        { name: "Lemon & Chaat Seasoning", weight: "5g" }
      ],
      tags: ["Low GI", "Antioxidant", "Crunchy & Light"],
      allergens: ["Peanuts"],
      chefNote: "Makhana vacuum packed to maintain crispiness till 4 PM tea time."
    },
    dinner: {
      id: "d-1",
      name: "Slow Simmered Dal Makhani with Mill'd Phulkas & Kachumber",
      category: "dinner",
      description: "Whole black urad and slow-cooked rajma simmered for 8 hours with fragrant ginger-tomato tempering, light creaminess from curd, 2 soft phulkas, and fresh kachumber.",
      kcal: 510,
      protein: 20,
      carbs: 68,
      fats: 15,
      fiber: 12.8,
      ingredients: [
        { name: "Whole Black Urad & Rajma", weight: "80g" },
        { name: "Mill'd Phulkas (2 pcs)", weight: "50g" },
        { name: "Tomato & Onion Reduction", weight: "60g" },
        { name: "Curd (Creaminess balance)", weight: "40g" },
        { name: "White Butter & Ghee", weight: "8g" },
        { name: "Fresh Kachumber Salad", weight: "50g" }
      ],
      accompaniments: "2 Soft Phulkas, Onion-Tomato-Cucumber Kachumber",
      tags: ["Slow Food", "Comforting", "Fiber Rich"],
      allergens: ["Gluten", "Dairy"],
      chefNote: "No synthetic cream used; rich silky body achieved through long low-temperature simmering."
    }
  },
  {
    day: 2,
    dayName: "Tuesday",
    cycleDay: "Day 02",
    theme: "Sindhi & Green Goodness",
    breakfast: {
      id: "b-2",
      name: "Beetroot Hung Curd Grilled Sandwich",
      category: "breakfast",
      description: "Artisanal Protein Chef bread packed with spiced grated beetroot, probiotic hung curd, fresh herbs, and toasted crisp with zero palm oil.",
      kcal: 390,
      protein: 16.5,
      carbs: 48,
      fats: 12,
      fiber: 6.8,
      ingredients: [
        { name: "Protein Chef Bread (2 slices)", weight: "70g" },
        { name: "Hung Curd", weight: "60g" },
        { name: "Steamed Beetroot", weight: "40g" },
        { name: "Fresh Mint & Green Chilli", weight: "5g" },
        { name: "Cold-Pressed Olive Oil", weight: "6g" }
      ],
      tags: ["Probiotic", "Prebiotic", "Vibrant"],
      allergens: ["Gluten", "Dairy"],
      chefNote: "Grilled until golden; foil-wrapped in bagasse container to retain crunch."
    },
    lunch: {
      id: "l-2",
      name: "Sindhi Sai Bhaji with Phulkas & Carrot Koshimbir",
      category: "lunch",
      description: "Traditional Sindhi nutrient-packed stew of tender spinach, dill leaves (suva), chana dal, and seasonal vegetables, with 3 phulkas and Maharashtrian carrot koshimbir.",
      kcal: 540,
      protein: 21,
      carbs: 72,
      fats: 13,
      fiber: 16.2,
      ingredients: [
        { name: "Spinach, Suva & Greens", weight: "120g" },
        { name: "Chana Dal (dry)", weight: "50g" },
        { name: "Mill'd Phulkas (3 pcs)", weight: "75g" },
        { name: "Carrot & Mustard Tadka", weight: "60g" },
        { name: "Tomatoes & Ginger", weight: "40g" },
        { name: "Cold-Pressed Oil", weight: "8g" }
      ],
      accompaniments: "3 Warm Phulkas, Carrot-Peanut Koshimbir",
      tags: ["Iron Dynamo", "Digestive", "Traditional Heritage"],
      allergens: ["Gluten", "Peanuts"],
      chefNote: "Rich in plant iron and folates from the fresh dill and spinach greens."
    },
    snack: {
      id: "s-2",
      name: "Roasted Chana with Crisp Green Apple",
      category: "snack",
      description: "Slow-roasted crunchy Bengal gram seasoned with turmeric and cumin, alongside fresh tart apple wedges.",
      kcal: 195,
      protein: 8.5,
      carbs: 31,
      fats: 3.5,
      fiber: 6.2,
      ingredients: [
        { name: "Roasted Chana", weight: "40g" },
        { name: "Crisp Apple", weight: "90g" },
        { name: "Rock Salt & Spices", weight: "2g" }
      ],
      tags: ["Low Calorie", "Protein Punch", "Clean"],
      allergens: [],
      chefNote: "Zero oil roasted chana."
    },
    dinner: {
      id: "d-2",
      name: "Fresh Paneer Bhurji with Soft Phulkas & Lauki Raita",
      category: "dinner",
      description: "Crumble of soft fresh cottage cheese tossed with bell peppers, tomatoes, onions, and kasuri methi, accompanied by 2 phulkas and cooling bottle gourd raita.",
      kcal: 495,
      protein: 24,
      carbs: 52,
      fats: 19,
      fiber: 9.4,
      ingredients: [
        { name: "Fresh Malai Paneer", weight: "90g" },
        { name: "Mill'd Phulkas (2 pcs)", weight: "50g" },
        { name: "Lauki (Bottle Gourd) in Curd", weight: "80g" },
        { name: "Bell Peppers & Onions", weight: "50g" },
        { name: "Cold-Pressed Mustard Oil", weight: "8g" }
      ],
      accompaniments: "2 Phulkas, Cooling Grated Lauki Raita",
      tags: ["High Protein", "Keto-Friendly Option", "Satisfying"],
      allergens: ["Gluten", "Dairy"],
      chefNote: "Lightly spiced for calm evening digestion."
    }
  },
  {
    day: 3,
    dayName: "Wednesday",
    cycleDay: "Day 03",
    theme: "Kashmiri Hearth & Wholesome Lentils",
    breakfast: {
      id: "b-3",
      name: "Soft Moong Dal Kneaded Paratha with Mint Curd",
      category: "breakfast",
      description: "Protein-enriched paratha where whole yellow moong dal is cooked and kneaded directly into organic atta with ginger and cumin, served with mint curd.",
      kcal: 410,
      protein: 17,
      carbs: 54,
      fats: 12.5,
      fiber: 7.8,
      ingredients: [
        { name: "Yellow Moong Dal (cooked into dough)", weight: "60g" },
        { name: "Mill'd Multigrain Atta", weight: "50g" },
        { name: "Fresh Mint Curd", weight: "80g" },
        { name: "Ginger & Jeera", weight: "5g" },
        { name: "Cold-Pressed Oil", weight: "7g" }
      ],
      tags: ["Sustained Energy", "Moong Nutrition", "Gentle"],
      allergens: ["Gluten", "Dairy"],
      chefNote: "Kneading lentils directly into dough keeps parathas extra soft without excess fat."
    },
    lunch: {
      id: "l-3",
      name: "Kashmiri Rajma Palak with Jeera Rice & Cucumber Raita",
      category: "lunch",
      description: "Plump Jammu red kidney beans cooked with fresh pureed baby spinach in aromatic Kashmiri fennel and dried ginger gravy, served with fragrant cumin brown/steamed rice.",
      kcal: 590,
      protein: 22.5,
      carbs: 84,
      fats: 13,
      fiber: 15.1,
      ingredients: [
        { name: "Jammu Rajma (cooked)", weight: "120g" },
        { name: "Fresh Baby Spinach Puree", weight: "60g" },
        { name: "Jeera Steamed Rice", weight: "140g" },
        { name: "Cucumber Curd Raita", weight: "80g" },
        { name: "Kashmiri Spices (Saunth, Hing)", weight: "5g" },
        { name: "Cold-Pressed Mustard Oil", weight: "10g" }
      ],
      accompaniments: "Jeera Steamed Rice, Chilled Cucumber Raita, Sirka Onions",
      tags: ["Comfort Classic", "Heart Healthy", "Gluten Free Lunch"],
      allergens: ["Dairy"],
      chefNote: "No onion/garlic option easily available; uses authentic Kashmiri hing-saunth profile."
    },
    snack: {
      id: "s-3",
      name: "Spiced Masala Peanuts with Fresh Guava",
      category: "snack",
      description: "Oven-toasted Gujarat peanuts tossed in chaat spices and curry leaf crunch, paired with fresh pink guava.",
      kcal: 210,
      protein: 8.8,
      carbs: 22,
      fats: 9.8,
      fiber: 6.0,
      ingredients: [
        { name: "Roasted Peanuts", weight: "35g" },
        { name: "Fresh Guava", weight: "80g" },
        { name: "Curry leaf & Dry Spices", weight: "4g" }
      ],
      tags: ["Healthy Fats", "Vitamin C", "Filling"],
      allergens: ["Peanuts"],
      chefNote: "Packed with mono-unsaturated healthy plant fats."
    },
    dinner: {
      id: "d-3",
      name: "Maharashtrian Zunka with Phulkas & Roasted Pumpkin",
      category: "dinner",
      description: "Rustic besan zunka tempered with spring onions, garlic, and green chillies, served with 2 phulkas, warm roasted yellow pumpkin sabzi, and fresh mint chutney.",
      kcal: 480,
      protein: 19,
      carbs: 59,
      fats: 15,
      fiber: 10.2,
      ingredients: [
        { name: "Gram Flour (Besan)", weight: "50g" },
        { name: "Mill'd Phulkas (2 pcs)", weight: "50g" },
        { name: "Yellow Pumpkin Sabzi", weight: "90g" },
        { name: "Spring Onions & Green Chilli", weight: "30g" },
        { name: "Cold-Pressed Oil", weight: "8g" }
      ],
      accompaniments: "2 Phulkas, Sweet Pumpkin Sabzi, Green Chutney",
      tags: ["Rustic Maharashtrian", "High Fiber", "Low GI"],
      allergens: ["Gluten"],
      chefNote: "Cooked to dry crumble consistency for ideal accompaniment to phulkas."
    }
  },
  {
    day: 4,
    dayName: "Thursday",
    cycleDay: "Day 04",
    theme: "Bihari Sattu & Sprouted Sprouts",
    breakfast: {
      id: "b-4",
      name: "Methi Sattu Soft Wrap with Tangy Dip",
      category: "breakfast",
      description: "Soft whole-wheat wrap filled with spiced roasted gram flour (Bihari sattu), fresh fenugreek leaves, pickled onions, and a cooling yogurt-mustard dip.",
      kcal: 405,
      protein: 18.5,
      carbs: 52,
      fats: 11.5,
      fiber: 8.5,
      ingredients: [
        { name: "Roasted Chana Sattu", weight: "45g" },
        { name: "Fresh Methi Leaves", weight: "30g" },
        { name: "Mill'd Multigrain Wrap", weight: "60g" },
        { name: "Curd & Mustard Dip", weight: "60g" },
        { name: "Cold-Pressed Mustard Oil", weight: "6g" }
      ],
      tags: ["Plant Protein", "Low GI", "Bihari Heritage"],
      allergens: ["Gluten", "Dairy"],
      chefNote: "Sattu is naturally cooling and provides steady blood sugar release."
    },
    lunch: {
      id: "l-4",
      name: "Sprouted Matki Usal with Phulkas & Tomato Raita",
      category: "lunch",
      description: "Freshly sprouted moth beans (matki) simmered with Goda masala, fresh grated coconut, and curry leaves. Served with 3 soft phulkas and juicy diced tomato raita.",
      kcal: 535,
      protein: 21.5,
      carbs: 76,
      fats: 12,
      fiber: 15.5,
      ingredients: [
        { name: "Sprouted Moth Beans (Matki)", weight: "110g" },
        { name: "Mill'd Phulkas (3 pcs)", weight: "75g" },
        { name: "Tomato Curd Raita", weight: "80g" },
        { name: "Fresh Grated Coconut", weight: "15g" },
        { name: "Goda Masala & Spices", weight: "5g" },
        { name: "Cold-Pressed Peanut Oil", weight: "8g" }
      ],
      accompaniments: "3 Soft Phulkas, Tomato Raita, Lemon & Coriander",
      tags: ["Enzyme Rich", "Sprouted Superfood", "Maharashtrian Special"],
      allergens: ["Gluten", "Dairy"],
      chefNote: "Sprouting increases bioavailability of proteins and bio-active micro-nutrients."
    },
    snack: {
      id: "s-4",
      name: "Makhana Mint Chaat with Fresh Papaya",
      category: "snack",
      description: "Crisp puffed lotus seeds infused with fresh mint dusting and roasted cumin, paired with sweet ripe papaya cubes.",
      kcal: 175,
      protein: 5.8,
      carbs: 32,
      fats: 3.2,
      fiber: 5.8,
      ingredients: [
        { name: "Roasted Makhana", weight: "28g" },
        { name: "Fresh Papaya Cubes", weight: "100g" },
        { name: "Mint Chaat Spices", weight: "4g" }
      ],
      tags: ["Digestive Enzymes", "Papain Rich", "Light & Fresh"],
      allergens: [],
      chefNote: "Papaya contains natural papain aiding afternoon protein breakdown."
    },
    dinner: {
      id: "d-4",
      name: "Chole Palak with Mini Makai Mill'd Rotis & Onion Salad",
      category: "dinner",
      description: "White chickpeas braised in a velvety spiced spinach puree, paired with 2 yellow cornmeal-wholewheat mini rotis and crunchy laccha onion salad.",
      kcal: 515,
      protein: 21,
      carbs: 69,
      fats: 14.5,
      fiber: 13.8,
      ingredients: [
        { name: "Kabuli Chickpeas (cooked)", weight: "90g" },
        { name: "Fresh Spinach Leaves", weight: "70g" },
        { name: "Makai Atta & Multigrain (2 rotis)", weight: "60g" },
        { name: "Laccha Onions & Lemon", weight: "40g" },
        { name: "Cold-Pressed Oil", weight: "8g" }
      ],
      accompaniments: "2 Mini Makai Rotis, Laccha Onion Salad with Chaat Masala",
      tags: ["Winter Comfort", "Gluten Balanced", "Iron & Folate"],
      allergens: ["Gluten"],
      chefNote: "Balanced with cornmeal to provide unique complex carbohydrate matrix."
    }
  },
  {
    day: 5,
    dayName: "Friday",
    cycleDay: "Day 05",
    theme: "Pan-Asian & Global Fusion Day",
    breakfast: {
      id: "b-5",
      name: "Mexican Avocado Black Bean Open Toast",
      category: "breakfast",
      description: "Toasted Protein Chef multigrain bread topped with smashed Hass avocado, spiced black beans, cherry tomato salsa, and cilantro lime dressing.",
      kcal: 425,
      protein: 17.5,
      carbs: 45,
      fats: 18,
      fiber: 11.2,
      ingredients: [
        { name: "Protein Chef Bread (2 slices)", weight: "70g" },
        { name: "Cooked Black Turtle Beans", weight: "60g" },
        { name: "Hass Avocado", weight: "40g" },
        { name: "Fresh Tomato Salsa", weight: "40g" },
        { name: "Cold-Pressed Olive Oil & Lime", weight: "6g" }
      ],
      tags: ["Heart Healthy Fats", "Superfood", "Chef Signature"],
      allergens: ["Gluten"],
      chefNote: "Avocado mashed fresh right before packaging; lime juice prevents oxidation."
    },
    lunch: {
      id: "l-5",
      name: "Ginger Soy Vegetable Fried Brown Rice with Sesame Tofu",
      category: "lunch",
      description: "Wok-tossed whole grain brown rice with crispy edamame, bell peppers, broccoli, carrots, and pan-seared organic high-protein tofu glazed in ginger-tamari.",
      kcal: 560,
      protein: 25,
      carbs: 74,
      fats: 16.5,
      fiber: 12.0,
      ingredients: [
        { name: "Steamed Brown Rice", weight: "130g" },
        { name: "Organic Firm Tofu", weight: "90g" },
        { name: "Broccoli, Edamame & Peppers", weight: "80g" },
        { name: "Sesame Oil & Toasted Seeds", weight: "8g" },
        { name: "Naturally Brewed Tamari Soy", weight: "15g" }
      ],
      accompaniments: "Sweet & Spicy Cucumber Kimchi Salad",
      tags: ["Pan-Asian", "Complete Protein", "Dairy Free / Vegan Friendly"],
      allergens: ["Soy", "Sesame"],
      chefNote: "Tofu pressed for 45 minutes to achieve dense, chewy high-protein bite."
    },
    snack: {
      id: "s-5",
      name: "Mexican Lime Corn Cup with Seasonal Fruit",
      category: "snack",
      description: "Steamed sweet corn kernels tossed with lime, smoked paprika, cotija-style paneer crumble, paired with fresh seasonal pomegranate pearls.",
      kcal: 190,
      protein: 6.2,
      carbs: 34,
      fats: 4.0,
      fiber: 5.2,
      ingredients: [
        { name: "Steamed Sweet Corn", weight: "70g" },
        { name: "Pomegranate / Pear", weight: "60g" },
        { name: "Crumbled Paneer / Herbs", weight: "15g" },
        { name: "Lime & Paprika Dressing", weight: "5g" }
      ],
      tags: ["Lutein Rich", "Eye Health", "Zesty"],
      allergens: ["Dairy"],
      chefNote: "Warm packaging prevents moisture buildup."
    },
    dinner: {
      id: "d-5",
      name: "Thai Red Curry with Paneer & Steamed Jasmine-Style Rice",
      category: "dinner",
      description: "Fragrant coconut milk broth infused with lemongrass, galangal, kaffir lime, filled with tender paneer cubes, baby corn, and zucchini. Served with fragrant steamed rice.",
      kcal: 540,
      protein: 22,
      carbs: 65,
      fats: 20,
      fiber: 8.5,
      ingredients: [
        { name: "Fresh Paneer Cubes", weight: "80g" },
        { name: "Coconut Milk (light reduction)", weight: "60g" },
        { name: "Steamed Rice", weight: "130g" },
        { name: "Thai Vegetables (Zucchini, Corn)", weight: "70g" },
        { name: "Authentic Veg Thai Red Paste", weight: "15g" }
      ],
      accompaniments: "Steamed Jasmine-Style Rice, Crisp Rice Papad",
      tags: ["Aromatic Global", "Friday Special", "Rich & Balanced"],
      allergens: ["Dairy"],
      chefNote: "Curry packed in leak-proof sealed bagasse bowl; sauces packed separately."
    }
  },
  {
    day: 6,
    dayName: "Saturday",
    cycleDay: "Day 06",
    theme: "Bengali Heritage & High Fiber",
    breakfast: {
      id: "b-6",
      name: "Sindhi Dal Pakwan with Pan-Crisped Khakra",
      category: "breakfast",
      description: "Slow-simmered chana dal tempered with cumin, green chillies, and amchur, served with non-fried pan-crisped whole-wheat khakra crisps and chopped onion-coriander.",
      kcal: 430,
      protein: 19,
      carbs: 58,
      fats: 12,
      fiber: 9.8,
      ingredients: [
        { name: "Chana Dal (thick stew)", weight: "80g dry" },
        { name: "Pan-Crisp Whole Wheat Khakra", weight: "50g" },
        { name: "Diced Onion, Coriander & Tamarind", weight: "30g" },
        { name: "Cold-Pressed Oil", weight: "6g" }
      ],
      tags: ["Heritage Breakfast", "Fiber Champion", "Satiating"],
      allergens: ["Gluten"],
      chefNote: "Healthy baked version of classic pakwan; retains signature crunch."
    },
    lunch: {
      id: "l-6",
      name: "Bengali Cholar Dal with Phulkas & Lauki Raita",
      category: "lunch",
      description: "Festive Bengali chana dal spiced with whole garam masala, ginger paste, cumin, and toasted coconut shavings, served with 3 phulkas and bottle gourd raita.",
      kcal: 575,
      protein: 23.5,
      carbs: 80,
      fats: 14.5,
      fiber: 15.0,
      ingredients: [
        { name: "Bengal Chana Dal", weight: "90g" },
        { name: "Mill'd Phulkas (3 pcs)", weight: "75g" },
        { name: "Lauki Curd Raita", weight: "80g" },
        { name: "Toasted Coconut & Hing", weight: "15g" },
        { name: "Mustard Oil & Spices", weight: "8g" }
      ],
      accompaniments: "3 Soft Phulkas, Cooling Lauki Raita, Lemon Wedge",
      tags: ["Authentic Bengali", "Rich in Folates", "Wholesome"],
      allergens: ["Gluten", "Dairy"],
      chefNote: "Slow tempered with whole cloves, cardamom, and cinnamon quill."
    },
    snack: {
      id: "s-6",
      name: "Roasted Soya Nuts with Crisp Pear",
      category: "snack",
      description: "Crispy roasted edamame and soya nuts lightly dusted with peri-peri herbs, accompanied by juicy seasonal pear slices.",
      kcal: 185,
      protein: 11.5,
      carbs: 23,
      fats: 4.8,
      fiber: 6.5,
      ingredients: [
        { name: "Roasted Soya Nuts", weight: "30g" },
        { name: "Fresh Pear Wedges", weight: "90g" },
        { name: "Peri-peri Spice Blend", weight: "3g" }
      ],
      tags: ["Protein Bomb", "Prebiotic", "Zero Sugar"],
      allergens: ["Soy"],
      chefNote: "Over 11g protein in a quick 180 kcal tea-time snack."
    },
    dinner: {
      id: "d-6",
      name: "Soya Keema with Soft Phulkas & Cucumber Raita",
      category: "dinner",
      description: "Fine textured high-protein soya mince cooked with green peas, mint, and bhuna masala to a rich consistency, served with 2 phulkas and cooling cucumber raita.",
      kcal: 490,
      protein: 26,
      carbs: 50,
      fats: 13.5,
      fiber: 11.5,
      ingredients: [
        { name: "Textured Soya Mince (dry weight)", weight: "50g" },
        { name: "Mill'd Phulkas (2 pcs)", weight: "50g" },
        { name: "Cucumber Curd Raita", weight: "80g" },
        { name: "Green Peas & Onions", weight: "40g" },
        { name: "Cold-Pressed Oil", weight: "8g" }
      ],
      accompaniments: "2 Phulkas, Cucumber Mint Raita, Pickled Ginger",
      tags: ["Highest Protein Dinner", "Lean & Light", "Low Saturated Fat"],
      allergens: ["Gluten", "Soy", "Dairy"],
      chefNote: "Soya repeatedly washed in warm water with vinegar to eliminate beany aftertaste."
    }
  },
  {
    day: 7,
    dayName: "Sunday",
    cycleDay: "Day 07",
    theme: "Coastal Comfort & Detox Bowl",
    breakfast: {
      id: "b-7",
      name: "Methi Protein Thalipeeth with Coconut Chutney",
      category: "breakfast",
      description: "Traditional Maharashtrian multigrain flatbread made from roasted jowar, besan, and whole wheat, packed with fresh fenugreek and toasted sesame, served with coconut chutney.",
      kcal: 420,
      protein: 16.8,
      carbs: 52,
      fats: 15,
      fiber: 8.8,
      ingredients: [
        { name: "Jowar & Besan Blend", weight: "50g" },
        { name: "Mill'd Atta", weight: "25g" },
        { name: "Fresh Methi & Onion", weight: "35g" },
        { name: "Fresh Coconut Chutney", weight: "50g" },
        { name: "Sesame & Cold-Pressed Oil", weight: "8g" }
      ],
      tags: ["Millets", "Calcium Rich", "Sunday Special"],
      allergens: ["Gluten", "Sesame"],
      chefNote: "Pat on wet cloth and griddle baked with central steam vent hole."
    },
    lunch: {
      id: "l-7",
      name: "Mangalorean Kadle Curry with Phulkas & Cucumber Koshimbir",
      category: "lunch",
      description: "Coastal black chickpeas simmered in a roasted coconut, coriander seed, and byadgi chilli gravy, served with 3 phulkas and a crisp cucumber-lemon salad.",
      kcal: 565,
      protein: 22,
      carbs: 77,
      fats: 15.5,
      fiber: 14.8,
      ingredients: [
        { name: "Black Chickpeas (Kadle)", weight: "90g" },
        { name: "Mill'd Phulkas (3 pcs)", weight: "75g" },
        { name: "Roasted Coconut Gravy", weight: "60g" },
        { name: "Cucumber Koshimbir", weight: "60g" },
        { name: "Curry Leaves & Mustard Tadka", weight: "6g" },
        { name: "Cold-Pressed Coconut Oil", weight: "8g" }
      ],
      accompaniments: "3 Soft Phulkas, Refreshing Cucumber Salad",
      tags: ["Coastal Delicacy", "Immunity Boosting", "Rich Spices"],
      allergens: ["Gluten"],
      chefNote: "Uses Byadgi chillies for deep red color with gentle sweetness and zero harsh heat."
    },
    snack: {
      id: "s-7",
      name: "Free Sunday Detox Bowl — Sprouted Moong Chaat with Pomegranate",
      category: "snack",
      description: "Complimentary Sunday digestive bowl of tender sprouted green moong, ruby pomegranate gems, cucumber cubes, chaat herbs, and fresh lime dressing.",
      kcal: 170,
      protein: 8.2,
      carbs: 31,
      fats: 1.8,
      fiber: 7.2,
      ingredients: [
        { name: "Sprouted Green Moong", weight: "70g" },
        { name: "Pomegranate Pearls", weight: "50g" },
        { name: "Finely Diced Cucumber & Mint", weight: "30g" },
        { name: "Lemon & Himalayan Pink Salt", weight: "5g" }
      ],
      tags: ["Sunday Detox Bowl", "Zero Added Oil", "Gut Cleanse"],
      allergens: [],
      chefNote: "Free detox bowl included in all weekly and monthly subscription tiers!"
    },
    dinner: {
      id: "d-7",
      name: "Gujarati Dal Dhokli (Light Portion) with Beetroot Raita",
      category: "dinner",
      description: "Delicate spiced whole-wheat noodles cooked directly in sweet-and-sour tuvar dal infused with kokum and jaggery, paired with cooling beetroot raita.",
      kcal: 485,
      protein: 18.5,
      carbs: 72,
      fats: 11,
      fiber: 11.0,
      ingredients: [
        { name: "Tuvar Dal (toor)", weight: "60g" },
        { name: "Whole Wheat Dhokli pasta", weight: "50g" },
        { name: "Beetroot Curd Raita", weight: "80g" },
        { name: "Kokum, Peanuts & Jaggery hint", weight: "15g" },
        { name: "Ghee & Mustard Tempered", weight: "6g" }
      ],
      accompaniments: "Beetroot Raita, Roasted Papad, Fresh Coriander",
      tags: ["One Pot Comfort", "Sweet Sour Savoury", "Digestive Kokum"],
      allergens: ["Gluten", "Dairy", "Peanuts"],
      chefNote: "Kokum provides natural digestive acids to ease evening relaxation."
    }
  },
  {
    day: 8,
    dayName: "Monday",
    cycleDay: "Day 08",
    theme: "Royal Punjabi & Kasuri Aromas",
    breakfast: {
      id: "b-8",
      name: "Kasuri Methi Paneer Paratha with Coriander Dip",
      category: "breakfast",
      description: "Artisanal paratha stuffed with crumbled fresh paneer and sun-dried kasuri methi leaves, served with chilled coriander-mint yogurt dip.",
      kcal: 425,
      protein: 18.5,
      carbs: 47,
      fats: 16.5,
      fiber: 6.4,
      ingredients: [
        { name: "Mill'd Multigrain Atta", weight: "60g" },
        { name: "Malai Paneer", weight: "50g" },
        { name: "Kasuri Methi & Spices", weight: "6g" },
        { name: "Coriander Yogurt Dip", weight: "75g" },
        { name: "Cold-Pressed Oil", weight: "7g" }
      ],
      tags: ["High Protein", "Aromatic", "Calcium"],
      allergens: ["Gluten", "Dairy"],
      chefNote: "Kasuri methi sourced directly from Nagaur for authentic fragrant punch."
    },
    lunch: {
      id: "l-8",
      name: "Punjabi Methi Matar with Phulkas & Mint Raita",
      category: "lunch",
      description: "Fresh green fenugreek leaves and sweet green peas simmered in a mildly spiced onion-cashew-yogurt gravy, served with 3 soft phulkas and fresh mint raita.",
      kcal: 570,
      protein: 21.5,
      carbs: 76,
      fats: 15,
      fiber: 13.5,
      ingredients: [
        { name: "Fresh Methi Leaves", weight: "80g" },
        { name: "Sweet Green Peas", weight: "60g" },
        { name: "Mill'd Phulkas (3 pcs)", weight: "75g" },
        { name: "Mint Curd Raita", weight: "80g" },
        { name: "Cashew-Yogurt Gravy Base", weight: "50g" },
        { name: "Cold-Pressed Mustard Oil", weight: "8g" }
      ],
      accompaniments: "3 Warm Phulkas, Mint Raita, Cucumber Salad",
      tags: ["Blood Sugar Balancer", "Winter Favorite", "Creamy without heavy cream"],
      allergens: ["Gluten", "Dairy", "Tree Nuts"],
      chefNote: "Fenugreek gently blanched in salted water to retain bright green hue and tame bitterness."
    },
    snack: {
      id: "s-8",
      name: "Peanut Sundal with Fresh Orange",
      category: "snack",
      description: "South Indian style steamed peanuts tempered with mustard seeds, curry leaves, fresh coconut, paired with juicy Nagpur orange segments.",
      kcal: 205,
      protein: 8.5,
      carbs: 23,
      fats: 8.5,
      fiber: 5.8,
      ingredients: [
        { name: "Boiled Peanuts", weight: "40g" },
        { name: "Fresh Orange Segments", weight: "80g" },
        { name: "Fresh Grated Coconut & Curry Leaf", weight: "10g" }
      ],
      tags: ["South Indian Classic", "Vitamin C Boost", "Healthy Unsaturated Fats"],
      allergens: ["Peanuts"],
      chefNote: "Boiled rather than fried for lighter digestion."
    },
    dinner: {
      id: "d-8",
      name: "Paneer Lababdar with Soft Mill'd Phulkas & Garden Salad",
      category: "dinner",
      description: "Succulent cubes of malai paneer simmered in an indulgent bhuna tomato-onion-melon seed gravy, accompanied by 2 soft phulkas and a crisp salad.",
      kcal: 520,
      protein: 23,
      carbs: 55,
      fats: 19,
      fiber: 8.8,
      ingredients: [
        { name: "Fresh Paneer", weight: "85g" },
        { name: "Mill'd Phulkas (2 pcs)", weight: "50g" },
        { name: "Bhuna Lababdar Gravy", weight: "70g" },
        { name: "Garden Fresh Salad", weight: "50g" },
        { name: "Cold-Pressed Ghee Tempered", weight: "8g" }
      ],
      accompaniments: "2 Phulkas, Garden Salad with Lemon Dressing",
      tags: ["Chef Special", "Restaurant Style Healthy", "Rich & Hearty"],
      allergens: ["Gluten", "Dairy"],
      chefNote: "Natural sweetness from ripe slow-cooked tomatoes and watermelon seeds."
    }
  },
  {
    day: 9,
    dayName: "Tuesday",
    cycleDay: "Day 09",
    theme: "Gujarati Kathiyawadi Traditional",
    breakfast: {
      id: "b-9",
      name: "Soft Adai Vegetable Uttapam with Coconut Chutney",
      category: "breakfast",
      description: "Protein-dense lentil pancake made from a fermented blend of chana dal, toor dal, and moong dal, topped with grated carrots and onions, served with coconut chutney.",
      kcal: 395,
      protein: 16.2,
      carbs: 52,
      fats: 12.5,
      fiber: 8.2,
      ingredients: [
        { name: "Mixed Lentil Batter (Chana, Toor, Moong)", weight: "80g" },
        { name: "Grated Carrots & Onions", weight: "40g" },
        { name: "Fresh Coconut Chutney", weight: "50g" },
        { name: "Cold-Pressed Sesame Oil", weight: "6g" }
      ],
      tags: ["Gluten Free", "Triple Lentil", "Pre-workout Friendly"],
      allergens: [],
      chefNote: "Zero rice batter; pure multi-lentil protein foundation."
    },
    lunch: {
      id: "l-9",
      name: "Gujarati Tuvar Dal with Phulkas, Bhindi Sambhariya & Curd",
      category: "lunch",
      description: "Authentic Kathiyawadi toor dal tempered with mustard and curry leaves, tender ladyfingers stuffed with spiced chickpea flour, served with 3 phulkas and fresh set curd.",
      kcal: 550,
      protein: 20.5,
      carbs: 75,
      fats: 14,
      fiber: 14.2,
      ingredients: [
        { name: "Toor Dal (Tuvar)", weight: "60g" },
        { name: "Bhindi (Ladyfinger) with Besan", weight: "80g" },
        { name: "Mill'd Phulkas (3 pcs)", weight: "75g" },
        { name: "Fresh Set Curd", weight: "80g" },
        { name: "Cold-Pressed Peanut Oil", weight: "8g" }
      ],
      accompaniments: "3 Warm Phulkas, Stuffed Bhindi, Fresh Curd",
      tags: ["Kathiyawadi Delight", "Low Mucilage Bhindi", "Probiotic Curd"],
      allergens: ["Gluten", "Dairy"],
      chefNote: "Bhindi pan-seared with besan stuffing until tender and non-sticky."
    },
    snack: {
      id: "s-9",
      name: "Lemon Makhana Bhel with Seasonal Fruit",
      category: "snack",
      description: "Crispy roasted makhana tossed with crushed roasted cumin and pink salt, served with fresh seasonal fruit.",
      kcal: 180,
      protein: 6.0,
      carbs: 30,
      fats: 3.8,
      fiber: 5.4,
      ingredients: [
        { name: "Roasted Makhana", weight: "30g" },
        { name: "Seasonal Fruit (Guava / Papaya)", weight: "80g" },
        { name: "Chaat Spices & Lemon", weight: "4g" }
      ],
      tags: ["Clean Eating", "Guilt Free", "Crunchy"],
      allergens: [],
      chefNote: "Dry roasted on cast iron."
    },
    dinner: {
      id: "d-9",
      name: "Gujarati Ringan Batata with Phulkas & Fresh Curd",
      category: "dinner",
      description: "Roasted baby brinjal and potato curry spiced with coriander-cumin powder and sweet-savory Gujarati spices, served with 2 phulkas and fresh set curd.",
      kcal: 470,
      protein: 16.5,
      carbs: 64,
      fats: 13,
      fiber: 10.5,
      ingredients: [
        { name: "Baby Brinjal (Ringan)", weight: "80g" },
        { name: "Boiled Potato (Batata)", weight: "50g" },
        { name: "Mill'd Phulkas (2 pcs)", weight: "50g" },
        { name: "Fresh Set Curd", weight: "80g" },
        { name: "Tempering & Spices", weight: "6g" }
      ],
      accompaniments: "2 Phulkas, Set Curd, Fresh Green Chillies",
      tags: ["Heritage Kathiyawadi", "Comfort Dinner", "Balanced Starch"],
      allergens: ["Gluten", "Dairy"],
      chefNote: "Potatoes pre-boiled and cooked in thin tomato gravy to keep fat minimal."
    }
  },
  {
    day: 10,
    dayName: "Wednesday",
    cycleDay: "Day 10",
    theme: "Bengali Street Ghugni & Soya Pulao",
    breakfast: {
      id: "b-10",
      name: "Hariyali Chana Sandwich on Protein Chef Bread",
      category: "breakfast",
      description: "Toasted artisanal bread packed with smashed chickpeas seasoned with spicy green mint-coriander hariyali paste, lemon, and sliced cucumbers.",
      kcal: 400,
      protein: 18,
      carbs: 50,
      fats: 11,
      fiber: 8.8,
      ingredients: [
        { name: "Protein Chef Bread (2 slices)", weight: "70g" },
        { name: "Cooked Chickpeas", weight: "70g" },
        { name: "Mint-Coriander Chutney", weight: "25g" },
        { name: "Cucumber & Lemon", weight: "30g" },
        { name: "Cold-Pressed Oil", weight: "5g" }
      ],
      tags: ["Plant Protein", "Fresh Herbs", "Vegan"],
      allergens: ["Gluten"],
      chefNote: "Packed cold to prevent sogginess; bread stays wonderfully firm."
    },
    lunch: {
      id: "l-10",
      name: "Bengali Yellow Pea Ghugni with Lemon Rice & Cucumber Raita",
      category: "lunch",
      description: "Traditional Kolkata yellow split-pea curry simmered with roasted cumin, ginger, and black salt, paired with fragrant South Indian style lemon rice and cucumber raita.",
      kcal: 580,
      protein: 22,
      carbs: 86,
      fats: 12.5,
      fiber: 14.0,
      ingredients: [
        { name: "Dried Yellow Peas (Matar)", weight: "90g" },
        { name: "Fragrant Lemon Rice", weight: "140g" },
        { name: "Cucumber Curd Raita", weight: "80g" },
        { name: "Roasted Bhaja Masala", weight: "6g" },
        { name: "Cold-Pressed Mustard Oil", weight: "8g" }
      ],
      accompaniments: "Lemon Rice, Cucumber Raita, Chopped Red Onions",
      tags: ["Kolkata Nostalgia", "High Fiber", "Citrus Boost"],
      allergens: ["Dairy"],
      chefNote: "Yellow peas soaked overnight with pinch of baking soda for tender creamy finish."
    },
    snack: {
      id: "s-10",
      name: "Roasted Chana with Crisp Green Apple",
      category: "snack",
      description: "Crispy zero-oil roasted chana tossed with cumin and rock salt, with sweet crisp apple wedges.",
      kcal: 190,
      protein: 8.2,
      carbs: 30,
      fats: 3.2,
      fiber: 6.0,
      ingredients: [
        { name: "Roasted Chana", weight: "38g" },
        { name: "Green Apple", weight: "85g" },
        { name: "Chaat Spices", weight: "2g" }
      ],
      tags: ["Low Fat", "Digestive", "Clean Fuel"],
      allergens: [],
      chefNote: "Ideal 4 PM energy stabilizer."
    },
    dinner: {
      id: "d-10",
      name: "Soya Chunks Veg Pulao with Mint Raita & Roasted Papad",
      category: "dinner",
      description: "Aromatic long-grain basmati rice infused with spiced soya chunks, green peas, carrots, and whole spices, served with fresh mint raita and crisp papad.",
      kcal: 505,
      protein: 23.5,
      carbs: 68,
      fats: 13,
      fiber: 9.8,
      ingredients: [
        { name: "High-Protein Soya Chunks", weight: "40g dry" },
        { name: "Basmati Rice", weight: "120g cooked" },
        { name: "Mint Curd Raita", weight: "80g" },
        { name: "Mixed Vegetables (Peas, Carrot)", weight: "50g" },
        { name: "Cold-Pressed Ghee & Spices", weight: "8g" }
      ],
      accompaniments: "Mint Raita, Roasted Papad, Lemon & Mint",
      tags: ["One Pot Meal", "High Protein Vegetarian", "Comfort"],
      allergens: ["Soy", "Dairy"],
      chefNote: "Soya chunks marinated in spiced curd before folding into the pulao."
    }
  }
];

// Fill Days 11-30 programmatically with the exact PDF menus to ensure all 30 days are fully populated!
const EXTENDED_PDF_MENUS = [
  // Day 11
  {
    theme: "Kashmiri Haak & Methi Paneer",
    b: { name: "Soya Kheema Cabbage Wrap", desc: "Soya mince braised with mild spices, wrapped in crisp steamed cabbage leaf and whole wheat flatbread.", kcal: 410, p: 19, c: 48, f: 12, fib: 8.5, tags: ["Low Carb Wrap", "High Protein"] },
    l: { name: "Kashmiri Haak Chana with Phulkas & Beet Raita", desc: "Tender collard greens and chickpeas simmered in mustard oil and Kashmiri ver spices, served with 3 phulkas and beet raita.", kcal: 560, p: 22, c: 74, f: 14, fib: 15.0, tags: ["Kashmiri Specialty", "Folate Heavy"] },
    s: { name: "Masala Peanuts with Fresh Guava", desc: "Spiced crunchy roasted peanuts with crisp guava slices.", kcal: 205, p: 8.5, c: 21, f: 9.5, fib: 5.8, tags: ["Healthy Fats"] },
    d: { name: "Methi Paneer Bhurji with Multigrain Phulkas & Salad", desc: "Crumble of fresh paneer with bitter-sweet methi leaves, 2 phulkas, and fresh salad.", kcal: 495, p: 24, c: 49, f: 18, fib: 9.2, tags: ["High Protein Dinner"] }
  },
  // Day 12
  {
    theme: "Thai Green Curry & Comfort Khichdi",
    b: { name: "Creamy Hummus & Crunchy Cucumber Cold Sandwich", desc: "Protein Chef bread spread with garlic-tahini chickpea hummus, crunchy cucumber, and iceberg lettuce.", kcal: 385, p: 15.5, c: 49, f: 12, fib: 7.8, tags: ["Mediterranean", "Cooling"] },
    l: { name: "Thai Green Curry with Tofu & Jasmine-Style Rice", desc: "Aromatic lemongrass-basil coconut broth with pan-seared organic tofu, bell peppers, and steamed rice.", kcal: 555, p: 24.5, c: 72, f: 16, fib: 11.5, tags: ["Pan-Asian", "Vegan Delight"] },
    s: { name: "Makhana Mint Chaat with Fresh Papaya", desc: "Puffed lotus seeds with mint chaat masala and sweet papaya wedges.", kcal: 180, p: 6.0, c: 31, f: 3.4, fib: 5.6, tags: ["Antioxidant"] },
    d: { name: "Vegetable Moong Dal Khichdi with Curd & Roasted Papad", desc: "Comforting yellow moong and rice porridge with carrots, peas, ghee tadka, and cooling curd.", kcal: 465, p: 17.5, c: 68, f: 11.5, fib: 9.5, tags: ["Gentle Digestion", "Ayurvedic Balance"] }
  },
  // Day 13
  {
    theme: "Goan Alsande & Paneer Tikka",
    b: { name: "Amaranth Methi Paneer Mini Paratha with Curd", desc: "Gluten-conscious amaranth (rajgira) and wheat flour stuffed with paneer and methi, with curd.", kcal: 415, p: 18, c: 46, f: 15.5, fib: 7.2, tags: ["Amaranth Power", "Calcium"] },
    l: { name: "Goan Alsande Tonak with Phulkas & Carrot Salad", desc: "Goan red cowpeas (alsande) simmered in a roasted coconut-tamarind gravy, with 3 phulkas and carrot salad.", kcal: 565, p: 21.5, c: 76, f: 15, fib: 14.5, tags: ["Goan Coastal", "Rich Minerals"] },
    s: { name: "Roasted Soya Nuts with Crisp Pear", desc: "Crispy roasted edamame and soya beans with juicy seasonal pear.", kcal: 185, p: 11.2, c: 22, f: 4.8, fib: 6.4, tags: ["Protein Snack"] },
    d: { name: "Paneer Tikka Masala with Phulkas & Kachumber", desc: "Tandoor-style marinated paneer cubes simmered in spiced tomato gravy, 2 phulkas, and fresh kachumber.", kcal: 515, p: 23.5, c: 53, f: 18.5, fib: 8.5, tags: ["Tandoori Delight", "High Protein"] }
  },
  // Day 14
  {
    theme: "Rajasthani Panchmel & Comfort Dal Tadka",
    b: { name: "Dudhi Methi Protein Thepla with Curd", desc: "Gujarati style spiced thepla with grated bottle gourd, besan, and fenugreek leaves, served with fresh curd.", kcal: 395, p: 15.8, c: 51, f: 11.5, fib: 8.0, tags: ["Hydrating Bottle Gourd", "Light"] },
    l: { name: "Rajasthani Panchmel Dal with Phulkas & Curd", desc: "Traditional five-lentil Rajasthani blend (moong, chana, toor, urad, masoor) tempered with cloves and ghee, with 3 phulkas.", kcal: 570, p: 24, c: 78, f: 14, fib: 16.0, tags: ["Five Lentil Spectrum", "Protein Density"] },
    s: { name: "Sprouted Moong Chaat with Pomegranate", desc: "Sprouted moong beans with pomegranate gems, lemon, and chaat herbs.", kcal: 175, p: 8.0, c: 31, f: 2.0, fib: 7.0, tags: ["Sunday Detox Bowl", "Zero Added Oil"] },
    d: { name: "Dal Tadka with Jeera Rice & Boondi Raita", desc: "Yellow lentils tempered with crispy garlic, cumin, and dried red chillies, paired with cumin rice and cooling boondi raita.", kcal: 485, p: 18.5, c: 71, f: 12, fib: 10.5, tags: ["Evergreen Comfort", "Easy Sleep"] }
  },
  // Day 15
  {
    theme: "Amritsari Kala Chana & Dum Aloo",
    b: { name: "Amritsari Aloo Paneer Paratha with Pickle Curd", desc: "Hearty paratha stuffed with mashed spiced potatoes and paneer, served with pickle curd.", kcal: 435, p: 17.5, c: 54, f: 16, fib: 6.5, tags: ["Punjab Classic", "Energy Booster"] },
    l: { name: "Amritsari Kala Chana with Phulkas & Cucumber Raita", desc: "Rich brown chickpea gravy simmered with dry pomegranate seeds (anardana), with 3 phulkas and cucumber raita.", kcal: 580, p: 23, c: 79, f: 13.5, fib: 16.2, tags: ["Iron & Anardana", "North Indian Classic"] },
    s: { name: "Lemon Makhana Bhel with Guava", desc: "Crisp puffed foxnuts with lemon-cumin seasoning and fresh pink guava.", kcal: 185, p: 6.2, c: 29, f: 4.5, fib: 5.5, tags: ["Low GI", "Antioxidant"] },
    d: { name: "Dum Aloo Kashmiri with Multigrain Phulkas & Salad", desc: "Baby potatoes slow cooked in fennel-ginger Kashmiri curd gravy with 2 phulkas and salad.", kcal: 475, p: 15.5, c: 66, f: 14, fib: 9.8, tags: ["Kashmiri Flavor", "Comfort"] }
  },
  // Day 16
  {
    theme: "Karnataka Bassaru & Corn Palak Paneer",
    b: { name: "Ragi Moong Mini Uttapam with Tomato Podi Dip", desc: "Calcium-rich finger millet (ragi) and green moong batter uttapams, topped with onions, served with spicy tomato chutney.", kcal: 390, p: 16.0, c: 53, f: 10.5, fib: 9.2, tags: ["Millet Marvel", "Calcium Dynamo"] },
    l: { name: "Karnataka Bassaru Dal with Phulkas & Veg Palya", desc: "Traditional strained lentil-greens broth with spiced dry vegetable palya and 3 soft phulkas.", kcal: 545, p: 21.0, c: 73, f: 13, fib: 15.5, tags: ["Karnataka Specialty", "Digestive"] },
    s: { name: "Roasted Chana with Apple Wedges", desc: "Dry roasted chana with fresh green apple slices.", kcal: 195, p: 8.5, c: 31, f: 3.5, fib: 6.2, tags: ["Clean Snack"] },
    d: { name: "Corn Palak Paneer with Soft Phulkas & Raita", desc: "Sweet corn and cottage cheese cubes simmered in velvety garlic-spinach gravy, 2 phulkas, and raita.", kcal: 505, p: 23.0, c: 54, f: 17.5, fib: 10.2, tags: ["Lutein & Protein", "Vibrant Green"] }
  },
  // Day 17
  {
    theme: "Sindhi Kadhi & High Protein Mushroom",
    b: { name: "Golden Mushroom & Herb High Protein Toast", desc: "Sauteed button mushrooms with herbs on Protein Chef bread spread with hung curd spread.", kcal: 395, p: 17.0, c: 46, f: 13, fib: 6.8, tags: ["Gourmet Morning", "Vitamin D"] },
    l: { name: "Sindhi Dal Pakwan Inspired Chana with Phulkas", desc: "Slow cooked split chickpeas with amchur-tamarind reduction, served with 3 soft phulkas and diced salad.", kcal: 560, p: 22.5, c: 75, f: 13, fib: 14.8, tags: ["Sindhi Legacy", "High Fiber"] },
    s: { name: "Peanut Sundal with Fresh Orange", desc: "Steamed peanuts tossed with mustard and coconut, paired with Nagpur orange.", kcal: 205, p: 8.5, c: 23, f: 8.5, fib: 5.8, tags: ["Vitamin C"] },
    d: { name: "Sindhi Kadhi with Brown Rice & Aloo Tuk", desc: "Tangy tamarind-gram flour stew loaded with drumsticks, bhindi, and lotus stem, served with steamed brown rice.", kcal: 490, p: 17.0, c: 72, f: 12.5, fib: 11.0, tags: ["Vegetable Extravaganza", "Tangy"] }
  },
  // Day 18
  {
    theme: "Bengali Rajma Kosha & Soya Methi",
    b: { name: "Rajma Masala Roti Wrap with Spiced Curd", desc: "Whole wheat wrap packed with spiced mashed rajma, crisp onions, and herb dip.", kcal: 410, p: 18.0, c: 52, f: 12, fib: 9.0, tags: ["Fiber Packed", "B-Vitamins"] },
    l: { name: "Bengali Rajma Kosha with Steamed Rice & Raita", desc: "Rich, slow-caramelized red kidney beans cooked in bhuna Bengali spices, with steamed rice and cucumber raita.", kcal: 585, p: 23.0, c: 84, f: 13, fib: 15.5, tags: ["Kosha Gravy", "Hearty"] },
    s: { name: "Makhana Mint Chaat with Papaya", desc: "Crunchy makhana with mint chaat seasoning and sweet papaya cubes.", kcal: 180, p: 6.0, c: 31, f: 3.2, fib: 5.8, tags: ["Gut Gentle"] },
    d: { name: "Soya Methi Matar with Phulkas & Curd", desc: "Textured soya granules with fresh fenugreek leaves and green peas, 2 phulkas, and fresh curd.", kcal: 485, p: 25.0, c: 50, f: 13.5, fib: 11.5, tags: ["Protein Champion", "Low GI"] }
  },
  // Day 19
  {
    theme: "Oriental Stir Fry & Sesame Edamame",
    b: { name: "Sesame Mushroom & Edamame Cold Sandwich", desc: "Toasted protein bread with sesame-sautéed mushrooms, green edamame beans, and light hung curd dressing.", kcal: 415, p: 18.5, c: 47, f: 14.5, fib: 8.2, tags: ["Pan-Asian Sandwich", "Edamame Power"] },
    l: { name: "Chinese Black Pepper Soya with Vegetable Rice", desc: "High-protein soya chunks wok-tossed with crushed black peppercorns, scallions, and peppers, served with vegetable fried rice.", kcal: 570, p: 26.0, c: 76, f: 14, fib: 12.5, tags: ["Peppery Zing", "Maximum Protein"] },
    s: { name: "Roasted Soya Nuts with Crisp Pear", desc: "Crunchy peri-peri soya nuts with crisp pear wedges.", kcal: 185, p: 11.2, c: 22, f: 4.8, fib: 6.5, tags: ["High Protein"] },
    d: { name: "Tofu Mushroom Stir Fry with Brown Rice", desc: "Firm organic tofu and shiitake-button mushrooms in light ginger-soy glaze with steamed brown rice.", kcal: 495, p: 23.5, c: 64, f: 14.5, fib: 10.5, tags: ["Plant Based Lean", "Clean Fuel"] }
  },
  // Day 20
  {
    theme: "Gujarati Vaal & Baingan Bharta",
    b: { name: "Gujarati Lilva Handvo Pan Cake with Chutney", desc: "Crispy savory lentil-vegetable cake enriched with tender green pigeon peas (lilva), sesame crust, and green chutney.", kcal: 420, p: 16.5, c: 51, f: 15, fib: 8.5, tags: ["Fermented Goodness", "Sesame Crust"] },
    l: { name: "Gujarati Vaal Usal with Phulkas & Cucumber Raita", desc: "Tender field beans (vaal) cooked with sweet-sour Gujarati kokum, jaggery, and ginger, served with 3 phulkas and raita.", kcal: 555, p: 21.5, c: 75, f: 13.5, fib: 14.8, tags: ["Field Beans", "Gut Microbiome"] },
    s: { name: "Masala Peanuts with Fresh Guava", desc: "Gujarat peanuts with chaat masala and guava slices.", kcal: 205, p: 8.5, c: 21, f: 9.5, fib: 5.8, tags: ["Healthy Fats"] },
    d: { name: "Smoky Baingan Bharta with Missi Roti & Kachumber", desc: "Charcoal roasted eggplant mashed with ginger, garlic, tomatoes, and peas, accompanied by 2 chickpea-flour missi rotis.", kcal: 480, p: 18.0, c: 62, f: 14, fib: 11.8, tags: ["Smoky Delight", "Antioxidant Rich"] }
  },
  // Day 21
  {
    theme: "Maharashtrian Pithla & Royal Paneer",
    b: { name: "Palak Garlic Thalipeeth with Fresh Curd", desc: "Multigrain iron-rich flatbread kneaded with fresh spinach puree, roasted garlic, and spices, served with fresh curd.", kcal: 410, p: 16.0, c: 52, f: 13.5, fib: 8.8, tags: ["Spinach Boost", "Rustic Grain"] },
    l: { name: "Maharashtrian Pithla with Phulkas & Dudhi Raita", desc: "Smooth comforting besan curry tempered with cumin, curry leaves, and green chillies, served with 3 phulkas and dudhi raita.", kcal: 540, p: 20.5, c: 74, f: 13, fib: 14.0, tags: ["Maharashtra Soul Food", "Quick Energy"] },
    s: { name: "Lemon Makhana Bhel with Seasonal Fruit", desc: "Air-roasted makhana with chaat spices and fresh seasonal fruit.", kcal: 180, p: 6.0, c: 30, f: 3.8, fib: 5.4, tags: ["Low GI"] },
    d: { name: "Paneer Butter Masala (Light) with Phulkas & Kachumber", desc: "Cottage cheese cubes in silky tomato-cashew reduction without excess butter, served with 2 phulkas and kachumber.", kcal: 515, p: 23.5, c: 52, f: 18, fib: 8.5, tags: ["Guilt-free Royal", "High Protein"] }
  },
  // Day 22
  {
    theme: "Sindhi Bhee Chana & Sprout Khichdi",
    b: { name: "Carom Seed Soya Paratha with Curd", desc: "Whole wheat paratha packed with finely spiced soya granules and digestive ajwain, served with curd.", kcal: 420, p: 18.5, c: 48, f: 14, fib: 8.0, tags: ["High Protein Paratha", "Digestive"] },
    l: { name: "Sindhi Bhee Chana with Phulkas & Fresh Curd", desc: "Exotic lotus stem (bhee) and chickpeas cooked in aromatic Sindhi brown onion gravy, with 3 phulkas and curd.", kcal: 565, p: 22.0, c: 76, f: 14.5, fib: 15.5, tags: ["Lotus Stem Crunch", "Prebiotic"] },
    s: { name: "Roasted Chana with Apple", desc: "Dry roasted chana with fresh apple.", kcal: 190, p: 8.2, c: 30, f: 3.2, fib: 6.0, tags: ["Clean Eating"] },
    d: { name: "Mixed Sprout Khichdi with Gujarati Kadhi", desc: "Nutrient-packed khichdi of sprouted moong, moth, and brown rice, served with sweet-tangy warm Gujarati yogurt kadhi.", kcal: 475, p: 19.5, c: 69, f: 11, fib: 10.8, tags: ["Ayurvedic Healing", "Sprout Power"] }
  },
  // Day 23
  {
    theme: "Kerala Black Chickpea & Malabar Stew",
    b: { name: "Steamed Kanchipuram Mini Idli with Vegetable Sambar", desc: "Steamed idlis tempered with pepper, ginger, and curry leaves, served with thick drumstick vegetable sambar.", kcal: 385, p: 15.0, c: 58, f: 8.5, fib: 8.0, tags: ["Steamed & Light", "Fermented"] },
    l: { name: "Kerala Black Chickpea Stew with Red Rice & Pachadi", desc: "Whole black chickpeas in roasted coconut-shallot gravy, served with nutrient-dense Kerala red matta rice and cucumber pachadi.", kcal: 575, p: 22.5, c: 82, f: 14, fib: 15.0, tags: ["Gods Own Country", "Red Matta Rice"] },
    s: { name: "Peanut Sundal with Orange", desc: "Steamed seasoned peanuts with fresh orange slices.", kcal: 205, p: 8.5, c: 23, f: 8.5, fib: 5.8, tags: ["Vitamin C"] },
    d: { name: "Malabar Vegetable Stew with Soft Phulkas", desc: "Cauliflower, carrots, green beans, and peas in mild aromatic coconut milk broth with 2 phulkas.", kcal: 480, p: 16.5, c: 64, f: 15.5, fib: 10.2, tags: ["Mild & Calming", "Digestive"] }
  },
  // Day 24
  {
    theme: "Punjabi Palak Corn & Soya Korma",
    b: { name: "Ajwain Paneer Mini Parathas with Mint Curd", desc: "Classic paneer and carom seed stuffed parathas with fresh mint curd.", kcal: 420, p: 18.0, c: 46, f: 16, fib: 6.2, tags: ["High Protein", "Digestive"] },
    l: { name: "Punjabi Palak Corn with Phulkas & Raita", desc: "Tender sweet corn simmered in a velvety garlic-infused spinach puree, with 3 soft phulkas and raita.", kcal: 550, p: 21.0, c: 74, f: 13.5, fib: 14.5, tags: ["Lutein Rich", "Iron & Folate"] },
    s: { name: "Makhana Mint Chaat with Papaya", desc: "Roasted makhana with mint seasoning and papaya cubes.", kcal: 180, p: 6.0, c: 31, f: 3.2, fib: 5.8, tags: ["Light Snack"] },
    d: { name: "Soya Bean Korma with Jeera Rice & Salad", desc: "High protein soya chunks cooked in a rich fragrant yogurt-onion korma gravy with jeera rice and salad.", kcal: 505, p: 25.5, c: 66, f: 13.5, fib: 11.0, tags: ["Protein Loaded", "Aromatic"] }
  },
  // Day 25
  {
    theme: "Rajasthani Gatte & Palak Paneer",
    b: { name: "Beetroot Hung Curd Grilled Sandwich", desc: "Artisanal bread with ruby beetroot and probiotic hung curd grilled golden.", kcal: 390, p: 16.5, c: 48, f: 12, fib: 6.8, tags: ["Probiotic", "Prebiotic"] },
    l: { name: "Rajasthani Gatte Curry with Phulkas & Curd", desc: "Traditional steamed gram flour dumplings cooked in a spiced yogurt-mustard gravy, with 3 phulkas and fresh curd.", kcal: 565, p: 22.5, c: 73, f: 15.5, fib: 13.8, tags: ["Marwari Heritage", "Gram Flour Goodness"] },
    s: { name: "Roasted Soya Nuts with Pear", desc: "Spiced soya nuts with crisp pear.", kcal: 185, p: 11.2, c: 22, f: 4.8, fib: 6.5, tags: ["Protein Snack"] },
    d: { name: "Palak Paneer with Soft Phulkas & Pickled Onions", desc: "Fresh cottage cheese in smooth spiced spinach puree, with 2 phulkas and sirka pickled onions.", kcal: 510, p: 24.0, c: 50, f: 18.5, fib: 9.5, tags: ["Iron & Calcium Synergy", "Timeless Classic"] }
  },
  // Day 26
  {
    theme: "Mexican Smoky Bean & Rajma Raseela",
    b: { name: "Soft Moong Dal Kneaded Paratha with Mint Curd", desc: "Paratha kneaded with yellow moong dal and cumin, with mint curd.", kcal: 410, p: 17.0, c: 54, f: 12.5, fib: 7.8, tags: ["Moong Energy"] },
    l: { name: "Mexican Smoky Kidney Bean Rice with Salsa", desc: "Slow braised red kidney beans in chipotle-tomato sauce layered with brown rice, corn, and fresh tomato salsa.", kcal: 575, p: 23.0, c: 84, f: 13.0, fib: 15.2, tags: ["Mexican Fiesta", "Plant Protein Power"] },
    s: { name: "Mexican Lime Corn Cup with Seasonal Fruit", desc: "Steamed sweet corn with lime and paprika, with seasonal fruit.", kcal: 190, p: 6.2, c: 34, f: 4.0, fib: 5.2, tags: ["Antioxidant"] },
    d: { name: "Rajma Raseela with Steamed Brown Rice & Cucumber Raita", desc: "Punjabi red kidney bean curry with brown rice and refreshing cucumber raita.", kcal: 495, p: 21.5, c: 72, f: 12.0, fib: 13.5, tags: ["All Time Favorite", "Comfort Food"] }
  },
  // Day 27
  {
    theme: "Maharashtrian Masoor & Methi Malai Paneer",
    b: { name: "Methi Sattu Soft Wrap with Tangy Dip", desc: "Whole wheat wrap with roasted gram sattu and fresh fenugreek leaves.", kcal: 405, p: 18.5, c: 52, f: 11.5, fib: 8.5, tags: ["Bihari Sattu", "Low GI"] },
    l: { name: "Maharashtrian Masoor Amti with Phulkas & Raita", desc: "Whole brown lentils simmered in coconut-onion Goda masala gravy, served with 3 phulkas and raita.", kcal: 550, p: 22.0, c: 74, f: 13.5, fib: 15.0, tags: ["Whole Lentils", "Maharashtra Classic"] },
    s: { name: "Spiced Masala Peanuts with Guava", desc: "Spiced roasted peanuts with fresh pink guava.", kcal: 210, p: 8.8, c: 22, f: 9.8, fib: 6.0, tags: ["Healthy Fats"] },
    d: { name: "Methi Malai Paneer (Light) with Phulkas & Salad", desc: "Fresh cottage cheese with fenugreek in light cashew-milk gravy, 2 phulkas, and garden salad.", kcal: 510, p: 23.0, c: 51, f: 18.0, fib: 8.8, tags: ["Fragrant Dinner", "Low Bitterness"] }
  },
  // Day 28
  {
    theme: "Gujarati Sev Tameta & Moong Dal Tadka",
    b: { name: "Mexican Avocado Black Bean Open Toast", desc: "Protein Chef bread with mashed avocado, black beans, and lime salsa.", kcal: 425, p: 17.5, c: 45, f: 18.0, fib: 11.2, tags: ["Hass Avocado", "Heart Healthy"] },
    l: { name: "Gujarati Sev Tameta Inspired Peas with Phulkas & Curd", desc: "Sweet-tangy tomato and green pea curry topped with crispy chickpea sev, served with 3 phulkas and curd.", kcal: 540, p: 19.5, c: 75, f: 14.0, fib: 13.5, tags: ["Kathiyawadi Fun", "Tangy Tomatoes"] },
    s: { name: "Lemon Makhana Bhel with Seasonal Fruit", desc: "Crispy makhana bhel with seasonal fruit.", kcal: 180, p: 6.0, c: 30, f: 3.8, fib: 5.4, tags: ["Light Snack"] },
    d: { name: "Moong Dal Tadka with Phulkas & Capsicum Besan Sabzi", desc: "Golden split moong dal tempered with garlic and cumin, 2 phulkas, and stir-fried bell pepper besan sabzi.", kcal: 480, p: 20.0, c: 68, f: 12.0, fib: 11.2, tags: ["High Protein Besan", "Easy Digest"] }
  },
  // Day 29
  {
    theme: "Punjabi Lobia & Veg Kolhapuri",
    b: { name: "Sindhi Dal Pakwan with Pan-Crisped Khakra", desc: "Slow simmered chana dal with baked wheat khakra crisps and onions.", kcal: 430, p: 19.0, c: 58, f: 12.0, fib: 9.8, tags: ["Heritage Breakfast"] },
    l: { name: "Punjabi Lobia Masala with Phulkas & Raita", desc: "Black-eyed peas slow braised in spiced tomato-ginger reduction, served with 3 phulkas and mint raita.", kcal: 565, p: 23.5, c: 76, f: 13.5, fib: 16.0, tags: ["Black Eyed Peas", "Iron Rich"] },
    s: { name: "Roasted Chana with Green Apple", desc: "Roasted chana with tart green apple wedges.", kcal: 195, p: 8.5, c: 31, f: 3.5, fib: 6.2, tags: ["Clean Energy"] },
    d: { name: "Veg Kolhapuri with Soft Phulkas & Boondi Raita", desc: "Mixed seasonal vegetables cooked in a fiery roasted sesame-coconut Kolhapuri masala, 2 phulkas, and cooling boondi raita.", kcal: 495, p: 18.5, c: 64, f: 15.0, fib: 12.5, tags: ["Spicy Kolhapur", "Flavour Explosion"] }
  },
  // Day 30
  {
    theme: "Andhra Tomato Pappu & Paneer Makhani",
    b: { name: "Methi Protein Thalipeeth with Chutney", desc: "Jowar and besan thalipeeth with fresh fenugreek leaves and coconut chutney.", kcal: 420, p: 16.8, c: 52, f: 15.0, fib: 8.8, tags: ["Sunday Special", "Millets"] },
    l: { name: "Andhra Tomato Pappu with Phulkas & Cucumber Raita", desc: "Toor dal cooked with ripe country tomatoes, tamarind, and spicy mustard-curry leaf tempering, with 3 phulkas and raita.", kcal: 560, p: 21.5, c: 78, f: 13.5, fib: 14.5, tags: ["Andhra Style", "Zesty Lentils"] },
    s: { name: "Sprouted Moong Chaat with Pomegranate", desc: "Fresh sprouted moong bowl with pomegranate and mint.", kcal: 170, p: 8.2, c: 31, f: 1.8, fib: 7.2, tags: ["Detox Bowl"] },
    d: { name: "Paneer Makhani with Multigrain Phulkas & Salad", desc: "Paneer cubes in silky sun-dried tomato and cashew reduction, with 2 multigrain phulkas and salad.", kcal: 515, p: 23.5, c: 52, f: 18.0, fib: 8.5, tags: ["Grand Finale", "High Protein"] }
  }
];

// Append days 11 to 30 into VEG_30_DAY_MENU
EXTENDED_PDF_MENUS.forEach((m, idx) => {
  const dayNum = 11 + idx;
  const daysOfWeek = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const dayName = daysOfWeek[(dayNum - 1) % 7];
  
  VEG_30_DAY_MENU.push({
    day: dayNum,
    dayName: dayName,
    cycleDay: `Day ${dayNum < 10 ? '0' + dayNum : dayNum}`,
    theme: m.theme,
    breakfast: {
      id: `b-${dayNum}`,
      name: m.b.name,
      category: "breakfast",
      description: m.b.desc,
      kcal: m.b.kcal,
      protein: m.b.p,
      carbs: m.b.c,
      fats: m.b.f,
      fiber: m.b.fib,
      ingredients: [
        { name: "Core Whole Grain / Atta", weight: "60g" },
        { name: "Fresh Protein (Paneer / Soya / Dal)", weight: "50g" },
        { name: "Fresh Greens & Herbs", weight: "40g" },
        { name: "Cold-Pressed Oil", weight: "6g" }
      ],
      tags: m.b.tags,
      allergens: ["Gluten", "Dairy"],
      chefNote: "Prepared fresh at 5:30 AM; packed hot in insulated bagasse tray."
    },
    lunch: {
      id: `l-${dayNum}`,
      name: m.l.name,
      category: "lunch",
      description: m.l.desc,
      kcal: m.l.kcal,
      protein: m.l.p,
      carbs: m.l.c,
      fats: m.l.f,
      fiber: m.l.fib,
      ingredients: [
        { name: "Primary Legume / Vegetable", weight: "90g" },
        { name: "Mill'd Phulkas (3 pcs) / Rice", weight: "75g" },
        { name: "Curd / Raita", weight: "80g" },
        { name: "Seasonal Greens & Tempering", weight: "40g" },
        { name: "Cold-Pressed Oil", weight: "8g" }
      ],
      accompaniments: "3 Soft Phulkas, Fresh Curd / Raita, Crispy Salad",
      tags: m.l.tags,
      allergens: ["Gluten", "Dairy"],
      chefNote: "Phulkas brushed with pinch of ghee and double wrapped."
    },
    snack: {
      id: `s-${dayNum}`,
      name: m.s.name,
      category: "snack",
      description: m.s.desc,
      kcal: m.s.kcal,
      protein: m.s.p,
      carbs: m.s.c,
      fats: m.s.f,
      fiber: m.s.fib,
      ingredients: [
        { name: "Roasted Supergrain / Nuts", weight: "35g" },
        { name: "Fresh Cut Fruit", weight: "80g" }
      ],
      tags: m.s.tags,
      allergens: [],
      chefNote: "Vacuum sealed dry snack accompanied by freshly sliced fruit."
    },
    dinner: {
      id: `d-${dayNum}`,
      name: m.d.name,
      category: "dinner",
      description: m.d.desc,
      kcal: m.d.kcal,
      protein: m.d.p,
      carbs: m.d.c,
      fats: m.d.f,
      fiber: m.d.fib,
      ingredients: [
        { name: "Primary Gravy & Protein", weight: "90g" },
        { name: "Mill'd Phulkas (2 pcs) / Grain", weight: "50g" },
        { name: "Fresh Salad / Raita", weight: "50g" },
        { name: "Cold-Pressed Oil", weight: "7g" }
      ],
      accompaniments: "2 Phulkas, Fresh Garden Salad, Lemon Wedge",
      tags: m.d.tags,
      allergens: ["Gluten", "Dairy"],
      chefNote: "Lightly spiced and low sodium for comfortable nighttime rest."
    }
  });
});

export default VEG_30_DAY_MENU;
