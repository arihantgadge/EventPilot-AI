// Fictional demonstration catalogue. All vendors, people and prices are invented for the demo.
import type { Category } from "../types";

export const img = (id: string, w = 900) =>
  `https://images.unsplash.com/photo-${id}?w=${w}&q=70&auto=format&fit=crop`;

export const IMAGES = {
  tableDecor: "1511795409834-ef04bbd61622",
  banquetHall: "1519167758481-83f550bb49b3",
  whiteHall: "1464366400600-7168b8af9bc3",
  balloons: "1530103862676-de8c9debad1d",
  buffet: "1555244162-803834f70033",
  fineDining: "1414235077428-338989a2e8c0",
  confettiCrowd: "1492684223066-81342ee5ff30",
  concertLights: "1501281668745-f7f57925c3b4",
  confettiStage: "1505236858219-8359eb29e329",
  conferenceAudience: "1540575467063-178a50c2df87",
  conferenceHall: "1511578314322-379afb476865",
  djConsole: "1470225620780-dba8ba36b745",
  stageLights: "1516450360452-9312f5e86fc7",
  curry: "1585937421612-70a008356fbe",
  projectorScreen: "1505373877841-8d25f7d46678",
  bouquet: "1519741497674-611481863552",
  eventHallStage: "1523580494863-6f3031224c94",
  mixer: "1598488035139-bdbb2231ce04",
  projector: "1478720568477-152d9b164e26",
  speakerTalk: "1544531586-fde5298cdd40",
  lawnParty: "1517457373958-b7bdd4587205",
  friendsDinner: "1528605248644-14dd04022da1",
  rooftop: "1559339352-11d035aa65de",
  neonLights: "1566737236500-c8ac43014a67",
  paneer: "1604908176997-125f25cc6f3d",
  thali: "1567337710282-00832b415979",
  camera: "1542038784456-1ea8e935640e",
  greenLights: "1514525253161-7a46d19cd819",
  crowdOrange: "1524368535928-5b5e00ddc76b",
  redParty: "1545128485-c400e7702796",
  toastDinner: "1527529482837-4698179dc6ce",
  panelStage: "1561489396-888724a1543d",
  longTable: "1519225421980-715cb0215aed",
  blueConfetti: "1513151233558-d860c5398176",
  partyHats: "1496843916299-590492c751f4",
  foodSpread: "1606787366850-de6330128bfc",
  curryPapad: "1631452180519-c014fe946bc7",
  samosa: "1601050690597-df0568f70950",
  idli: "1589301760014-d929f3979dbc",
  fishCurry: "1574484284002-952d92456975",
  naanCurry: "1565557623262-b51c2513a641",
} as const;

export interface SeedListing {
  kind: "venue" | "service" | "package" | "rental" | "product";
  category?: Category; // defaults to vendor category
  title: string;
  description: string;
  price: number;
  unit: "event" | "plate" | "day" | "unit" | "set" | "pair";
  minQty?: number;
  capacity?: [number, number];
  stock?: number;
  deposit?: number;
  attributes: Record<string, unknown>;
  image: keyof typeof IMAGES;
}

export interface SeedVendor {
  name: string;
  category: Category;
  city: string;
  area: string;
  rating: number;
  reviews: number;
  reliability: number;
  responseHours: number;
  flex: number;
  established: number;
  description: string;
  image: keyof typeof IMAGES;
  tags: string[];
  phone: string;
  listings: SeedListing[];
}

export const VENDORS: SeedVendor[] = [
  // ───────────── Pune venues ─────────────
  {
    name: "Kalyani Hall", category: "venue", city: "Pune", area: "Shivajinagar", rating: 4.3, reviews: 412,
    reliability: 0.95, responseHours: 3, flex: 0.1, established: 1998, phone: "+91 98220 41873",
    description: "An air conditioned community hall near Fergusson College Road, popular for college farewells and family functions. In house seating for 250 and a small stage.",
    image: "banquetHall", tags: ["AC", "Stage", "Near colleges", "Budget friendly"],
    listings: [{
      kind: "venue", title: "Kalyani Hall evening slot (5 hours)", description: "Main hall with stage, 250 chairs, green room and basic house lights.",
      price: 8900, unit: "event", capacity: [80, 250], image: "banquetHall",
      attributes: { indoor: true, ac: true, seating_included: true, access_hours_before: 3, curfew: "23:00", parking: 40, amenities: ["Stage", "Green room", "Power backup"] },
    }],
  },
  {
    name: "Viman Garden Pavilion", category: "venue", city: "Pune", area: "Viman Nagar", rating: 4.5, reviews: 286,
    reliability: 0.94, responseHours: 4, flex: 0.08, established: 2011, phone: "+91 98903 15520",
    description: "A semi open pavilion with landscaped lawns. Covered seating for 300 guests with an adjoining garden for photos.",
    image: "lawnParty", tags: ["Semi open", "Garden", "Parking"],
    listings: [{
      kind: "venue", title: "Garden pavilion evening slot", description: "Covered pavilion with 300 chairs, garden access and a DJ corner.",
      price: 14500, unit: "event", capacity: [120, 300], image: "lawnParty",
      attributes: { indoor: false, ac: false, seating_included: true, access_hours_before: 5, curfew: "22:00", parking: 90, amenities: ["Garden", "DJ corner", "Valet"] },
    }],
  },
  {
    name: "Sahyadri Banquets", category: "venue", city: "Pune", area: "Baner", rating: 4.6, reviews: 538,
    reliability: 0.97, responseHours: 2, flex: 0.07, established: 2006, phone: "+91 97644 22981",
    description: "A modern banquet with chandeliers, a sprung dance floor and a 350 guest capacity. Popular for receptions and corporate dinners.",
    image: "whiteHall", tags: ["AC", "Dance floor", "Valet", "Premium"],
    listings: [{
      kind: "venue", title: "Grand ballroom evening (5 hours)", description: "Ballroom with dance floor, stage, bridal room and 350 chairs.",
      price: 18500, unit: "event", capacity: [150, 350], image: "whiteHall",
      attributes: { indoor: true, ac: true, seating_included: true, access_hours_before: 4, curfew: "23:30", parking: 120, amenities: ["Dance floor", "Bridal room", "Valet"] },
    }],
  },
  {
    name: "The Courtyard Lawns", category: "venue", city: "Pune", area: "Kothrud", rating: 4.4, reviews: 219,
    reliability: 0.93, responseHours: 5, flex: 0.12, established: 2014, phone: "+91 99230 66104",
    description: "A large open lawn for big gatherings. Furniture is not included, so pair it with a seating rental.",
    image: "longTable", tags: ["Open lawn", "Large groups", "Bring your own furniture"],
    listings: [{
      kind: "venue", title: "Open lawn full evening", description: "28,000 sq ft lawn with power points and washrooms. Furniture not included.",
      price: 22000, unit: "event", capacity: [200, 600], image: "longTable",
      attributes: { indoor: false, ac: false, seating_included: false, access_hours_before: 6, curfew: "22:00", parking: 150, amenities: ["Power points", "Washrooms"] },
    }],
  },
  {
    name: "Riverstone Rooftop", category: "venue", city: "Pune", area: "Koregaon Park", rating: 4.8, reviews: 174,
    reliability: 0.96, responseHours: 2, flex: 0.05, established: 2019, phone: "+91 90960 77812",
    description: "An intimate rooftop with city views and a retractable canopy. Best for 50 to 180 guests.",
    image: "rooftop", tags: ["Rooftop", "Views", "Premium"],
    listings: [{
      kind: "venue", title: "Rooftop sunset to late evening", description: "Rooftop with lounge seating for 180 and a retractable canopy.",
      price: 24000, unit: "event", capacity: [50, 180], image: "rooftop",
      attributes: { indoor: false, ac: false, seating_included: true, access_hours_before: 4, curfew: "22:30", parking: 30, amenities: ["Canopy", "Lounge seating", "Bar counter"] },
    }],
  },
  {
    name: "Deccan Community Hall", category: "venue", city: "Pune", area: "Deccan Gymkhana", rating: 3.9, reviews: 167,
    reliability: 0.9, responseHours: 8, flex: 0.12, established: 1987, phone: "+91 20 2567 3390",
    description: "A no frills non AC hall with fans and a raised platform. The most economical option in central Pune.",
    image: "eventHallStage", tags: ["Economical", "Central"],
    listings: [{
      kind: "venue", title: "Community hall evening slot", description: "Non AC hall with 220 chairs, raised platform and fans.",
      price: 6800, unit: "event", capacity: [100, 220], image: "eventHallStage",
      attributes: { indoor: true, ac: false, seating_included: true, access_hours_before: 3, curfew: "22:30", parking: 15, amenities: ["Platform", "Fans"] },
    }],
  },
  {
    name: "Ganesh Kala Auditorium", category: "venue", city: "Pune", area: "Swargate", rating: 4.2, reviews: 341,
    reliability: 0.95, responseHours: 6, flex: 0.06, established: 1979, phone: "+91 20 2444 8121",
    description: "A tiered auditorium for annual days, fests and conferences, with fixed seating for 800.",
    image: "conferenceAudience", tags: ["Auditorium", "Fixed seating", "Conferences"],
    listings: [{
      kind: "venue", title: "Auditorium half day", description: "Tiered auditorium with 800 seats, projection booth and green rooms.",
      price: 31000, unit: "event", capacity: [250, 800], image: "conferenceAudience",
      attributes: { indoor: true, ac: true, seating_included: true, access_hours_before: 4, curfew: "22:00", parking: 200, amenities: ["Projection booth", "Green rooms", "Fixed seating"] },
    }],
  },

  // ───────────── Pune catering ─────────────
  {
    name: "Annapurna Caterers", category: "catering", city: "Pune", area: "Kothrud", rating: 4.6, reviews: 892,
    reliability: 0.97, responseHours: 2, flex: 0.07, established: 1994, phone: "+91 98230 11457",
    description: "A pure vegetarian kitchen known for Maharashtrian and North Indian menus. Serves college events and weddings across Pune.",
    image: "thali", tags: ["Pure veg", "Maharashtrian", "North Indian"],
    listings: [
      {
        kind: "package", title: "Farewell veg thali", description: "Paneer butter masala, dal tadka, jeera rice, puri, salad and gulab jamun. Served buffet style.",
        price: 139, unit: "plate", minQty: 100, image: "thali",
        attributes: { diet: ["veg"], pure_veg: true, meal: "full_meal", cuisine: "North Indian", courses: 5, menu: ["Paneer butter masala", "Dal tadka", "Jeera rice", "Puri", "Gulab jamun"] },
      },
      {
        kind: "package", title: "Classic Maharashtrian buffet", description: "Welcome drink, two starters, matki usal, bharli vangi, masale bhaat, chapati and shrikhand.",
        price: 245, unit: "plate", minQty: 80, image: "foodSpread",
        attributes: { diet: ["veg"], pure_veg: true, meal: "full_meal", cuisine: "Maharashtrian", courses: 7, menu: ["Kothimbir vadi", "Matki usal", "Bharli vangi", "Masale bhaat", "Shrikhand"] },
      },
      {
        kind: "package", title: "Premium veg wedding buffet", description: "Two live counters, four mains, chaat station, three desserts and mocktails.",
        price: 415, unit: "plate", minQty: 150, image: "buffet",
        attributes: { diet: ["veg"], pure_veg: true, meal: "full_meal", cuisine: "Multi cuisine", courses: 10, live_counters: 2, menu: ["Chaat station", "Paneer tikka", "Veg biryani", "Rasmalai"] },
      },
    ],
  },
  {
    name: "Pune Tiffin Co. Events", category: "catering", city: "Pune", area: "Hadapsar", rating: 4.1, reviews: 356,
    reliability: 0.91, responseHours: 6, flex: 0.1, established: 2016, phone: "+91 88050 23419",
    description: "Value catering for student and office events. Packed meal boxes or simple buffets.",
    image: "samosa", tags: ["Pure veg", "Budget", "Meal boxes"],
    listings: [
      {
        kind: "package", title: "Budget veg meal box", description: "Veg pulao, dal, two sabzis, chapati and a sweet in a sealed box.",
        price: 119, unit: "plate", minQty: 50, image: "curryPapad",
        attributes: { diet: ["veg"], pure_veg: true, meal: "full_meal", cuisine: "North Indian", courses: 4, menu: ["Veg pulao", "Dal fry", "Mix veg", "Chapati", "Sweet"] },
      },
      {
        kind: "package", title: "Snacks and high tea", description: "Samosa, dhokla, sandwich, cookies and masala chai.",
        price: 89, unit: "plate", minQty: 50, image: "samosa",
        attributes: { diet: ["veg"], pure_veg: true, meal: "snacks", cuisine: "Snacks", courses: 3, menu: ["Samosa", "Dhokla", "Sandwich", "Masala chai"] },
      },
    ],
  },
  {
    name: "Green Leaf Sattvik Kitchen", category: "catering", city: "Pune", area: "Aundh", rating: 4.4, reviews: 248,
    reliability: 0.95, responseHours: 3, flex: 0.08, established: 2012, phone: "+91 98812 70365",
    description: "Sattvik, Jain and vegan menus cooked without onion or garlic on request. Strict separate kitchen.",
    image: "idli", tags: ["Jain", "Vegan options", "Pure veg"],
    listings: [
      {
        kind: "package", title: "Sattvik veg and Jain thali", description: "Jain friendly sabzi, dal, rice, phulka, kachumber and kheer.",
        price: 149, unit: "plate", minQty: 60, image: "idli",
        attributes: { diet: ["veg", "jain", "vegan"], pure_veg: true, meal: "full_meal", cuisine: "Sattvik", courses: 5, menu: ["Jain sabzi", "Dal", "Rice", "Phulka", "Kheer"] },
      },
      {
        kind: "package", title: "Jain festive buffet", description: "Six course Jain buffet with live dhokla counter and two desserts.",
        price: 265, unit: "plate", minQty: 80, image: "foodSpread",
        attributes: { diet: ["veg", "jain"], pure_veg: true, meal: "full_meal", cuisine: "Gujarati Jain", courses: 6, live_counters: 1, menu: ["Live dhokla", "Undhiyu", "Kadhi", "Mohanthal"] },
      },
    ],
  },
  {
    name: "Shahi Rasoi Caterers", category: "catering", city: "Pune", area: "Camp", rating: 4.5, reviews: 611,
    reliability: 0.94, responseHours: 3, flex: 0.09, established: 2001, phone: "+91 97300 44186",
    description: "Mughlai and Punjabi specialists. Separate veg and non veg kitchens.",
    image: "naanCurry", tags: ["Mughlai", "Punjabi", "Non veg"],
    listings: [
      {
        kind: "package", title: "Veg dinner buffet", description: "Paneer lababdar, dal makhani, veg biryani, naan and phirni.",
        price: 189, unit: "plate", minQty: 80, image: "paneer",
        attributes: { diet: ["veg"], pure_veg: true, meal: "full_meal", cuisine: "Punjabi", courses: 6, menu: ["Paneer lababdar", "Dal makhani", "Veg biryani", "Naan", "Phirni"] },
      },
      {
        kind: "package", title: "Mughlai non veg buffet", description: "Chicken tikka, mutton rogan josh, chicken biryani plus three veg mains.",
        price: 289, unit: "plate", minQty: 80, image: "naanCurry",
        attributes: { diet: ["non_veg", "veg", "mixed"], pure_veg: false, meal: "full_meal", cuisine: "Mughlai", courses: 8, menu: ["Chicken tikka", "Rogan josh", "Chicken biryani", "Paneer makhani"] },
      },
    ],
  },
  {
    name: "Spice Route Banquet Catering", category: "catering", city: "Pune", area: "Baner", rating: 4.8, reviews: 427,
    reliability: 0.98, responseHours: 1, flex: 0.05, established: 2009, phone: "+91 99700 58233",
    description: "Premium banquet catering with plated service options and trained stewards.",
    image: "fineDining", tags: ["Premium", "Plated service", "Multi cuisine"],
    listings: [
      {
        kind: "package", title: "Signature veg buffet", description: "Eight course multi cuisine veg buffet with live pasta and tandoor counters.",
        price: 329, unit: "plate", minQty: 100, image: "buffet",
        attributes: { diet: ["veg"], pure_veg: true, meal: "full_meal", cuisine: "Multi cuisine", courses: 8, live_counters: 2, menu: ["Live pasta", "Tandoori platter", "Thai curry", "Tiramisu"] },
      },
      {
        kind: "package", title: "Premium non veg buffet", description: "Tandoori chicken, fish amritsari, mutton biryani and live grill.",
        price: 395, unit: "plate", minQty: 100, image: "fishCurry",
        attributes: { diet: ["non_veg", "veg", "mixed"], pure_veg: false, meal: "full_meal", cuisine: "Multi cuisine", courses: 9, live_counters: 2, menu: ["Fish amritsari", "Mutton biryani", "Live grill"] },
      },
    ],
  },
  {
    name: "Coastal Curry House", category: "catering", city: "Pune", area: "Viman Nagar", rating: 4.3, reviews: 198,
    reliability: 0.92, responseHours: 4, flex: 0.1, established: 2015, phone: "+91 77200 91846",
    description: "Malvani and Konkan flavours. Known for seafood feasts and solkadhi.",
    image: "fishCurry", tags: ["Malvani", "Seafood", "Non veg"],
    listings: [
      {
        kind: "package", title: "Malvani non veg feast", description: "Fish thali, chicken sukka, prawn curry, rice bhakri and solkadhi.",
        price: 329, unit: "plate", minQty: 60, image: "fishCurry",
        attributes: { diet: ["non_veg", "mixed"], pure_veg: false, meal: "full_meal", cuisine: "Malvani", courses: 6, menu: ["Fish thali", "Chicken sukka", "Prawn curry", "Solkadhi"] },
      },
      {
        kind: "package", title: "Coastal veg thali", description: "Kokum curry, vegetable sukka, rice, bhakri and modak.",
        price: 199, unit: "plate", minQty: 60, image: "curry",
        attributes: { diet: ["veg"], pure_veg: false, meal: "full_meal", cuisine: "Malvani", courses: 5, menu: ["Kokum curry", "Veg sukka", "Bhakri", "Modak"] },
      },
    ],
  },

  // ───────────── Pune decoration ─────────────
  {
    name: "Rangoli Decor Studio", category: "decoration", city: "Pune", area: "Sadashiv Peth", rating: 4.6, reviews: 305,
    reliability: 0.96, responseHours: 3, flex: 0.1, established: 2010, phone: "+91 98221 88437",
    description: "Theme decor for farewells, weddings and festivals, with in house florists and fabricators.",
    image: "tableDecor", tags: ["Themes", "Florals", "Stage decor"],
    listings: [
      {
        kind: "package", title: "Golden memories farewell decor", description: "Gold and ivory stage backdrop, memory wall with 60 photo clips, entrance arch and table centrepieces.",
        price: 4650, unit: "event", image: "tableDecor",
        attributes: { themes: ["golden memories", "farewell", "gold", "elegant"], suits: ["farewell", "college_fest"], setup_hours: 4, includes: ["Stage backdrop", "Memory wall", "Entrance arch", "Centrepieces"] },
      },
      {
        kind: "package", title: "Floral elegance stage decor", description: "Fresh flower stage, aisle florals, mandap ready frame and 20 centrepieces.",
        price: 13800, unit: "event", image: "longTable",
        attributes: { themes: ["floral", "elegant", "classic"], suits: ["wedding", "reception", "engagement"], setup_hours: 5, includes: ["Fresh flower stage", "Aisle florals", "Centrepieces"] },
      },
      {
        kind: "package", title: "Photo booth and memory wall", description: "Framed photo booth with props, neon sign and a polaroid memory wall.",
        price: 3200, unit: "event", image: "toastDinner",
        attributes: { themes: ["memories", "fun", "farewell"], suits: ["farewell", "birthday", "college_fest"], setup_hours: 2, includes: ["Photo booth", "Props", "Neon sign"] },
      },
    ],
  },
  {
    name: "Utsav Theme Makers", category: "decoration", city: "Pune", area: "Karve Nagar", rating: 4.4, reviews: 188,
    reliability: 0.93, responseHours: 4, flex: 0.11, established: 2013, phone: "+91 90110 34672",
    description: "Bold, colourful themes for college fests and parties, from Bollywood nights to retro.",
    image: "redParty", tags: ["Bollywood", "Retro", "College events"],
    listings: [
      {
        kind: "package", title: "Bollywood night theme", description: "Film poster walls, red carpet entry, clapboard photo props and marquee letters.",
        price: 9800, unit: "event", image: "redParty",
        attributes: { themes: ["bollywood", "retro", "glamour"], suits: ["farewell", "college_fest", "birthday"], setup_hours: 5, includes: ["Poster walls", "Red carpet", "Marquee letters"] },
      },
      {
        kind: "package", title: "Retro polaroid farewell", description: "Vintage polaroid strings, cassette props, chalkboard signs and fairy lights.",
        price: 6400, unit: "event", image: "toastDinner",
        attributes: { themes: ["retro", "farewell", "memories", "vintage"], suits: ["farewell", "college_fest"], setup_hours: 4, includes: ["Polaroid strings", "Chalkboard signs", "Fairy lights"] },
      },
    ],
  },
  {
    name: "Petal & Drape Co.", category: "decoration", city: "Pune", area: "Kalyani Nagar", rating: 4.7, reviews: 142,
    reliability: 0.97, responseHours: 2, flex: 0.06, established: 2017, phone: "+91 96233 50981",
    description: "Minimal and luxury styling with drapes, florals and custom signage.",
    image: "whiteHall", tags: ["Minimal", "Luxury", "Drapes"],
    listings: [
      {
        kind: "package", title: "Pastel minimal setup", description: "Pastel drapes, balloon garland, welcome signage and dessert table styling.",
        price: 7200, unit: "event", image: "whiteHall",
        attributes: { themes: ["pastel", "minimal", "modern"], suits: ["birthday", "baby_shower", "engagement", "farewell"], setup_hours: 3, includes: ["Pastel drapes", "Balloon garland", "Signage"] },
      },
      {
        kind: "package", title: "Royal Mughal mandap", description: "Carved mandap, chandeliers, marigold strings and a royal entrance.",
        price: 38500, unit: "event", image: "tableDecor",
        attributes: { themes: ["royal", "mughal", "traditional", "marigold"], suits: ["wedding", "reception"], setup_hours: 8, includes: ["Mandap", "Chandeliers", "Marigold strings"] },
      },
    ],
  },
  {
    name: "Balloon Bazaar", category: "decoration", city: "Pune", area: "Pimpri", rating: 4.2, reviews: 263,
    reliability: 0.92, responseHours: 5, flex: 0.12, established: 2018, phone: "+91 80070 12965",
    description: "Balloon arches, backdrops and corporate branding kits delivered across Pune.",
    image: "balloons", tags: ["Balloons", "Corporate branding", "Quick setup"],
    listings: [
      {
        kind: "package", title: "Balloon arch and backdrop", description: "Organic balloon arch, sequin backdrop and name banner.",
        price: 3450, unit: "event", image: "balloons",
        attributes: { themes: ["balloons", "fun", "colourful"], suits: ["birthday", "farewell", "baby_shower"], setup_hours: 2, includes: ["Balloon arch", "Sequin backdrop", "Banner"] },
      },
      {
        kind: "package", title: "Corporate branding kit", description: "Standees, step and repeat backdrop, podium branding and lanyards.",
        price: 8900, unit: "event", image: "panelStage",
        attributes: { themes: ["corporate", "branded", "modern"], suits: ["corporate", "conference"], setup_hours: 3, includes: ["Standees", "Backdrop", "Podium branding"] },
      },
    ],
  },

  // ───────────── Pune rentals: sound ─────────────
  {
    name: "SoundWave Rentals", category: "sound", city: "Pune", area: "Shivajinagar", rating: 4.5, reviews: 377,
    reliability: 0.95, responseHours: 2, flex: 0.1, established: 2008, phone: "+91 98500 62317",
    description: "PA systems, microphones and DJ setups for rent, with a technician for every booking.",
    image: "djConsole", tags: ["PA systems", "DJ", "Technician included"],
    listings: [
      { kind: "rental", title: "JBL PRX812 speaker pair", description: "Two 1500 W powered speakers on stands. Covers about 250 guests indoors.", price: 1750, unit: "pair", stock: 6, deposit: 5000, image: "concertLights", attributes: { kind: "speaker", coverage_guests: 250 } },
      { kind: "rental", title: "Wireless handheld microphone", description: "Shure BLX24 handheld with receiver and fresh batteries.", price: 300, unit: "unit", stock: 14, deposit: 1000, image: "speakerTalk", attributes: { kind: "mic" } },
      { kind: "rental", title: "8 channel mixer", description: "Yamaha MG10XU mixer with cables and DI boxes.", price: 550, unit: "unit", stock: 5, deposit: 3000, image: "mixer", attributes: { kind: "mixer" } },
      { kind: "rental", title: "18 inch subwoofer", description: "Powered subwoofer for dance floors.", price: 1200, unit: "unit", stock: 4, deposit: 4000, image: "crowdOrange", attributes: { kind: "subwoofer" } },
      { kind: "service", title: "DJ console with operator (5 hours)", description: "Pioneer DDJ console, DJ and playlist planning call.", price: 6500, unit: "event", stock: 2, image: "djConsole", attributes: { kind: "dj" } },
    ],
  },
  {
    name: "BeatBox Audio", category: "sound", city: "Pune", area: "Hadapsar", rating: 4.7, reviews: 158,
    reliability: 0.96, responseHours: 3, flex: 0.07, established: 2015, phone: "+91 95790 18264",
    description: "Touring grade QSC speakers and Sennheiser microphones for larger events.",
    image: "concertLights", tags: ["Premium audio", "QSC", "Sennheiser"],
    listings: [
      { kind: "rental", title: "QSC K12.2 speaker pair", description: "Two 2000 W speakers with stands. Covers about 300 guests.", price: 2300, unit: "pair", stock: 4, deposit: 7000, image: "concertLights", attributes: { kind: "speaker", coverage_guests: 300 } },
      { kind: "rental", title: "Sennheiser wireless microphone", description: "EW 100 handheld with receiver.", price: 380, unit: "unit", stock: 10, deposit: 1500, image: "speakerTalk", attributes: { kind: "mic" } },
      { kind: "rental", title: "12 channel digital mixer", description: "Behringer X Air digital mixer with tablet control.", price: 700, unit: "unit", stock: 3, deposit: 4000, image: "mixer", attributes: { kind: "mixer" } },
    ],
  },

  // ───────────── Pune rentals: lighting ─────────────
  {
    name: "LumiCraft Lighting", category: "lighting", city: "Pune", area: "Bibwewadi", rating: 4.5, reviews: 211,
    reliability: 0.95, responseHours: 3, flex: 0.1, established: 2012, phone: "+91 98602 47718",
    description: "Stage, ambient and decorative lighting with rigging crew.",
    image: "stageLights", tags: ["Stage lighting", "Fairy lights", "Rigging"],
    listings: [
      { kind: "rental", title: "LED par light set (8 fixtures)", description: "RGBW par cans with DMX controller. One set lights about 120 guests.", price: 1250, unit: "set", stock: 10, deposit: 3000, image: "stageLights", attributes: { kind: "par", coverage_guests: 120 } },
      { kind: "rental", title: "Moving head pair", description: "Two beam moving heads for dance floors.", price: 3200, unit: "pair", stock: 4, deposit: 8000, image: "greenLights", attributes: { kind: "moving_head" } },
      { kind: "rental", title: "Fairy light curtain", description: "3 m x 3 m warm white curtain.", price: 650, unit: "unit", stock: 20, deposit: 500, image: "toastDinner", attributes: { kind: "fairy" } },
      { kind: "rental", title: "Uplighter set (6)", description: "Battery uplighters for walls and pillars.", price: 1450, unit: "set", stock: 6, deposit: 2500, image: "neonLights", attributes: { kind: "uplight" } },
    ],
  },
  {
    name: "Glow Events Lighting", category: "lighting", city: "Pune", area: "Wakad", rating: 4.7, reviews: 96,
    reliability: 0.97, responseHours: 2, flex: 0.06, established: 2018, phone: "+91 91300 66582",
    description: "Design led lighting with programmed scenes for each part of your event.",
    image: "neonLights", tags: ["Lighting design", "Programmed scenes"],
    listings: [
      { kind: "rental", title: "Designer par light set (8 fixtures)", description: "Programmed scene changes for entry, speeches and dance.", price: 1550, unit: "set", stock: 6, deposit: 3500, image: "neonLights", attributes: { kind: "par", coverage_guests: 120 } },
      { kind: "rental", title: "Beam moving head pair", description: "Sharpy style beams with haze machine.", price: 3900, unit: "pair", stock: 2, deposit: 9000, image: "greenLights", attributes: { kind: "moving_head" } },
    ],
  },

  // ───────────── Pune rentals: AV, furniture, photography ─────────────
  {
    name: "FrameRight AV", category: "av", city: "Pune", area: "Erandwane", rating: 4.4, reviews: 133,
    reliability: 0.94, responseHours: 3, flex: 0.09, established: 2011, phone: "+91 98234 70156",
    description: "Projectors, screens, LED walls and cameras for rent.",
    image: "projector", tags: ["Projectors", "LED walls", "Cameras"],
    listings: [
      { kind: "rental", title: "Projector 5000 lumens", description: "Epson full HD projector with HDMI and clicker.", price: 2400, unit: "day", stock: 4, deposit: 10000, image: "projector", attributes: { kind: "projector" } },
      { kind: "rental", title: "10 ft projection screen", description: "Fast fold screen with front and rear projection.", price: 750, unit: "day", stock: 6, deposit: 2000, image: "projectorScreen", attributes: { kind: "screen" } },
      { kind: "rental", title: "LED video wall 8 x 12 ft", description: "P3.9 LED wall with processor and operator.", price: 14500, unit: "day", stock: 1, deposit: 25000, image: "panelStage", attributes: { kind: "led_wall" } },
      { kind: "rental", title: "DSLR camera kit", description: "Canon EOS 90D with 18 to 135 mm lens, tripod and two batteries.", price: 1600, unit: "day", stock: 5, deposit: 15000, image: "camera", attributes: { kind: "camera" } },
    ],
  },
  {
    name: "Comfort Seating Co.", category: "furniture", city: "Pune", area: "Nigdi", rating: 4.3, reviews: 245,
    reliability: 0.95, responseHours: 4, flex: 0.1, established: 2005, phone: "+91 98221 30894",
    description: "Banquet chairs, tables and lounge furniture with delivery and setup.",
    image: "conferenceHall", tags: ["Chairs", "Tables", "Lounge"],
    listings: [
      { kind: "rental", title: "Banquet chair with cover", description: "Cushioned banquet chair with ivory cover.", price: 28, unit: "unit", stock: 700, deposit: 0, image: "conferenceHall", attributes: { kind: "chair" } },
      { kind: "rental", title: "Round table (8 seater)", description: "5 ft round table with linen.", price: 180, unit: "unit", stock: 80, deposit: 0, image: "longTable", attributes: { kind: "table", seats: 8 } },
      { kind: "rental", title: "Lounge sofa set", description: "Three seater sofa, two armchairs and a coffee table.", price: 1400, unit: "set", stock: 10, deposit: 3000, image: "rooftop", attributes: { kind: "lounge" } },
    ],
  },
  {
    name: "ClickStory Studios", category: "photography", city: "Pune", area: "Kothrud", rating: 4.6, reviews: 289,
    reliability: 0.96, responseHours: 3, flex: 0.08, established: 2014, phone: "+91 97670 28841",
    description: "Candid event photography and highlight films, delivered in seven days.",
    image: "camera", tags: ["Candid", "Highlight films"],
    listings: [
      { kind: "service", title: "Event photography (5 hours)", description: "One photographer, 300 edited photos, online gallery.", price: 8500, unit: "event", image: "camera", attributes: { hours: 5, deliverables: ["300 edited photos", "Online gallery"] } },
      { kind: "service", title: "Photo and highlight video", description: "Photographer and videographer, 3 minute highlight film.", price: 15800, unit: "event", image: "bouquet", attributes: { hours: 5, deliverables: ["400 photos", "3 minute film"] } },
    ],
  },
  {
    name: "Candid Frames Pune", category: "photography", city: "Pune", area: "Pimple Saudagar", rating: 4.4, reviews: 117,
    reliability: 0.93, responseHours: 5, flex: 0.1, established: 2019, phone: "+91 88888 41207",
    description: "Young team of candid photographers for college and corporate events.",
    image: "friendsDinner", tags: ["Candid", "College events"],
    listings: [
      { kind: "service", title: "Candid photography (4 hours)", description: "One photographer, 200 edited photos within five days.", price: 6900, unit: "event", image: "friendsDinner", attributes: { hours: 4, deliverables: ["200 edited photos"] } },
    ],
  },

  // ───────────── Mumbai ─────────────
  {
    name: "Seaview Banquets", category: "venue", city: "Mumbai", area: "Andheri West", rating: 4.5, reviews: 402,
    reliability: 0.95, responseHours: 2, flex: 0.06, established: 2008, phone: "+91 98200 51736",
    description: "A sea facing banquet with 300 guest capacity and in house valet.",
    image: "whiteHall", tags: ["AC", "Sea view", "Valet"],
    listings: [{
      kind: "venue", title: "Seaview hall evening (5 hours)", description: "Banquet hall with stage and 300 chairs.",
      price: 26000, unit: "event", capacity: [100, 300], image: "whiteHall",
      attributes: { indoor: true, ac: true, seating_included: true, access_hours_before: 3, curfew: "23:00", parking: 60, amenities: ["Stage", "Valet"] },
    }],
  },
  {
    name: "Bombay Bhoj Caterers", category: "catering", city: "Mumbai", area: "Dadar", rating: 4.4, reviews: 520,
    reliability: 0.94, responseHours: 3, flex: 0.08, established: 1996, phone: "+91 98201 77420",
    description: "Gujarati, Maharashtrian and Punjabi menus for Mumbai events.",
    image: "thali", tags: ["Pure veg options", "Non veg"],
    listings: [
      { kind: "package", title: "Mumbai veg buffet", description: "Pav bhaji counter, paneer, dal, rice and jalebi.", price: 210, unit: "plate", minQty: 80, image: "thali", attributes: { diet: ["veg"], pure_veg: true, meal: "full_meal", cuisine: "Mumbai street", courses: 6, menu: ["Pav bhaji", "Paneer", "Dal", "Jalebi"] } },
      { kind: "package", title: "Mumbai non veg buffet", description: "Chicken curry, prawn koliwada and veg mains.", price: 290, unit: "plate", minQty: 80, image: "naanCurry", attributes: { diet: ["non_veg", "veg", "mixed"], pure_veg: false, meal: "full_meal", cuisine: "Multi cuisine", courses: 7, menu: ["Chicken curry", "Prawn koliwada"] } },
    ],
  },
  {
    name: "Marine Drive Decor", category: "decoration", city: "Mumbai", area: "Churchgate", rating: 4.5, reviews: 140,
    reliability: 0.95, responseHours: 3, flex: 0.08, established: 2012, phone: "+91 99300 22618",
    description: "Elegant theme decor for Mumbai events.",
    image: "tableDecor", tags: ["Themes", "Florals"],
    listings: [
      { kind: "package", title: "Elegant evening decor", description: "Stage backdrop, florals and entrance styling.", price: 7800, unit: "event", image: "tableDecor", attributes: { themes: ["elegant", "floral", "farewell", "gold"], suits: ["farewell", "birthday", "corporate", "reception"], setup_hours: 4, includes: ["Backdrop", "Florals", "Entrance"] } },
    ],
  },
  {
    name: "Mumbai Sound Co.", category: "sound", city: "Mumbai", area: "Goregaon", rating: 4.3, reviews: 210,
    reliability: 0.93, responseHours: 3, flex: 0.1, established: 2010, phone: "+91 98211 90452",
    description: "PA and lighting rentals across Mumbai.",
    image: "djConsole", tags: ["PA", "Lighting"],
    listings: [
      { kind: "rental", title: "Speaker pair with stands", description: "1200 W speaker pair. Covers about 250 guests.", price: 2100, unit: "pair", stock: 5, deposit: 5000, image: "concertLights", attributes: { kind: "speaker", coverage_guests: 250 } },
      { kind: "rental", title: "Wireless microphone", description: "Handheld wireless mic.", price: 350, unit: "unit", stock: 10, deposit: 1000, image: "speakerTalk", attributes: { kind: "mic" } },
      { kind: "rental", title: "Mixer 6 channel", description: "Compact mixer.", price: 600, unit: "unit", stock: 4, deposit: 3000, image: "mixer", attributes: { kind: "mixer" } },
      { kind: "rental", category: "lighting", title: "Par light set (8)", description: "LED par set with controller.", price: 1500, unit: "set", stock: 6, deposit: 3000, image: "stageLights", attributes: { kind: "par", coverage_guests: 120 } },
    ],
  },
  {
    name: "Reel Moments", category: "photography", city: "Mumbai", area: "Bandra", rating: 4.6, reviews: 175,
    reliability: 0.95, responseHours: 2, flex: 0.07, established: 2016, phone: "+91 98196 33071",
    description: "Photography and films for Mumbai celebrations.",
    image: "camera", tags: ["Candid", "Films"],
    listings: [{ kind: "service", title: "Event photography (5 hours)", description: "300 edited photos and online gallery.", price: 11000, unit: "event", image: "camera", attributes: { hours: 5, deliverables: ["300 photos"] } }],
  },

  // ───────────── Bengaluru ─────────────
  {
    name: "Garden City Convention", category: "venue", city: "Bengaluru", area: "Indiranagar", rating: 4.5, reviews: 330,
    reliability: 0.95, responseHours: 3, flex: 0.07, established: 2009, phone: "+91 98450 61289",
    description: "A convention hall with breakout rooms for corporate and social events.",
    image: "conferenceHall", tags: ["AC", "Breakout rooms", "Corporate"],
    listings: [{
      kind: "venue", title: "Main hall evening (5 hours)", description: "Hall with 400 chairs, stage and projector booth.",
      price: 21000, unit: "event", capacity: [100, 400], image: "conferenceHall",
      attributes: { indoor: true, ac: true, seating_included: true, access_hours_before: 4, curfew: "23:00", parking: 80, amenities: ["Stage", "Breakout rooms"] },
    }],
  },
  {
    name: "Udupi Grand Caterers", category: "catering", city: "Bengaluru", area: "Jayanagar", rating: 4.6, reviews: 610,
    reliability: 0.96, responseHours: 2, flex: 0.07, established: 1991, phone: "+91 98440 21573",
    description: "Traditional South Indian vegetarian catering served on banana leaf.",
    image: "idli", tags: ["Pure veg", "South Indian"],
    listings: [
      { kind: "package", title: "Banana leaf veg meal", description: "Sambar, rasam, palya, kosambari, rice and payasam.", price: 175, unit: "plate", minQty: 80, image: "idli", attributes: { diet: ["veg", "vegan"], pure_veg: true, meal: "full_meal", cuisine: "South Indian", courses: 7, menu: ["Sambar", "Rasam", "Palya", "Payasam"] } },
    ],
  },
  {
    name: "Namma Decor", category: "decoration", city: "Bengaluru", area: "Koramangala", rating: 4.4, reviews: 122,
    reliability: 0.94, responseHours: 4, flex: 0.09, established: 2015, phone: "+91 99000 47152",
    description: "Theme decor for parties and corporate events in Bengaluru.",
    image: "balloons", tags: ["Themes", "Balloons"],
    listings: [
      { kind: "package", title: "Party theme decor", description: "Backdrop, balloon garland and table styling.", price: 6900, unit: "event", image: "balloons", attributes: { themes: ["fun", "farewell", "balloons", "modern"], suits: ["farewell", "birthday", "college_fest", "corporate"], setup_hours: 3, includes: ["Backdrop", "Balloon garland"] } },
    ],
  },
  {
    name: "Silicon Sound & Light", category: "sound", city: "Bengaluru", area: "Whitefield", rating: 4.5, reviews: 164,
    reliability: 0.95, responseHours: 3, flex: 0.09, established: 2013, phone: "+91 97400 85206",
    description: "Sound and lighting packages for Bengaluru events.",
    image: "stageLights", tags: ["PA", "Lighting"],
    listings: [
      { kind: "rental", title: "Speaker pair", description: "Covers about 250 guests.", price: 1900, unit: "pair", stock: 5, deposit: 5000, image: "concertLights", attributes: { kind: "speaker", coverage_guests: 250 } },
      { kind: "rental", title: "Wireless microphone", description: "Handheld wireless mic.", price: 320, unit: "unit", stock: 12, deposit: 1000, image: "speakerTalk", attributes: { kind: "mic" } },
      { kind: "rental", title: "Mixer 8 channel", description: "Analogue mixer.", price: 600, unit: "unit", stock: 4, deposit: 3000, image: "mixer", attributes: { kind: "mixer" } },
      { kind: "rental", category: "lighting", title: "Par light set (8)", description: "LED par set.", price: 1350, unit: "set", stock: 8, deposit: 3000, image: "stageLights", attributes: { kind: "par", coverage_guests: 120 } },
      { kind: "rental", category: "av", title: "Projector with 10 ft screen", description: "Full HD projector, screen and clicker.", price: 2900, unit: "day", stock: 3, deposit: 10000, image: "projector", attributes: { kind: "projector" } },
    ],
  },
  {
    name: "Lens Bengaluru", category: "photography", city: "Bengaluru", area: "HSR Layout", rating: 4.5, reviews: 98,
    reliability: 0.94, responseHours: 4, flex: 0.08, established: 2017, phone: "+91 96860 30418",
    description: "Event photography for Bengaluru.",
    image: "camera", tags: ["Candid"],
    listings: [{ kind: "service", title: "Event photography (5 hours)", description: "250 edited photos.", price: 9200, unit: "event", image: "camera", attributes: { hours: 5, deliverables: ["250 photos"] } }],
  },
];

export const REVIEW_SNIPPETS: { author: string; body: string; rating: number; type: string }[] = [
  { author: "Sneha Kulkarni", body: "Everything was on time and the team handled a last minute headcount change without fuss.", rating: 5, type: "farewell" },
  { author: "Rohan Deshpande", body: "Good value for a student budget. Setup started thirty minutes late but finished before guests arrived.", rating: 4, type: "college_fest" },
  { author: "Aditi Joshi", body: "Polite staff and clear billing. We would book again for our next family function.", rating: 5, type: "birthday" },
  { author: "Kunal Mehta", body: "Quality was solid. Communication on the day could have been quicker.", rating: 4, type: "corporate" },
  { author: "Priyanka Patil", body: "Guests kept asking who did this. Worth every rupee.", rating: 5, type: "wedding" },
  { author: "Farhan Shaikh", body: "Fair pricing and they matched a competitor quote after a short conversation.", rating: 4, type: "farewell" },
  { author: "Meera Iyer", body: "Decent overall, though one item arrived slightly different from the photos.", rating: 3, type: "reception" },
];

export const DEMO_GUESTS = [
  "Aarav Kulkarni", "Ishita Deshmukh", "Vihaan Joshi", "Ananya Patil", "Reyansh Pawar", "Diya Shinde",
  "Kabir Gokhale", "Saanvi Bhosale", "Arjun Jadhav", "Myra Chavan", "Atharv Kale", "Kiara Naik",
  "Vivaan Rane", "Aadhya Sawant", "Shaurya More", "Anika Gaikwad", "Rudra Salunkhe", "Navya Thorat",
  "Ayaan Shaikh", "Pari Kamble", "Dhruv Mane", "Tara Apte", "Om Bapat", "Riya Phadke",
];
