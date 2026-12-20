# Thanos — Course / Year / Subject / Chapter / Lecture

यह starter project एक responsive education website और admin panel देता है।

## शामिल फीचर्स
- Public frontend: Course → Year → Subject → Chapter → Lecture
- MBBS, BDS और OTHER शुरुआती courses
- Admin से Course, Year, Subject, Chapter जोड़ना
- Lecture title, video URL, PDF URL, notes URL, thumbnail URL, description
- Publish date, schedule date/time, Published / Draft / Scheduled status
- Lecture edit और delete
- Cloudflare Worker API + D1 database scaffold
- Shared lecture comments: सभी विद्यार्थियों के कमेंट Cloudflare D1 में सेव और सभी को दिखाई देते हैं
- Admin key frontend में hardcode नहीं है; request पर `X-Admin-Key` header में जाता है

## Important
Frontend और API अलग origins पर हों तो `assets/app.js` तथा `assets/admin.js` की पहली लाइन में `THANOS_API_BASE` को अपने Worker URL से सेट करें, उदाहरण:
`const API_BASE = "https://thanos-api.YOUR-SUBDOMAIN.workers.dev";`

इसे अपनी वेबसाइट के domain के अनुसार बदलें। URL के अंत में slash न रखें।

## Cloudflare setup
1. GitHub पर इस folder के files upload करें।
2. Cloudflare Dashboard में D1 database बनाएं, नाम `thanos-db` रख सकते हैं।
3. D1 Console में `worker/schema.sql` का पूरा SQL चलाएं। अगर पुराना database पहले से है, तब भी latest `schema.sql` दोबारा चलाएं; `IF NOT EXISTS` की वजह से मौजूदा tables सुरक्षित रहेंगी और shared comments table जुड़ जाएगी।
4. Worker बनाकर `worker/worker.js` deploy करें।
5. Worker settings में D1 binding जोड़ें: variable name `DB`, अपनी बनाई database चुनें।
6. Worker Secrets में `ADMIN_KEY` नाम का मजबूत, अलग admin key सेट करें।
7. Variable `CORS_ORIGIN` को frontend के exact origin पर सेट करें, जैसे `https://thanos.pages.dev`। Custom domain हो तो उसी domain का origin रखें।
8. `worker/wrangler.toml.example` में `database_id` बदलकर इसे `wrangler.toml` नाम से उपयोग कर सकते हैं; या Dashboard से binding जोड़ें।
9. `assets/app.js` और `assets/admin.js` में `API_BASE` को deployed Worker URL पर सेट करें।
10. Frontend files को Cloudflare Pages या GitHub Pages पर deploy करें। Cloudflare Pages पर custom domain जोड़ना भी संभव है।
11. वेबसाइट खोलें, फिर `/admin.html` खोलकर वही `ADMIN_KEY` डालें।

## GitHub पर upload
- Repository खोलें → Add file → Upload files → इस ZIP की extracted files upload करें → Commit changes.
- अगर आपका पहले से Thanos repo है, तो पुराने files का backup लेकर ही overwrite करें।

## सीमाएँ / सुरक्षा नोट
- यह project एक JSON document के रूप में hierarchy store करता है; छोटे/मध्यम content catalogue के लिए सरल तरीका है।
- Shared comments के लिए नया `worker/worker.js` deploy करना और D1 में updated `worker/schema.sql` चलाना जरूरी है। पुराने Worker या schema पर comments सभी विद्यार्थियों को साझा नहीं होंगे। Student name अभी frontend से आता है; यह verified identity नहीं है।
- Admin key browser sessionStorage में केवल current session के लिए रहती है और हर write request पर Worker से verify होती है। Admin key साझा न करें।
- इस starter में public data GET endpoint पूरा catalogue देता है। निजी/paid lectures के लिए user login, permissions और signed/private media URLs अलग से जोड़ने होंगे।
- Video URL के लिए इस version में external link खुलता है; embedded player support बाद में जोड़ा जा सकता है।
- Schedule visibility browser/API data में मौजूद schedule timestamp पर आधारित है; admin द्वारा चुने गए समय से पहले scheduled lecture public listing में नहीं दिखेगा।

## GitHub से Worker का automatic deployment
अब `.github/workflows/deploy-worker.yml` workflow जोड़ा गया है। `main` branch में `worker/` के अंदर कोई file commit/push करने पर GitHub Actions अपने-आप नया Worker Cloudflare पर deploy करेगा। हर बार Dashboard में `worker.js` manually upload करने की जरूरत नहीं होगी।

पहली बार GitHub repository में ये सेटिंग करें:
1. Repository → Settings → Secrets and variables → Actions खोलें।
2. **Repository secrets** में ये तीन secrets जोड़ें: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `D1_DATABASE_ID`।
3. **Variables** में `CORS_ORIGIN` जोड़ें और इसमें अपनी frontend website का exact origin दें, जैसे `https://your-site.pages.dev` (अंत में `/` न लगाएं)।
4. Cloudflare में Worker का `ADMIN_KEY` secret पहले की तरह एक बार सेट करें। उसे GitHub file में न लिखें।
5. `main` branch पर workflow file सहित project commit करें। फिर `worker/worker.js` में बदलाव करके push करें। GitHub → Actions में deployment का status दिखेगा।

Cloudflare API token बनाते समय Workers Scripts के लिए Edit permission और संबंधित account access दें; D1 resource access भी दें यदि token policy में इसकी जरूरत हो। D1 database पहले से बनाकर उसका वास्तविक ID `D1_DATABASE_ID` secret में डालें। Workflow केवल Worker deploy करता है; `schema.sql` database में पहली बार/जब schema बदले तब D1 Console से अलग चलाना होगा।

अगर आपकी default branch `main` नहीं है, तो `.github/workflows/deploy-worker.yml` में `branches` का नाम अपनी branch के अनुसार बदलें।


## Admin: Comments Delete / Moderation
- Admin Panel mein login ke baad **Manage Comments** tab kholen.
- Yahan sabhi lectures ke shared comments dikhte hain.
- Delete button se comment D1 se permanently delete hota hai aur sabhi students ki list se hat jata hai.
- Is feature ke liye latest `worker/worker.js`, `admin.html`, aur `assets/admin.js` deploy karein.
- Worker deployment GitHub Actions se hoga jab `worker/` ki file main branch par commit hogi. GitHub Pages par admin UI files push karne par update hoti hain.
- D1 mein existing `lecture_comments` table honi chahiye; schema mein koi destructive change nahi hai.
