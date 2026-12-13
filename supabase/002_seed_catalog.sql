-- ============================================================
-- تِك زون — كتالوج البداية (نفس المنتجات والأقسام اللي في data.js)
-- شغّله بعد 001_init.sql. قابل للتشغيل أكتر من مرة.
-- ============================================================

insert into public.categories (id, name, sort_order) values
  ('audio', 'سماعات', 0),
  ('wear', 'ساعات ذكية', 1),
  ('gaming', 'جيمنج', 2),
  ('power', 'شواحن وباور بانك', 3),
  ('pc', 'كمبيوتر وملحقات', 4),
  ('home', 'المنزل الذكي', 5)
on conflict (id) do update set name = excluded.name, sort_order = excluded.sort_order;

insert into public.products (id, name, category_id, price, old_price, stock, rating, sold, icon, colors, description, features, image_url, is_active, sort_order) values
  ('p1', 'سماعة JBL Tune 520BT بلوتوث', 'audio', 1299, 1650, 24, 4.6, 312, 'headphones', array['#7c3aed','#4f46e5']::text[], 'سماعة لاسلكية فوق الأذن بصوت JBL Pure Bass وبطارية تدوم ٥٧ ساعة، خفيفة ومريحة للاستخدام اليومي.', array['بطارية ٥٧ ساعة','بلوتوث 5.3','ميكروفون مدمج للمكالمات']::text[], null, true, 0),
  ('p2', 'سماعة Sony WH-CH720N عازلة للضوضاء', 'audio', 4850, 5600, 8, 4.8, 96, 'headphones', array['#0f172a','#334155']::text[], 'عزل ضوضاء نشط من سوني بوزن ١٩٢ جرام فقط، مع بطارية ٣٥ ساعة ووضع Ambient للسمع المحيط.', array['عزل ضوضاء نشط','بطارية ٣٥ ساعة','وزن خفيف ١٩٢ جم']::text[], null, true, 1),
  ('p3', 'سماعة أذن Anker Soundcore Life P2', 'audio', 950, 1200, 40, 4.4, 540, 'earbuds', array['#0891b2','#0e7490']::text[], 'إيربودز بعلبة شحن تعطي ٤٠ ساعة استخدام، ومقاومة للماء IPX7 مناسبة للرياضة.', array['٤٠ ساعة مع العلبة','مقاومة للماء IPX7','٤ ميكروفونات للمكالمات']::text[], null, true, 2),
  ('p4', 'ساعة Apple Watch SE 2 - 44mm', 'wear', 12900, 14500, 5, 4.9, 74, 'watch', array['#1e293b','#475569']::text[], 'ساعة آبل الجديدة بشاشة Retina، تتبع التمرين والنوم ومكالمات بلوتوث، متوافقة مع آيفون فقط.', array['شاشة Retina 44mm','تتبع التمرين والنوم','مقاومة للماء 50m']::text[], null, true, 3),
  ('p5', 'ساعة Xiaomi Smart Band 8', 'wear', 1450, 1700, 33, 4.5, 620, 'watch', array['#0d9488','#0f766e']::text[], 'ساعة رياضية خفيفة بشاشة AMOLED وبطارية ١٦ يوم، مع أكثر من ١٥٠ وضع تمرين.', array['بطارية ١٦ يوم','شاشة AMOLED','+١٥٠ وضع تمرين']::text[], null, true, 4),
  ('p6', 'كيبورد ميكانيكي Redragon K552', 'gaming', 1850, 2200, 12, 4.7, 210, 'keyboard', array['#be123c','#7f1d1d']::text[], 'كيبورد ميكانيكي بإضاءة RGB وسويتشات حمراء سريعة، هيكل معدني مقاوم للاستخدام الطويل.', array['سويتشات حمراء','إضاءة RGB','هيكل معدني']::text[], null, true, 5),
  ('p7', 'ماوس لوجيتك G102 Lightsync', 'gaming', 890, 1050, 27, 4.6, 430, 'mouse', array['#4338ca','#3730a3']::text[], 'ماوس جيمنج بحساس ٨٠٠٠ DPI وإضاءة RGB، خفيف ودقيق في الألعاب التنافسية.', array['حساس 8000 DPI','٦ أزرار قابلة للبرمجة','إضاءة RGB']::text[], null, true, 6),
  ('p8', 'سماعة جيمنج HyperX Cloud II', 'gaming', 3400, 3900, 6, 4.8, 128, 'headphones', array['#b91c1c','#111827']::text[], 'سماعة جيمنج بصوت 7.1 محيطي ووسادات جلدية مريحة، ميكروفون قابل للفصل.', array['صوت 7.1 محيطي','ميكروفون قابل للفصل','وسادات ميموري فوم']::text[], null, true, 7),
  ('p9', 'باور بانك Anker 20000mAh 22.5W', 'power', 1650, 1950, 18, 4.7, 380, 'powerbank', array['#0f766e','#115e59']::text[], 'بطارية متنقلة ٢٠٠٠٠ مللي أمبير بشحن سريع ٢٢.٥ وات، تشحن الموبايل حوالي ٤ مرات.', array['٢٠٠٠٠ مللي أمبير','شحن سريع 22.5W','منفذين USB + Type-C']::text[], null, true, 8),
  ('p10', 'شاحن سريع GaN 65W ثلاث منافذ', 'power', 1100, 1350, 22, 4.5, 265, 'charger', array['#1d4ed8','#1e40af']::text[], 'شاحن صغير بتقنية GaN يشحن اللابتوب والموبايل في نفس الوقت، مناسب للسفر.', array['قدرة 65W','٣ منافذ','حجم صغير للسفر']::text[], null, true, 9),
  ('p11', 'USB-C Hub 7 في 1', 'pc', 1250, 1500, 15, 4.4, 190, 'hub', array['#475569','#1e293b']::text[], 'هَب بمنافذ HDMI 4K وUSB 3.0 وقارئ كروت SD، يحوّل اللابتوب لمحطة عمل كاملة.', array['HDMI 4K','٣ منافذ USB 3.0','قارئ كروت SD/TF']::text[], null, true, 10),
  ('p12', 'ستاند لابتوب ألومنيوم قابل للتعديل', 'pc', 750, 950, 30, 4.3, 145, 'stand', array['#94a3b8','#64748b']::text[], 'ستاند ألومنيوم بارتفاع قابل للتعديل، بيخفف ضغط الرقبة ويساعد في تهوية اللابتوب.', array['ألومنيوم متين','ارتفاع قابل للتعديل','قابل للطي']::text[], null, true, 11),
  ('p13', 'SSD خارجي Samsung T7 1TB', 'pc', 4200, 4900, 7, 4.8, 88, 'ssd', array['#0e7490','#155e75']::text[], 'هارد خارجي بسرعة نقل تصل لـ١٠٥٠ ميجا/ثانية، محمي من الصدمات وبصمة صغيرة الحجم.', array['سرعة 1050 MB/s','سعة 1TB','حماية بكلمة سر']::text[], null, true, 12),
  ('p14', 'ويب كام Logitech C920 HD Pro', 'pc', 2900, 3300, 4, 4.6, 64, 'webcam', array['#334155','#0f172a']::text[], 'كاميرا 1080p بميكروفونين ستيريو، مثالية للاجتماعات والمحاضرات أونلاين.', array['تصوير 1080p','ميكروفون ستيريو','تركيب على الشاشة']::text[], null, true, 13),
  ('p15', 'رينج لايت 10 بوصة مع ستاند', 'home', 650, 800, 25, 4.2, 210, 'ringlight', array['#c026d3','#86198f']::text[], 'إضاءة دائرية بثلاث درجات لون و١٠ مستويات سطوع، مع حامل موبايل وستاند تلسكوبي.', array['٣ درجات لون','١٠ مستويات سطوع','حامل موبايل']::text[], null, true, 14),
  ('p16', 'لمبة ذكية Tuya واي فاي RGB', 'home', 320, 420, 60, 4.1, 470, 'bulb', array['#f59e0b','#b45309']::text[], 'لمبة بتتحكم فيها من الموبايل أو بالصوت، ١٦ مليون لون وجدولة تشغيل تلقائي.', array['١٦ مليون لون','تحكم بالصوت','جدولة تلقائية']::text[], null, true, 15)
on conflict (id) do update set name = excluded.name, category_id = excluded.category_id, price = excluded.price, old_price = excluded.old_price, stock = excluded.stock, rating = excluded.rating, sold = excluded.sold, icon = excluded.icon, colors = excluded.colors, description = excluded.description, features = excluded.features, sort_order = excluded.sort_order;

update public.store_settings set
  store_name = 'تِك زون',
  tagline = 'إلكترونيات أصلية بضمان سنة',
  phone = '0100 000 0000',
  email = 'hello@techzone.example',
  address = 'العنوان التجريبي — الإسكندرية',
  hours = 'كل يوم من ١٠ ص إلى ١٠ م',
  currency = 'ج.م',
  shipping_fee = 60,
  free_shipping_threshold = 1500
where id = 1;
