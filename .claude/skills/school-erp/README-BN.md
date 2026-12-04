# School ERP skill — ইনস্টল ও ব্যবহার

ROOH International School ERP-এর A–Z গাইড: ব্র্যান্ড, রং, ফন্ট, লোগো, desktop/mobile layout, guardian portal, UI components, print/PDF, মডিউল, business rules, কোড কাঠামো, deploy ও বর্তমান অবস্থা।

## ইনস্টল
- **এই প্রজেক্টে:** রিপোর `.claude/skills/school-erp/` এ আছে। অন্য ডিভাইসে রিপো clone বা pull করলেই Claude Code এটা পায়; প্রথমবার folder trust/hook অনুমতি চাইতে পারে।
- **সব প্রজেক্টে (এই কম্পিউটার):** `school-erp` ফোল্ডারটি `~/.claude/skills/` এ কপি করুন।
- **অন্য প্রজেক্টে:** সেই প্রজেক্টের `.claude/skills/` এ কপি করুন।
- **Claude.ai / cloud:** Settings থেকে Skills অংশে `school-erp-skill.zip` আপলোড করুন।
- **অন্য AI:** zip খুলে ফাইলগুলো দিন এবং বলুন "SKILL.md আগে পড়ো, তারপর দরকারি references"।

## ব্যবহারের উদাহরণ
> School ERP skill অনুসরণ করে Fees সেকশনে একটি নতুন report page বানাও। Design ও branding বদলাবে না।

## মনে রাখবেন
- **অটো আপডেট:** কোড বদলে কাজ শেষ করতে গেলে Stop hook Claude-কে skill আপডেট করতে বলে (`scripts/sync.py`, Python 3 লাগে)। অন্য AI বা অন্য প্রজেক্টে কপি করলে hook চলে না।
- আপডেট অন্য ডিভাইসে যেতে হলে commit ও push হতে হবে।
- Password, server IP, secret এই প্যাকেজে ইচ্ছাকৃতভাবে রাখা হয়নি।
- `assets/source/` এ আসল কোডের কপি আছে, তাই zip শুধু বিশ্বস্ত জায়গায় শেয়ার করুন।
