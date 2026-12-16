export const BRAND = {
  name: 'THE DIVINE 9 CARS',
  tagline: 'Find Your Drive. Make Your Move.',
  phone: (import.meta.env.VITE_BUSINESS_PHONE as string) || '[Business phone]',
  email: (import.meta.env.VITE_BUSINESS_EMAIL as string) || '[Business email]',
  address: (import.meta.env.VITE_BUSINESS_ADDRESS as string) || '[Business address]',
};

export const CITIES = [
  'Ahmedabad', 'Bengaluru', 'Bhopal', 'Bhubaneswar', 'Chandigarh', 'Chennai', 'Coimbatore', 'Dehradun', 'Delhi',
  'Faridabad', 'Ghaziabad', 'Goa', 'Gurugram', 'Guwahati', 'Hyderabad', 'Indore', 'Jaipur', 'Kanpur', 'Kochi',
  'Kolkata', 'Lucknow', 'Ludhiana', 'Mangaluru', 'Mumbai', 'Mysuru', 'Nagpur', 'Nashik', 'Navi Mumbai', 'Noida',
  'Patna', 'Pune', 'Raipur', 'Ranchi', 'Surat', 'Thane', 'Thiruvananthapuram', 'Vadodara', 'Varanasi',
  'Visakhapatnam', 'Vijayawada',
] as const;

export const BODY_TYPES = [
  { slug: 'hatchback', name: 'Hatchback', hint: 'City-friendly and efficient' },
  { slug: 'sedan', name: 'Sedan', hint: 'Comfort and boot space' },
  { slug: 'suv', name: 'SUV', hint: 'High seating, all roads' },
  { slug: 'muv', name: 'MUV', hint: 'Seven seats for family' },
  { slug: 'luxury', name: 'Luxury', hint: 'Premium marques' },
  { slug: 'ev', name: 'Electric (EV)', hint: 'Zero tailpipe emissions' },
] as const;
export type BodyType = (typeof BODY_TYPES)[number]['slug'];

export const BUDGETS = [
  { slug: 'under-10-lakh', label: 'Under ₹10 Lakh', min: 0, max: 1_000_000 },
  { slug: '10-20-lakh', label: '₹10 Lakh–₹20 Lakh', min: 1_000_000, max: 2_000_000 },
  { slug: '20-50-lakh', label: '₹20 Lakh–₹50 Lakh', min: 2_000_000, max: 5_000_000 },
  { slug: 'above-50-lakh', label: 'Above ₹50 Lakh', min: 5_000_000, max: null },
] as const;

export const FUELS = ['Petrol', 'Diesel', 'CNG', 'LPG', 'Electric', 'Hybrid'] as const;
export const TRANSMISSIONS = ['Manual', 'Automatic'] as const;
export const OWNERSHIP = [
  { value: 1, label: '1st owner' }, { value: 2, label: '2nd owner' }, { value: 3, label: '3rd owner' },
  { value: 4, label: '4th owner' }, { value: 5, label: '5th owner or more' },
] as const;

/** Brand directory with common Indian-market models (used for filters and the sell form). */
export const MAKES: Record<string, string[]> = {
  'Maruti Suzuki': ['Alto', 'Alto K10', 'Baleno', 'Brezza', 'Celerio', 'Ciaz', 'Dzire', 'Eeco', 'Ertiga', 'Fronx', 'Grand Vitara', 'Ignis', 'Invicto', 'Jimny', 'S-Presso', 'Swift', 'Wagon R', 'XL6'],
  Hyundai: ['Alcazar', 'Aura', 'Creta', 'Exter', 'Grand i10 Nios', 'i10', 'i20', 'Ioniq 5', 'Kona Electric', 'Santro', 'Tucson', 'Venue', 'Verna'],
  Tata: ['Altroz', 'Curvv', 'Harrier', 'Hexa', 'Nexon', 'Nexon EV', 'Punch', 'Punch EV', 'Safari', 'Tiago', 'Tiago EV', 'Tigor', 'Tigor EV'],
  Mahindra: ['Bolero', 'Bolero Neo', 'KUV100', 'Marazzo', 'Scorpio', 'Scorpio-N', 'Thar', 'Thar Roxx', 'XUV 3XO', 'XUV300', 'XUV400', 'XUV500', 'XUV700'],
  Toyota: ['Camry', 'Corolla Altis', 'Etios', 'Fortuner', 'Glanza', 'Hilux', 'Innova', 'Innova Crysta', 'Innova Hycross', 'Land Cruiser', 'Rumion', 'Urban Cruiser Hyryder', 'Vellfire'],
  Honda: ['Amaze', 'BR-V', 'City', 'City Hybrid', 'Civic', 'Elevate', 'Jazz', 'WR-V'],
  Kia: ['Carens', 'Carnival', 'EV6', 'Seltos', 'Sonet', 'Syros'],
  MG: ['Astor', 'Comet EV', 'Gloster', 'Hector', 'Hector Plus', 'Windsor EV', 'ZS EV'],
  Volkswagen: ['Ameo', 'Polo', 'Taigun', 'Tiguan', 'Vento', 'Virtus'],
  Skoda: ['Kodiaq', 'Kushaq', 'Kylaq', 'Octavia', 'Rapid', 'Slavia', 'Superb'],
  Renault: ['Duster', 'Kiger', 'Kwid', 'Triber'],
  Nissan: ['Kicks', 'Magnite', 'Micra', 'Sunny', 'X-Trail'],
  Jeep: ['Compass', 'Grand Cherokee', 'Meridian', 'Wrangler'],
  Citroen: ['Aircross', 'Basalt', 'C3', 'C5 Aircross', 'eC3'],
  Ford: ['EcoSport', 'Endeavour', 'Figo', 'Freestyle', 'Aspire'],
  Chevrolet: ['Beat', 'Cruze', 'Enjoy', 'Sail', 'Spark', 'Trailblazer'],
  Fiat: ['Linea', 'Punto', 'Avventura'],
  BMW: ['1 Series', '2 Series Gran Coupe', '3 Series', '5 Series', '7 Series', 'i4', 'iX', 'X1', 'X3', 'X5', 'X7'],
  'Mercedes-Benz': ['A-Class Limousine', 'C-Class', 'E-Class', 'EQS', 'GLA', 'GLC', 'GLE', 'GLS', 'S-Class'],
  Audi: ['A4', 'A6', 'A8 L', 'e-tron', 'Q3', 'Q5', 'Q7', 'Q8'],
  Volvo: ['C40 Recharge', 'S60', 'S90', 'XC40', 'XC60', 'XC90'],
  Jaguar: ['F-Pace', 'F-Type', 'I-Pace', 'XE', 'XF'],
  'Land Rover': ['Defender', 'Discovery', 'Discovery Sport', 'Range Rover', 'Range Rover Evoque', 'Range Rover Sport', 'Range Rover Velar'],
  Lexus: ['ES', 'LM', 'LX', 'NX', 'RX'],
  Porsche: ['911', 'Cayenne', 'Macan', 'Panamera', 'Taycan'],
  Mini: ['Cooper', 'Cooper SE', 'Countryman'],
  BYD: ['Atto 3', 'e6', 'Seal', 'Sealion 7'],
  Tesla: ['Model 3', 'Model Y'],
  Isuzu: ['D-Max V-Cross', 'MU-X'],
  'Force Motors': ['Gurkha', 'Trax Cruiser'],
  'Ashok Leyland': ['Dost', 'Stile'],
  Lamborghini: ['Huracan', 'Urus'],
  Maserati: ['Ghibli', 'Levante'],
  Datsun: ['GO', 'GO+', 'redi-GO'],
  'Mitsubishi': ['Outlander', 'Pajero Sport'],
  'Premier': ['Rio'],
};
export const MAKE_NAMES = Object.keys(MAKES);
export const POPULAR_MAKES = ['Maruti Suzuki', 'Hyundai', 'Tata', 'Mahindra', 'Toyota', 'Honda', 'Kia', 'MG', 'BMW', 'Mercedes-Benz'];

/** Photo angles. `group` + `required` drive the guided photo step on the Sell page. */
export const PHOTO_VIEWS = [
  { value: 'front', label: 'Front', group: 'exterior', required: true, tip: 'Stand straight in front, whole car in frame' },
  { value: 'front_right', label: 'Front right side', group: 'exterior', required: true, tip: 'From the front-right corner, at 45°' },
  { value: 'front_left', label: 'Front left side', group: 'exterior', required: true, tip: 'From the front-left corner, at 45°' },
  { value: 'left', label: 'Left side', group: 'exterior', required: true, tip: 'Full left side, from wheel to wheel' },
  { value: 'rear_left', label: 'Rear left side', group: 'exterior', required: true, tip: 'From the rear-left corner, at 45°' },
  { value: 'rear', label: 'Rear side', group: 'exterior', required: true, tip: 'Stand straight behind, number plate visible' },
  { value: 'rear_right', label: 'Rear right side', group: 'exterior', required: true, tip: 'From the rear-right corner, at 45°' },
  { value: 'right', label: 'Right side', group: 'exterior', required: true, tip: 'Full right side, from wheel to wheel' },
  { value: 'roof', label: 'Roof', group: 'exterior', required: true, tip: 'From a height, showing the whole roof' },
  { value: 'dicky_door', label: 'Dicky door', group: 'exterior', required: true, tip: 'Boot lid closed, close-up' },
  { value: 'boot_open', label: 'Rear boot opened', group: 'exterior', required: true, tip: 'Boot open, from behind the car' },
  { value: 'boot_floor', label: 'Boot floor', group: 'exterior', required: true, tip: 'Boot floor with the mat lifted' },
  { value: 'spare_tyre', label: 'Spare tyre', group: 'exterior', required: true, tip: 'Spare wheel in its well' },
  { value: 'bonnet', label: 'Bonnet / hood', group: 'exterior', required: true, tip: 'Bonnet closed, from the front' },
  { value: 'bonnet_open', label: 'Bonnet open', group: 'exterior', required: true, tip: 'Bonnet raised, from the front' },
  { value: 'engine', label: 'Engine', group: 'exterior', required: true, tip: 'Engine bay close-up' },
  { value: 'tyre_rf', label: 'RHS front tyre', group: 'exterior', required: true, tip: 'Right front tyre, tread visible' },
  { value: 'tyre_rr', label: 'RHS rear tyre', group: 'exterior', required: true, tip: 'Right rear tyre, tread visible' },
  { value: 'tyre_lr', label: 'LHS rear tyre', group: 'exterior', required: true, tip: 'Left rear tyre, tread visible' },
  { value: 'tyre_lf', label: 'LHS front tyre', group: 'exterior', required: true, tip: 'Left front tyre, tread visible' },
  { value: 'steering', label: 'Steering', group: 'interior', required: true, tip: 'Steering wheel from the driver door' },
  { value: 'odometer', label: 'Odometer', group: 'interior', required: true, tip: 'Engine on, kilometres readable' },
  { value: 'pedals', label: 'Brake pedals', group: 'interior', required: true, tip: 'Pedals from the driver door, low angle' },
  { value: 'driver_seat', label: 'Driver seat', group: 'interior', required: true, tip: 'Driver seat from the open door' },
  { value: 'dashboard', label: 'Dashboard', group: 'interior', required: true, tip: 'Whole dashboard from the rear seat' },
  { value: 'rear_seat', label: 'Rear seat', group: 'interior', required: true, tip: 'Rear seats from an open rear door' },
  { value: 'sunroof', label: 'Sunroof', group: 'interior', required: false, tip: 'Only if your car has one' },
  { value: 'door_trims', label: 'Door trims', group: 'interior', required: true, tip: 'Inside of a door panel' },
  { value: 'damage', label: 'Damage / dent', group: 'other', required: false, tip: 'Close-up of any dent, scratch or damage' },
  { value: 'interior', label: 'Interior', group: 'other', required: false, tip: '' },
  { value: 'other', label: 'Other', group: 'other', required: false, tip: '' },
] as const;
export type PhotoView = (typeof PHOTO_VIEWS)[number]['value'];

export const PHOTO_RULES = {
  maxFiles: 40,
  maxBytes: 8 * 1024 * 1024,
  types: ['image/jpeg', 'image/png', 'image/webp'],
};

export const PART_CATEGORIES = [
  { slug: 'engine-parts', name: 'Engine Parts' },
  { slug: 'exterior-accessories', name: 'Exterior Accessories' },
  { slug: 'interior-accessories', name: 'Interior Accessories' },
  { slug: 'tyres-wheels', name: 'Tyres and Wheels' },
  { slug: 'batteries', name: 'Batteries' },
  { slug: 'lighting', name: 'Lighting' },
  { slug: 'brakes', name: 'Brakes' },
  { slug: 'suspension', name: 'Suspension' },
  { slug: 'infotainment', name: 'Infotainment' },
  { slug: 'car-care', name: 'Car Care' },
] as const;

export const SORTS = [
  { value: 'recent', label: 'Recently added' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'newest', label: 'Newest model year' },
] as const;
export type SortKey = (typeof SORTS)[number]['value'];
