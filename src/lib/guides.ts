// Short how-tos for You › Settings and help › Guides. Written for artists in
// Prague, in plain words, Czech and English side by side. Each step names the
// button as the app shows it, so keep these in step with the dictionaries.
export type Guide = { id: string; title: string; steps: string[]; note?: string };
type Bi = { cs: Guide; en: Guide };

export const GUIDES: Bi[] = [
  {
    cs: { id: "wall", title: "Jak dostat dílo na zeď kavárny", steps: [
      "Otevřete Místa › Pro vás. Jsou tu kavárny a prostory, které teď hledají umění.",
      "U místa, které se vám líbí, klepněte na Nabídnout díla, vyberte jedno až tři díla a připište krátkou zprávu.",
      "Místo odpoví ve Zprávách. Když chce vaše díla, pošle vám smlouvu: co visí, od kdy do kdy a kolik si případně nechá z prodeje.",
      "Smlouvu si přečtěte a podepište napsáním svého jména. Den věšení se vám sám zapíše do Kalendáře.",
      "Před věšením si vytiskněte štítky s QR kódem (Vy › Štítky), ať návštěvníci najdou cenu i vás.",
    ], note: "Místo ještě není na Artomangu? V Místa › Místa k oslovení klepněte na Požádat o zeď. Vaši žádost mu předáme." },
    en: { id: "wall", title: "Get a work onto a café wall", steps: [
      "Open Places › Open for you. These are cafés and spaces looking for art right now.",
      "On a place you like, tap Offer your works, pick one to three works and add a short note.",
      "The place answers in your Inbox. If it wants your works, it sends an agreement: what hangs, from when to when, and what share of a sale it keeps, if any.",
      "Read the agreement and sign by typing your name. The hang day goes into your Calendar by itself.",
      "Before hang day, print QR labels (You › Labels) so visitors find the price and you.",
    ], note: "Place not on Artomango yet? In Places › Places to ask, tap Ask for a wall. We pass your ask on." },
  },
  {
    cs: { id: "price", title: "Cena a podíl kavárny", steps: [
      "Cenu napíšete sami. Artomango si z prodeje nebere nic.",
      "Některá místa si z prodeje nechávají podíl, třeba 10 %. Vidíte ho na kartě místa ještě před nabídkou a znovu ve smlouvě.",
      "Podíl se počítá z ceny, kterou zaplatí kupující. Jak a kdy ho místu pošlete, si domluvíte ve smlouvě, obvykle po skončení výstavy.",
      "Cenu můžete kdykoli změnit. Štítky na zdi ukazují vždy aktuální cenu, protože QR kód vede na stránku díla.",
    ] },
    en: { id: "price", title: "Your price and the café's share", steps: [
      "You set the price. Artomango takes nothing from a sale.",
      "Some places keep a share of a sale, for example 10%. You see it on the place's card before you offer, and again in the agreement.",
      "The share is worked out from what the buyer pays. How and when you pass it to the place is set in the agreement, usually after the show ends.",
      "You can change a price any time. Labels on the wall always show the current price, because the QR code opens the work's page.",
    ] },
  },
  {
    cs: { id: "paid", title: "Jak dostanete zaplaceno", steps: [
      "V části Vy › Nastavení a nápověda › Platby zadejte, jak vám mají kupující platit: číslo účtu (kupující dostane QR Platbu), Revolut, odkaz Stripe nebo PayPal, nebo platbu na baru.",
      "Kupující si dílo rezervuje, zaplatí a klepne na Mám zaplaceno. Peníze jdou rovnou vám, ne přes Artomango.",
      "Až peníze uvidíte na účtu, klepněte u prodeje na Přišlo. Dílo se označí jako prodané a kupující dostane certifikát pravosti.",
    ], note: "Prodáváte pravidelně? Možná budete potřebovat živnostenský list (IČO) a vést příjmy pro daně. Artomango faktury nevystavuje; poraďte se s účetní nebo na živnostenském úřadě." },
    en: { id: "paid", title: "How you get paid", steps: [
      "In You › Settings and help › Getting paid, choose how buyers pay you: your bank account (the buyer gets a QR Platba code), Revolut, a Stripe or PayPal link, or paying at the bar.",
      "The buyer reserves the work, pays and taps I've paid. The money goes straight to you, not through Artomango.",
      "When you see the money in your account, tap It arrived on the sale. The work is marked sold and the buyer gets a certificate of authenticity.",
    ], note: "Selling regularly? You may need a trade licence (IČO) and to keep income records for tax. Artomango doesn't issue invoices; ask an accountant or the trade licence office." },
  },
  {
    cs: { id: "labels", title: "Štítky s QR kódem", steps: [
      "Vy › Štítky: vyberte díla, která visí, a vytiskněte arch. Štítek ukazuje název, techniku, rozměr a cenu.",
      "Návštěvník QR kód načte telefonem, bez aplikace i bez účtu. Uvidí dílo, cenu a může si ho rezervovat nebo vám napsat.",
      "Načtení počítáme, ale nikoho nesledujeme: žádná jména, polohy ani cookies. Kolik lidí se dívalo, uvidíte na Domů a u díla.",
      "Když se dílo prodá nebo přestěhuje, štítek to sám ukáže. Nemusíte tisknout nový.",
    ] },
    en: { id: "labels", title: "QR wall labels", steps: [
      "You › Labels: pick the works that hang and print a sheet. Each label shows the title, medium, size and price.",
      "A visitor scans the QR code with their phone, no app or account needed. They see the work and its price, and can reserve it or write to you.",
      "Scans are counted, nobody is tracked: no names, locations or cookies. You see how many looked on Home and on the work.",
      "When the work sells or moves, the label shows it by itself. No need to print a new one.",
    ] },
  },
  {
    cs: { id: "deal", title: "Smlouva a podpis", steps: [
      "Smlouva říká, kdo s kým, která díla, od kdy do kdy, podíl z prodeje a kdo co zajistí (věšení, pojištění, odvoz).",
      "Podepisuje se napsáním celého jména. Stejně platí pro obě strany; čas podpisu se uloží.",
      "Dokud druhá strana nepodepsala, můžete smlouvu vzít zpět. Podepsanou smlouvu najdete ve Vy › Prodeje › Smlouvy.",
      "Artomango není stranou smlouvy. Když se něco pokazí, napište druhé straně ve Zprávách, nebo nám.",
    ] },
    en: { id: "deal", title: "Agreements and signing", steps: [
      "An agreement says who with whom, which works, from when to when, the share of a sale, and who takes care of what (hanging, insurance, pick-up).",
      "You sign by typing your full name. It works the same for both sides, and the time of signing is saved.",
      "Until the other side signs, you can withdraw it. Signed agreements are in You › Sales › Agreements.",
      "Artomango isn't a party to the agreement. If something goes wrong, write to the other side in your Inbox, or to us.",
    ] },
  },
];
