import type { Car, CarPart } from './types';

/**
 * Read-only demo inventory used ONLY when Supabase is not configured, so the site can be
 * previewed. It matches supabase/migrations/0002_seed_demo.sql. Every item is is_demo = true
 * and is badged in the UI. Nothing here can be bought, enquired about or edited.
 */
type Row = [string, string, string, number, Car['body_type'], string, string, number, number, string, number, boolean, number];

const rows: Row[] = [
  ['Hyundai', 'Creta', 'SX(O) 1.5 Diesel AT', 2021, 'suv', 'Diesel', 'Automatic', 42000, 1, 'Bengaluru', 1425000, true, 24],
  ['Tata', 'Nexon EV', 'Max XZ+ Lux', 2022, 'ev', 'Electric', 'Automatic', 18500, 1, 'Pune', 1395000, true, 48],
  ['Maruti Suzuki', 'Swift', 'ZXI Plus', 2019, 'hatchback', 'Petrol', 'Manual', 51000, 2, 'Delhi', 525000, true, 72],
  ['Toyota', 'Fortuner', '2.8 4x2 AT', 2020, 'suv', 'Diesel', 'Automatic', 64000, 1, 'Hyderabad', 3150000, true, 96],
  ['Kia', 'Seltos', 'HTX 1.5 IVT', 2023, 'suv', 'Petrol', 'Automatic', 9800, 1, 'Chennai', 1640000, false, 5],
  ['Honda', 'City', 'VX CVT', 2018, 'sedan', 'Petrol', 'Automatic', 72000, 2, 'Mumbai', 785000, false, 144],
  ['Mahindra', 'XUV700', 'AX7 Diesel AT', 2021, 'suv', 'Diesel', 'Automatic', 38000, 1, 'Jaipur', 2150000, false, 168],
  ['BMW', '3 Series', '330i M Sport', 2020, 'luxury', 'Petrol', 'Automatic', 31000, 1, 'Gurugram', 4250000, true, 192],
  ['Mercedes-Benz', 'GLE', '300d 4MATIC', 2019, 'luxury', 'Diesel', 'Automatic', 47000, 1, 'Mumbai', 5850000, false, 216],
  ['Toyota', 'Innova Crysta', '2.4 VX 7-Seater', 2020, 'muv', 'Diesel', 'Manual', 88000, 1, 'Kochi', 1690000, false, 240],
  ['Maruti Suzuki', 'Ertiga', 'ZXI CNG', 2022, 'muv', 'CNG', 'Manual', 26000, 1, 'Ahmedabad', 995000, false, 264],
  ['MG', 'ZS EV', 'Exclusive', 2022, 'ev', 'Electric', 'Automatic', 21000, 1, 'Bengaluru', 1890000, false, 2],
  ['Hyundai', 'i20', 'Asta (O) 1.2', 2021, 'hatchback', 'Petrol', 'Manual', 33000, 1, 'Kolkata', 745000, false, 288],
  ['Skoda', 'Slavia', 'Style 1.5 TSI DSG', 2023, 'sedan', 'Petrol', 'Automatic', 12000, 1, 'Pune', 1595000, false, 312],
  ['Audi', 'Q5', '45 TFSI Technology', 2021, 'luxury', 'Petrol', 'Automatic', 29000, 1, 'Delhi', 5200000, false, 336],
  ['Tata', 'Tiago', 'XZ Plus', 2020, 'hatchback', 'Petrol', 'Manual', 41000, 1, 'Lucknow', 465000, false, 360],
];

export const DEMO_CARS: Car[] = rows.map((r, i) => {
  const created = new Date(Date.now() - r[12] * 3600_000).toISOString();
  return {
    id: `demo-${i + 1}`, seller_id: null, make: r[0], model: r[1], variant: r[2], year: r[3], body_type: r[4],
    fuel: r[5], transmission: r[6], km: r[7], ownership: r[8], registration_city: r[9], registration_year: r[3],
    city: r[9], price: r[10], description: 'Demo listing for preview purposes. Real listings appear here after an administrator approves them.',
    seller_name: 'Demo seller', status: 'approved', rejection_reason: null, is_featured: r[11], is_demo: true, views: 0,
    created_at: created, updated_at: created, car_images: [],
  };
});

const parts: [string, string, string, number, CarPart['stock_status']][] = [
  ['engine-parts', 'Engine oil filter', 'Maruti Suzuki Swift, Dzire', 349, 'in_stock'],
  ['engine-parts', 'Spark plug set (4 pcs)', 'Most 4-cylinder petrol cars', 1199, 'in_stock'],
  ['exterior-accessories', 'Roof rails (pair)', 'Hyundai Creta 2020+', 4999, 'on_request'],
  ['interior-accessories', 'Custom-fit seat covers', 'Kia Seltos', 6499, 'in_stock'],
  ['tyres-wheels', 'Tyre 195/55 R16', 'Honda City, Hyundai Verna', 5800, 'low_stock'],
  ['batteries', 'Car battery 35Ah', 'Hatchbacks and compact sedans', 4650, 'in_stock'],
  ['lighting', 'LED headlamp bulbs H4 (pair)', 'Universal H4 fitment', 1899, 'in_stock'],
  ['brakes', 'Front brake pads', 'Toyota Innova Crysta', 2399, 'in_stock'],
  ['suspension', 'Front shock absorber', 'Mahindra Scorpio', 3899, 'on_request'],
  ['infotainment', '9-inch touchscreen head unit', 'Universal double-DIN', 11999, 'in_stock'],
  ['car-care', 'Ceramic coating kit', 'All cars', 2499, 'in_stock'],
  ['car-care', 'Microfibre wash kit', 'All cars', 899, 'in_stock'],
];

export const DEMO_PARTS: CarPart[] = parts.map((p, i) => ({
  id: `demo-part-${i + 1}`, category_slug: p[0], name: p[1], brand: '[Brand]', compatible_with: p[2],
  description: 'Demo product — sample data until real inventory is added.', price: p[3], stock_status: p[4],
  image_url: null, is_demo: true, is_active: true, created_at: new Date().toISOString(),
}));
