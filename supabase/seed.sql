-- ምድቦች + የክፍያ አካውንቶች (schema.sql ከሮጠ በኋላ Run ያድርጉ)
insert into public.categories(id,name_am,name_en,icon,sort) values
('electronics','ኤሌክትሮኒክስ','Electronics','🎧',1),
('phones','ስልኮች እና ታብሌቶች','Phones & Tablets','📱',2),
('computers','ኮምፒውተሮች','Computers','💻',3),
('fashion','ጫማ እና ልብስ','Fashion & Shoes','👟',4),
('jewelry','ጌጣጌጥ እና ሰዓት','Jewelry & Watches','💍',5),
('beauty','ኮስሞቲክስ እና ውበት','Beauty','💄',6),
('furniture','የቤት ዕቃዎች','Home & Furniture','🛋️',7),
('vehicles','ተሽከርካሪዎች','Vehicles','🚗',8),
('property','ቤት እና መሬት','Property','🏠',9),
('sports','ስፖርት እና ጂም','Sports & Gym','🏋️',10),
('kids','የልጆች ዕቃዎች','Kids & Baby','🧸',11),
('books','መጽሐፍት እና ትምህርት','Books & Education','📚',12)
on conflict (id) do nothing;

-- እነዚህን በራስዎ እውነተኛ አካውንት ይተኩ (ወይም በአድሚን ዳሽቦርድ > የክፍያ አካውንቶች ያስተካክሉ)
insert into public.pay_accounts(kind,label,number,holder,sort) values
 ('telebirr','Telebirr','+251 9XX XXX XXX','የ HBMR ስም',1),
 ('bank','Commercial Bank of Ethiopia (CBE)','1000 0000 0000 0','የ HBMR ስም',2);

-- አድሚን ለመፍጠር: Authentication > Users ውስጥ ተጠቃሚ ከፈጠሩ በኋላ ኢሜይሉን በመተካት Run ያድርጉ
-- insert into public.admins(user_id) select id from auth.users where email = 'admin@example.com';
