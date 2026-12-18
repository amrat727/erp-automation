# Portal CMS live saves - 18 Dec 2026

Build d6d347b6, company DMC. Every change was made through the ERP screens, checked where agents see it, then put back. Baseline and final state compared: identical (only "updated at" on Branding changed).

| Area | What I did (screen) | What the agent / customer sees | Result |
|---|---|---|---|
| Branding | Edit > portal name "DM Travel Partner Portal", support phone +971 4 555 0101 > Save; then back | B2B browser tab title changed at once; vouchers print portal name + support email/phone in the footer | Works. Restored. |
| Login Slider | Add Login Photo "Dubai Marina at dusk" (company photo) > Save and Publish; then Delete icon | Not shown: the B2B sign-in page asks branding by web address; b2b.nexgenpilot.com is no company's address and DMC has none (cannot add one) | Saves/deletes fine; **owner question**: login photos and support contact never reach DMC agents |
| Storefront | Add Slide "Old Dubai by abra" > Save and Publish; then Delete | Storefront is switched off for DMC, so nobody sees it | Saves/deletes fine |
| Documents | Own Service voucher: + "For help call +971 4 555 0100." > Save and Publish; then Delete | ERP voucher (res 000695) and B2B voucher (booking #000484, agent view) both printed the sentence; after Delete both back to built-in | Works. KAN-322 (text must be HTML) |
| Email Templates | Own "Quotation follow-up" subject "Still planning ...? Your quote is waiting" > Save and Publish; preview showed it | Preview only (no email sent) | No way back to Built-in on screen: KAN-320; preview cut: KAN-321. Copy removed by admin API |

Bugs raised: KAN-320 (Medium), KAN-321 (Low), KAN-322 (Low).
