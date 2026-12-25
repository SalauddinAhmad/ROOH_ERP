# নতুন পিসি বা নতুন Claude অ্যাকাউন্টে কাজ চালু করা

**GitHub-এর `SalauddinAhmad/ROOH_ERP` repo-ই মূল কপি, কোনো পিসি নয়।** কোড, নিয়ম, ডিজাইন, কাজের ইতিহাস ও Claude-এর নির্দেশনা সব এখানে আছে। তাই পিসি বা Claude অ্যাকাউন্ট বদলালে শুধু এই repo নিলেই কাজ আগের জায়গা থেকে চলে।

## ১. একবারের সেটআপ (Windows)

PowerShell খুলে একটি একটি করে চালান:

```powershell
winget install --id Git.Git -e
```
```powershell
winget install --id GitHub.cli -e
```
```powershell
winget install --id OpenJS.NodeJS.LTS -e
```
```powershell
winget install --id Oven-sh.Bun -e
```
```powershell
winget install --id Python.Python.3.12 -e
```
```powershell
winget install --id Anthropic.Claude -e
```

এরপর PowerShell বন্ধ করে আবার খুলুন, না হলে নতুন command পাওয়া যাবে না। Python লাগে শুধু Claude-এর skill আপডেটের জন্য।

## ২. GitHub-এ login ও repo নামানো

```powershell
gh auth login
```

GitHub.com → HTTPS → browser দিয়ে login। Repo private, তাই যে GitHub অ্যাকাউন্টের অনুমতি আছে সেটি দিয়েই login করতে হবে।

```powershell
gh repo clone SalauddinAhmad/ROOH_ERP "$HOME\Documents\ROOH_ERP" -- -b chore/dev-setup
```

শেষের `-- -b chore/dev-setup` বাদ দেবেন না। বাদ দিলে `main` নামে, যেটি live site-এর branch, আর Windows-এ ফাইলের line ending-ও ভুল থাকে।

`Remote branch chore/dev-setup not found` দেখালে branch-টি `main`-এ merge হয়ে মুছে গেছে; তখন ওই শেষ অংশ ছাড়া clone করুন। নতুন কাজের আগে Claude নতুন branch খুলবে।

**পিসিতে আগে থেকে পুরোনো কপি থাকলে সেটি মুছবেন না, তার ওপর clone-ও করবেন না।** সেখানে GitHub-এ না পাঠানো কাজ থাকতে পারে। নতুন ফোল্ডারে clone করুন, তারপর Claude-কে পুরোনো ফোল্ডারটি মিলিয়ে দেখতে বলুন।

এরপর ওই ফোল্ডারে যান:

```powershell
cd "$HOME\Documents\ROOH_ERP"
```

Commit-এ আপনার নাম বসাতে নতুন পিসিতে একবার (নিজের নাম ও GitHub-এর email দিন):

```powershell
git config --global user.name "আপনার নাম"
```
```powershell
git config --global user.email "আপনার GitHub email"
```

## ৩. কোন branch

- `main` = live site। **`main`-এ push বা merge হলেই live site-এ deploy শুরু হয়।**
- চলমান কাজ আলাদা branch-এ থাকে। কোন branch-এ কাজ চলছে তা [CLAUDE_HANDOVER.md](CLAUDE_HANDOVER.md)-এর শুরুতে লেখা থাকে।
- **Lovable-এ আর কোনো বদল করবেন না।** সেখানকার বদল এখন আর এই repo-তে আসে না।

## ৪. চালানো ও পরীক্ষা

```powershell
bun install
```
```powershell
bun run dev --port 8080 --strictPort
```

Browser-এ `http://localhost:8080` খুলুন। পরীক্ষার command:

| কাজ | Command |
|---|---|
| টেস্ট | `bunx vitest run` (`bun test` নয়) |
| Type পরীক্ষা | `bunx tsc --noEmit` |
| Skill ঠিক আছে কি না | `python .claude/skills/school-erp/scripts/sync.py --check` |

নিজের পিসিতে database লাগে না। `/api/health`-এ `not-configured` দেখালে সেটি স্বাভাবিক; তখন demo login চলে। Server চালুর পর প্রথম click কাজ না করলে আবার click করুন।

## ৫. নতুন Claude অ্যাকাউন্টে কাজ ধরা

1. Claude app-এ নতুন অ্যাকাউন্টে login করে Code অংশে `ROOH_ERP` ফোল্ডারটি খুলুন। Folder trust ও hook-এর অনুমতি চাইলে দিন।
2. প্রথম message হিসেবে এটি দিন:

> আগে দেখো `chore/dev-setup` branch-টি GitHub-এ আছে কি না; থাকলে সেটিতে যাও। তারপর CLAUDE.md, docs/CLAUDE_HANDOVER.md এবং school-erp skill-এর progress-log পড়ো। কোন branch-এ আছি আর কাজ কোথায় থেমেছে তা বাংলায় বলো, তারপর পরের ধাপ থেকে শুরু করো। Design ও branding বদলাবে না।

পুরোনো অ্যাকাউন্টের chat নতুন অ্যাকাউন্টে যায় না। তাই যা মনে রাখা দরকার তা chat-এ নয়, repo-তে লিখে push করতে হয়।

## ৬. যা ইচ্ছা করেই GitHub-এ নেই

| কী | কোথায় থাকে | নতুন পিসিতে কী করবেন |
|---|---|---|
| `.env` (database password, পরে SMS key) | শুধু VPS-এ | কিছু না। পিসিতে আনবেন না। |
| VPS-এ ঢোকার SSH key | যে পিসিতে তৈরি, শুধু সেখানে | Claude-কে বলুন: "VPS-এর জন্য নতুন SSH key বানাও, শুধু public key আমাকে দাও, আর কোথায় বসাব দেখাও।" Private key কাউকে দেবেন না। |
| Deploy-এর গোপন তথ্য | GitHub-এ `ROOH_ERP` repo → Settings → Secrets and variables → Actions | কিছু না, পিসি বদলালে এগুলো বদলায় না। |
| Hostinger, GitHub ও Claude-এর password | আপনার password manager | নিজে login করুন। |
| Browser-এর demo data | যে browser-এ লেখা হয়েছে | যায় না, এগুলো পরীক্ষার data। |
| `node_modules`, `.output` | প্রতি পিসিতে তৈরি হয় | `bun install` দিলেই হয়। |

GitHub অ্যাকাউন্টই এখন সবচেয়ে গুরুত্বপূর্ণ চাবি। তাতে two-factor login চালু রাখুন এবং recovery code নিরাপদ জায়গায় রাখুন।

## ৭. প্রতিদিনের নিয়ম

- কাজ শুরুর আগে `git pull`।
- কাজ শেষে commit ও push। Push না হলে কাজটি শুধু ওই পিসিতেই আছে।
- একই branch-এ দুই পিসিতে একসঙ্গে কাজ নয়।
- Push করা ইতিহাস বদলানো বা force push নয়।
- Password, key বা ছাত্রছাত্রীর আসল তথ্য কখনো commit নয়।

## ৮. কোনো পিসি ছাড়ার আগে

ক্রম মেনে করুন। একটি ধাপ শেষ না হলে পরেরটিতে যাবেন না।

1. Claude-কে বলুন: "সব branch, stash ও commit না করা ফাইল দেখো। GitHub-এ না যাওয়া কিছু থাকলে তার branch-এ commit ও push করো, তারপর GitHub-এর সঙ্গে মিলিয়ে নিশ্চিত করো।"
2. নতুন পিসিতে project নামিয়ে একবার চালিয়ে দেখুন। সেই সুযোগ না থাকলে অন্তত GitHub-এর website-এ branch ও শেষ commit দেখে নিন।
3. **ধাপ ১-এ "সব GitHub-এ আছে" নিশ্চিত হলে তবেই** project ফোল্ডারটি মুছুন।
4. ওই পিসির SSH key VPS-এ যোগ করা থাকলে সরান। তার আগে নিশ্চিত হোন যে নতুন পিসি থেকে বা Hostinger panel থেকে VPS-এ ঢোকা যায়। **GitHub Actions যে key দিয়ে deploy করে সেটি সরাবেন না**, সরালে deploy বন্ধ হয়ে যাবে।
5. GitHub (`gh auth logout`), Claude, Hostinger এবং browser থেকে logout করুন।
