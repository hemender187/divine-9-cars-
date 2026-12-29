# WhatsApp AI agent – setup guide and progress

Free AI WhatsApp agent for THE DIVINE 9 CARS (Meta WhatsApp Cloud API + Google Gemini).
Code: `supabase/functions/whatsapp-agent/index.ts` · Database: `supabase/migrations/0023_whatsapp_agent.sql`

> Never put tokens or keys in this file, in GitHub or in chat. They live only in
> Supabase → Edge Functions → Secrets.

## Progress (29 Dec 2026)

- [x] Meta developer account + two-factor login
- [x] Meta app "Divine 9 Cars" (use case: Connect with customers through WhatsApp, Integrate with API)
- [x] New WhatsApp number added
- [x] Secret `WA_PHONE_NUMBER_ID`
- [x] Secret `WA_APP_SECRET` (Meta → App settings → Basic)
- [x] Secret `WA_TOKEN` (permanent system-user token "divine9bot", never expires)
- [ ] Secret `WA_VERIFY_TOKEN` (a word you make up; same word goes into Meta in step 5)
- [ ] Secret `GEMINI_API_KEY` (aistudio.google.com/apikey)
- [ ] Secret `GEMINI_MODEL` = `gemini-4-hydrogen`
- [ ] Step 5 – Webhook in Meta
- [ ] Step 6 – Publish the Meta app
- [ ] Step 7 – Test

## Step 4 – Remaining Supabase secrets
supabase.com/dashboard/project/rftxrwtluczjjubvctrz/functions/secrets → Name + Value → Save, for each:
`WA_VERIFY_TOKEN`, `GEMINI_API_KEY`, `GEMINI_MODEL`.

## Step 5 – Webhook
Meta app → Use cases → Connect on WhatsApp → Step 2. Production setup → Configure Webhooks
- Callback URL: `https://rftxrwtluczjjubvctrz.supabase.co/functions/v1/whatsapp-agent`
- Verify token: the same word as `WA_VERIFY_TOKEN`
- Verify and save, then subscribe to the **messages** field.

## Step 6 – Publish
Meta app → App settings → Basic: Privacy policy URL `https://divine9cars.com/privacy`,
category, icon → Save. Then left menu **Publish**. Real customer messages arrive only after publishing.

## Step 7 – Test
From another phone, send "Hi" to the new number. The AI replies in Hindi/English, and the
chat appears as a lead in Admin → CRM (source: whatsapp). Customers can send STOP / START.

## Useful links
- Meta app: developers.facebook.com/apps/1481718104068298/
- App secret: developers.facebook.com/apps/1481718104068298/settings/basic/
- System users: business.facebook.com/settings/system-users?business_id=1178193231458610
- Phone numbers: business.facebook.com/wa/manage/phone-numbers

## Later (optional)
- Business verification in Meta (GST / Udyam) for higher limits and green tick
- Admin view of WhatsApp chats + human takeover switch
- Missed call → WhatsApp follow-up
