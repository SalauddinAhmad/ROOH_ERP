# ROOH School পুরনো ERP: সম্পূর্ণ সেকশন-ভিত্তিক স্ক্যান রিপোর্ট

**সফটওয়্যার:** mPair SchoolSys V1.1 · **স্ক্যানের তারিখ:** ৫ অক্টোবর ২০২৬ · **অ্যাকাউন্ট:** অ্যাডমিন (শুধু দেখা হয়েছে, কিছু বদলানো বা জমা দেওয়া হয়নি)

**মোট:** 32টি মূল মেনু, 189টি পেজ

## ১. সাধারণ কাঠামো

- **উপরের বার:** লোগো, নোটিফিকেশন (২০টি না-পড়া), কাজের তালিকা, ক্যালেন্ডার, ক্যাম্পাস বদল (Campus-1 / Old Campus), সেশন বদল (2026-2027) আর প্রোফাইল।
- **বাম পাশের মেনু:** ৩২টি মেনু, প্রতিটিতে ক্লিক করলে নিচে সাবমেনু খোলে।
- **ড্যাশবোর্ড:** মোট ছাত্র (১৬৮), একাডেমিক কর্মী (২৬), অ্যাডমিন কর্মী (১০), সাপোর্ট স্টাফ (২); ক্লাস অনুযায়ী ছেলে/মেয়ে সংখ্যা; ইভেন্ট ও নিউজ; বার্ষিক ক্যালেন্ডার; দৈনিক ক্যালেন্ডার; নিয়োগের অনুরোধ; ছুটির অনুরোধ; ধরন অনুযায়ী ফি আদায়; মাসিক ফি-এর চার্ট (আদায় ও বকেয়া); সাম্প্রতিক খরচ।
- **ব্র্যান্ডের রং:** গাঢ় সবুজ #06362A (শিরোনাম), টিল-সবুজ #0C393C (লোগো), সাদা কার্ড, হালকা ধূসর পটভূমি। কার্ডের আইকনে হালকা কমলা, গোলাপি, নীল আর বেগুনি।
- **প্রায় সব পেজের ধরন:** উপরে ফিল্টার (সেশন, ক্লাস, সেকশন, টার্ম), তার নিচে টেবিল, আর "Add" বাটন চাপলে ফর্ম খোলে। জমা দেওয়ার আগে "Are You Sure to Submit?" টিক দিতে হয়। অনেক কিছুতে অনুমোদনের ধাপ (Approval Status) আছে।

## ২. যা চোখে পড়েছে (নতুন ERP-তে উন্নতির সুযোগ)

1. **মেনু অনেক বেশি:** ৩২টি মেনু আর ১৮৯টি পেজ। নতুন ERP-তে ৮–১০টি বড় ভাগে সাজানো যায়: একাডেমিক, ছাত্র, পরীক্ষা ও রেজাল্ট, হিফজ ও আরবি, ফি ও হিসাব, HR ও বেতন, কেনাকাটা ও স্টোর, প্রশাসন, সেটিংস।
2. **একই রকম পেজ বারবার:** হিফজ আর আরবি SPR হুবহু এক রকম। একটাই "হালাকা প্রোগ্রাম" অংশ বানিয়ে বিভাগ বেছে নেওয়ার ব্যবস্থা করা যায়। Fees Forward / Dues Forward / Extra Forward-ও একসাথে করা যায়।
3. **বানান ভুল:** Approvel, Relegion, Depertment, Asign Route, Audit Trial, perameter, Admission Pending2, Fees Approval44, Approve Income2, FAlSE। নতুনটায় এগুলো ঠিক করতে হবে।
4. **ফিল্টারের ভুল লেবেল:** কিছু জায়গায় সব ঘরের নাম "Select Session" (Class & Section) বা "Form Number" দেখায়, যা বিভ্রান্তিকর।
5. **"Are You Sure" টিক:** সব ফর্মে এটা লাগে। এর বদলে একটা নিশ্চিতকরণ পপআপ দিলে কাজ দ্রুত হবে।
6. **খালি পেজ:** অনেক পেজ ফিল্টার না বাছা পর্যন্ত কিছুই দেখায় না। নতুনটায় চলতি সেশন, টার্ম আর ক্লাস নিজে থেকে বাছা থাকা উচিত।
7. **ড্যাশবোর্ড:** সব ইভেন্টে একই তারিখ (১৬ আগস্ট) দেখাচ্ছে, তাই তারিখ ঠিকমতো দেখানো হচ্ছে কিনা যাচাই করা দরকার। ড্যাশবোর্ডও রোল অনুযায়ী আলাদা হওয়া উচিত (শিক্ষক, হিসাবরক্ষক, অভিভাবক)।
8. **যা নেই:** অভিভাবক ও ছাত্রের নিজস্ব পোর্টাল, অনলাইনে ফি দেওয়া, মোবাইলে ব্যবহারের উপযোগী ডিজাইন, বাংলা ভাষা, পুরো সিস্টেমে খোঁজ আর রিপোর্ট Excel বা PDF-এ নামানো।

## ৩. সেকশন অনুযায়ী বিস্তারিত

### ৩.1 Front Office

> অফিসের সামনের কাজ: কর্মীদের ফোনবুক, অভিযোগ বাক্স, ডাকে চিঠি পাঠানো আর গ্রহণের হিসাব, দর্শনার্থীর খাতা, আর ইভেন্ট ও নোটিশ প্রকাশ (এখান থেকে SMS-ও পাঠানো যায়)।

#### Employee Contact  `/contactofemployees`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **ঘর ও ফিল্টার:** Search... [text]
- **টেবিলের কলাম:** SL | Name | Designation | Employee Type | Mobile No | Email
- **এখন দেখা যাচ্ছে:** 21টি সারি
- **স্ক্রিনশট:** screenshots/contactofemployees.jpg

#### Complain Box  `/complainbox`
- **ধরন:** ফাইল আপলোড, তালিকা/টেবিল, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add (+ আইকন বাটন: দেখা/এডিট/মুছা)
- **ঘর ও ফিল্টার:** Date [date]; Complaint Type [select: Select/Academic Issues/Administrative Issues/Infrastructure Issues/Technical Issues/Extracurricular Activities]; Complain By [text]; Mobile Number [number]; Complain Details [textarea]; Choose Attachment [file]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** SL | Date | Complain Type | Complain By | Mobile No | Action
- **এখন দেখা যাচ্ছে:** 2টি সারি
- **স্ক্রিনশট:** screenshots/complainbox.jpg

#### Postal Dispatch  `/postaldispatch`
- **ধরন:** ফাইল আপলোড, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Date [date]; Post To [text]; Reference No [text]; Address [textarea]; Note [textarea]; Post From [text]; Choose Attachment [file]; Are You Sure to Submit? [checkbox]
- **স্ক্রিনশট:** screenshots/postaldispatch.jpg

#### Postal Receive  `/postalreceive`
- **ধরন:** ফাইল আপলোড, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Date [date]; Post From [text]; Reference No [text]; Address [textarea]; Note [textarea]; Post To [text]; Choose Attachment [file]; Are You Sure to Submit? [checkbox]
- **স্ক্রিনশট:** screenshots/postalreceive.jpg

#### Visitors Book  `/visitorsbook`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add Visitor
- **ঘর ও ফিল্টার:** Date* [date]; Name* [text]; Purpose* [text]; Mobile Number* [text]; In Time* [time]; Out Time* [time]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** Sl | date | Name | Purpose | Phone | In | Out | SL | Action
- **এখন দেখা যাচ্ছে:** 3টি সারি
- **স্ক্রিনশট:** screenshots/visitorsbook.jpg

#### Event News  `/event-news`
- **ধরন:** ফাইল আপলোড, তালিকা/টেবিল, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Submit
- **ঘর ও ফিল্টার:** Event For [select: Select Department/Student/Academic/Admin]; Event Name [text]; Event Image(JPG, PNG, PDF) [file]; Description [textarea]; From [date]; To [date]; Send Sms [select: Select/yes/no]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** SL | Event Name | For | Type | Date From | Date To | Action
- **এখন দেখা যাচ্ছে:** 21টি সারি
- **স্ক্রিনশট:** screenshots/event-news.jpg

### ৩.2 Admission Process

> ভর্তির পুরো ধাপ: ফর্ম বিক্রি → ভর্তি ফর্ম পূরণ → আবেদনকারীদের তালিকা আর অ্যাডমিট কার্ড → ভর্তি পরীক্ষার নম্বর ও মন্তব্য → যোগ্য ছাত্রদের তালিকা।

#### Sold Form  `/sold-form`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Submit
- **ঘর ও ফিল্টার:** Select Session [select: Select Session/2025-2026/2026-2027/2027-2028/2028-2029/2029-2030];  [select: Select]; Select Session [select: Select Session/2025-2026/2026-2027/2027-2028/2028-2029/2029-2030]; Campus [text]; Form Number* [text]; Apply For* [select: Select]; Student First Name* [text]; Student Last Name* [text]; Gender* [select: Select/Male/Female/Other]; Date of Birth* [date]; Father Contact* [text]; Mother Contact* [text]; Sold Date* [date]; Form Price* [text]; Payment Mode [select: Select/Cash/Bank/Other]; Are You Sure to Submit? [checkbox]; Search form... [text]
- **টেবিলের কলাম:** Form ID | Student Name | Class | Age | Gender | Father contact | Sold date | Price
- **স্ক্রিনশট:** screenshots/sold-form.jpg

#### Admission Form  `/admissionform`
- **ধরন:** ফাইল আপলোড, এন্ট্রি ফর্ম
- **বাটন:** Save & Submit
- **ঘর ও ফিল্টার:** Form Number* [select: Select Session/2025-2026/2026-2027/2027-2028/2028-2029/2029-2030]; Form Number* [text]; Submission Date* [date]; Campus [text]; Student First Name* [text]; Student Last Name* [text]; Applying For Class* [select: Select]; Date of Birth* [date]; Age (years) [text]; Gender* [select: Select/Male/Female]; Place of Birth [text]; Nationality [text]; Religion [select: Islam/Hinduism/Buddhism/Christianity]; Birth Certificate [text]; Passport Number [text]; Student's Image [file]; Current School Name [text]; Start Date [date]; Grade/Class [text]; Finished Date [date]; Grade/Class [text]; Bangla [radio]; English [radio]; Bangla [radio]; Bangla [text]; Previous School Name [text]; Start Date [date]; Grade/Class [text]; Finished Date [date]; Grade/Class [text]; Bangla [radio]; English [radio]; Bangla [radio]; Bangla [text]; Yes [radio]; No [radio]; Yes [radio]; No [radio]; Yes [radio]; No [radio]
- **স্ক্রিনশট:** screenshots/admissionform.jpg

#### Applicant List  `/applicantlist`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:** Generate Admit Card
- **ঘর ও ফিল্টার:**  [select: Select Session/2025-2026/2026-2027/2027-2028/2028-2029/2029-2030];  [select: Select];  [select: Sort by eligiblility/Eligible/Not Eligible/Pending]; Search... [text]
- **টেবিলের কলাম:** Form ID | Student Name | Class | Age | Gender | Nationality | Father Contact | Submission | Eligibility Status
- **স্ক্রিনশট:** screenshots/applicantlist.jpg

#### Admission Test  `/admissiontest`
- **ধরন:** ফাইল আপলোড, তালিকা/টেবিল, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add, Save & Submit
- **ঘর ও ফিল্টার:** Test Date [date]; Student First Name [text]; Student Last Name [text]; Applying Class [text]; Age [text]; Subject 1 [text]; Obtain 1 [number]; Marks 1 [number]; Subject 1 [number]; Subject 1 [number]; Test Sheet (Image: JPG, PNG) [file]; Test Sheet (PDF) [file]; Approved Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Academic Coordinator's Comment (General) [textarea]; Academic Coordinator's Comment (Arabic) [textarea]; Academic Supervisor's Comment [textarea]; Are You Sure to Submit? [checkbox]; Search... [text]
- **টেবিলের কলাম:** Form No | Student Name | Class | Gender | Session | Obtain Marks | Comments | Status
- **স্ক্রিনশট:** screenshots/admissiontest.jpg

#### Eligible Student  `/eligible-student`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **ঘর ও ফিল্টার:**  [select: Select Session/2025-2026/2026-2027/2027-2028/2028-2029/2029-2030]; Search... [text];  [select: Select]
- **টেবিলের কলাম:** Form ID | Student Name | Applying Class | Age | Gender | Nationality | Religion | Father contact | Submission
- **স্ক্রিনশট:** screenshots/eligible-student.jpg

### ৩.3 Student Information

> ছাত্রদের মূল তথ্যভান্ডার: বিস্তারিত তালিকা, নতুন ভর্তি (CSV ফাইল থেকে একসাথে আনাও যায়), ঝুলে থাকা ভর্তি, হাউস, ভাইবোনের তালিকা, স্কুল ছাড়া (TC), প্রাক্তন ছাত্র আর ঘটনার রিপোর্ট।

#### Student Details  `/studentinfo`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **ঘর ও ফিল্টার:** Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Section [select: Select Section]; Search Student [text]
- **টেবিলের কলাম:** SL | Student ID ▲ | Student Name ▲ | Class ▲ | Section | DOB | Gender ▲ | Nationality | Father contact | Mother contact | Action | Student ID | Student Name | Class | Gender | Relegion | Father Contact
- **এখন দেখা যাচ্ছে:** 61টি সারি
- **স্ক্রিনশট:** screenshots/studentinfo.jpg

#### Student Admission  `/studentadmission`
- **ধরন:** ফাইল আপলোড, এন্ট্রি ফর্ম
- **বাটন:** Import from CSV, Save & Submit
- **ঘর ও ফিল্টার:** User ID Prefix [text]; Student ID [text]; Campus [text]; Session [select: Select Session/2025-2026/2026-2027/2027-2028/2028-2029/2029-2030]; Class [select: Select Class]; Section [select: Select Section]; Hand Category [select: Select Category/Left Hand/Right Hand]; Student First Name [text]; Student Last Name [text]; Date of Birth [date]; Age (years) [text]; Gender [select: Select/Male/Female]; Place of Birth [text]; Nationality [text]; Religion [select: Select Religion/Islam/Hinduism/Buddhism/Christianity]; Birth Certificate [text]; Passport Number [text]; House [select: Select House/town hall 1]; Student's Image [file]; Current School Name [text]; Start Date [date]; Grade/Class [text]; Finished Date [date]; Grade/Class [text]; Bangla [radio]; English [radio]; Bangla [radio]; Bangla [text]; Previous School Name [text]; Start Date [date]; Grade/Class [text]; Finished Date [date]; Grade/Class [text]; Bangla [radio]; English [radio]; Bangla [radio]; Bangla [text]; Yes [radio]; No [radio]; Yes [radio]
- **স্ক্রিনশট:** screenshots/studentadmission.jpg

#### Admission Pending2  `/admissionpending`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **ঘর ও ফিল্টার:**  [select: Select Session/2025-2026/2026-2027/2027-2028/2028-2029/2029-2030]; Search... [text]
- **টেবিলের কলাম:** Form ID | Student Name | Applying Class | Age | Gender | Nationality | Religion | Father contact | Submission
- **এখন দেখা যাচ্ছে:** 2টি সারি
- **স্ক্রিনশট:** screenshots/admissionpending.jpg

#### Student House  `/house`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add
- **ঘর ও ফিল্টার:** House [text]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** House Name | Approval Status | Action
- **এখন দেখা যাচ্ছে:** 2টি সারি
- **স্ক্রিনশট:** screenshots/house.jpg

#### Sibling List  `/siblinginfo`
- **ধরন:** ফিল্টার/খোঁজ
- **বাটন:**  (+ আইকন বাটন: দেখা/এডিট/মুছা)
- **ঘর ও ফিল্টার:** Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Section [select: Select Section]; Search Student [text]
- **স্ক্রিনশট:** screenshots/siblinginfo.jpg

#### Student Exit  `/studentTC`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Student Name [text]; Class [text]; Section [text]; Exit Date [datetime-local]; Reason For TC [textarea]; Experience Feedback [textarea]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** SL | Student ID | Student Name | Class | Section | Exit Date | Status | Action
- **এখন দেখা যাচ্ছে:** 31টি সারি
- **স্ক্রিনশট:** screenshots/studentTC.jpg

#### Alumni Student  `/alumni`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:**  (+ আইকন বাটন: দেখা/এডিট/মুছা)
- **ঘর ও ফিল্টার:** Search Student [text]
- **টেবিলের কলাম:** SL | Student ID | Student Name | Class | Section | DOB | Gender | Nationality | Religion | Father contact | Action | Father Contact
- **এখন দেখা যাচ্ছে:** 66টি সারি
- **স্ক্রিনশট:** screenshots/alumni.jpg

#### Incident Report  `/incident-report`
- **ধরন:** ফাইল আপলোড, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add Incident
- **ঘর ও ফিল্টার:** Submit date* [date]; Date of occurrence* [date]; Incident Details [textarea]; Incident Details [file]; Course of action [textarea]; Counselor Name [text]; Inform Parents [checkbox]; Are You Sure to Submit? [checkbox]; Start Date [date]; End Date [date]
- **স্ক্রিনশট:** screenshots/incident-report.jpg

### ৩.4 Class & Subject

> ক্লাস, সেকশন আর বিষয় তৈরি; ক্লাস টিচার ও কো-অর্ডিনেটর নিয়োগ; কোন বিষয় পরীক্ষায় গোনা হবে তা ঠিক করা।

#### Class Teacher & Co-Ordinator  `/classteachercoordinator`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add Class Co Ordinator, Add Class Teacher
- **ঘর ও ফিল্টার:** Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Section [select: Select Section]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** Class Name ▲ | Section | Class Teacher | Class CoOrdinator
- **এখন দেখা যাচ্ছে:** 2টি সারি
- **স্ক্রিনশট:** screenshots/classteachercoordinator.jpg

#### Class & Section  `/classsection`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add, Add Section
- **ঘর ও ফিল্টার:** Select Session [select: Select Session/2025-2026/2026-2027/2027-2028/2028-2029/2029-2030]; Select Session [select: /Campus-1/Old Campus]; Select Session [select: Select School Type/Early Years/Primary School]; Select Session [text]; Select Session [select: Select Order/1/2/3/4/5]; Are You Sure to Submit? [checkbox]; Select Session [select: Select Session/2025-2026/2026-2027/2027-2028/2028-2029/2029-2030]; Class [select: Select Class]; Section [text]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** SL | Class Name ▲ | Section | Campus | Session | Class Order | Approval Status | Action
- **এখন দেখা যাচ্ছে:** 19টি সারি
- **স্ক্রিনশট:** screenshots/classsection.jpg

#### Class & Subject  `/classSubject`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add Subject
- **ঘর ও ফিল্টার:** Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Subject [text]; Are You Sure to Submit? [checkbox];  [select: TRUE/TRUE/FAlSE];  [select: TRUE/TRUE/FAlSE];  [select: TRUE/TRUE/FAlSE];  [select: TRUE/TRUE/FAlSE];  [select: TRUE/TRUE/FAlSE];  [select: TRUE/TRUE/FAlSE];  [select: TRUE/TRUE/FAlSE];  [select: TRUE/TRUE/FAlSE];  [select: TRUE/TRUE/FAlSE];  [select: TRUE/TRUE/FAlSE];  [select: TRUE/TRUE/FAlSE];  [select: TRUE/TRUE/FAlSE];  [select: TRUE/TRUE/FAlSE];  [select: TRUE/TRUE/FAlSE];  [select: TRUE/TRUE/FAlSE];  [select: TRUE/TRUE/FAlSE];  [select: TRUE/TRUE/FAlSE];  [select: TRUE/TRUE/FAlSE];  [select: TRUE/TRUE/FAlSE];  [select: TRUE/TRUE/FAlSE];  [select: TRUE/TRUE/FAlSE];  [select: TRUE/TRUE/FAlSE];  [select: TRUE/TRUE/FAlSE]
- **টেবিলের কলাম:** SL | Class Name ▲ | Subject Name | Session | Campus | Exam Eligibility | Approval Status | Action
- **এখন দেখা যাচ্ছে:** 24টি সারি
- **স্ক্রিনশট:** screenshots/classSubject.jpg

### ৩.5 Department Hub

> বিভাগভিত্তিক কাজ: সাপ্তাহিক মিটিং আর তার সিদ্ধান্ত, লেসন প্ল্যান, ক্লাস রুটিন আর শিক্ষকের রুটিন (প্রিন্ট করা যায়)।

#### Weekly Meeting  `/hubweeklymeeting`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:** Assign Meeting
- **ঘর ও ফিল্টার:** Depertment [select: Select/School Administration/Academic Department/Hifz Department/Human Resources & Administration/Finance & Parent Relations]; Select Month [month]
- **টেবিলের কলাম:** Sl. | Meeting Title | Meeting Date | SL. | Agenda | Outcome | Assign
- **স্ক্রিনশট:** screenshots/hubweeklymeeting.jpg

#### Lesson Plan  `/hublessonplan`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:** Make Lesson Plan
- **ঘর ও ফিল্টার:** Term [select: Select Term/Mid Term/Final Term]; Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Subject [select: Select Subject]; Week [select: Select Week/Week - 1/Week - 2/Week - 3/Week - 4/Week - 5]
- **টেবিলের কলাম:** SL | Week | Chapter | Topic | Lesson | Duration | Submission Date | Status | Action
- **স্ক্রিনশট:** screenshots/hublessonplan.jpg

#### Class Routine  `/hubclassroutine`
- **ধরন:** ফিল্টার/খোঁজ
- **বাটন:** Add Periods, Submit
- **ঘর ও ফিল্টার:** School Type [select: Select School Type/Early Years/Primary School]; Class [select: Select Class]; Section [select: Select Section]
- **স্ক্রিনশট:** screenshots/hubclassroutine.jpg

#### Teacher Routine  `/hubteacherroutine`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ, প্রিন্ট
- **বাটন:** Print Routine
- **ঘর ও ফিল্টার:** Department [select: Select Department/Academic Department/Hifz Department]
- **টেবিলের কলাম:** Day | 1st Period | 2nd Period | 3rd Period | 4th Period | 5th Period | 6th Period | 7th Period | 8th Period | 9th Period | 10th Period
- **স্ক্রিনশট:** screenshots/hubteacherroutine.jpg

### ৩.6 Academic

> প্রতিদিনের পড়াশোনা: হাজিরা (হাতে ও মেশিনে), হোমওয়ার্ক, ক্লাসওয়ার্ক, ক্লাস টেস্ট, টার্ম ও গ্রুপ প্রজেক্ট, অতিরিক্ত ক্লাস, ডায়েরি, সাপ্তাহিক পাঠ পরিকল্পনা আর বদলি শিক্ষক।

#### Student Attendance  `/studentattendance`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:** View Attendance
- **ঘর ও ফিল্টার:** Term [select: Select Term/Mid Term/Final Term]; Date [date]; School Type [select: Select School Type/Early Years/Primary School]; Class [select: Select Class]; Section [select: Select Section]
- **স্ক্রিনশট:** screenshots/studentattendance.jpg

#### Student Attendance Device  `/studentattendancedevice`
- **ধরন:** ফিল্টার/খোঁজ
- **ঘর ও ফিল্টার:** Date [date]; School Type [select: Select School Type/Early Years/Primary School]; Class [select: Select Class]; Section [select: Select Section]
- **স্ক্রিনশট:** screenshots/studentattendancedevice.jpg

#### Home Work  `/studenthomework`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:** Add HomeWork
- **ঘর ও ফিল্টার:** Term [select: Select Term/Mid Term/Final Term]; Date [date]; School Type [select: Select School Type/Early Years/Primary School]; Class [select: Select Class]; Section [select: Select Section]; Subject [select: Select Subject]
- **স্ক্রিনশট:** screenshots/studenthomework.jpg

#### Class Work  `/studentclasswork`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:** Add Class Work
- **ঘর ও ফিল্টার:** Term [select: Select Term/Mid Term/Final Term]; Date [date]; School Type [select: Select School Type/Early Years/Primary School]; Class [select: Select Class]; Section [select: Select Section]; Subject [select: Select Subject]
- **স্ক্রিনশট:** screenshots/studentclasswork.jpg

#### Class Test  `/studentclasstest`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:** Add Class Test
- **ঘর ও ফিল্টার:** Term [select: Select Term/Mid Term/Final Term]; School Type [select: Select School Type/Early Years/Primary School]; Class [select: Select Class]; Section [select: Select Section]; Class Test Title [select: Select Class Test Title/CT - 1/CT - 2]
- **স্ক্রিনশট:** screenshots/studentclasstest.jpg

#### Term Project  `/studenttermproject`
- **ধরন:** এন্ট্রি ফর্ম
- **ঘর ও ফিল্টার:** Date [date]; Term [select: Select Term/Mid Term/Final Term]; School Type [select: Select School Type/Early Years/Primary School]; Class [select: Select Class]; Section [select: Select Section]; Subject [select: Select Subject]
- **স্ক্রিনশট:** screenshots/studenttermproject.jpg

#### Group Project  `/student-group-project`
- **ধরন:** ফিল্টার/খোঁজ
- **বাটন:** Add Group
- **ঘর ও ফিল্টার:** Class [select: Select Class]; Section [select: Select Section]
- **স্ক্রিনশট:** screenshots/student-group-project.jpg

#### Special & Extra Class  `/extraclass`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Submit
- **ঘর ও ফিল্টার:** Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Section [select: Select Section]; Subject [select: Select Subject]; Date [date]; Time [time]; Note [textarea]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** SL | ID | Student Name | Class | Section
- **এখন দেখা যাচ্ছে:** 31টি সারি
- **স্ক্রিনশট:** screenshots/extraclass.jpg

#### Extra Class List  `/extraclass-list`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:**  (+ আইকন বাটন: দেখা/এডিট/মুছা)
- **ঘর ও ফিল্টার:** Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Section [select: Select Section]; Search Student [text]
- **টেবিলের কলাম:** Student ID | Student Name | Class | Section | DOB | Gender | Nationality | Relegion | Father Contact
- **স্ক্রিনশট:** screenshots/extraclass-list.jpg

#### Diary  `/diary`
- **ধরন:** ফাইল আপলোড, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add
- **ঘর ও ফিল্টার:** All [radio]; Single [radio]; Date [date]; Term [select: Select Term/Mid Term/Final Term]; Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Section [select: Select Section]; Subject [select: Select Subject]; Homework [select: Select Homework]; Classwork [select: Select Classwork]; Note [textarea]; Media [file]; Are You Sure to Submit? [checkbox]; Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Section [select: Select Section]
- **স্ক্রিনশট:** screenshots/diary.jpg

#### Weekly Lesson Schedule  `/weekly-diary`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ, প্রিন্ট
- **বাটন:** Add New Week, Print
- **ঘর ও ফিল্টার:** Term* [select: Select Term/Mid Term/Final Term]; Month [month]; Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Section [select: Select Section]
- **টেবিলের কলাম:** Day | Subject | Books/Study Materials | Notebooks | Class Work | Home Work
- **স্ক্রিনশট:** screenshots/weekly-diary.jpg

#### Substitute Teacher  `/substitute-teacher`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Submit
- **ঘর ও ফিল্টার:** Date* [date]; Term* [select: Select Term/Mid Term/Final Term]; Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Section [select: Select Section]; Select Day Period Subject [select: Select]; Teacher [text]; Are You Sure to Submit? [checkbox]; Start Date* [date]; End Date* [date]; Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Section [select: Select Section]
- **টেবিলের কলাম:** Sl | Date | Period | Time | Class | section | Subject | Teacher | Substitute Teacher | Status
- **স্ক্রিনশট:** screenshots/substitute-teacher.jpg

### ৩.7 Student Progress Report

> রেজাল্ট বানানো: কোন অংশে কত নম্বর (পরীক্ষা/CT/CW/HW) তা ঠিক করা, মাসিক রিপোর্ট, আচরণের মূল্যায়ন, টার্ম রেজাল্ট তৈরি ও প্রকাশ, পরের ক্লাসে প্রমোশন।

#### Report Parameter  `/studentreportperameter`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add
- **ঘর ও ফিল্টার:** School Type [select: Select School Type/Early Years/Primary School]; Class [select: Select Class]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** Subject | Term Exam | Class Test | Class Work | Home Work
- **স্ক্রিনশট:** screenshots/studentreportperameter.jpg

#### Monthly Report  `/studentmonthlyreport`
- **ধরন:** এন্ট্রি ফর্ম, প্রিন্ট
- **বাটন:** Make Report Period, Print Report, Mark as Unpublish
- **ঘর ও ফিল্টার:** Term* [select: Select Term/Mid Term/Final Term]; School Type [select: Select School Type/Early Years/Primary School]; Class [select: Select Class]; Section [select: Select Section]; Report Date [select: Select a Date Range]
- **স্ক্রিনশট:** screenshots/studentmonthlyreport.jpg

#### Performance Summary  `/performance-summary`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Submit
- **ঘর ও ফিল্টার:** Term [select: Select Term/Mid Term/Final Term]; School Type [select: Select School Type/Early Years/Primary School]; Class [select: Select Class]; Section [select: Select Section]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** ID | Name | Punctuality | Class Behavior | Cleanliness | Handwriting | Comments
- **স্ক্রিনশট:** screenshots/performance-summary.jpg

#### Student Class Performance  `/student-class-performance`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Submit
- **ঘর ও ফিল্টার:** Term* [select: Select Term/Mid Term/Final Term]; School Type [select: Select School Type/Early Years/Primary School]; Class [select: Select Class]; Section [select: Select Section]; Subject [select: Select]; Mark [number]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** ID | Name | Marks
- **স্ক্রিনশট:** screenshots/student-class-performance.jpg

#### Make Term Result  `/studentResultMake`
- **ধরন:** এন্ট্রি ফর্ম
- **ঘর ও ফিল্টার:** Term* [select: Select Term/Mid Term/Final Term]; School Type [select: Select School Type/Early Years/Primary School]; Class [select: Select Class]; Section [select: Select Section]; Subject [select: Select]
- **স্ক্রিনশট:** screenshots/studentResultMake.jpg

#### Term Report  `/studenttermreport`
- **ধরন:** ফিল্টার/খোঁজ, প্রিন্ট, অনুমোদন/প্রকাশ
- **বাটন:** Print Report, Publish
- **ঘর ও ফিল্টার:** Term [select: Select Term/Mid Term/Final Term]; School Type [select: Select School Type/Early Years/Primary School]; Class [select: Select Class]; Section [select: Select Section]
- **স্ক্রিনশট:** screenshots/studenttermreport.jpg

#### Student Promotion  `/student-promotion`
- **ধরন:** এন্ট্রি ফর্ম, অনুমোদন/প্রকাশ, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Promote
- **ঘর ও ফিল্টার:** Campus [select: /Campus-1/Old Campus]; Session [select: Select Session/2025-2026/2026-2027/2027-2028/2028-2029/2029-2030]; Class [select: Select Class]; Section [select: Select Section]; Promoted To Campus [select: /Campus-1/Old Campus]; Promoted To Session [select: Select Session/2025-2026/2026-2027/2027-2028/2028-2029/2029-2030]; Promoted To Class [select: Select Class]; Promoted To Section [select: Select Section]; Promotion Type [select: Promotion Type/Passed/Failed/Conditional]; Are You Sure to Submit? [checkbox]
- **স্ক্রিনশট:** screenshots/student-promotion.jpg

#### Promoted Student List  `/promoted-list`
- **ধরন:** দেখার পেজ
- **স্ক্রিনশট:** screenshots/promoted-list.jpg

### ৩.8 Examination

> অ্যাডমিট কার্ড, পরীক্ষায় বসার যোগ্যতা অনুমোদন, অস্থায়ী পাস, পরীক্ষার রুটিন আপলোড আর ভর্তি পরীক্ষার অ্যাডমিট কার্ড।

#### Admit Card Generate  `/admitcardgenerate`
- **ধরন:** ফিল্টার/খোঁজ
- **ঘর ও ফিল্টার:** Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Section [select: Select Section]; Examination Name [text]; Class [text]
- **স্ক্রিনশট:** screenshots/admitcardgenerate.jpg

#### Exam Eligibility  `/exameligibility`
- **ধরন:** ফিল্টার/খোঁজ, অনুমোদন/প্রকাশ
- **বাটন:** Approve
- **ঘর ও ফিল্টার:** Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Section [select: Select Section]; Search Student [text]
- **স্ক্রিনশট:** screenshots/exameligibility.jpg

#### Temporary Pass  `/temppass`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Create
- **ঘর ও ফিল্টার:** Term* [select: Select Term/Mid Term/Final Term]; Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Section [select: Select Section]; Student [select: Select Student]; Examination Name [text]; Pass Start [date]; Pass End [date]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** SL | St. ID | St. Name | Exam Name | Class | Section | Session | Approval Status
- **এখন দেখা যাচ্ছে:** 2টি সারি
- **স্ক্রিনশট:** screenshots/temppass.jpg

#### Exam Schedule  `/exam-schedule`
- **ধরন:** ফাইল আপলোড, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Exam Type* [select: Select Exam/Class Test/Mid Term/Final Term]; Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Title [text]; Exam Routine(PDF, JPG, PNG) [file]; Are You Sure to Submit? [checkbox];  [select: Select Exam/Class Test/Mid Term/Final Term];  [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]
- **স্ক্রিনশট:** screenshots/exam-schedule.jpg

#### Admission Admit Card  `/admission-admitcard`
- **ধরন:** ফিল্টার/খোঁজ
- **ঘর ও ফিল্টার:** Examination Time & Date [select: Select Session/2025-2026/2026-2027/2027-2028/2028-2029/2029-2030]; Examination Time & Date [select: Select/PG/Nursery/KG/Grade 1/Grade 2]; Examination Time & Date [text]
- **স্ক্রিনশট:** screenshots/admission-admitcard.jpg

### ৩.9 ECA & Club

> ক্লাব তৈরি আর ছাত্রদের ক্লাবে নাম লেখানো, সদস্যদের তালিকা।

#### ECA Enrollment  `/ecaenrollment`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Club Name [text]; Are You Sure to Submit? [checkbox]; Club [select: Select Club/test/After School Quran Program/Dua & Hadith Competition/ECA/STEM Club]; Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Section [select: Select Section]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** SL | Student Name | Student ID | Class | Section
- **এখন দেখা যাচ্ছে:** 31টি সারি
- **স্ক্রিনশট:** screenshots/ecaenrollment.jpg

#### ECA Members  `/ecamembers`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **ঘর ও ফিল্টার:** Search... [text]
- **টেবিলের কলাম:** SL | Student Name | Student ID | Class | Section | Session | Club | Status
- **স্ক্রিনশট:** screenshots/ecamembers.jpg

### ৩.10 Hifz SPR

> হিফজ বিভাগ: হালাকা (দল) তৈরি ও ওস্তাদ নিয়োগ, ছাত্র বণ্টন, টার্ম ও মাসিক লক্ষ্য, প্রতিদিনের সবক-সাবকি-মানজিল অগ্রগতি আর রিপোর্ট।

#### Halaqa Assign  `/halaqa-assign`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Submit
- **ঘর ও ফিল্টার:** Halaqa Number* [text]; Room No* [text]; Start Date* [date]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** Sl | Ostad | Halaqa Number | Room No | Start Date | Student | Action
- **এখন দেখা যাচ্ছে:** 3টি সারি
- **স্ক্রিনশট:** screenshots/halaqa-assign.jpg

#### Halaqa Students  `/halaqa-students`
- **ধরন:** ফিল্টার/খোঁজ, জমার আগে নিশ্চিত করার টিক
- **বাটন:** View Assign Student, Add
- **ঘর ও ফিল্টার:** Select Halaqa* [select: Select/H1 - (Abdullah Al Bahar)/2 - (Ajmin Akter)]; Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Section [select: Select Section]; Search Student [text]; Are You Sure to Submit? [checkbox]
- **স্ক্রিনশট:** screenshots/halaqa-students.jpg

#### Hifz Term Target  `/term-target`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Submit Target
- **ঘর ও ফিল্টার:** Select Halaqa* [select: Select/H1 - (Abdullah Al Bahar)/2 - (Ajmin Akter)]; Term* [select: Select Term/Mid Term/Final Term]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** Student Id | Student Name | Target Lesson
- **স্ক্রিনশট:** screenshots/term-target.jpg

#### Hifz Month Target  `/month-target`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Submit
- **ঘর ও ফিল্টার:** Select Halaqa* [select: Select/H1 - (Abdullah Al Bahar)/2 - (Ajmin Akter)]; Month* [month]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** Student Id | Student Name | Target Lesson
- **স্ক্রিনশট:** screenshots/month-target.jpg

#### Hifz Daily Progress  `/hifz-daily-progress`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Submit
- **ঘর ও ফিল্টার:** Term* [select: Select Term/Mid Term/Final Term]; Halaqa [select: Select/H1 Abdullah Al Bahar/2 Ajmin Akter]; Today's Date* [date]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** SL | Student | Daily | Previous | Old | Shobina | Note
- **এখন দেখা যাচ্ছে:** 1টি সারি
- **স্ক্রিনশট:** screenshots/hifz-daily-progress.jpg

#### Hifz Progress Report  `/hifz-progress-report`
- **ধরন:** ফিল্টার/খোঁজ, প্রিন্ট
- **বাটন:** Print
- **ঘর ও ফিল্টার:** Term* [select: Select Term/Mid Term/Final Term]; Select Halaqa* [select: Select/H1 - (Abdullah Al Bahar)/2 - (Ajmin Akter)]; Month* [month]
- **স্ক্রিনশট:** screenshots/hifz-progress-report.jpg

### ৩.11 Arabic SPR

> আরবি বিভাগ: হিফজের মতোই হালাকা, লক্ষ্য, প্রতিদিনের অগ্রগতি আর রিপোর্ট।

#### Halaqa Assign  `/arabic-halaqa-assign`
- **ধরন:** ফিল্টার/খোঁজ, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Submit
- **ঘর ও ফিল্টার:** Halaqa Number* [text]; Room No* [text]; Start Date* [date]; Are You Sure to Submit? [checkbox]
- **স্ক্রিনশট:** screenshots/arabic-halaqa-assign.jpg

#### Halaqa Students  `/arabic-halaqa-students`
- **ধরন:** ফিল্টার/খোঁজ, জমার আগে নিশ্চিত করার টিক
- **বাটন:** View Assign Student, Add
- **ঘর ও ফিল্টার:** Select Halaqa* [select: Select]; Class [select: Select Class]; Section [select: Select Section]; Search Student [text]; Are You Sure to Submit? [checkbox]
- **স্ক্রিনশট:** screenshots/arabic-halaqa-students.jpg

#### Arabic Term Target  `/arabic-term-target`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Submit Target
- **ঘর ও ফিল্টার:** Select Halaqa* [select: Select]; Term* [select: Select Term/Mid Term/Final Term]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** Student Id | Student Name | Target Lesson
- **স্ক্রিনশট:** screenshots/arabic-term-target.jpg

#### Arabic Month Target  `/arabic-month-target`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Submit
- **ঘর ও ফিল্টার:** Select Halaqa* [select: Select]; Month* [month]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** Student Id | Student Name | Target Lesson
- **স্ক্রিনশট:** screenshots/arabic-month-target.jpg

#### Arabic Daily Progress  `/arabic-daily-progress`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Submit
- **ঘর ও ফিল্টার:** Term* [select: Select Term/Mid Term/Final Term]; Halaqa [select: Select]; Today's Date* [date]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** SL | Student | Daily | Previous | Old | Shobina | Note
- **এখন দেখা যাচ্ছে:** 1টি সারি
- **স্ক্রিনশট:** screenshots/arabic-daily-progress.jpg

#### Arabic Progress Report  `/arabic-progress-report`
- **ধরন:** ফিল্টার/খোঁজ, প্রিন্ট
- **বাটন:** Print
- **ঘর ও ফিল্টার:** Term* [select: Select Term/Mid Term/Final Term]; Select Halaqa* [select: Select]; Month* [month]
- **স্ক্রিনশট:** screenshots/arabic-progress-report.jpg

### ৩.12 Library

> লাইব্রেরির বই ও জিনিস: স্টোর থেকে গ্রহণ, তালিকা, বিক্রি, ধার দেওয়া আর ফেরত নেওয়া।

#### Library Sell  `/librarysell`
- **ধরন:** দেখার পেজ
- **স্ক্রিনশট:** screenshots/librarysell.jpg

#### Receive From Store  `/storereceive`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **ঘর ও ফিল্টার:**  [select: Approved/Pending]
- **টেবিলের কলাম:** SL | Student ID ▲ | Item Name | Campus | Quantity | Status ▲ | Action
- **এখন দেখা যাচ্ছে:** 2টি সারি
- **স্ক্রিনশট:** screenshots/storereceive.jpg

#### Library Items  `/libraryitems`
- **ধরন:** ফিল্টার/খোঁজ
- **ঘর ও ফিল্টার:**  [select: All Category/Bangla Notebook - Big/Dress 1 sets/Dress 2 Sets/Tupi 1 pieces/Tupi 2 pieces]; Search... [text]
- **স্ক্রিনশট:** screenshots/libraryitems.jpg

#### Item Issue  `/itemissue`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add Item, Submit
- **ঘর ও ফিল্টার:** Student [radio]; Teacher [radio]; ID [text]; Item ID [text]; Issued Quantity [number]; Issue Date [date]; Return Date [date]; Are You Sure to Submit? [checkbox];  [select: Select Type/Student/Teacher]
- **টেবিলের কলাম:** ID | Name | Quantity | Issue Date | Return Date | Action
- **স্ক্রিনশট:** screenshots/itemissue.jpg

#### Item Return  `/itemreturn`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add Item, Submit
- **ঘর ও ফিল্টার:** Student [radio]; Teacher [radio]; ID [text]; Issue ID [text]; Item ID [text]; Fine [number]; Return Date [date]; Are You Sure to Submit? [checkbox];  [select: Select Type/Student/Teacher]
- **টেবিলের কলাম:** Issue ID | Item ID | Title | Quantity | Issue Date | Need To Return | Return Date | Fine | Action
- **স্ক্রিনশট:** screenshots/itemreturn.jpg

### ৩.13 Certifications

> ছাত্রের আইডি কার্ড, TC-এর আবেদন, প্রোগ্রাম সার্টিফিকেট আর সার্টিফিকেটের ডিজাইন বদলানো।

#### ID Card Generate  `/student-card-generate`
- **ধরন:** ফিল্টার/খোঁজ
- **ঘর ও ফিল্টার:** Card Type [select: Select Card Type/Student ID Card/Gate Pass Card/Token/Credential]; Search Student [text]; Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Section [select: Select Section]
- **স্ক্রিনশট:** screenshots/student-card-generate.jpg

#### TC Application  `/tc-certificate-application`
- **ধরন:** ফিল্টার/খোঁজ
- **বাটন:**  (+ আইকন বাটন: দেখা/এডিট/মুছা)
- **ঘর ও ফিল্টার:** Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Section [select: Select Section]
- **স্ক্রিনশট:** screenshots/tc-certificate-application.jpg

#### Program Certificate  `/program-certificate`
- **ধরন:** দেখার পেজ
- **স্ক্রিনশট:** screenshots/program-certificate.jpg

#### Certificate Customize  `/certificate-customize`
- **ধরন:** দেখার পেজ
- **স্ক্রিনশট:** screenshots/certificate-customize.jpg

### ৩.14 Fees Collection

> ফি-এর মূল অংশ: ফি-এর ধরন ও পরিমাণ, অতিরিক্ত সুবিধার ফি, মাসের ফি পরের মাসে নেওয়া (বকেয়াসহ), ফি আদায়, অনুমোদন, দ্রুত আদায়, রসিদ আর বকেয়ার রিপোর্ট।

#### Fees Type  `/feestype`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Fees Type [text]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** Fee ID | Fee Type | Approval Status | Action
- **এখন দেখা যাচ্ছে:** 11টি সারি
- **স্ক্রিনশট:** screenshots/feestype.jpg

#### Fees Info  `/feesinfo`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Specific [radio]; Global [radio]; Campus [text]; Fees Type [select: Select/Admission Fee/Session Fee/Tuition Fee/Transport (Pick & Drop)/Transport (Drop)]; Recurring [select: Select/Yes/No]; Select Class [select: Select/PG/Nursery/KG/Grade 1/Grade 2]; Fees Description [text]; Amount [number]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** ID | Fee Type | Class | Description | Amount | Recurring | Status | Action
- **এখন দেখা যাচ্ছে:** 11টি সারি
- **স্ক্রিনশট:** screenshots/feesinfo.jpg

#### Extra Facilities Info  `/extrafeesinfo`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Campus [text]; Facility Name [text]; Amount [number]; Recurring [select: Select/Yes/No]; Status [select: Select/Active/Inactive]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** ID | Facility | Amount | Recurring | Status | Principal Approval | Action
- **এখন দেখা যাচ্ছে:** 11টি সারি
- **স্ক্রিনশট:** screenshots/extrafeesinfo.jpg

#### Fees Forward  `/fees-forward`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:** Auto fees forward, Add Fees
- **ঘর ও ফিল্টার:** Type [select: All/Extra Facilities]; Select Class [select: /PG/Nursery/KG/Grade 1/Grade 2]; Fees Type [select: Select Fees Type/Admission Fee/Session Fee/Tuition Fee/Transport (Pick & Drop)/Transport (Drop)]; Fees Info [select: Select Fees Info]; Amount [number]; Fee Month [month]; Due Date [date]; Type [text]
- **স্ক্রিনশট:** screenshots/fees-forward.jpg

#### Dues Fees Forward  `/dues-fees-forward`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:** Add Fees
- **ঘর ও ফিল্টার:** Select Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Fees Type [text]; Fees Info [text]; Amount [number]; Fee Month [month]; Due Date [date]; Select Class [text]
- **স্ক্রিনশট:** screenshots/dues-fees-forward.jpg

#### Forwarded Fees  `/forwarded-fees`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:** Submit (+ আইকন বাটন: দেখা/এডিট/মুছা)
- **ঘর ও ফিল্টার:** Start Date [date]; End Date [date]; Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Fees Type [select: Select/Admission Fee/Session Fee/Tuition Fee/Transport (Pick & Drop)/Transport (Drop)]; Start Date [text]
- **স্ক্রিনশট:** screenshots/forwarded-fees.jpg

#### Extra Fees Forward  `/forwarded-extra-fees`
- **ধরন:** ফিল্টার/খোঁজ
- **ঘর ও ফিল্টার:** Select Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Fees Type [select: Select Facility/Karate/Nasheed/Admission (Karate)/Uniform (Karate)/Hostel Fee]; Select Class [text]
- **স্ক্রিনশট:** screenshots/forwarded-extra-fees.jpg

#### Extra Fee List  `/extra-fee-list`
- **ধরন:** ফিল্টার/খোঁজ
- **বাটন:**  (+ আইকন বাটন: দেখা/এডিট/মুছা)
- **ঘর ও ফিল্টার:** Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Section [select: Select Section]; Search Student [text]
- **স্ক্রিনশট:** screenshots/extra-fee-list.jpg

#### Collect Fees  `/collectfees`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:**  (+ আইকন বাটন: দেখা/এডিট/মুছা)
- **ঘর ও ফিল্টার:** Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Section [select: Select Section]; Search Student [text]
- **টেবিলের কলাম:** Serial | Student Name | Student ID | Class | Gender | Nationality | Religion | Father Contact
- **স্ক্রিনশট:** screenshots/collectfees.jpg

#### Fees Approval44  `/feesapproval`
- **ধরন:** তালিকা/টেবিল, অনুমোদন/প্রকাশ
- **বাটন:** Approve Fees
- **টেবিলের কলাম:** Student ID | Student Name | Total Payable | Paid | Mode | Payment Date | Collected By | Action
- **এখন দেখা যাচ্ছে:** 11টি সারি
- **স্ক্রিনশট:** screenshots/feesapproval.jpg

#### Collected Fees  `/received-fees`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:** Submit
- **ঘর ও ফিল্টার:** Start Date [date]; End Date [date]; Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Section [select: Select Section]; Fees Type [select: Select/Admission Fee/Session Fee/Tuition Fee/Transport (Pick & Drop)/Transport (Drop)]; Payment Mode [select: All/Bank/Cash/Other]
- **স্ক্রিনশট:** screenshots/received-fees.jpg

#### Quick Collection  `/quick-collection`
- **ধরন:** ফিল্টার/খোঁজ
- **ঘর ও ফিল্টার:** Select Session [select: Select Session/2025-2026/2026-2027/2027-2028/2028-2029/2029-2030]; Select Session [text]
- **স্ক্রিনশট:** screenshots/quick-collection.jpg

#### Payment Receipt  `/receive-payment`
- **ধরন:** ফিল্টার/খোঁজ, প্রিন্ট
- **বাটন:** Submit, Print Receipt
- **ঘর ও ফিল্টার:** Start Date [date]; End Date [date]; Student Id* [text]
- **স্ক্রিনশট:** screenshots/receive-payment.jpg

#### Fees Due Report  `/fees-due-report`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:** Send SMS
- **ঘর ও ফিল্টার:** Start Month [month]; End Month [month]; Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Section [select: Select Section]
- **টেবিলের কলাম:** Student ID | Student Name | Class | Section | Fees Months | Last Payment | Due | Last Payment Date | Due amount ▲ | Fees
- **এখন দেখা যাচ্ছে:** 163টি সারি
- **স্ক্রিনশট:** screenshots/fees-due-report.jpg

### ৩.15 Fees Discount

> ছাড়ের ধরন তৈরি, ছাত্রকে ছাড় দেওয়া আর আর্থিক সহায়তা।

#### Discount Type  `/discounttype`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Discount Type [text]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** Discount Type | Action
- **এখন দেখা যাচ্ছে:** 8টি সারি
- **স্ক্রিনশট:** screenshots/discounttype.jpg

#### Discount Assign  `/discountassign`
- **ধরন:** এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Assign
- **ঘর ও ফিল্টার:** Class [select: Select Class/PG/Nursery/KG/Grade 1/Grade 2]; Section [select: Select Section]; Discount Type [select: Select Discount Type/Employee Discount/Siblings Discount/Special Discount/Tuition Fee Waiver/School Supplies]; Applicable For [select: Select Applicable Type/Admission Fee/Session Fee/Tuition Fee/Transport (Pick & Drop)/Transport (Drop)]; % [radio]; Fixed Amount [radio]; Amount [text]; Are You Sure to Submit? [checkbox]
- **স্ক্রিনশট:** screenshots/discountassign.jpg

#### Financial Aid  `/financialaid`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **ঘর ও ফিল্টার:**  [select: Select/PG/Nursery/KG/Grade 1/Grade 2];  [select: Select/Employee Discount/Siblings Discount/Special Discount/Tuition Fee Waiver/School Supplies]; Search... [text]
- **টেবিলের কলাম:** Student ID | Student Name | Discount Type | Applicable For | Amount | Status | Action
- **এখন দেখা যাচ্ছে:** 11টি সারি
- **স্ক্রিনশট:** screenshots/financialaid.jpg

### ৩.16 Expenses

> খরচ যোগ করা, খরচের খাত আর খরচ অনুমোদন।

#### Add Expense  `/addexpense`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Date [date]; Expense Head [select: Select/Advertising & Marketing/Asset Purchase/Books & Notebooks/Cleaning & Hygiene/Daily Meal Expenses]; Sub Expense Head [select: No Sub Head]; Expense Type [text]; Expense To [text]; Campus [select: /Campus-1/Old Campus]; Payment Mode [select: Select/Cash/Bank/Other]; Description [text]; Amount [number]; Are You Sure to Submit? [checkbox];  [select: All Expense Heads/Advertising & Marketing/Asset Purchase/Books & Notebooks/Cleaning & Hygiene/Daily Meal Expenses];  [select: All Sub Expense Heads];  [date];  [date]
- **টেবিলের কলাম:** Sl | Parent Head | Sub Expense Head | Expense To | Type | Description | Date ▲ | Campus ▲ | Amount | Mode ▲ | Status | Action
- **এখন দেখা যাচ্ছে:** 2টি সারি
- **স্ক্রিনশট:** screenshots/addexpense.jpg

#### Expense Head  `/expensehead`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Expense Head [text]; Add as sub_expense head [checkbox]; Expense Type [select: Select/OPEX/CAPEX]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** Sl | Head | Sub Head | status | Note | ID | Expense Head | Parent Head | Type | Status | Action
- **এখন দেখা যাচ্ছে:** 37টি সারি
- **স্ক্রিনশট:** screenshots/expensehead.jpg

#### Approve Expense  `/approveexpense`
- **ধরন:** অনুমোদন/প্রকাশ
- **বাটন:** Approve
- **স্ক্রিনশট:** screenshots/approveexpense.jpg

### ৩.17 Income

> ছাত্রদের থেকে আয় আর সাধারণ আয়, আয়ের খাত আর অনুমোদন।

#### Student Income  `/studentincome`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Date [date]; Income Head [select: Select/Diary/Copies/School Cap/ID Card/Parent Card]; ID [text]; Class [text]; Section [text];  [text];  [select: Select a Product]; Qty [text]; Payment Mode [select: Select/Cash/Bank/Other]; Campus [select: /Campus-1/Old Campus]; Note [text]; Amount [number]; Are You Sure to Submit? [checkbox]; Search [text]
- **টেবিলের কলাম:** Sl | Product | QTY | Amount | Action | Type | Description | Student ID | Date | Session | Income Head | Campus | Mode | Name | Quantity
- **এখন দেখা যাচ্ছে:** 2টি সারি
- **স্ক্রিনশট:** screenshots/studentincome.jpg

#### General Income  `/generalincome`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** add
- **ঘর ও ফিল্টার:** Date [date]; Income Head [select: Select]; Received by [text]; Payment Mode [select: Select/Cash/Bank/Other]; Campus [select: /Campus-1/Old Campus]; Note [text]; Amount [number]; Are You Sure to Submit? [checkbox]; Search... [text]
- **টেবিলের কলাম:** Type | Description | Date | Expense Head | Campus | Amount | Mode
- **স্ক্রিনশট:** screenshots/generalincome.jpg

#### Income Head  `/incomehead`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Income Head [text]; Income Type [select: Select/Student/General]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** Sl | Head | Type | Status | Note | ID | Income Head | Income Type | Action
- **এখন দেখা যাচ্ছে:** 25টি সারি
- **স্ক্রিনশট:** screenshots/incomehead.jpg

#### Approve Income2  `/approveincome`
- **ধরন:** তালিকা/টেবিল, অনুমোদন/প্রকাশ
- **বাটন:** Approve
- **টেবিলের কলাম:** Type ▲ | Description | Date ▲ | Expense Head | Campus ▲ | Amount | Mode ▲ | Status | Approve
- **এখন দেখা যাচ্ছে:** 3টি সারি
- **স্ক্রিনশট:** screenshots/approveincome.jpg

### ৩.18 Store & Inventory

> স্টোর: ক্রেতা, পণ্য, বিক্রি ও ইনভয়েস, সরবরাহকারী, কেনাকাটা, বিল আর স্টকের তালিকা।

#### Customer  `/Customer`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Customer [text]; Address [text]; Delivery Address [text]; Mobile Number [text]; Whatsapp Number [text]; Delivery Number [text]; District [text]; Email [email]; Police Station [text]; Notes [textarea]
- **স্ক্রিনশট:** screenshots/Customer.jpg

#### Product Info  `/addproduct`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Product Name [text]; Product Description [text]
- **টেবিলের কলাম:** SL | Product ID | Product Name | Product Description | Action
- **এখন দেখা যাচ্ছে:** 90টি সারি
- **স্ক্রিনশট:** screenshots/addproduct.jpg

#### Product Sale  `/addquotation`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:** Add, Proceed to Payment
- **ঘর ও ফিল্টার:** Select Customer (Search mobile number /  [text]; Quotation No [text]; Date [text]; Sl (Auto) [text]; Item Name [select: Choose an item]; Item Description [text]; Qty [number]; Price [number]; Discount [number]; Total Amount [text];  [number];  [select: ৳/%]; Are you sure you want to submit? Please  [checkbox]
- **স্ক্রিনশট:** screenshots/addquotation.jpg

#### Product Sale List  `/Quotation`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **ঘর ও ফিল্টার:** Search... [text]
- **টেবিলের কলাম:** SL | Quotation ID | Type | Requester Name | Designation | Campus | Status | Create Date | Expected Date
- **স্ক্রিনশট:** screenshots/Quotation.jpg

#### Invoice  `/Invoice`
- **ধরন:** তালিকা/টেবিল
- **টেবিলের কলাম:** SL | Quotation ID | Type | Requester Name | Designation | Campus | Status | Create Date | Expected Date
- **স্ক্রিনশট:** screenshots/Invoice.jpg

#### Vendor  `/Vendor`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Vendor Name * [text]; Address * [text]; Mobile Number * [text]; Whatsapp Number [text]; District [text]; Email * [email]; Police Station [text]; Notes [textarea]
- **স্ক্রিনশট:** screenshots/Vendor.jpg

#### Product Purchase  `/ProductPurchase`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:** Add, Proceed to Payment
- **ঘর ও ফিল্টার:** Select vendor (Search mobile number / na [text]; Purchase No [text]; Date [text]; Sl (Auto) [text]; Item Name [select: Choose an item/A4 Paper/A4 Colour Paper/A4 Paper (Sheet)/Pencil 2B/Eraser]; Item Description [text]; Qty [number]; Price [number]; Discount [number]; Total Amount [text];  [number];  [select: ৳/%]; Are you sure you want to submit? Please  [checkbox]
- **স্ক্রিনশট:** screenshots/ProductPurchase.jpg

#### Purchase History  `/ProductList`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **ঘর ও ফিল্টার:** Search... [text]
- **টেবিলের কলাম:** SL | Product Id | Customer Name | Discount | Qty | Discount Type | Total Amount | Create Date
- **স্ক্রিনশট:** screenshots/ProductList.jpg

#### Billing  `/Billing`
- **ধরন:** তালিকা/টেবিল
- **টেবিলের কলাম:** SL | Quotation ID | Type | Requester Name | Designation | Campus | Status | Create Date | Expected Date
- **স্ক্রিনশট:** screenshots/Billing.jpg

#### Store products  `/products`
- **ধরন:** তালিকা/টেবিল
- **টেবিলের কলাম:** SL | Product Id | Item Name | Description | Qty | Buying Price | Selling Price
- **স্ক্রিনশট:** screenshots/products.jpg

### ৩.19 Procurement

> কেনাকাটার পুরো ধাপ: চাহিদাপত্র → তুলনামূলক বিবরণী (CS) → অর্ডার → FR → SP, সাথে কে কী করেছে তার রেকর্ড (অডিট)।

#### Make Requisition  `/makerequisition`
- **ধরন:** ফাইল আপলোড, এন্ট্রি ফর্ম
- **বাটন:** Add, Add More, Save & Submit
- **ঘর ও ফিল্টার:** Requisition Type [select: Select/Academic/Admin]; Requester Name [text]; Designation [text]; Campus [select: /Campus-1/Old Campus]; Specific Location* [text]; Sl [text]; Item [text]; Item Description [text]; Quantity [number]; Priority [select: Select/Urgent/Regular]; Expected Date [date]; Add Documents [file]; Are you sure you want to submit? Please  [checkbox]
- **স্ক্রিনশট:** screenshots/makerequisition.jpg

#### Requisition List  `/requisitionlist`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **ঘর ও ফিল্টার:** Search... [text]
- **টেবিলের কলাম:** SL | Requisition ID | Type | Requester Name | Designation | Campus | Status | Create Date | Expected Date
- **স্ক্রিনশট:** screenshots/requisitionlist.jpg

#### Suppliers  `/suppliers`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Supplier Category [text]; Supplier Name [text]; Supplier Phone [text]; Supplier Email [email]; Supplier Location [text]; Supplier's POC [text]; Supplier's POC Phone [text]
- **টেবিলের কলাম:** S. Name | Phone | Location | POC
- **এখন দেখা যাচ্ছে:** 6টি সারি
- **স্ক্রিনশট:** screenshots/suppliers.jpg

#### CS Generation  `/csgenerate`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:** Supplier 1, Supplier 2, Supplier 3, Add Item, Submit
- **ঘর ও ফিল্টার:** MR ID [select: Select]; Generate Date [date]; CS ID [text]; Choose Item [select: Select]; Description [text]; Quantity [number]; Unit [select: Select/Piece/Killogram]; Supplier's Name 1 [select: Select/ABC Tech/123 Tech/XYZ TECH/Green Printers/Nila Decorator]; Brand / Origin 1 [text]; Quoted Price 1 [text]; Delivery Time 1 [text]
- **স্ক্রিনশট:** screenshots/csgenerate.jpg

#### CS List  `/cslist`
- **ধরন:** তালিকা/টেবিল
- **টেবিলের কলাম:** SL | CS ID | Requisition ID | Total Items | Status | Create Date | Action
- **এখন দেখা যাচ্ছে:** 7টি সারি
- **স্ক্রিনশট:** screenshots/cslist.jpg

#### Generate Order  `/generateorder`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:** Add, + Add, Save & Submit
- **ঘর ও ফিল্টার:** PO Type [select: Select/Purchase Order/Work Order]; PO Date [date]; CS ID [select: Select/7935b6517e/7996218c6e/c3c57059b7/5fddd7219a/a12190c12c]; MR ID [select: Select]; Supplier [select: Select/ABC Tech/123 Tech/XYZ TECH/Green Printers/Nila Decorator]; Location [text]; Contact [text]; POC [text]; Expected Start Date [date]; Expected End Date [date]; Sl [text]; Item [select: Select]; Item Description [text]; Brand [text]; Quantity [number]; Amount [number]; VAT [number]; Tax [number];  [number]; Terms & Conditions [text]
- **স্ক্রিনশট:** screenshots/generateorder.jpg

#### Order List  `/orderlist`
- **ধরন:** তালিকা/টেবিল
- **টেবিলের কলাম:** PO ID | Order Type | Supplier | Start Date | End Date | Action
- **এখন দেখা যাচ্ছে:** 4টি সারি
- **স্ক্রিনশট:** screenshots/orderlist.jpg

#### Make FR  `/makefr`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:** Add, Save & Submit
- **ঘর ও ফিল্টার:** SP ID [text]; Requisition ID [select: Select]; Generate Date [date]; Expected Date [date]; Sl [text]; Item [select: Select]; Campus [select: /Campus-1/Old Campus]; Vendor [select: Select/ABC Tech/123 Tech/XYZ TECH/Green Printers/Nila Decorator]; MOP [select: Select/CHEQUE/CASH]; Amount [text]; Remark [text]
- **স্ক্রিনশট:** screenshots/makefr.jpg

#### FR List  `/fr-list`
- **ধরন:** তালিকা/টেবিল
- **টেবিলের কলাম:** FR ID | Generate Date | Expected Date | Items | Amount
- **এখন দেখা যাচ্ছে:** 3টি সারি
- **স্ক্রিনশট:** screenshots/fr-list.jpg

#### Make SP  `/makesp`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:** Add, Save & Submit
- **ঘর ও ফিল্টার:** SP ID [text]; MR ID [select: Select]; Generate Date [date]; Expected Date [date]; Sl [text]; Item [select: Select]; Campus [select: /Campus-1/Old Campus]; Vendor [select: Select/ABC Tech/123 Tech/XYZ TECH/Green Printers/Nila Decorator]; MOP [select: Select/CHEQUE/CASH]; Amount [text]; Remark [text]
- **স্ক্রিনশট:** screenshots/makesp.jpg

#### SP List  `/sp-list`
- **ধরন:** দেখার পেজ
- **স্ক্রিনশট:** screenshots/sp-list.jpg

#### Audit Trial  `/audittrial`
- **ধরন:** দেখার পেজ
- **স্ক্রিনশট:** screenshots/audittrial.jpg

### ৩.20 Budget

> বাজেট তৈরি আর বাজেটের তালিকা।

#### Budget List  `/budgetlist`
- **ধরন:** তালিকা/টেবিল
- **টেবিলের কলাম:** Budget ID | Project Name | Campus | Generate Date | Status | Action
- **এখন দেখা যাচ্ছে:** 2টি সারি
- **স্ক্রিনশট:** screenshots/budgetlist.jpg

#### Make Budget  `/makebudget`
- **ধরন:** এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add, Save & Submit
- **ঘর ও ফিল্টার:** Budget ID [text]; Program Name [text]; Number Of Guest [text]; Choose Campus [select: Select/Boys/Girls/Junior/Boys & Girls/Girls & Junior]; Generate Date [date]; Sl [text]; Purpose [text]; Unit Cost [number]; Qty [number]; Amount [text]; Details [text]; Remark [text]; Sl [text]; Purpose [text]; Unit Cost [text]; Qty [text]; Amount [text]; Details [text]; Remark [text]; Are You Sure to Submit? [checkbox]
- **স্ক্রিনশট:** screenshots/makebudget.jpg

### ৩.21 HRIS

> কর্মীদের তথ্য: পদবি, বিভাগ, আইডি কার্ড, হাজিরা ও দেরির সতর্কবার্তা, কর্মীর প্রোফাইল ও নতুন কর্মী যোগ, আর পদত্যাগের পুরো ধাপ (আবেদন → ব্যবস্থাপনা → ছাড়পত্র → পাওনা হিসাব)।

#### Title  `/title`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Title [text]
- **টেবিলের কলাম:** SL. | Title | Action
- **এখন দেখা যাচ্ছে:** 11টি সারি
- **স্ক্রিনশট:** screenshots/title.jpg

#### Designation  `/designation`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Designation [text]
- **টেবিলের কলাম:** SL. | Designation | Action
- **এখন দেখা যাচ্ছে:** 19টি সারি
- **স্ক্রিনশট:** screenshots/designation.jpg

#### Employee ID Card  `/staffIdCard`
- **ধরন:** ফিল্টার/খোঁজ
- **বাটন:**  (+ আইকন বাটন: দেখা/এডিট/মুছা)
- **ঘর ও ফিল্টার:** Employee Type [select: Select Type/Support Staff/Academic/Admin]; Department [select: Select Department/School Administration/Academic Department/Hifz Department/Human Resources & Administration/Finance & Parent Relations]; Designation [select: Select Designation/Class Teacher/Pre Hifz Teacher/Teacher/Lead Teacher/Hifz Teacher]; Search Employee [text]
- **স্ক্রিনশট:** screenshots/staffIdCard.jpg

#### Department  `/department`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Department [text]; Type [select: Select Type/Academic/Admin/Support Staff]
- **টেবিলের কলাম:** SL. | Department | Type | Action
- **এখন দেখা যাচ্ছে:** 11টি সারি
- **স্ক্রিনশট:** screenshots/department.jpg

#### Attendance  `/attandance`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:** Add Attendance
- **ঘর ও ফিল্টার:**  [date];  [date];  [month]; Employee ID/Name [text]
- **টেবিলের কলাম:** Daily Attendance Report | Employee ID | Date | Employee Name | In Time | Out Time | Late Time | Over Time
- **স্ক্রিনশট:** screenshots/attandance.jpg

#### Daily Attendance  `/daily-attandance`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **ঘর ও ফিল্টার:** Select Date [date]; Status [select: All/Late/Over Time]; Search [text]
- **টেবিলের কলাম:** Daily Attendance Report 05/10/2026 | Employee ID | Employee Name | In Time | Out Time | Late Time | Over Time
- **স্ক্রিনশট:** screenshots/daily-attandance.jpg

#### Attendance Report  `/attendance-report`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ, প্রিন্ট
- **বাটন:** Print, CSV
- **ঘর ও ফিল্টার:** Type [select: Attendance/Summary]; From [date]; To [date]
- **টেবিলের কলাম:** Attendance Report Name: undefined undefined () Designation: Date: To Total Present Days:0 Total Late Days: 0 Total Overtime Days: 0 | Date | In Time | Out Time | Late Time | Over Time | Total Working Time
- **স্ক্রিনশট:** screenshots/attendance-report.jpg

#### Late Warning  `/late-warning`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ, প্রিন্ট
- **বাটন:** Print
- **ঘর ও ফিল্টার:** Month [month]
- **টেবিলের কলাম:** Warning Report | Employee Id | Name | Designation | Department | Total late | Warning
- **স্ক্রিনশট:** screenshots/late-warning.jpg

#### Employee Info  `/staffinfo`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:**  (+ আইকন বাটন: দেখা/এডিট/মুছা)
- **ঘর ও ফিল্টার:** Campus [select: /Campus-1/Old Campus]; Title [select: Select/Academic Supervisor/Principal/Hifz-Teacher/Arabic-Teacher/General-Teacher]; Departments [select: Select Department/School Administration/Academic Department/Hifz Department/Human Resources & Administration/Finance & Parent Relations]; Designation [select: Select Designation/Class Teacher/Pre Hifz Teacher/Teacher/Lead Teacher/Hifz Teacher]; Search Staff [text]
- **স্ক্রিনশট:** screenshots/staffinfo.jpg

#### Employee Add  `/staffadd`
- **ধরন:** ফাইল আপলোড, এন্ট্রি ফর্ম
- **বাটন:** Import from CSV, Save & Submit
- **ঘর ও ফিল্টার:** Employee Type [select: Select Employee Type/Support Staff/Academic/Admin]; Employee Title [select: Select/Academic Supervisor/Principal/Hifz-Teacher/Arabic-Teacher/General-Teacher]; Employee ID Prefix [text]; Employee ID [text]; Employee File No [text]; Employee Role [select: Select/Accountant & Parents Affair's/Assistant Teacher/Chief Marketing Officer/Class Teacher/Cleaner]; Employee First Name [text]; Employee Last Name [text]; Designation [select: Select/Class Teacher/Pre Hifz Teacher/Teacher/Lead Teacher/Hifz Teacher]; Department [select: Select/School Administration/Academic Department/Hifz Department/Human Resources & Administration/Finance & Parent Relations]; School [select: Select/Early Years/Primary School]; Campus [select: /Campus-1/Old Campus]; Assigned Class [text]; Assigned Subject [select: Select Subject/Qiratul Quran/Islamic Studies/Arabic/Arabic Hand Writing/English]; Trainee Joining Date [date]; Trainee End Date [date]; Trainee Period [text]; Joining Date (Probation) [date]; Joining as Permanent [date]; Employee Image [file]; Gender [select: Select/Male/Female]; Contact Number [number]; Date of Birth [date]; E-mail [email]; Blood Group [select: Select/A+/A-/B+/B-/O+]; Educational Qualification [textarea]; Present Address [textarea]; Permanent Address [textarea]; NID/Birth Certificate Number [text]; Guardian Name [text]; Guardian Nid [text]; Guardian Contact [text]; Working Experience Form [text]; Previous Institution [text]; Special Achievement [text]; Working Hours [select: Select/Ustad-(8:00 AM-4:00 PM)/Hifz Ustad-(6:00 AM-9:00 PM)/Sr. Officer (Student Affairs)-(9:00 AM-5:00 PM)/Intern-(8:00 AM-2:00 PM)/Teacher (Girls')-(8:00 AM-2:00 PM)]; Employee Salary [number]; Performance bonus [number]; Total Yearly Leave [number]; Are you sure you want to submit? Please  [checkbox]
- **স্ক্রিনশট:** screenshots/staffadd.jpg

#### Resign Request  `/resignRequest`
- **ধরন:** এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Create
- **ঘর ও ফিল্টার:** Name [text]; ID No [text]; Last Working Day [date]; Create Date [date]; Reason of Resignation [textarea]; Head of HR [select: Select Approver]; Are You Sure to Create? [checkbox]
- **স্ক্রিনশট:** screenshots/resignRequest.jpg

#### Resign Management  `/resignManagement`
- **ধরন:** দেখার পেজ
- **স্ক্রিনশট:** screenshots/resignManagement.jpg

#### Resign Clearance  `/resignClearance`
- **ধরন:** দেখার পেজ
- **বাটন:** Add New Clearance
- **স্ক্রিনশট:** screenshots/resignClearance.jpg

#### Resign C&B  `/resignC&B`
- **ধরন:** তালিকা/টেবিল
- **বাটন:** Add New C&B
- **টেবিলের কলাম:** SL | ID | Employee Name | Designation | Department
- **স্ক্রিনশট:** screenshots/resignCandB.jpg

### ৩.22 Leave

> ছুটির আবেদন আর অনুমোদন।

#### Leave Request  `/leaverequest`
- **ধরন:** এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Create
- **ঘর ও ফিল্টার:** Name [text]; ID No [text]; Leave Type [select: Select Leave Type/Special/Annual/Early/Short]; Leave Topic [select: Select Leave Topic]; Contact Number [number]; Reason for Application [textarea]; Date [date]; Are You Sure to Create? [checkbox];  [select: Select Leave Type/Special/Annual/Early/Short]
- **স্ক্রিনশট:** screenshots/leaverequest.jpg

#### Leave Management  `/leavemanagement`
- **ধরন:** ফিল্টার/খোঁজ
- **ঘর ও ফিল্টার:** Search... [text];  [select: All Leave/Special Leave/Annual Leave/Early Leave/Short Leave]
- **স্ক্রিনশট:** screenshots/leavemanagement.jpg

### ৩.23 HRIS Letter

> কর্মীদের চিঠি: NOC, অভিজ্ঞতার সনদ আর বিদায়ী সাক্ষাৎকার।

#### Letters  `/hris-letters`
- **ধরন:** ফিল্টার/খোঁজ, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Close, See Template, ordered, bullet, Generate (+ আইকন বাটন: দেখা/এডিট/মুছা)
- **ঘর ও ফিল্টার:** Letter Type [select: Select/Show cause/Appointment/Confirmation/Warning/Terminate]; Create Date* [date]; Are You Sure to Submit? [checkbox]
- **স্ক্রিনশট:** screenshots/hris-letters.jpg

#### NOC Letter  `/NocLetter`
- **ধরন:** ফিল্টার/খোঁজ
- **বাটন:** Generate
- **ঘর ও ফিল্টার:** NOC Type [select: Select Type/NOC General/NOC Medical Purpose/NOC Abroad]; Create Date [date]; Start Date [date]; Are you sure you want to submit? [checkbox]
- **এখন দেখা যাচ্ছে:** 3টি সারি
- **স্ক্রিনশট:** screenshots/NocLetter.jpg

#### Experience Certificate  `/experience-certificate`
- **ধরন:** ফিল্টার/খোঁজ
- **বাটন:** See Template, Close, ordered, bullet, Generate (+ আইকন বাটন: দেখা/এডিট/মুছা)
- **ঘর ও ফিল্টার:** Create Date [date]; Are you sure you want to submit? [checkbox]
- **এখন দেখা যাচ্ছে:** 1টি সারি
- **স্ক্রিনশট:** screenshots/experience-certificate.jpg

#### Exit Interview  `/exit-interview`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:** Submit
- **ঘর ও ফিল্টার:**  [date]; Personal or family issue [radio]; Future study [radio]; Better job opportunity elsewhere [radio]; Internal conflict in job environment [radio]; Unacceptable Management attitude [radio]; You don't feel you have growth opportuni [radio]; Other [radio]; What do you think about our strongest po [text]; Is there any area you think we should de [text]; Extremely helpful [radio]; Helpful [radio]; Not so helpful [radio]; Discouraging behavior [radio]; Other [radio]; 1 [radio]; 2 [radio]; 3 [radio]; 4 [radio]; 5 [radio]; We consider our employees as a part of o [text]; Your suggestion to us. [text]; Are you sure you want to submit? [checkbox]
- **স্ক্রিনশট:** screenshots/exit-interview.jpg

### ৩.24 Payroll

> বেতন: ব্যাংক হিসাব, আয়কর (AIT), ভাতা, ওভারটাইম, বেতন তৈরি, সমন্বয়, আগের মাসের সাথে তুলনা আর ব্যাংকে বেতন পাঠানোর তালিকা।

#### Bank Account Management  `/bank-management`
- **ধরন:** ফিল্টার/খোঁজ
- **বাটন:** Save changes, Import from CSV
- **ঘর ও ফিল্টার:** Select Employee* [text]; Select Employee* [text]; Select Employee* [text]; Select Employee* [text]
- **স্ক্রিনশট:** screenshots/bank-management.jpg

#### AIT Management  `/ait-management`
- **ধরন:** ফিল্টার/খোঁজ
- **বাটন:** Save changes
- **ঘর ও ফিল্টার:** Exempted Ammount (%)* [number]; Exempted Ammount (%)* [number]; Exempted Ammount (%)* [select: Select Gender/Male/Female]; Exempted Ammount (%)* [number]
- **স্ক্রিনশট:** screenshots/ait-management.jpg

#### Allowance Management  `/allowance-management`
- **ধরন:** ফিল্টার/খোঁজ
- **বাটন:** Save changes
- **ঘর ও ফিল্টার:** Select Employee* [text]; Select Employee* [number]
- **স্ক্রিনশট:** screenshots/allowance-management.jpg

#### Overtime Management  `/overtime-management`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **ঘর ও ফিল্টার:** Search Employee [text]
- **টেবিলের কলাম:** Employee ID ▲ | Employee Name ▲ | Employee Type ▲ | Title ▲ | Department ▲ | Designation ▲ | Action ▲
- **এখন দেখা যাচ্ছে:** 40টি সারি
- **স্ক্রিনশট:** screenshots/overtime-management.jpg

#### AIT Report  `/ait-report`
- **ধরন:** ফিল্টার/খোঁজ
- **ঘর ও ফিল্টার:** Search... [text]; Search... [month]
- **স্ক্রিনশট:** screenshots/ait-report.jpg

#### Salary Management  `/salary-management`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:** Create
- **ঘর ও ফিল্টার:** Increament [number]; Applicable Month [month]
- **টেবিলের কলাম:** ID | Name | Previous Salary | Increament | New Salary | Applicable Month | Status
- **এখন দেখা যাচ্ছে:** 20টি সারি
- **স্ক্রিনশট:** screenshots/salary-management.jpg

#### Salary Report by HR  `/salary-report-hr`
- **ধরন:** ফিল্টার/খোঁজ
- **বাটন:** Generate, View Previous
- **ঘর ও ফিল্টার:**  [month]
- **স্ক্রিনশট:** screenshots/salary-report-hr.jpg

#### Salary Generate  `/salary-account`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ, জমার আগে নিশ্চিত করার টিক
- **বাটন:** View, Add Festival Bonus, Submit
- **ঘর ও ফিল্টার:** Fixed [month]; Fixed [month]; Are You Sure to Submit? [checkbox]
- **টেবিলের কলাম:** Sl. | ID | Name | Department | Joining Date | Designation | Total Working Days | Absent | Late | Special Leave | Half Day | Short Leave | Unauthorised Leave | Payable Days | Basic Salary | Gross Salary | Per Day salary | Additional Allowance | Festival Bonus | Total Earning | Absent Deduction | Late Deduction | Half Day Deduction | Lunch Payment | Other Deduction | Loan Adjustment | AIT | Total Deduction | Net Payable Amount | Remarks
- **স্ক্রিনশট:** screenshots/salary-account.jpg

#### Overtime Payroll  `/overtimePayroll`
- **ধরন:** ফিল্টার/খোঁজ
- **বাটন:** View
- **ঘর ও ফিল্টার:**  [month]
- **স্ক্রিনশট:** screenshots/overtimePayroll.jpg

#### Adjustment & Overtime  `/adjustmentPayroll`
- **ধরন:** ফিল্টার/খোঁজ
- **বাটন:** Generate, View Previous
- **ঘর ও ফিল্টার:**  [month]
- **স্ক্রিনশট:** screenshots/adjustmentPayroll.jpg

#### Salary Comparison  `/salary-comparison`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:** Generate Difference
- **ঘর ও ফিল্টার:**  [month];  [month]
- **টেবিলের কলাম:** Sl. | ID | Name | Department | Designation | Basic Salary | Increment | Gross Salary | Others | Total Earning | Absent Deduction | Salary Deduction | Lunch Payment | Loan Adjustment | AIT | Total Deduction | Festival Bonus | Net Payable Amount
- **স্ক্রিনশট:** screenshots/salary-comparison.jpg

#### Bank Salary  `/bank-salary`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **ঘর ও ফিল্টার:**  [month];  [select: Select Payable Type/Bank Account/Cash]
- **টেবিলের কলাম:** SL. | Employee ID | Employee Name | Designation | Department | Payable Amount
- **এখন দেখা যাচ্ছে:** 1টি সারি
- **স্ক্রিনশট:** screenshots/bank-salary.jpg

### ৩.25 Accounts

> হিসাব: ছোট নগদ খরচের নিষ্পত্তি, বিল, এক হিসাব থেকে আরেক হিসাবে টাকা সরানো, লেনদেন আর আয়-ব্যয়ের রিপোর্ট।

#### Petty Cash Settlement  `/pettycashassign`
- **ধরন:** দেখার পেজ
- **স্ক্রিনশট:** screenshots/pettycashassign.jpg

#### Purchase Bill  `/addbill`
- **ধরন:** তালিকা/টেবিল
- **বাটন:** Upload
- **টেবিলের কলাম:** grn_id ▲ | po_id | sname ▲ | cnum | billnum ▲ | gdate | Bill Image | Bill View | Action
- **এখন দেখা যাচ্ছে:** 3টি সারি
- **স্ক্রিনশট:** screenshots/addbill.jpg

#### Amount Transfer  `/amount-transfer`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Add, Submit
- **ঘর ও ফিল্টার:** Transfer Date* [date]; Transfer To [select: Select/Cash/Bank/Other]; Transfer from [select: Select/Cash/Bank/Other]; Amount [number]; Are You Sure to Submit? [checkbox];  [date];  [date]
- **টেবিলের কলাম:** Sl | Date | Transfer to | Transfer From | Amount
- **স্ক্রিনশট:** screenshots/amount-transfer.jpg

#### Transaction Accounts  `/accounting`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:** Add Account, Bank, Cash, Other, Submit
- **ঘর ও ফিল্টার:**  [date];  [date]
- **টেবিলের কলাম:** SL | Date | Payment Id | Particular | Debit | Credit | Balance
- **এখন দেখা যাচ্ছে:** 1টি সারি
- **স্ক্রিনশট:** screenshots/accounting.jpg

#### Transaction Reports  `/reports`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:** Submit
- **ঘর ও ফিল্টার:**  [date];  [date];  [select: Select/Admission Fee/Session Fee/Tuition Fee/Transport (Pick & Drop)/Transport (Drop)]
- **টেবিলের কলাম:** Sl | Payment Date | Payment Id | Student Id | Fee Type | Mode | Paid Amount
- **এখন দেখা যাচ্ছে:** 28টি সারি
- **স্ক্রিনশট:** screenshots/reports.jpg

#### Transaction Summary Report  `/RandP-Report`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:** Submit
- **ঘর ও ফিল্টার:**  [date];  [date]
- **টেবিলের কলাম:** Particular | Taka
- **এখন দেখা যাচ্ছে:** 35টি সারি
- **স্ক্রিনশট:** screenshots/RandP-Report.jpg

#### Daily Transaction Report  `/daily-transaction-report`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:** Bank Transactions, Cash Transactions, Other Transactions, Submit
- **ঘর ও ফিল্টার:**  [date];  [date]
- **টেবিলের কলাম:** SL | Date | Payment Id | Particular | Debit | Credit | Balance
- **এখন দেখা যাচ্ছে:** 1টি সারি
- **স্ক্রিনশট:** screenshots/daily-transaction-report.jpg

### ৩.26 Karz e Hassana

> কর্মীদের সুদমুক্ত ঋণ: আবেদন, অনুমোদন আর কিস্তির হিসাব।

#### Karz Request  `/karz-request`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:** Submit
- **ঘর ও ফিল্টার:** Name [text]; ID No [text]; Designation [text]; Request Date [date]; Reason [textarea]; Amount [text]; Return Period [text]; Monthly Return [text]; Are you sure you want to submit? [checkbox]
- **স্ক্রিনশট:** screenshots/karz-request.jpg

#### Karz Approvel  `/karz-approvel`
- **ধরন:** তালিকা/টেবিল
- **টেবিলের কলাম:** SL | ID | Name | Date | Reason | Super Admin | Manager | HR | View
- **এখন দেখা যাচ্ছে:** 4টি সারি
- **স্ক্রিনশট:** screenshots/karz-approvel.jpg

#### Karz Management  `/karz-management`
- **ধরন:** তালিকা/টেবিল
- **টেবিলের কলাম:** ID | Name | Date | Reason | Remaining Payment | Remaining Period | Session | View
- **এখন দেখা যাচ্ছে:** 4টি সারি
- **স্ক্রিনশট:** screenshots/karz-management.jpg

### ৩.27 Evaluation

> ৩৬০ ডিগ্রি মূল্যায়ন: বিভাগীয় প্রধান, কো-অর্ডিনেটর, শিক্ষক আর ছাত্ররা একে অপরকে মূল্যায়ন করে; HR অ্যাডমিন কর্মীদের মূল্যায়ন করে।

#### Teacher by A/HoD  `/teacher-evaluation-hod`
- **ধরন:** তালিকা/টেবিল
- **টেবিলের কলাম:** ID | Department | Evaluation By | Action
- **স্ক্রিনশট:** screenshots/teacher-evaluation-hod.jpg

#### Teacher by AC/Co-Ordinator  `/teacher-evaluation-acad-cord`
- **ধরন:** তালিকা/টেবিল
- **টেবিলের কলাম:** ID | School | Evaluation By | Action
- **স্ক্রিনশট:** screenshots/teacher-evaluation-acad-cord.jpg

#### A/HoD by Teacher  `/a-hod-evaluation-teacher`
- **ধরন:** তালিকা/টেবিল
- **টেবিলের কলাম:** ID | Department | Action
- **স্ক্রিনশট:** screenshots/a-hod-evaluation-teacher.jpg

#### AC/Co-Ordinator by Teacher  `/acad-cord-evaluation-teacher`
- **ধরন:** তালিকা/টেবিল
- **টেবিলের কলাম:** ID | School | Action
- **স্ক্রিনশট:** screenshots/acad-cord-evaluation-teacher.jpg

#### Teacher by Student  `/teacher-evaluation-student`
- **ধরন:** ফাইল আপলোড, এন্ট্রি ফর্ম, জমার আগে নিশ্চিত করার টিক
- **বাটন:** Submit
- **ঘর ও ফিল্টার:** Select Term [select: Choose Term/Mid Term/Final Term]; Select Department* [select: Choose Department/School Administration/Academic Department/Hifz Department/Human Resources & Administration/Finance & Parent Relations]; Select Class* [select: Choose Class/PG/Nursery/KG/Grade 1/Grade 2]; Select Section* [select: All Section]; Attach File* [file]; Are You Sure to Submit? [checkbox];  [select: Choose Term/Mid Term/Final Term];  [select: Choose Department/School Administration/Academic Department/Hifz Department/Human Resources & Administration/Finance & Parent Relations]
- **স্ক্রিনশট:** screenshots/teacher-evaluation-student.jpg

#### Admin by HR  `/admin-evaluation-hr`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম
- **বাটন:** Close (+ আইকন বাটন: দেখা/এডিট/মুছা)
- **ঘর ও ফিল্টার:**  [text];  [select: ];  [month];  [date];  [date]; Enter Evaluation Criteria [text]; Enter EXCELLENT point [text]; Enter GOOD point [text]; Enter FAIR point [text]; Enter POOR point [text]; write comment here [text]; Enter Evaluation Criteria [text]; Enter EXCELLENT point [text]; Enter GOOD point [text]; Enter FAIR point [text]; Enter POOR point [text]; write comment here [text]; Enter Evaluation Criteria [text]; Enter EXCELLENT point [text]; Enter GOOD point [text]; Enter FAIR point [text]; Enter POOR point [text]; write comment here [text]; Enter Evaluation Criteria [text]; Enter EXCELLENT point [text]; Enter GOOD point [text]; Enter FAIR point [text]; Enter POOR point [text]; write comment here [text]; Enter Evaluation Criteria [text]; Enter EXCELLENT point [text]; Enter GOOD point [text]; Enter FAIR point [text]; Enter POOR point [text]; write comment here [text]; Enter Evaluation Criteria [text]; Enter EXCELLENT point [text]; Enter GOOD point [text]; Enter FAIR point [text]; Enter POOR point [text]
- **টেবিলের কলাম:** Form ID | Employee ID | Employee Name | Evaluation Month | Create Date | Expected Share Date | Principal Approval | Action
- **এখন দেখা যাচ্ছে:** 37টি সারি
- **স্ক্রিনশট:** screenshots/admin-evaluation-hr.jpg

### ৩.28 Recruitment

> নিয়োগ: লোক চেয়ে আবেদন, প্রার্থীদের তালিকা, প্রার্থী যাচাই আর জমা থাকা CV।

#### Recruitment Request  `/recruitmentRequest`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম
- **বাটন:** Submit
- **ঘর ও ফিল্টার:** Requester Name [text]; Designation [text]; Employee Type [select: Select/Support Staff/Academic/Admin]; Department Name [select: Select/School Administration/Academic Department/Hifz Department/Human Resources & Administration/Finance & Parent Relations]; Number of Employee [number]; Deadline [date]
- **টেবিলের কলাম:** Department Name | Employee Type | Number of Employees | Deadline | Status
- **এখন দেখা যাচ্ছে:** 2টি সারি
- **স্ক্রিনশট:** screenshots/recruitmentRequest.jpg

#### Recruitment Applicant List  `/recruitmentApplicantList`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম
- **ঘর ও ফিল্টার:**  [select: Select Department/School Administration/Academic Department/Hifz Department/Human Resources & Administration/Finance & Parent Relations];  [select: Pending/Call for Interview/Interview Done/Recruited/Not Recruited]; Search... [text];  [select: Pending/Call for Interview/Interview Done/Recruited/Not Recruited];  [select: Select Employee];  [select: Pending/Call for Interview/Interview Done/Recruited/Not Recruited];  [select: Select Employee]
- **টেবিলের কলাম:** Added By | Applicant Name | Apply For | Type | Department | CV | Date | Care of | Status | Feedback | Evaluated By | Evaluation
- **এখন দেখা যাচ্ছে:** 2টি সারি
- **স্ক্রিনশট:** screenshots/recruitmentApplicantList.jpg

#### Applicant Evolution  `/recruitmentApplicantEvolution`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম
- **বাটন:** Close (+ আইকন বাটন: দেখা/এডিট/মুছা)
- **ঘর ও ফিল্টার:** Search... [text]; Enter Answer here... [date]; Enter Answer here... [date]; Enter Answer here... [date]; Enter Answer here... [date]; Enter Answer here... [date]; Enter Answer here... [text]; Enter Answer here... [text]; Enter Answer here... [textarea]; Enter Answer here... [number]; answer [radio]; answer [radio]; Enter Answer here... [textarea]; Enter Answer here... [textarea];  [text];  [text];  [text];  [text];  [text];  [text];  [text];  [text];  [text];  [text];  [text];  [number];  [number];  [number];  [text];  [textarea];  [textarea];  [textarea];  [text];  [textarea];  [textarea];  [textarea];  [textarea];  [textarea];  [textarea];  [text]
- **টেবিলের কলাম:** Added By | Applicant Name | Apply For | Type | Department | CV | Date | Status | Evolution
- **এখন দেখা যাচ্ছে:** 36টি সারি
- **স্ক্রিনশট:** screenshots/recruitmentApplicantEvolution.jpg

#### CV Bank  `/cvBank`
- **ধরন:** ফাইল আপলোড, তালিকা/টেবিল, এন্ট্রি ফর্ম
- **বাটন:** Submit
- **ঘর ও ফিল্টার:** Applicant Name [text]; Apply For [text]; Department Name [select: Select/School Administration/Academic Department/Hifz Department/Human Resources & Administration/Finance & Parent Relations]; Recruitment Type [select: Teacher/Staff/Adminstration]; Applicant CV [file]; Date [date]; Care Of [text]; Search... [text]
- **টেবিলের কলাম:** Applicant Name | Apply For | Type | Department | CV | Date | Care of
- **স্ক্রিনশট:** screenshots/cvBank.jpg

### ৩.29 Events Record

> ইভেন্ট তৈরি আর ইভেন্টের তালিকা।

#### Events List  `/events-list`
- **ধরন:** দেখার পেজ
- **স্ক্রিনশট:** screenshots/events-list.jpg

#### Create Events  `/make-event`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:** Add, Save & Submit
- **ঘর ও ফিল্টার:** Event ID [text]; Event Name [text]; Event Start Date [date]; Event End Date [date]; Location [text]; Event Purpose [text]; SL [text]; Particular [text]; Date/Time [datetime-local]; Assigned Person [text]; Assigned Location [text]; Are you sure you want to submit? Please  [checkbox]
- **স্ক্রিনশট:** screenshots/make-event.jpg

### ৩.30 Transport

> গাড়ির রুট তৈরি আর ছাত্রদের রুটে বসানো।

#### Make Route  `/make-route`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:** Manage Checkpoints, Add More Checkpoint
- **ঘর ও ফিল্টার:** Route Name [text]; Description [text]; Start Address [text]; End Address [text]; Pick-up Time [time]; Drop-off Time [time]; Supervisor [select: -- Select Supervisor --/Rooh International School (Admin)/Farzana Chowdhury (Lead Teacher)/Ajmin Akter (Teacher)/Abdullah Al Bahar (Hifz Teacher)/Hafijur Rohman Sabit (Pre Hifz Teacher)]; Checkpoints [select: -- Select Checkpoint --]
- **স্ক্রিনশট:** screenshots/make-route.jpg

#### Asign Route  `/assign-route`
- **ধরন:** ফিল্টার/খোঁজ
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Select Employee [select: Selete/Rooh International School  - 2026/Farzana Chowdhury - 21104/Ajmin Akter - 21117/Abdullah Al Bahar - 22110/Hafijur Rohman Sabit - 22112]; Route [select: Selete]
- **স্ক্রিনশট:** screenshots/assign-route.jpg

### ৩.31 Daily Task

> কাজ দেওয়া, কাজ দেখা আর কাজ ব্যবস্থাপনা।

#### Add Task  `/add-task`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:** Add task
- **ঘর ও ফিল্টার:** Create Date [text]; Name [text]; Designation [text]; Task [text]; Remark [text]
- **স্ক্রিনশট:** screenshots/add-task.jpg

#### Task View  `/task-view`
- **ধরন:** দেখার পেজ
- **স্ক্রিনশট:** screenshots/task-view.jpg

#### Task Management  `/task-mgmt`
- **ধরন:** ফিল্টার/খোঁজ
- **বাটন:** Filter
- **ঘর ও ফিল্টার:** Select Employee [select: Choose Employee/Rooh International School  - 2026/Farzana Chowdhury - 21104/Ajmin Akter - 21117/Abdullah Al Bahar - 22110/Hafijur Rohman Sabit - 22112]; Date [date]
- **স্ক্রিনশট:** screenshots/task-mgmt.jpg

### ৩.32 Settings

> মূল সেটিংস: স্কুলের তথ্য, গ্রেডিং, রোল ও অনুমতি, সেশন, ক্যাম্পাস, ইউজার, আইডির শুরুর অক্ষর আর কর্মীদের হাজিরার সময়।

#### School  `/school`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:** Add
- **ঘর ও ফিল্টার:** School Name [text]
- **টেবিলের কলাম:** ID | School | Action
- **এখন দেখা যাচ্ছে:** 3টি সারি
- **স্ক্রিনশট:** screenshots/school.jpg

#### Grading Settings  `/gradesettings`
- **ধরন:** এন্ট্রি ফর্ম
- **বাটন:** Submit
- **ঘর ও ফিল্টার:** School Type [select: Select School Type/Early Years/Primary School]; Class [select: Select Class]; Minimum Number [number]; Maximum Number [number]; Grade [text]; Performance [text]; Description [textarea]
- **স্ক্রিনশট:** screenshots/gradesettings.jpg

#### Role  `/userroleadd`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Role [text]
- **টেবিলের কলাম:** SL | Role | Action
- **এখন দেখা যাচ্ছে:** 11টি সারি
- **স্ক্রিনশট:** screenshots/userroleadd.jpg

#### Session Settings  `/sessionsettings`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:** Change Active Session
- **ঘর ও ফিল্টার:** Active Session [select: 2025-2026/2026-2027/2027-2028/2028-2029/2029-2030/2030-2031]
- **টেবিলের কলাম:** # | Session | Status
- **এখন দেখা যাচ্ছে:** 10টি সারি
- **স্ক্রিনশট:** screenshots/sessionsettings.jpg

#### Campus  `/campus`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Campus Name [text]
- **টেবিলের কলাম:** ID | Campus | Action
- **এখন দেখা যাচ্ছে:** 3টি সারি
- **স্ক্রিনশট:** screenshots/campus.jpg

#### User Settings  `/usersettings`
- **ধরন:** তালিকা/টেবিল, এন্ট্রি ফর্ম
- **বাটন:** Import from CSV, Add
- **ঘর ও ফিল্টার:** Employee Full Name [text]; Employee Type [text]; Employee Mobile [text]; Campus [select: /Campus-1/Old Campus]; Employee Email [email]; Set Username [text]; Set Password [password]; Role [select: Select Role/Accountant & Parents Affair's/Assistant Teacher/Chief Marketing Officer/Class Teacher/Cleaner]
- **টেবিলের কলাম:** Employee ID | Username | Role | Action
- **এখন দেখা যাচ্ছে:** 21টি সারি
- **স্ক্রিনশট:** screenshots/usersettings.jpg

#### User Id Prefix  `/userPrefix`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:** Add
- **ঘর ও ফিল্টার:** Type [select: Select Type/Employee/Student]; Prefix [text]
- **টেবিলের কলাম:** Type | Prefix | Session | Action
- **এখন দেখা যাচ্ছে:** 3টি সারি
- **স্ক্রিনশট:** screenshots/userPrefix.jpg

#### Employee Attendance Period  `/employee-attendance-period`
- **ধরন:** তালিকা/টেবিল, ফিল্টার/খোঁজ
- **বাটন:** Submit
- **ঘর ও ফিল্টার:** Period Name [text]; Start Time [time]; End Time [time]
- **টেবিলের কলাম:** # | Period Name | Start Time | End Time | Session | Action
- **এখন দেখা যাচ্ছে:** 8টি সারি
- **স্ক্রিনশট:** screenshots/employee-attendance-period.jpg

## ৪. নতুন ERP বানানোর পরামর্শ ও ধাপ

1. **প্রথম ধাপ (মূল কাঠামো):** লগইন ও রোল, সেটিংস (স্কুল, ক্যাম্পাস, সেশন, ক্লাস, সেকশন, বিষয়), ছাত্রের তথ্য, কর্মীর তথ্য।
2. **দ্বিতীয় ধাপ (পড়াশোনা):** হাজিরা, হোমওয়ার্ক ও ক্লাসওয়ার্ক, রুটিন, পরীক্ষা, রেজাল্ট ও প্রমোশন, হিফজ ও আরবি অগ্রগতি।
3. **তৃতীয় ধাপ (টাকা-পয়সা):** ফি-এর কাঠামো, আদায়, ছাড়, রসিদ, বকেয়া, আয়-ব্যয়, হিসাব।
4. **চতুর্থ ধাপ (HR):** ছুটি, বেতন, মূল্যায়ন, নিয়োগ, চিঠি, কর্জে হাসানা।
5. **পঞ্চম ধাপ (অন্যান্য):** ভর্তি, ফ্রন্ট অফিস, লাইব্রেরি, স্টোর, কেনাকাটা, বাজেট, পরিবহন, ক্লাব, সার্টিফিকেট, দৈনিক কাজ।
6. **শেষ ধাপ:** পুরনো ডেটা আনা (ছাত্র, কর্মী, ফি), অভিভাবকের পোর্টাল, SMS আর অনলাইনে ফি দেওয়া।
