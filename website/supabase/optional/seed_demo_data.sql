-- OPTIONAL demo inventory for local testing only. Do NOT run on the live site.
-- =====================================================================
-- Categories + DEMO inventory.
-- Every demo row has is_demo = true and is badged "Demo listing" / "Demo product"
-- in the UI. Remove them before launch with the statements at the bottom.
-- =====================================================================

-- (categories moved to migrations/0002_categories.sql)

insert into public.cars
  (make, model, variant, year, body_type, fuel, transmission, km, ownership, registration_city, registration_year,
   city, price, description, seller_name, status, is_featured, is_demo, approved_at, created_at)
values
  ('Hyundai','Creta','SX(O) 1.5 Diesel AT',2021,'suv','Diesel','Automatic',42000,1,'Bengaluru',2021,'Bengaluru',1425000,'Demo listing. Single owner, dealer-serviced, panoramic sunroof.','Demo seller','approved',true,true,now(),now() - interval '1 day'),
  ('Tata','Nexon EV','Max XZ+ Lux',2022,'ev','Electric','Automatic',18500,1,'Pune',2022,'Pune',1395000,'Demo listing. Long-range battery, home charger included.','Demo seller','approved',true,true,now(),now() - interval '2 days'),
  ('Maruti Suzuki','Swift','ZXI Plus',2019,'hatchback','Petrol','Manual',51000,2,'Delhi',2019,'Delhi',525000,'Demo listing. City-driven, new tyres.','Demo seller','approved',true,true,now(),now() - interval '3 days'),
  ('Toyota','Fortuner','2.8 4x2 AT',2020,'suv','Diesel','Automatic',64000,1,'Hyderabad',2020,'Hyderabad',3150000,'Demo listing. Full service history at authorised dealer.','Demo seller','approved',true,true,now(),now() - interval '4 days'),
  ('Kia','Seltos','HTX 1.5 IVT',2023,'suv','Petrol','Automatic',9800,1,'Chennai',2023,'Chennai',1640000,'Demo listing. Under manufacturer warranty.','Demo seller','approved',false,true,now(),now() - interval '5 hours'),
  ('Honda','City','VX CVT',2018,'sedan','Petrol','Automatic',72000,2,'Mumbai',2018,'Mumbai',785000,'Demo listing. Comfortable automatic sedan.','Demo seller','approved',false,true,now(),now() - interval '6 days'),
  ('Mahindra','XUV700','AX7 Diesel AT',2021,'suv','Diesel','Automatic',38000,1,'Jaipur',2021,'Jaipur',2150000,'Demo listing. ADAS, 7 seats.','Demo seller','approved',false,true,now(),now() - interval '7 days'),
  ('BMW','3 Series','330i M Sport',2020,'luxury','Petrol','Automatic',31000,1,'Gurugram',2020,'Gurugram',4250000,'Demo listing. BMW service package valid.','Demo seller','approved',true,true,now(),now() - interval '8 days'),
  ('Mercedes-Benz','GLE','300d 4MATIC',2019,'luxury','Diesel','Automatic',47000,1,'Mumbai',2019,'Mumbai',5850000,'Demo listing. Air suspension, Burmester audio.','Demo seller','approved',false,true,now(),now() - interval '9 days'),
  ('Toyota','Innova Crysta','2.4 VX 7-Seater',2020,'muv','Diesel','Manual',88000,1,'Kochi',2020,'Kochi',1690000,'Demo listing. Family-owned, well maintained.','Demo seller','approved',false,true,now(),now() - interval '10 days'),
  ('Maruti Suzuki','Ertiga','ZXI CNG',2022,'muv','CNG','Manual',26000,1,'Ahmedabad',2022,'Ahmedabad',995000,'Demo listing. Factory-fitted CNG.','Demo seller','approved',false,true,now(),now() - interval '11 days'),
  ('MG','ZS EV','Exclusive',2022,'ev','Electric','Automatic',21000,1,'Bengaluru',2022,'Bengaluru',1890000,'Demo listing. Battery warranty transferable.','Demo seller','approved',false,true,now(),now() - interval '2 hours'),
  ('Hyundai','i20','Asta (O) 1.2',2021,'hatchback','Petrol','Manual',33000,1,'Kolkata',2021,'Kolkata',745000,'Demo listing. Bose audio, sunroof.','Demo seller','approved',false,true,now(),now() - interval '12 days'),
  ('Skoda','Slavia','Style 1.5 TSI DSG',2023,'sedan','Petrol','Automatic',12000,1,'Pune',2023,'Pune',1595000,'Demo listing. Under warranty.','Demo seller','approved',false,true,now(),now() - interval '13 days'),
  ('Audi','Q5','45 TFSI Technology',2021,'luxury','Petrol','Automatic',29000,1,'Delhi',2021,'Delhi',5200000,'Demo listing. Quattro AWD.','Demo seller','approved',false,true,now(),now() - interval '14 days'),
  ('Tata','Tiago','XZ Plus',2020,'hatchback','Petrol','Manual',41000,1,'Lucknow',2020,'Lucknow',465000,'Demo listing. Economical first car.','Demo seller','approved',false,true,now(),now() - interval '15 days');

insert into public.car_parts (category_slug, name, brand, compatible_with, description, price, stock_status, is_demo) values
  ('engine-parts','Engine oil filter','[Brand]','Maruti Suzuki Swift, Dzire','Demo product — sample data until real inventory is added.',349,'in_stock',true),
  ('engine-parts','Spark plug set (4 pcs)','[Brand]','Most 4-cylinder petrol cars','Demo product — sample data until real inventory is added.',1199,'in_stock',true),
  ('exterior-accessories','Roof rails (pair)','[Brand]','Hyundai Creta 2020+','Demo product — sample data until real inventory is added.',4999,'on_request',true),
  ('interior-accessories','Custom-fit seat covers','[Brand]','Kia Seltos','Demo product — sample data until real inventory is added.',6499,'in_stock',true),
  ('tyres-wheels','Tyre 195/55 R16','[Brand]','Honda City, Hyundai Verna','Demo product — sample data until real inventory is added.',5800,'low_stock',true),
  ('batteries','Car battery 35Ah','[Brand]','Hatchbacks and compact sedans','Demo product — sample data until real inventory is added.',4650,'in_stock',true),
  ('lighting','LED headlamp bulbs H4 (pair)','[Brand]','Universal H4 fitment','Demo product — sample data until real inventory is added.',1899,'in_stock',true),
  ('brakes','Front brake pads','[Brand]','Toyota Innova Crysta','Demo product — sample data until real inventory is added.',2399,'in_stock',true),
  ('suspension','Front shock absorber','[Brand]','Mahindra Scorpio','Demo product — sample data until real inventory is added.',3899,'on_request',true),
  ('infotainment','9-inch touchscreen head unit','[Brand]','Universal double-DIN','Demo product — sample data until real inventory is added.',11999,'in_stock',true),
  ('car-care','Ceramic coating kit','[Brand]','All cars','Demo product — sample data until real inventory is added.',2499,'in_stock',true),
  ('car-care','Microfibre wash kit','[Brand]','All cars','Demo product — sample data until real inventory is added.',899,'in_stock',true);

-- ---------------------------------------------------------------------
-- Before launch, remove all demo data:
--   delete from public.cars where is_demo;
--   delete from public.car_parts where is_demo;
-- Make yourself admin (after signing up on the site):
--   update public.profiles set role = 'admin' where email = 'you@example.com';
-- ---------------------------------------------------------------------
