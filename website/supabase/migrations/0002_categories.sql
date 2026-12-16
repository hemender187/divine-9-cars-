-- Body-type and car-part categories used by filters and the parts shop.
insert into public.categories (slug, name, kind, sort_order) values
  ('hatchback','Hatchback','body',1), ('sedan','Sedan','body',2), ('suv','SUV','body',3),
  ('muv','MUV','body',4), ('luxury','Luxury','body',5), ('ev','Electric (EV)','body',6),
  ('engine-parts','Engine Parts','part',1), ('exterior-accessories','Exterior Accessories','part',2),
  ('interior-accessories','Interior Accessories','part',3), ('tyres-wheels','Tyres and Wheels','part',4),
  ('batteries','Batteries','part',5), ('lighting','Lighting','part',6), ('brakes','Brakes','part',7),
  ('suspension','Suspension','part',8), ('infotainment','Infotainment','part',9), ('car-care','Car Care','part',10)
on conflict (slug) do nothing;
