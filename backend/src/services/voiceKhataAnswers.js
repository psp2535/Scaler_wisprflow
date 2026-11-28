/**
 * Bolo Khata - answers to spoken questions.
 * Each answer says exactly what was asked, for the period asked (today,
 * yesterday, this week, this month), in Hindi, Telugu or English.
 * Supporting numbers go in `facts` (shown as small chips, not spoken).
 * Every number comes from the shop's own data; no AI is involved.
 */
const Inventory = require('../models/Inventory');
const Sale = require('../models/Sale');
const Expense = require('../models/Expense');
const Customer = require('../models/Customer');
const healthScoreService = require('./healthScoreService');
const { ITEM_LEXICON } = require('./voiceKhataParser');

const A = {
  profit: { hi: '{p} का मुनाफ़ा {v} रुपये है।', te: '{p} లాభం {v} రూపాయలు.', en: 'Profit {p}: {v} rupees.' },
  loss: { hi: '{p} {v} रुपये का नुकसान है।', te: '{p} {v} రూపాయల నష్టం.', en: 'Loss {p}: {v} rupees.' },
  no_sales: { hi: '{p} कोई बिक्री नहीं हुई।', te: '{p} అమ్మకాలు లేవు.', en: 'No sales {p}.' },
  sales: { hi: '{p} की बिक्री {v} रुपये है, {n} बिल।', te: '{p} అమ్మకాలు {v} రూపాయలు, {n} బిల్లులు.', en: 'Sales {p}: {v} rupees from {n} bills.' },
  expenses: { hi: '{p} का खर्चा {v} रुपये है।', te: '{p} ఖర్చులు {v} రూపాయలు.', en: 'Expenses {p}: {v} rupees.' },
  no_expenses: { hi: '{p} कोई खर्चा दर्ज नहीं है।', te: '{p} ఖర్చులు ఏవీ లేవు.', en: 'No expenses recorded {p}.' },
  credit_given: { hi: '{p} {v} रुपये उधार दिया गया।', te: '{p} {v} రూపాయలు అప్పు ఇచ్చారు.', en: 'Credit given {p}: {v} rupees.' },
  credit_given_none: { hi: '{p} कोई उधार नहीं दिया गया।', te: '{p} అప్పు ఏమీ ఇవ్వలేదు.', en: 'No credit given {p}.' },
  credit_total: { hi: 'कुल उधार बाकी {v} रुपये है, {n} ग्राहकों पर।', te: 'మొత్తం బాకీ {v} రూపాయలు, {n} మంది దగ్గర.', en: 'Total credit due: {v} rupees, from {n} customers.' },
  credit_none: { hi: 'अभी किसी पर उधार बाकी नहीं है।', te: 'ఇప్పుడు ఎవరికీ బాకీ లేదు.', en: 'Nobody owes you anything right now.' },
  balance: { hi: '{name} पर {v} रुपये बाकी हैं।', te: '{name} బాకీ {v} రూపాయలు.', en: '{name} owes {v} rupees.' },
  balance_zero: { hi: '{name} पर कोई बाकी नहीं है।', te: '{name} కి బాకీ లేదు.', en: '{name} owes nothing.' },
  dues_min: { hi: '{min} रुपये से ज़्यादा उधार: {list}।', te: '{min} రూపాయల కంటే ఎక్కువ బాకీ: {list}.', en: 'Owing more than {min} rupees: {list}.' },
  dues_all: { hi: 'उधार बाकी: {list}।', te: 'బాకీ ఉన్నవారు: {list}.', en: 'Customers who owe: {list}.' },
  dues_none: { hi: 'किसी पर इतना उधार नहीं है।', te: 'ఎవరికీ అంత బాకీ లేదు.', en: 'Nobody owes that much.' },
  cash: { hi: '{p} नकद {cash} रुपये और UPI से {upi} रुपये आए।', te: '{p} నగదు {cash} రూపాయలు, UPI {upi} రూపాయలు వచ్చాయి.', en: 'Collected {p}: {cash} rupees cash and {upi} rupees by UPI.' },
  count: { hi: '{p} {n} बिल बने।', te: '{p} {n} బిల్లులు అయ్యాయి.', en: '{n} bills {p}.' },
  stock: { hi: '{item} का स्टॉक {qty} {unit} है।', te: '{item} {qty} {unit} ఉంది.', en: '{item}: {qty} {unit} left.' },
  stock_low: { hi: ' यह कम है, कम से कम {min} रखिए।', te: ' ఇది తక్కువ, కనీసం {min} ఉంచండి.', en: ' That is low; keep at least {min}.' },
  stock_out: { hi: '{item} खत्म हो गया है।', te: '{item} అయిపోయింది.', en: '{item} is out of stock.' },
  price: { hi: '{item} का दाम {v} रुपये {per} है।', te: '{item} ధర {per} {v} రూపాయలు.', en: '{item} costs {v} rupees {per}.' },
  low: { hi: 'कम स्टॉक: {list}।', te: 'తక్కువ స్టాక్: {list}.', en: 'Running low: {list}.' },
  low_none: { hi: 'सब स्टॉक ठीक है, कुछ कम नहीं है।', te: 'స్టాక్ అంతా బాగుంది.', en: 'All stock is fine; nothing is running low.' },
  expiring: { hi: 'जल्द एक्सपायर होंगे: {list}।', te: 'త్వరలో ఎక్స్‌పైర్ అయ్యేవి: {list}.', en: 'Expiring soon: {list}.' },
  expiring_none: { hi: 'अगले 7 दिनों में कुछ एक्सपायर नहीं हो रहा।', te: 'వచ్చే 7 రోజుల్లో ఏదీ ఎక్స్‌పైర్ అవ్వదు.', en: 'Nothing expires in the next 7 days.' },
  top: { hi: '{p} सबसे ज़्यादा बिका: {item}, {qty} {unit}।', te: '{p} ఎక్కువగా అమ్ముడైంది: {item}, {qty} {unit}.', en: 'Top seller {p}: {item}, {qty} {unit} sold.' },
  health: { hi: 'दुकान का हेल्थ स्कोर 100 में से {score} है: {status}।', te: 'షాప్ హెల్త్ స్కోర్ 100కి {score}: {status}.', en: 'Shop health score: {score} out of 100, {status}.' },
  help: {
    hi: 'आप ऐसे बोल सकते हैं: “शर्मा जी दो किलो चीनी उधार में”, “आज का मुनाफ़ा कितना”, “चीनी कितनी बची है”, “कुल उधार कितना है”, “दुकान बंद”।',
    te: 'ఇలా చెప్పండి: “రవి గారికి రెండు కిలో బియ్యం అప్పు”, “ఈరోజు లాభం ఎంత”, “బియ్యం ఎంత ఉంది”, “మొత్తం బాకీ ఎంత”, “దుకాణం బంద్”.',
    en: 'You can say: “Two kg sugar for Sharma ji on credit”, “What is today’s profit”, “How much sugar is left”, “Total credit due”, “Close shop”.'
  },
  greet: { hi: 'नमस्ते! बिक्री, स्टॉक, खर्चा या हिसाब, जो चाहें बोलिए।', te: 'నమస్కారం! అమ్మకం, స్టాక్, ఖర్చు లేదా లెక్కలు, ఏదైనా చెప్పండి.', en: 'Hello! Tell me a sale, new stock or an expense, or ask about your accounts.' },
  unknown: {
    hi: 'यह सवाल समझ नहीं आया। ऐसे पूछिए: “आज का मुनाफ़ा”, “चीनी कितनी बची है” या “कुल उधार”।',
    te: 'ఈ ప్రశ్న అర్థం కాలేదు. ఇలా అడగండి: “ఈరోజు లాభం”, “బియ్యం ఎంత ఉంది” లేదా “మొత్తం బాకీ”.',
    en: 'I did not get that question. Try “today’s profit”, “how much sugar is left” or “total credit due”.'
  }
};

const PERIOD = {
  today: { hi: 'आज', te: 'ఈరోజు', en: 'today' },
  yesterday: { hi: 'कल', te: 'నిన్న', en: 'yesterday' },
  week: { hi: 'इस हफ़्ते', te: 'ఈ వారం', en: 'this week' },
  month: { hi: 'इस महीने', te: 'ఈ నెల', en: 'this month' }
};
const UNIT = { kg: { hi: 'किलो', te: 'కిలో', en: 'kg' }, litre: { hi: 'लीटर', te: 'లీటర్', en: 'litre' }, piece: { hi: 'पीस', te: 'పీసులు', en: 'pcs' } };
const PER = { kg: { hi: 'प्रति किलो', te: 'కిలోకి', en: 'per kg' }, litre: { hi: 'प्रति लीटर', te: 'లీటరుకి', en: 'per litre' }, piece: { hi: 'प्रति पीस', te: 'ఒక్కటికి', en: 'each' } };
const DAYS = { hi: 'दिन', te: 'రోజులు', en: 'days' };
const TODAY_WORD = { hi: 'आज', te: 'ఈరోజు', en: 'today' };
const STATUS = {
  Excellent: { hi: 'बहुत बढ़िया', te: 'చాలా బాగుంది', en: 'excellent' },
  Good: { hi: 'अच्छा', te: 'బాగుంది', en: 'good' },
  Fair: { hi: 'ठीक-ठाक', te: 'పర్వాలేదు', en: 'fair' },
  Critical: { hi: 'ध्यान देने की ज़रूरत है', te: 'జాగ్రత్త అవసరం', en: 'needs attention' }
};
const LABEL = {
  sales: { hi: 'बिक्री', te: 'అమ్మకాలు', en: 'Sales' }, cogs: { hi: 'माल की लागत', te: 'సరుకు ఖర్చు', en: 'Cost of goods' },
  expenses: { hi: 'खर्चा', te: 'ఖర్చులు', en: 'Expenses' }, bills: { hi: 'बिल', te: 'బిల్లులు', en: 'Bills' },
  cash: { hi: 'नकद', te: 'నగదు', en: 'Cash' }, upi: { hi: 'UPI', te: 'UPI', en: 'UPI' }, credit: { hi: 'उधार', te: 'అప్పు', en: 'Credit' },
  price: { hi: 'दाम', te: 'ధర', en: 'Price' }, min: { hi: 'न्यूनतम', te: 'కనీసం', en: 'Minimum' },
  margin: { hi: 'मार्जिन', te: 'మార్జిన్', en: 'Margin' }, lowCount: { hi: 'कम स्टॉक', te: 'తక్కువ స్టాక్', en: 'Low stock items' }
};

const t = (map, lang, vars = {}) => (map[lang] || map.en).replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : ''));
const word = (map, lang) => map[lang] || map.en;
const money = n => (Math.round(n * 100) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const qtyFmt = n => String(Math.round(n * 1000) / 1000);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const fact = (lang, key, value, isMoney = true) => ({ label: word(LABEL[key], lang), value: String(value), money: isMoney });

// Local name for an item: "Sugar" -> "चीनी" / "చక్కెర"
function nameFor(lang, itemName) {
  if (lang === 'en') return itemName;
  const lex = ITEM_LEXICON.find(l => itemName.toLowerCase().includes(l.match));
  return (lex && lex[lang]) || itemName;
}

function range(period) {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const now = new Date();
  if (period === 'yesterday') return { from: new Date(start.getTime() - 86400000), to: start };
  if (period === 'week') return { from: new Date(start.getTime() - 6 * 86400000), to: now };
  if (period === 'month') return { from: new Date(start.getFullYear(), start.getMonth(), 1), to: now };
  return { from: start, to: now };
}

async function periodData(userId, period) {
  const { from, to } = range(period);
  const [sales, expenses] = await Promise.all([
    Sale.find({ user_id: userId, createdAt: { $gte: from, $lt: to } }).lean(),
    Expense.find({ user_id: userId, createdAt: { $gte: from, $lt: to } }).lean()
  ]);
  const sum = (arr, f) => arr.reduce((s, x) => s + (f(x) || 0), 0);
  const byPay = m => sum(sales.filter(s => s.payment_method === m), s => s.total_amount);
  const salesTotal = sum(sales, s => s.total_amount), cogs = sum(sales, s => s.total_cogs), exp = sum(expenses, e => e.amount);
  return { sales, expenses, salesTotal, cogs, exp, profit: salesTotal - cogs - exp, bills: sales.length, cash: byPay('Cash'), upi: byPay('UPI'), credit: byPay('Credit') };
}

/**
 * answerQuestion({ userId, p, lang, inventory, customers }) -> { reply, facts }
 * p is the parser result with p.question = { topic, period }
 */
async function answerQuestion({ userId, p, lang, inventory, customers }) {
  const { topic } = p.question;
  // "What sold the most?" with no time given means this week; everything else defaults to today
  const period = topic === 'top_selling' && !p.question.periodGiven ? 'week' : p.question.period;
  const P = word(PERIOD[period], lang);
  const tidy = r => r.replace(/\s+/g, ' ').replace(/\s+([।.,])/g, '$1').trim();
  const out = (reply, facts = []) => ({ reply: lang === 'en' ? cap(tidy(reply)) : tidy(reply), facts });

  switch (topic) {
    case 'profit': {
      const d = await periodData(userId, period);
      const facts = [fact(lang, 'sales', money(d.salesTotal)), fact(lang, 'cogs', money(d.cogs)), fact(lang, 'expenses', money(d.exp))];
      if (!d.bills && !d.exp) return out(t(A.no_sales, lang, { p: P }));
      return out(d.profit >= 0 ? t(A.profit, lang, { p: P, v: money(d.profit) }) : t(A.loss, lang, { p: P, v: money(-d.profit) }), facts);
    }
    case 'sales': {
      const d = await periodData(userId, period);
      if (!d.bills) return out(t(A.no_sales, lang, { p: P }));
      return out(t(A.sales, lang, { p: P, v: money(d.salesTotal), n: d.bills }),
        [fact(lang, 'cash', money(d.cash)), fact(lang, 'upi', money(d.upi)), fact(lang, 'credit', money(d.credit))]);
    }
    case 'expenses': {
      const d = await periodData(userId, period);
      if (!d.expenses.length) return out(t(A.no_expenses, lang, { p: P }));
      const byCat = {};
      d.expenses.forEach(e => { byCat[e.category] = (byCat[e.category] || 0) + e.amount; });
      const facts = Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c, v]) => ({ label: c, value: money(v) }));
      return out(t(A.expenses, lang, { p: P, v: money(d.exp) }), facts);
    }
    case 'credit_given': {
      const d = await periodData(userId, period);
      return out(d.credit ? t(A.credit_given, lang, { p: P, v: money(d.credit) }) : t(A.credit_given_none, lang, { p: P }));
    }
    case 'credit_total': {
      const owing = customers.filter(c => c.credit_balance > 0).sort((a, b) => b.credit_balance - a.credit_balance);
      if (!owing.length) return out(t(A.credit_none, lang));
      const total = owing.reduce((s, c) => s + c.credit_balance, 0);
      return out(t(A.credit_total, lang, { v: money(total), n: owing.length }), owing.slice(0, 3).map(c => ({ label: c.name, value: money(c.credit_balance) })));
    }
    case 'dues_list': {
      const min = p.amount || 0;
      const due = customers.filter(c => c.credit_balance > min).sort((a, b) => b.credit_balance - a.credit_balance);
      if (!due.length) return out(min ? t(A.dues_none, lang) : t(A.credit_none, lang));
      const list = due.slice(0, 6).map(c => `${c.name} ${money(c.credit_balance)}`).join(', ');
      return out(min ? t(A.dues_min, lang, { min: money(min), list }) : t(A.dues_all, lang, { list }));
    }
    case 'customer_balance': {
      const c = p.customer.customer;
      return out(c.credit_balance > 0 ? t(A.balance, lang, { name: c.name, v: money(c.credit_balance) }) : t(A.balance_zero, lang, { name: c.name }));
    }
    case 'cash': {
      const d = await periodData(userId, period);
      return out(t(A.cash, lang, { p: P, cash: money(d.cash), upi: money(d.upi) }), [fact(lang, 'credit', money(d.credit))]);
    }
    case 'count': {
      const d = await periodData(userId, period);
      return out(t(A.count, lang, { p: P, n: d.bills }), [fact(lang, 'sales', money(d.salesTotal))]);
    }
    case 'stock': {
      const parts = [];
      const facts = [];
      for (const it of p.items) {
        const inv = inventory.find(x => String(x._id) === String(it.inventory._id)) || it.inventory;
        const item = nameFor(lang, inv.item_name);
        const unit = word(UNIT[inv.unit] || UNIT.piece, lang);
        if (inv.stock_qty <= 0) { parts.push(t(A.stock_out, lang, { item })); continue; }
        let s = t(A.stock, lang, { item, qty: qtyFmt(inv.stock_qty), unit }).replace(/\s+/g, ' ');
        if (inv.stock_qty <= (inv.min_stock_level || 0)) s = s.replace(/[।.]$/, '') + (lang === 'hi' ? '।' : '.') + t(A.stock_low, lang, { min: `${qtyFmt(inv.min_stock_level)} ${unit}`.trim() });
        parts.push(s);
        facts.push(fact(lang, 'price', money(inv.selling_price)), fact(lang, 'min', `${qtyFmt(inv.min_stock_level || 0)} ${unit}`.trim(), false));
      }
      return out(parts.join(' '), p.items.length === 1 ? facts : []);
    }
    case 'price': {
      const parts = p.items.map(it => {
        const inv = inventory.find(x => String(x._id) === String(it.inventory._id)) || it.inventory;
        return t(A.price, lang, { item: nameFor(lang, inv.item_name), per: word(PER[inv.unit] || PER.piece, lang), v: money(inv.selling_price) });
      });
      return out(parts.join(' '));
    }
    case 'low_stock': {
      const low = inventory.filter(i => i.stock_qty <= (i.min_stock_level || 5)).sort((a, b) => a.stock_qty - b.stock_qty);
      if (!low.length) return out(t(A.low_none, lang));
      const list = low.slice(0, 6).map(i => `${nameFor(lang, i.item_name)} ${qtyFmt(i.stock_qty)} ${word(UNIT[i.unit] || UNIT.piece, lang)}`.trim()).join(', ');
      return out(t(A.low, lang, { list }));
    }
    case 'expiring': {
      const soon = inventory.filter(i => i.expiry_date && i.stock_qty > 0)
        .map(i => ({ i, days: Math.ceil((new Date(i.expiry_date) - Date.now()) / 86400000) }))
        .filter(x => x.days >= 0 && x.days <= 7).sort((a, b) => a.days - b.days);
      if (!soon.length) return out(t(A.expiring_none, lang));
      const list = soon.slice(0, 5).map(x => `${nameFor(lang, x.i.item_name)} (${x.days === 0 ? word(TODAY_WORD, lang) : `${x.days} ${word(DAYS, lang)}`})`).join(', ');
      return out(t(A.expiring, lang, { list }));
    }
    case 'top_selling': {
      const d = await periodData(userId, period);
      const tally = {};
      d.sales.forEach(s => s.items.forEach(i => { const k = i.item_name; tally[k] = tally[k] || { qty: 0, value: 0 }; tally[k].qty += i.quantity; tally[k].value += i.quantity * i.price_per_unit; }));
      const ranked = Object.entries(tally).sort((a, b) => b[1].value - a[1].value);
      if (!ranked.length) return out(t(A.no_sales, lang, { p: P }));
      const [name, v] = ranked[0];
      const inv = inventory.find(x => x.item_name === name);
      return out(t(A.top, lang, { p: P, item: nameFor(lang, name), qty: qtyFmt(v.qty), unit: word(UNIT[(inv && inv.unit) || 'piece'], lang) }).replace(/\s+([।.])/, '$1'),
        ranked.slice(0, 3).map(([n, x]) => ({ label: nameFor(lang, n), value: money(x.value) })));
    }
    case 'health': {
      const h = await healthScoreService.calculateHealthScore(userId);
      const status = STATUS[h.status] ? word(STATUS[h.status], lang) : (h.status || '');
      const facts = h.metrics ? [fact(lang, 'margin', h.metrics.margin, false), fact(lang, 'lowCount', h.metrics.lowStockCount, false)] : [];
      return out(t(A.health, lang, { score: h.score || 0, status }), facts);
    }
    default:
      return out(t(A.unknown, lang));
  }
}

const helpText = lang => t(A.help, lang);
const greetText = lang => t(A.greet, lang);
const unknownQuestionText = lang => t(A.unknown, lang);

module.exports = { answerQuestion, helpText, greetText, unknownQuestionText, nameFor };
