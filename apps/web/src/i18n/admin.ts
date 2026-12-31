import type { Locale } from "@kidora/shared";

const en = {
  title: "Admin", tabs: { "": "Overview", sellers: "Sellers", listings: "Books", orders: "Orders", payouts: "Payouts", commissions: "Commission", delivery: "Delivery", payments: "Payment methods", settings: "Settings" },
  queue: { sellers: "Sellers to verify", listings: "Books to review", transfers: "Transfers to check", payouts: "Payouts to handle", refunds: "Refunds to send" }, clear: "Nothing waiting.", sales: "Paid sales", commission: "Commission earned", ordersN: "Orders",
  approve: "Approve", reject: "Decline", suspend: "Pause seller", restore: "Restore", note: "Reason (the seller will see it)", document: "View document", license: "Licence or TIN", phone: "Phone", unverified: "Phone not verified by SMS", payTo: "Pays out to", done: "Saved",
  confirmTransfer: "Money received", rejectTransfer: "Not found", receipt: "View receipt", ref: "Reference", checkBank: "Check the bank statement for this reference and the exact amount before confirming.",
  refuseNote: "Why the transfer was refused", accept: "Seller accepted", ship: "Handed to courier", deliver: "Delivered", deliverCod: "Delivered, cash collected", cancel: "Cancel order", returned: "Parcels came back from the courier", why: "Reason", refund: "Refund sent", refundRef: "Refund reference", none: "Nothing here yet.",
  markPaid: "Mark as paid", payRef: "Transfer reference", newRule: "Add a rule", appliesTo: "Applies to", percent: "Commission %", everyone: "Everyone (default)", save: "Save", del: "Delete", ruleHint: "The most specific rule wins: seller, then category, then seller type, then the default. Past orders keep the rate they were sold at.",
  fee: "Fee (birr)", extra: "Each extra parcel", freeOver: "Free over (blank = never)", days: "Days, from and to", cod: "Cash on delivery", inherits: "Uses the region's price", override: "Set its own price", inherit: "Use the region's price again", areas: "Areas",
  enable: "Turn on", disable: "Turn off", on: "On", off: "Off", bank: "Bank", accName: "Account name", accNo: "Account number", addAcc: "Add account", removeAcc: "Remove",
  ready: { not_implemented: "Not implemented", needs_setup: "Needs setup", implemented: "Implemented, not sandbox-tested", sandbox_tested: "Sandbox-tested", production_ready: "Production-ready" },
  readyHint: { cod: "No gateway involved. Staff confirm cash when a parcel is delivered.", bank_transfer: "No gateway involved. Staff check each transfer by hand. Add at least one account first.", telebirr: "Code is written and tested against a local fake gateway only. It needs Ethio telecom merchant credentials on the server, then a real sandbox payment.", cbe_birr: "No code yet. CBE shares its merchant API only under an agreement, so there is nothing to build against until you have it." },
  evidence: "Transaction ID of a completed sandbox payment", evidenceSave: "Record sandbox test", evidenceDone: "Sandbox payment recorded: {r}",
  hold: "Days to hold a sale before payout", expiry: "Hours to wait for a bank transfer", minPayout: "Smallest payout (birr)",
};
type D = typeof en;
const am: D = {
  title: "አስተዳደር", tabs: { "": "አጠቃላይ", sellers: "ሻጮች", listings: "መጻሕፍት", orders: "ትዕዛዞች", payouts: "ለሻጮች ክፍያ", commissions: "ኮሚሽን", delivery: "ማድረሻ", payments: "የክፍያ መንገዶች", settings: "ቅንብሮች" },
  queue: { sellers: "የሚረጋገጡ ሻጮች", listings: "የሚገመገሙ መጻሕፍት", transfers: "የሚረጋገጡ ዝውውሮች", payouts: "የሚከፈሉ ሻጮች", refunds: "የሚመለሱ ገንዘቦች" }, clear: "የሚጠብቅ ነገር የለም።", sales: "የተከፈለ ሽያጭ", commission: "የተገኘ ኮሚሽን", ordersN: "ትዕዛዞች",
  approve: "አጽድቅ", reject: "አትቀበል", suspend: "ሻጩን አቁም", restore: "መልስ", note: "ምክንያት (ሻጩ ያየዋል)", document: "ሰነዱን አሳይ", license: "ፈቃድ ወይም ቲን", phone: "ስልክ", unverified: "ስልኩ በSMS አልተረጋገጠም", payTo: "የሚከፈልበት", done: "ተቀምጧል",
  confirmTransfer: "ገንዘቡ ገብቷል", rejectTransfer: "አልተገኘም", receipt: "ደረሰኙን አሳይ", ref: "የግብይት ቁጥር", checkBank: "ከማረጋገጥዎ በፊት ይህን ቁጥርና ትክክለኛውን መጠን በባንክ መግለጫው ላይ ያረጋግጡ።",
  refuseNote: "ዝውውሩ ያልተቀበለበት ምክንያት", accept: "ሻጩ ተቀብሏል", ship: "ለአድራሹ ተሰጥቷል", deliver: "ደርሷል", deliverCod: "ደርሷል፣ ገንዘቡ ተሰብስቧል", cancel: "ትዕዛዙን ሰርዝ", returned: "ዕቃው ከአድራሹ ተመልሷል", why: "ምክንያት", refund: "ገንዘቡ ተመልሷል", refundRef: "የተመላሽ ማጣቀሻ", none: "እስካሁን ምንም የለም።",
  markPaid: "ተከፍሏል", payRef: "የዝውውር ቁጥር", newRule: "ደንብ ጨምር", appliesTo: "የሚመለከተው", percent: "ኮሚሽን %", everyone: "ሁሉም (መደበኛ)", save: "አስቀምጥ", del: "ሰርዝ", ruleHint: "ይበልጥ የተለየው ደንብ ይሠራል፦ ሻጭ፣ ከዚያ ዘርፍ፣ ከዚያ የሻጭ ዓይነት፣ ከዚያ መደበኛው። ያለፉ ትዕዛዞች በተሸጡበት መጠን ይቆያሉ።",
  fee: "ዋጋ (ብር)", extra: "ለእያንዳንዱ ተጨማሪ ዕቃ", freeOver: "ነጻ ከዚህ በላይ (ባዶ = የለም)", days: "ቀናት፣ ከ እና እስከ", cod: "ሲደርስ በጥሬ ገንዘብ", inherits: "የክልሉን ዋጋ ይጠቀማል", override: "የራሱን ዋጋ ስጥ", inherit: "ወደ ክልሉ ዋጋ መልስ", areas: "አካባቢዎች",
  enable: "አብራ", disable: "አጥፋ", on: "በርቷል", off: "ጠፍቷል", bank: "ባንክ", accName: "የሒሳብ ስም", accNo: "የሒሳብ ቁጥር", addAcc: "ሒሳብ ጨምር", removeAcc: "አስወግድ",
  ready: { not_implemented: "አልተሠራም", needs_setup: "ማዋቀር ይፈልጋል", implemented: "ተሠርቷል፣ በሙከራ አልተረጋገጠም", sandbox_tested: "በሙከራ ተረጋግጧል", production_ready: "ለሥራ ዝግጁ" },
  readyHint: { cod: "ጌትዌይ የለውም። ዕቃው ሲደርስ ሠራተኞች ገንዘቡን ያረጋግጣሉ።", bank_transfer: "ጌትዌይ የለውም። እያንዳንዱን ዝውውር ሠራተኞች ያረጋግጣሉ። መጀመሪያ ቢያንስ አንድ ሒሳብ ይጨምሩ።", telebirr: "ኮዱ ተጽፎ በአካባቢያዊ ማስመሰያ ብቻ ተሞክሯል። የኢትዮ ቴሌኮም የነጋዴ መለያዎችና እውነተኛ የሙከራ ክፍያ ያስፈልገዋል።", cbe_birr: "ገና ኮድ የለም። ባንኩ የነጋዴ APIውን የሚሰጠው በስምምነት ብቻ ነው።" },
  evidence: "የተሳካ የሙከራ ክፍያ የግብይት ቁጥር", evidenceSave: "የሙከራ ውጤት መዝግብ", evidenceDone: "የተመዘገበ የሙከራ ክፍያ፦ {r}",
  hold: "ሽያጭ ከመከፈሉ በፊት የሚቆይበት ቀን", expiry: "የባንክ ዝውውር የሚጠበቅበት ሰዓት", minPayout: "ዝቅተኛው ክፍያ (ብር)",
};
export const getAdminDict = (l: Locale): D => (l === "am" ? am : en);
