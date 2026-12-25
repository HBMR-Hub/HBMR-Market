HBMR ማርኬት — የአጠቃቀም መመሪያ
==============================

1. ዴሞውን መሞከር (ምንም ማዘጋጀት አያስፈልግም)
   - index.html ን በ VS Code "Live Server" ይክፈቱ (ወይም አቃፊውን በ Vercel ይጫኑ)።
   - config.js ውስጥ SUPABASE_URL ባዶ ከሆነ "ዴሞ ሁነታ" ነው፤ ዳታው በአሳሹ ውስጥ ብቻ ይቀመጣል።
   - አድሚን: admin@hbmr.market / admin123     ሻጭ: s1@demo.hbmr / demo123 (ወይም አዲስ ይመዝገቡ)
   - ዳታውን ለማጽዳት: አሳሹ ውስጥ Site data ይሰርዙ።

2. እውነተኛ ሁነታ (Supabase + Vercel)
   a) supabase.com ላይ አዲስ project ይፍጠሩ።
   b) SQL Editor → supabase/schema.sql ሙሉውን ያስኪዱ፣ ከዚያ supabase/seed.sql።
   c) Authentication → Providers → Email → "Confirm email" ያጥፉ (ሻጭ ወዲያው እንዲገባ)።
   d) Authentication → Users → አድሚን ተጠቃሚ ይፍጠሩ፤ ከዚያ seed.sql ውስጥ ያለውን የተቀነጨበ SQL
      (insert into admins ...) በአድሚኑ ኢሜይል ያስኪዱ።
   e) Settings → API → Project URL እና anon key ን config.js ውስጥ ይለጥፉ፤ SHOW_DEMO_HINTS: false ያድርጉ።
   f) አቃፊውን GitHub ላይ ጭነው በ vercel.com ያስገቡ (Framework: Other, Build ባዶ)።
   - ማስታወሻ: ይህ የ Supabase ክፍል በእውነተኛ project ላይ ገና አልተሞከረም — ስህተት ካለ ንገሩኝ።

3. የክፍያ ፍሰት
   ሻጭ ይመዝገባል → እቃ ይጨምራል → 50 ብር ይከፍላል (አድሚን ባስገባው ቴሌብር/ባንክ አካውንት) → ደረሰኝ ይሰቅላል →
   አድሚን "ክፍያ ግምገማ" ውስጥ ይቀበላል (እቃው ይታተማል) ወይም ምክንያት ጽፎ ውድቅ ያደርጋል (ሻጩ እንደገና ይልካል)።
   የክፍያ መጠን: አድሚን → ቅንብር።

4. Google AdSense
   - ፈቃዱ የሚሰጠው በ Google ብቻ ነው። ድረ ገጹ በራስዎ ዶሜይን (ለምሳሌ hbmr.market) ላይ መሆን አለበት።
   - adsense.google.com ላይ ያመልክቱ፤ About፣ Contact እና Privacy ገጾች አሉ (ተዘጋጅተዋል)።
   - ከተፈቀደ: ads.txt ፋይል (google.com, pub-XXXX, DIRECT, f08c47fec0942fa0) ወደ ስር አቃፊ ይጨምሩ፣
     ከዚያ አድሚን → ቅንብር ውስጥ Publisher ID እና Ad slot ይሙሉ።
   - የራስዎ የምስል/ቪዲዮ ማስታወቂያዎች: አድሚን → ማስታወቂያዎች። ደንበኞች "ስለ እኛ" ውስጥ ባለው ቅጽ ያነጋግራሉ → አድሚን → የማስታወቂያ ጥያቄዎች።

5. PWA
   በስልክ Chrome ውስጥ "መተግበሪያውን ጫን" ይታያል (iPhone: Share → Add to Home Screen)። HTTPS (Vercel) ያስፈልጋል።
