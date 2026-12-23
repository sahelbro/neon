# Neon Exam: Setup (phone browser থেকেই)

Website থাকবে GitHub Pages-এ, data থাকবে Firebase-এ (free Spark plan)। Phone-এ কোনো menu না পেলে browser-এর "Desktop site" চালু করো।

## A. Firebase
1. console.firebase.google.com > **Create project** (নাম: neon-exam)। Analytics বন্ধ রাখতে পারো।
2. **Authentication > Get started > Sign-in method**: **Anonymous** enable করো, তারপর **Email/Password** enable করো।
3. **Authentication > Users > Add user**: email `admin@neon.app`, password = তোমার **admin code** (কমপক্ষে ১০ অক্ষর, কঠিন কিছু)।
4. ওই user-এর **User UID** কপি করো।
5. **Firestore Database > Create database > Production mode**। Location: asia-south1।
6. Firestore-এর **Rules** tab-এ `firestore.rules`-এর সব লেখা paste করো, `PASTE_ADMIN_UID`-এর জায়গায় UID বসাও, **Publish** চাপো।
7. **Project settings (gear) > Your apps > Web (</>)**: app register করো। যে `firebaseConfig` দেখাবে সেখান থেকে apiKey, authDomain, projectId, appId নাও।

## B. GitHub
1. github.com > **New repository**: নাম `neon`, **Public**।
2. **Add file > Upload files**: `index.html`, `app.js`, `config.js` upload করে **Commit** করো। ফাইলের নাম হুবহু এমনই থাকতে হবে।
3. `config.js` খুলে pencil (Edit) চেপে A-7 এর মানগুলো বসিয়ে commit করো।
4. **Settings > Pages**: Source = *Deploy from a branch*, Branch = `main`, folder = `/ (root)`, **Save**।
5. কয়েক মিনিট পর link পাবে: `https://USERNAME.github.io/neon/`

## C. শেষ ধাপ
- Firebase > **Authentication > Settings > Authorized domains** > Add `USERNAME.github.io`
- Link খুলে **Admin** > তোমার admin code দাও।
- প্রথমে **Import** দিয়ে প্রশ্ন যোগ করো, তারপর **Exams** থেকে exam বানাও।
- Student-কে শুধু link-টা পাঠাও।

## Import format
```
Q: প্রশ্ন
A) এক
B) দুই
C) তিন
D) চার
Ans: B
Exp: ব্যাখ্যা

Q: বড় প্রশ্ন
Type: broad
Marks: 5
```
প্রশ্নের মাঝে একটা ফাঁকা লাইন রাখবে। Math: `$v^2=u^2+2as$`

## জেনে রাখো
- `config.js`-এর Firebase config public থাকলে সমস্যা নেই; নিরাপত্তা দেয় rules। Admin code কোনো ফাইলে লিখবে না।
- Student-এর পরিচয় ওই phone-এর browser-এ থাকে। Browser data মুছলে বা অন্য phone নিলে নতুন student হিসেবে ধরবে (আবার exam দিতে পারবে)।
- Student-এর phone-এ admin login করবে না।
- MCQ-only exam-এর result সাথে সাথে আসে। Short/broad থাকলে Admin > Check থেকে publish করতে হবে।
- নতুন submission দেখা যায় Check tab-এর সংখ্যায়; phone notification বা email নেই।
- PDF থেকে বাংলা লেখা অনেক সময় ভেঙে আসে; Preview-এ দেখে ঠিক করবে।
