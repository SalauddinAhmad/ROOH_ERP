# Student / Guardian App — rebuild from the old ERP app

## পুরনো অ্যাপে যা আছে (১০টি স্ক্রিনশট থেকে)

**Home (ড্যাশবোর্ড)**
- উপরে লোগো, বাম পাশে মেনু, ডান পাশে নোটিফিকেশন বেল (সংখ্যা সহ)
- স্টুডেন্ট কার্ড: ছবি, নাম, Class (KG), Section (Morning), Student ID (STD-24104)
- ৯টি টাইল: Attendance, eDiary, Class Work, Homework, Class Test, Class Routine, ECA & Club, Academic Calendar, Result
- Daily Lesson (আজকের লেসন প্ল্যান) — See All
- Event & News (পাশাপাশি কার্ড, টেনে দেখা) — See All
- Exam Schedule — See All

**সাইড মেনু**: Profile, Results · ECA & Club, Event & News, Academic Calendar · About Rooh School, Privacy and Policies, Terms & Conditions, Request Account Delete · Log out

**Student Info**: দুটি ট্যাব — Basic Info (Name, Section, Session, Gender, Blood Group, Date of Birth, Category, House) এবং Contact Info (বাবা/মা: নাম, মোবাইল, ইমেইল; Guardian: নাম, কন্টাক্ট, Relation)

**ECA & Club**: ক্লাবের আইকন গ্রিড (Robotics, Computer, Archery, Debate)
**Event & News**: তারিখসহ তালিকা
**Academic Calendar**: মাসের ক্যালেন্ডার, দিন বাছলে নিচে তথ্য
**About / Privacy Policy**: লেখা পাতা

## পুরনো অ্যাপের দুর্বলতা (আমরা যা ভালো করব)
- ফি/বকেয়া/রসিদ একদম নেই — আমাদের অ্যাপে থাকবে (পপআপ ও লক আগেই আছে)
- Hifz / Arabic অগ্রগতি নেই — যোগ হবে
- ক্যালেন্ডারে কোনো ডট/রং নেই, "No selected date" — আমাদের রং-কোড ডট ও দিনের তালিকা
- ছবি না থাকলে কার্টুন ছবি — আমরা নামের আদ্যক্ষর দেখাব (নকল ছবি নয়)
- ফাঁকা ঘর খালি পড়ে থাকে — "Not provided" দেখাব
- Event-এর বিবরণে শিরোনামই আবার লেখা — সঠিক বিবরণ/ধরন চিপ

## নতুন অ্যাপের কাঠামো

```text
Bottom tabs:  Home | Academics | Fees | Calendar | Menu
Home:  Student card (photo, name, class, section, ID, session)
       Fee-due strip (if any)
       9 tiles (3x3): Attendance, eDiary, Class Work, Homework,
       Class Test, Routine, ECA & Club, Calendar, Result
       + Hifz/Arabic tile, Fees tile
       Today's lesson · Events & News (swipe cards) · Exam schedule
Menu:  Profile, Results, ECA & Club, Events & News, Calendar,
       About ROOH, Privacy Policy, Terms, Request account delete, Log out
```

প্রতিটি টাইলের নিজস্ব পাতা (back arrow সহ):
1. Attendance — মাসের ক্যালেন্ডারে Present/Absent/Late রং, শতাংশ
2. eDiary — তারিখ অনুযায়ী শিক্ষকের নোট
3. Class Work / 4. Homework — বিষয়, তারিখ, অবস্থা
5. Class Test — নম্বর ও বিষয়
6. Class Routine — দিন বাছাই করে সময়সূচি
7. ECA & Club — শিক্ষার্থীর ক্লাব, সময়, শিক্ষক
8. Academic Calendar — স্টাফ ক্যালেন্ডারের একই তথ্য (guardian-visible entries), ডট + দিনের তালিকা
9. Result — টার্ম অনুযায়ী ফল ও গ্রেড
10. Hifz / Arabic progress, 11. Fees (আগে থেকেই আছে)
- Profile: Basic Info / Contact Info ট্যাব — পুরনো সব ঘর
- Events & News, Exam Schedule, Today's Lesson — পূর্ণ তালিকা
- About, Privacy Policy, Terms — স্কুলের লেখা (Privacy/Terms লেখা আপনাকে দিতে হবে বা পুরনোটা থেকে নেব)
- Request account delete — অনুরোধ ফর্ম, অফিসে জমা হবে (সরাসরি মুছবে না)

## ডেটা
সব তথ্য Student ID দিয়ে স্টাফ পাশের একই স্টোর থেকে আসবে — স্টাফ যা লিখবে, অভিভাবক তাই দেখবে। ফি লক থাকলে Fees ছাড়া সব বন্ধ (বর্তমান নিয়ম বহাল)।

## ধাপ
1. Home + Menu + Profile (ট্যাব) + বটম ট্যাব
2. ৯টি টাইলের পাতা (স্টোর থেকে তথ্য)
3. Events, Exam, Lesson, Calendar
4. About/Privacy/Terms/Account delete
5. মোবাইলে (390px) প্রতিটি পাতা Playwright দিয়ে যাচাই

## Technical details
- Routes: `src/routes/portal.*.tsx` (attendance, diary, classwork, homework, class-tests, routine, clubs, calendar, results, hifz, events, exams, lessons, about, privacy, terms, account-delete); existing index/academics/fees/profile reworked.
- Data via `useStudent()` + read-only selectors from academic-store, exam-store, spr-store, calendar-store, front-store, fee-store keyed by studentId.
- Shared blocks from `src/components/app/ui.tsx`; tiles use `IconTile`; portal `AppShell` nav updated to 5 tabs.
